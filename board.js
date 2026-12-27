import { isDeepStrictEqual } from "node:util";
import { accountScope, credential, maxInput, UnknownSubmission, zaikan } from "./zaikan.js";
import { generationParams, generationPlan, quoteResult, reasonFor, taskSummary, unresolved } from "./generation.js";

// The board is a manual Harness command, never a model-facing tool. Commands
// can run concurrently for different branches, including in a single chat.
export function sessionDrafts(limit = 20) {
  const bySession = new WeakMap();
  const current = session => {
    const drafts = bySession.get(session) ?? new Map();
    for (const [id,entry] of drafts) {
      if (entry.expires <= Date.now()) drafts.delete(id);
    }
    return drafts;
  };
  return {
    current,
    put(session,entry) {
      const drafts = current(session);
      if (drafts.has(entry.id)) throw Error("这条草稿已在等待确认。");
      if (drafts.size >= limit) throw Error("待确认的草稿较多，请先确认或取消已有草稿。");
      drafts.set(entry.id,entry);
      bySession.set(session,drafts);
      setTimeout(()=>{
        if (drafts.get(entry.id) === entry) drafts.delete(entry.id);
      },Math.max(1,entry.expires-Date.now())).unref();
    },
  };
}

async function upload(ctx,api,dataUrl) {
  if (typeof dataUrl !== "string") throw Error("请选择要上传的文件。");
  const match = /^data:(image\/(?:png|jpeg|webp)|video\/mp4);base64,/.exec(dataUrl);
  if (!match) throw Error("支持 PNG、JPEG、WebP 和 MP4 文件。");
  const mime = match[1];
  const video = mime === "video/mp4";
  const limit = video ? 2 * maxInput : maxInput;
  if (dataUrl.length > match[0].length + Math.ceil(limit / 3) * 4) {
    throw Error("图片最多 10 MB，视频最多 20 MB。较大视频请从再看资产库添加。");
  }
  const raw = dataUrl.slice(match[0].length);
  const data = Buffer.from(raw,"base64");
  if (!data.length || data.length > limit || raw !== data.toString("base64")) throw Error("文件损坏或不完整。");
  if (video) {
    if (data.byteLength < 12 || data.toString("ascii",4,8) !== "ftyp") throw Error("请选择有效的 MP4 文件。");
  } else {
    await ctx.attachments.validateImage({data,mediaType:mime});
  }
  const path = await api.upload(data,mime,1);
  return api.file(path.split("/").pop(),1);
}

export function registerBoard(ctx,policy) {
  const pending = sessionDrafts();
  async function run(input,exec) {
    const session = exec.agent?.session;
    if (!session || session.header?.origin === "subagent") throw Error("请在主会话使用画布。");
    const {signal} = exec;
    const {type,kind,draft} = input;
    if (type === "models") {
      if (!["image","video"].includes(kind)) throw Error("请选择生图或视频。");
      return {status:"models",kind,models:await zaikan(null,signal).models(kind)};
    }
    const key = await credential(ctx);
    const scope = accountScope(key);
    const prefs = policy(session);
    const test = key.startsWith("im_test_");
    if (type === "init") {
      return {scope,image:prefs.model?.model_id ?? null,video:prefs.video?.model_id ?? null,test};
    }
    if (input.scope && input.scope !== scope) throw Error("账户已变化，请重新打开画布。");
    const api = zaikan(key,signal);
    if (type === "assets") {
      const limit = input.limit ?? 20;
      if (!Number.isInteger(limit) || limit < 1 || limit > 20) throw Error("一次可查看 1–20 个作品。");
      return {status:"assets",items:await api.recent(limit,true)};
    }
    if (type === "upload") return upload(ctx,api,input.dataUrl);
    if (type === "file") return api.file(input.asset_id,input.version);

    async function status(id,knownKind,model) {
      const task = await api.status(id);
      const result = taskSummary(task,test,model,true);
      if (knownKind && knownKind !== result.kind) throw Error("任务类型不一致。");
      return result;
    }
    if (type === "status") return status(input.task_id,kind);
    if (typeof draft !== "string" || !/^[\w-]{8,60}$/.test(draft)) throw Error("请从画布打开这条草稿。");
    if (type === "lookup") {
      const id = await api.lookup(draft);
      return id ? status(id,kind) : unresolved(draft,kind);
    }

    const selected = k => k === "video" ? policy(session).video : policy(session).model;
    if (type === "review") {
      const pin = selected(kind);
      const plan = await generationPlan(api,input,input.model_id ? null : pin);
      if (selected(kind) !== pin) throw Error("会话模型已切换，请重新询价。");
      const reason = reasonFor(plan,test)[input.lang === "en" ? "en" : "zh"];
      const expires = Date.now()+prefs.timeout;
      // Store normalized data, never caller-supplied URLs, markup or bytes.
      pending.put(session,{id:draft,plan,scope,pin,expires});
      return {...quoteResult(plan),status:"review",draft,reason,test,expires,credits:test ? 0 : plan.price.credits};
    }
    if (type !== "confirm" && type !== "cancel") throw Error("不支持的画布命令。");
    const drafts = pending.current(session);
    const entry = drafts.get(draft);
    if (!entry) throw Error("报价已过期或已处理，请核对任务状态。");
    drafts.delete(draft); // Take the entry before any asynchronous work.
    if (type === "cancel") return {status:"cancelled",draft,message:"已取消，未提交。"};

    const {plan,pin,expires} = entry;
    const check = () => {
      signal.throwIfAborted();
      if (scope !== entry.scope || pin !== selected(plan.kind) || Date.now() >= expires) {
        throw Error("确认超时或账户、会话模型已变化，请重新询价。");
      }
    };
    check();
    const {spec} = plan;
    const price = plan.kind === "video" ? await api.quoteVideo(spec) : {credits:await api.quote(spec)};
    if (!isDeepStrictEqual(price,plan.price)) throw Error("本次报价已变化，未提交。请重新核对价格。");
    if (await credential(ctx) !== key) throw Error("账户已切换，请重新打开画布。");
    check();

    let id;
    try {
      id = await api.create(spec.model_id,generationParams(plan),price.credits,draft);
    } catch (error) {
      if (error instanceof UnknownSubmission) return unresolved(draft,plan.kind);
      throw error;
    }
    try {
      return {...await status(id,plan.kind,plan.model),draft};
    } catch {
      return {status:"unknown",task_id:id,draft,kind:plan.kind,model_id:spec.model_id,credits:test ? 0 : price.credits,
        message:"已受理，暂时无法获取进度。请用原任务编号刷新。"};
    }
  }
  ctx.commands.register({
    name:"zaikan-board",description:"再看无限画布 · Zaikan board",recordInput:false,
    async handler(exec) {
      try {
        const input = JSON.parse(exec.rawInput);
        if (!input || typeof input !== "object" || Array.isArray(input)) throw Error("请从再看画布发起操作。");
        return {kind:"success",text:JSON.stringify(await run(input,exec))};
      } catch (error) {
        return {kind:"error",text:error instanceof SyntaxError ? "请从再看画布发起操作。" : error.message || "请检查任务记录。"};
      }
    },
  });
}
