import { layoutInputSchema, layoutSchema, layoutPinsOK } from "./config.js";
import { isDeepStrictEqual } from "node:util";
import { randomUUID } from "node:crypto";
import { accountScope, assetId, credential, maxInput, UnknownSubmission, validVersion, zaikan } from "./zaikan.js";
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
  const match = /^data:(image\/(?:png|jpeg|webp)|video\/mp4|audio\/(?:wav|mpeg));base64,/.exec(dataUrl);
  if (!match) throw Error("支持 PNG、JPEG、WebP、MP4、MP3 和 WAV 文件。");
  const mime = match[1];
  const video = mime === "video/mp4";
  const audio = mime.startsWith("audio/");
  const limit = video ? 2 * maxInput : audio ? 15*1024*1024 : maxInput;
  if (dataUrl.length > match[0].length + Math.ceil(limit / 3) * 4) {
    throw Error("图片最多 10 MB，视频最多 20 MB，音频最多 15 MB。较大视频请从再看资产库添加。");
  }
  const raw = dataUrl.slice(match[0].length);
  const data = Buffer.from(raw,"base64");
  if (!data.length || data.length > limit || raw !== data.toString("base64")) throw Error("文件损坏或不完整。");
  if (audio) {
    const id = await api.uploadAudio(data,mime);
    const item = await api.file(id,1);
    if (item.mime!==mime)throw Error("参考音频格式不一致。");
    return {...item,kind:"audio"};
  }
  if (video) {
    if (data.byteLength < 12 || data.toString("ascii",4,8) !== "ftyp") throw Error("请选择有效的 MP4 文件。");
  } else {
    await ctx.attachments.validateImage({data,mediaType:mime});
  }
  const path = await api.upload(data,mime,1);
  return api.file(path.split("/").pop(),1);
}

// The API key endpoint rebuilds outputs from files owned by this task. An
// edit must use that exact child, never the newest revision of the asset.
export function boardEditResult(task,base,test,withFile=false) {
  const result=taskSummary(task,test,undefined,withFile);
  if (result.status!=="succeeded") return result;
  const out=task.response?.outputs?.[0];
  if (result.kind!=="image" || !assetId.test(base?.asset_id) || !validVersion(base.version) ||
      result.asset_id!==base.asset_id || !validVersion(out?.version) || out.version<=base.version ||
      (out.assetId!=null && out.assetId!==base.asset_id) ||
      (out.taskLogId!=null && out.taskLogId!==task.id) ||
      (out.parentVersion!=null && out.parentVersion!==base.version)) {
    return {kind:"image",status:"unknown",task_id:task.id,message:"暂未核实精修版本，请在画布「任务」里查看。"};
  }
  return {...result,createdAt:task.createdAt,elapsedMs:task.durationMs};
}

// Suggestions live only in this conversation. Only resolve aliases against the open board after explicit selection. No quote,
// URL, confirmation or task argument through this proposal-only tool.
function registerIdeas(ctx,render) {
  const sessions=new WeakMap();
  const read=(session,scope)=>{
    const row=sessions.get(session);
    return row?.scope===scope ? row.items : [];
  };
  ctx.tools.register({
    name:"zaikan_ideas",
    description:"把待选提示词交给本会话的「我的项目」，可在作品视图或无限画布中打开。用户要比较方案或分镜时，每项写短标题、image 或 video、完整提示词。保留用户已定的主体和构图，A/B 尽量只改一个变量。指出需要用户决定的差异。可用 model_id、ratio、quality、resolution、duration、frames 说明变化。refs 仅用用户指定的画布别名、已知卡片 ID 或已确认的 ast_xxx.v1 版本，按顺序，留空数组表示移除参考。可用 layout 表达构图，坐标从左上起按千分比标记。source 只能使用 refs 中相同的图片版本，禁止网址、素材数据或执行指令。构图不会直接发送给生成模型。省略字段会沿用当前草稿。不得猜测素材。仅提案，不读图、不上传、不生成、不扣点。等用户选定后才核对参考版本、规格和报价。Send alternative image or video prompts and optional editable layouts to this chat's canvas for review only. Never use this as approval to generate. A failed task needs status or diagnosis first, not a new submission.",
    parameters:{type:"object",additionalProperties:false,required:["items"],properties:{
      items:{type:"array",minItems:1,maxItems:6,items:{type:"object",additionalProperties:false,
        required:["kind","name","prompt"],properties:{kind:{type:"string",enum:["image","video"]},
          model_id:{type:"string"},ratio:{type:"string"},duration:{type:"integer",minimum:1,maximum:3600},frames:{type:"boolean"},
          layout:layoutInputSchema,resolution:{type:"string"},quality:{type:"string"},refs:{type:"array",maxItems:80,items:{type:"string",maxLength:160}},
          name:{type:"string",minLength:1,maxLength:40},prompt:{type:"string",minLength:1,maxLength:2000}}}},
    }},
    output:{schema:{type:"object",additionalProperties:true},render},
    async execute(args,{agent,signal}){
      const session=agent?.session;
      if(!session||session.header?.origin==="subagent")throw Error("请在主会话添加方案。");
      if(!Array.isArray(args?.items)||args.items.length<1||args.items.length>6||Object.keys(args).length!==1)
        throw Error("一次可发送 1–6 个提示词方案。");
      const items=args.items.map(item=>{
        const {kind,name,prompt}=item??{};
        if(!["image","video"].includes(kind)||typeof name!=="string"||typeof prompt!=="string"||
            Object.keys(item).some(key=>!["kind","name","prompt","model_id","ratio","quality","duration","resolution","frames","refs","layout"].includes(key))||
            (item.model_id!==undefined&&!(typeof item.model_id==="string"&&new RegExp("^"+kind+"/[vi][0-9]+$").test(item.model_id)))||
            ["ratio","resolution","quality"].some(k=>item[k]!==undefined&&(typeof item[k]!=="string"||!/^[a-zA-Z0-9:_-]{1,32}$/.test(item[k])))||
            (item.duration!==undefined&&(!Number.isInteger(item.duration)||item.duration<1||item.duration>3600))||
            (item.frames!==undefined&&typeof item.frames!=="boolean")||
            (item.refs!==undefined&&(!Array.isArray(item.refs)||item.refs.length>80||item.refs.some(id=>typeof id!=="string"||!/^[\w@.\u3400-\u9fff -]{1,160}$/u.test(id)||/im_(?:live|test)_/i.test(id))))||!name.trim()||name.length>40||!prompt.trim()||prompt.length>2000||
            /(?:https?|blob|file):|data:[\w+.-]+\/|im_(?:live|test)_|[\0-\x08\x0b\x0c\x0e-\x1f]/i.test(name+" "+prompt))
          throw Error("请提供方案名、类型和纯文字提示词，不含链接、密钥或素材。");
        const layout = layoutSchema.optional().safeParse(item.layout);
        if (!layout.success || !layoutPinsOK({layout:layout.data,refs:item.refs})) {
          throw Error("请核对构图元素及参考图版本，构图不允许包含链接、素材数据或提交指令。");
        }
        return {...item,...(layout.data && {layout:layout.data}),...(item.refs && {refs:[...item.refs]}),
          id:randomUUID(),kind,name:name.trim(),prompt:prompt.trim()};
      });
      const scope=accountScope(await credential(ctx));
      signal.throwIfAborted();
      sessions.set(session,{scope,items:[...items,...read(session,scope)].slice(0,12)});
      return {status:"ideas",items:items.map(({id,name,kind})=>({id,name,kind})),
        message:"已送到当前会话画布，可选择方案再核价。未上传、未提交、未扣点。"};
    },
  });
  return read;
}

// The key-authorized task is the source of truth. Never expose raw task JSON,
// grants or the augmented internal edit prompt to the embedded board.
async function provenance(api,input) {
  if(!input.task_id)return {};
  const task=await api.status(input.task_id);
  if(input.asset_id!=null||input.version!=null){
    if(!assetId.test(input.asset_id)||!validVersion(input.version)||
       !task.response?.outputs?.some(o=>o.assetId===input.asset_id&&o.version===input.version))return {};
  }
  const edit=task.request?.params?.edit;
  const text=edit?edit.instruction:task.prompt;
  const createdAt=Date.parse(task.createdAt);
  const elapsed=task.durationMs>0?task.durationMs:Date.parse(task.finishedAt)-createdAt;
  return {boardOnly:true,model:task.modelId,
    text:typeof text==="string" ? text.trim().slice(0,8000) : undefined,
    createdAt:Number.isFinite(createdAt)?createdAt:undefined,
    elapsedMs:Number.isFinite(elapsed)&&elapsed>0?elapsed:undefined};
}

// Build the message locally from the stored draft and fresh quote. No client
// amount, free-form upstream message or signed file URL is echoed.
function quoteChange(en,previous,next,test) {
  if(!Number.isSafeInteger(next)||next<=0)return Error(en
    ?"Could not verify the price. This draft was not submitted. Request a new quote."
    :"暂时无法核验报价。此方案未提交，请重新询价。");
  if(test||previous===next)return Error(en
    ?"Quote details changed. The total is still "+(test?0:next)+" credits. This draft was not submitted. Request a new quote."
    :"报价信息已变化，合计仍为 "+(test?0:next)+" 点。此方案未提交，请重新询价。");
  const delta=(next>previous?"+":"−")+Math.abs(next-previous);
  return Error(en
    ?"Price changed. "+previous+" → "+next+" credits ("+delta+"). This draft was not submitted. Request a new quote."
    :"报价已变化。原价 "+previous+" 点，现价 "+next+" 点，差额 "+delta+" 点。此方案未提交，请重新询价。");
}

export function registerBoard(ctx,policy,render) {
  const pending = sessionDrafts();
  const ideas=registerIdeas(ctx,render);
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
      return {scope,image:prefs.model?.model_id ?? null,video:prefs.video?.model_id ?? null,test,ideas:ideas(session,scope)};
    }
    if (input.scope && input.scope !== scope) throw Error("账户已变化，请重新打开项目。");
    const api = zaikan(key,signal);
    if(["relay-list","relay-open","relay-save"].includes(type)){
      if(input.scope!==scope)throw Error("请重新打开「我的项目」。");
      return api.project(input);
    }
    if(type==="ideas"||type==="provenance"){
      if(input.scope!==scope)throw Error("请重新打开项目。");
      return type==="ideas"?{items:ideas(session,scope)}:provenance(api,input);
    }
    if (type === "estimates") {
      if (input.scope !== scope) throw Error("请重新打开项目。");
      return {prices:await api.estimates(input.items),test};
    }
    if (type === "prompt-price" || type === "prompt-preview") {
      const {model_id,expected_credits,visuals} = input;
      if (input.scope !== scope || typeof model_id !== "string" || !/^(image\/i|video\/v)\d+$/.test(model_id))
        throw Error("请重新打开画布并选择模型。");
      if (type === "prompt-price") {
        const {credits,enabled,maxChars} = await api.mcp("optimize_prompt",{mode:"quote",model_id:/^image\/i9[0-6]$/.test(model_id)?"image/i19":model_id});
        return {model_id,credits,enabled,maxChars,test,boardOnly:true};
      }
      // The server revalidates visual roles, model limits, permissions and the
      // expected price. Never forward a signed file link or a generation draft.
      if (typeof draft !== "string" || !/^[\w-]{8,60}$/.test(draft) ||
          !Number.isInteger(expected_credits) || expected_credits < 0 || expected_credits > 999 ||
          typeof input.prompt !== "string" || !input.prompt.trim() || input.prompt.length > 8000 ||
          /(?:https?|blob|file):\/\/|data:[\w+.-]+\//i.test(input.prompt) ||
          (visuals !== undefined && (!Array.isArray(visuals) || !visuals.length || visuals.length > 4 ||
            visuals.some(v=>!["image","first","last"].includes(v?.role) || !Number.isInteger(v.index) ||
              typeof v.data !== "string" || v.data.length > 262144 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(v.data)))))
        throw Error("请检查提示词和参考图。");
      const result = await api.mcp("optimize_prompt",{
        mode:"preview",model_id:/^image\/i9[0-6]$/.test(model_id)?"image/i19":model_id,prompt:input.prompt,expected_credits,idempotency_key:"board-"+draft,
        visuals:visuals?.map(({role,index,data})=>({role,index,data})),
        reference_images:input.reference_images,reference_videos:input.reference_videos,reference_audios:input.reference_audios,
        first_frame:input.first_frame,last_frame:input.last_frame,
        duration_sec:input.duration_sec,aspect_ratio:input.aspect_ratio,
      });
      return {prompt:result.prompt,credits:result.credits,imagesRead:result.imagesRead,test,boardOnly:true};
    }
    if (type === "assets") {
      const limit = input.limit ?? 20;
      if (!Number.isInteger(limit) || limit < 1 || limit > 20) throw Error("一次可查看 1–20 个作品。");
      return {status:"assets",items:await api.recent(limit,true)};
    }
    if (type === "upload") return upload(ctx,api,input.dataUrl);
    if (type === "file") return api.file(input.asset_id,input.version);

    async function status(id,knownKind,model) {
      const task = await api.status(id);
      const result = input.editOf && (type==="lookup"||type==="status")
        ? boardEditResult(task,input.editOf,test,true)
        : taskSummary(task,test,model,true);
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
    let price;
    try {
      price = plan.kind === "video" ? await api.quoteVideo(spec) : plan.model.billing==="tokens"?await api.tokenQuote(spec,plan.model):{credits:await api.quote(spec)};
    } catch {throw quoteChange(input.lang==="en",plan.price.credits)}
    if (await credential(ctx) !== key) throw Error("账户已切换，请重新打开项目。");
    check();
    if (!isDeepStrictEqual(price,plan.price)) throw quoteChange(input.lang==="en",plan.price.credits,price.credits,test);

    let id;
    try {
      id = await api.create(spec.model_id,generationParams(plan),price.credits,draft,price);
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
    name:"zaikan-board",description:"再看创作 · 我的项目 · Zaikan projects",recordInput:false,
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
