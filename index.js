import { randomUUID } from "node:crypto";
import { assetId, assetUrl, credential, registerConnection, maxInput, rememberImage, seenVersions, taskId, UnknownSubmission, validVersion, zaikan } from "./zaikan.js";
import { registerBoard } from "./board.js";
import { imageParams, imageSpec, registerVideo, taskSummary, unresolved } from "./generation.js";
import { registerCanvas } from "./canvas.js";
import { recentImages, registerConfirmations } from "./confirmation.js";
import { preferences } from "./preferences.js";
export { Config } from "./config.js";

export const name = "zaikan-image";
export const inject = ["tools", "credentials", "attachments", "workingDirectory", "fs", "approval", "commands"];

const toolName = "zaikan_image";
const parameters = {
  type: "object", additionalProperties: false,
  properties: {
    action: { type: "string", enum: ["generate", "quote", "models", "status", "lookup", "balance", "assets", "optimize", "diagnose"],
      description: "generate (default) quotes and follows the user's submission policy. quote, models, balance and assets are read-only. status resumes by task_id. optimize returns a draft only, using current user message thumbnails automatically (0 for text only). diagnose checks an existing task before a remake." },
    prompt: { type: "string", description: "Required for generate. Up to 2000 characters. For edits describe changes and what to preserve. Keep any literal text exact." },
    model_id: { type: "string", description: "Public Zaikan image model. The chat’s pinned drawing model takes priority. Otherwise defaults to image/i17 (GPT Image 2.6). Use models for other choices." },
    ratio: { type: "string", description: "Supported aspect ratio such as 1:1, 16:9, 9:16 or auto." },
    quality: { type: "string", enum: ["1k", "2k", "4k"], description: "Use a quality listed for the chosen model. Defaults to 1k when available." },
    gpt_quality:{type:"string",enum:["auto","low","medium","high"],description:"Choose a listed rendering quality. Independent of resolution."},
    format:{type:"string",enum:["png","jpeg","svg"],description:"Use listed formats. SVG requires text only and auto quality."},
    transparent_background: { type: "boolean", description: "Request PNG with native transparency." },
    referenced_image_paths: { type: "array", items: { type: "string" }, description: "User-selected PNG, JPEG or WebP paths inside this workspace, in order." },
    num_last_images_to_include: { type: "integer", description: "Use 1–5 images attached to the latest user message only, oldest first. For any earlier work use an explicit asset ID and version. Omit for new images. For optimize only, omit to read current attachments or pass 0 for text only." },
    reference_asset_ids: { type: "array", items: { type: "string" }, description: "Reuse Zaikan ast_ IDs, e.g. to edit a prior result without uploading again." },
    reference_versions: {type:"array",items:{type:"integer",minimum:1},description:"Exact revision for each reference_asset_ids entry, in the same order. Always include the user's selected revision, especially for board results."},
    draft: {type:"string",description:"Only for lookup after a submission without a task ID."},
    task_id: { type: "string", description: "Existing tsk_ ID for status or diagnose." },
    limit: { type: "integer", minimum: 1, maximum: 20, description: "Max recent assets to list when action=assets (default 8)." },
  },
};

function references(args, known) {
  const paths = args.referenced_image_paths ?? [];
  const ids = args.reference_asset_ids ?? [];
  const recent = args.num_last_images_to_include ?? 0;
  if (args.reference_versions !== undefined && (!Array.isArray(args.reference_versions) || !Array.isArray(ids) ||
      !ids.length || ids.length !== args.reference_versions.length || !args.reference_versions.every(validVersion))) {
    throw Error("请按素材顺序提供每一张图片的版本号。");
  }
  if (!Array.isArray(paths) || !paths.every(p => typeof p === "string" && p.trim() && !p.includes("\0")) ||
      !Array.isArray(ids) || !ids.every(id => typeof id === "string" && assetId.test(id)) ||
      !Number.isInteger(recent) || recent < 0 || recent > 5 ||
      [paths.length, ids.length, recent].filter(Boolean).length > 1) {
    throw new Error("参考图请选一种来源。使用 Harness 当前目录内的本地文件路径、本条消息中的 1–5 张附图，或再看作品编号和版本。");
  }
  const versions = args.reference_versions ?? ids.map(id => known?.get(id));
  if (versions.some(value=>!validVersion(value))) {
    throw Error("无法确定参考图版本。请同时提供作品编号和 reference_versions，或先查看最近作品。");
  }
  return { paths, ids, versions, recent, count: paths.length + ids.length + recent };
}

// Prompt previews do not open local paths, follow URLs, or scan previous
// attachments. Only the user's current message can supply inline thumbnails.
function currentPromptImages(agent, requested, existing) {
  if (!agent || agent.session.header?.origin === "subagent" || existing || requested === 0) return [];
  if (requested) return recentImages(agent.session,requested);
  const last = agent.session.deriveMessages?.().findLast(m => m.role === "user");
  if (!last || last.source?.kind !== "user" || !Array.isArray(last.content)) return [];
  const images = last.content.filter(b => b.type === "image");
  return recentImages(agent.session,images.length);
}

async function promptThumbnails(ctx, images, signal) {
  if (!images.length || typeof ctx.attachments?.readImageRequest !== "function") return;
  const visuals = [];
  const maxBytes = 190000;
  for (const ref of images.slice(0, 4)) {
    // Force re-encoding even when the original already fits the pixel cap.
    const side = Math.min(512, Math.max(ref.width,ref.height) - 1);
    if (!Number.isInteger(side) || side < 1) throw Error("图片尺寸无效，请重新附图。");
    const thumb = await ctx.attachments.readImageRequest(ref, {width:side, height:side, maxBytes}, signal);
    if (!["image/png","image/jpeg","image/webp"].includes(thumb.mediaType) ||
        thumb.width > side || thumb.height > side || !thumb.data?.byteLength || thumb.data.byteLength > maxBytes)
      throw Error("缩略图无法读取，请在「我的项目」打开图片后再优化。");
    visuals.push({role:"image",index:visuals.length + 1,
      data:"data:" + thumb.mediaType + ";base64," + Buffer.from(thumb.data).toString("base64")});
  }
  return visuals;
}

async function readReference(ctx, exec, refs, index) {
  const { agent, signal } = exec;
  let data;
  if (refs.recent) {
    refs.attachments ??= recentImages(agent.session,refs.recent);
    const ref = refs.attachments[index];
    if (ref.bytes > maxInput) throw new Error("每张参考图最大 10 MB。");
    ({ data } = await ctx.attachments.readImage(ref, signal));
  } else {
    const cwd = await ctx.workingDirectory.ensure(agent, signal);
    const root = await ctx.fs.resolve(cwd, { signal });
    const file = await ctx.fs.resolve(refs.paths[index], { cwd, signal });
    if (!ctx.fs.contains(root, file) || (await ctx.fs.stat(file, signal))?.type !== "file") {
      throw new Error("请使用当前工作目录内的图片或对话附件。");
    }
    data = await ctx.fs.readBytes(file, signal, maxInput);
  }
  const header = Buffer.from(data.subarray(0, 12));
  const mime = header.toString("hex").startsWith("89504e470d0a1a0a") ? "image/png"
    : header.toString("hex").startsWith("ffd8ff") ? "image/jpeg"
    : header.toString("ascii", 0, 4) === "RIFF" && header.toString("ascii", 8) === "WEBP" ? "image/webp" : null;
  if (!mime || data.byteLength > maxInput) throw new Error("参考图需为 10 MB 以内的 PNG、JPEG 或 WebP。");
  await ctx.attachments.validateImage({ data, mediaType: mime });
  return { data, mime };
}

async function finish(ctx, api, id, test, signal, model, wait = false) {
  const base = { task_id: id, test };
  let task;
  try {
    task = await api.status(id,wait);
  } catch (error) {
    return { ...base, status:"unknown",model_id:model?.model_id,kind:model?.model_id.startsWith("video/")?"video":undefined,
      message:"进度暂不可用，请用原任务编号查询，勿重复提交。" };
  }
  const result = taskSummary(task,test,model);
  // Harness has no video-understanding block. Return a stable reference only,
  // and let the board explicitly request a short-lived playback grant.
  if (result.status !== "succeeded" || result.kind === "video" || !result.asset_id) return result;
  const output = task.response.outputs[0];
  try {
    const { data, mime } = await api.download(output);
    const ext = mime === "image/svg+xml" ? "svg" : mime.split("/")[1];
    const name = "zaikan-" + id + "." + ext;
    // Keep the exact original as well as the DSH-normalized conversation preview.
    const file = await ctx.attachments.saveFile({ data, name });
    const hostPath = ctx.attachments.fileHostPath(file);
    const path = hostPath && ctx.fs.processPathFromHostPath(hostPath);
    if (path) result.original_path = path;
    result.filename = name;
    if (ext !== "svg") {
      result.image = await ctx.attachments.saveImage({ data, mediaType: mime, name });
    }
    result.message = test ? "测试完成，仅返回模拟图，未扣点。" : "图片已保存。原图可从再看资产库下载。";
  } catch {
    result.message = "任务已成功，本地下载或预览失败。用原任务编号重查，或在再看资产库下载，勿重复提交。";
  }
  return result;
}

async function execute(ctx, args, exec, confirm, policy, accepted) {
  const { agent, signal, callId } = exec;
  const action = args.action ?? (args.task_id ? "status" : "generate");
  if (!["generate", "quote", "models", "status", "lookup", "balance", "assets", "optimize", "diagnose"].includes(action) ||
      Object.keys(args).some(k => !Object.hasOwn(parameters.properties, k))) throw new Error("不支持的绘图参数。");
  if (action === "models") return { models: await zaikan(null, signal).models() };
  if (agent?.session?.header?.origin === "subagent" && action !== "quote") {
    return {status:"cancelled",reason:"delegated",message:"请在主会话中操作。未上传、未提交。"};
  }
  if (["generate", "optimize"].includes(action) && (typeof args.prompt !== "string" || !args.prompt.trim() || args.prompt.length > 2000)) {
    throw new Error("请提供 1–2000 字的绘图或修改指令。");
  }
  if (!agent?.session && action !== "quote") throw Error("请在主会话中使用再看创作。");
  const cached = !!agent?.session && !!args.reference_asset_ids?.length && !args.reference_versions;
  const key = action === "quote" && !cached ? null : await credential(ctx);
  const versions = key ? seenVersions(agent.session,key) : null;
  const test = key?.startsWith("im_test_");
  const api = zaikan(key, signal);
  const complete = async (id,model,wait) => rememberImage(versions,await finish(ctx,api,id,test,signal,model,wait));
  if (action === "balance") {
    const data = await api.mcp("get_wallet_balance", {});
    const wallet = data?.wallet ?? {};
    const paid = wallet.paidCredits ?? 0;
    const bonus = wallet.bonusCredits ?? 0;
    return {
      status: "balance",
      total_credits: wallet.totalCredits ?? paid + bonus,
      paid_credits: paid,
      bonus_credits: bonus,
      bonus_expires_at: data?.bonusExpiresAt ?? null,
      test,
    };
  }
  if (action === "assets") {
    const limit = args.limit === undefined ? 8 : args.limit;
    if (!Number.isInteger(limit) || limit < 1 || limit > 20) throw new Error("limit 需为 1–20 的整数。");
    const items = await api.recent(limit);
    items.forEach(item=>rememberImage(versions,item));
    return { status: "assets", items, total: items.length };
  }
  if (action === "lookup") {
    const id = await api.lookup(args.draft);
    return id ? complete(id) : unresolved(args.draft,"image");
  }
  if (action === "diagnose") {
    if (!taskId.test(args.task_id ?? "")) throw new Error("请提供原任务编号。");
    const result = await api.mcp("diagnose_task",{task_id:args.task_id});
    return { ...result, status:"diagnosis", message:[result.message,result.studioUrl].filter(Boolean).join(" ") };
  }
  if (action === "status") {
    if (typeof args.task_id !== "string" || !taskId.test(args.task_id)) throw new Error("请提供原任务编号。");
    return complete(args.task_id);
  }
  if (args.task_id !== undefined || args.draft !== undefined) throw new Error("已有任务请用 status 查询。");
  if (action==="optimize" && typeof args.model_id==="string" && args.model_id.startsWith("video/"))
    throw Error("优化视频提示词请用 zaikan_video 的 action=optimize。");
  const refs = references(args,versions);
  const previews = action === "optimize" ? currentPromptImages(agent,args.num_last_images_to_include,refs.ids.length||refs.paths.length) : [];
  if (previews.length) refs.count = previews.length;
  const selected = agent && policy(agent.session).model;
  const models = await api.models();
  const model = models.find(m => m.model_id === (selected?.model_id ?? args.model_id ?? (args.transparent_background || args.format==="svg" ? "image/i19" : "image/i17")));
  if (!model && selected) throw new Error("本会话选定的模型暂不可用，点「再看创作」换一个模型。未自动切换或扣点。");
  if (!model) throw new Error("该绘图模型暂不可用，请用 models 查询可用模型。");
  const spec = imageSpec(model,args,refs.count);
  const {aspect_ratio:ratio,quality,transparent,format} = spec;
  if (action==="optimize") {
    if(!agent) throw Error("请在主会话中使用提示词优化。");
    const model_id=model.billing==="tokens"?"image/i19":model.model_id;
    const price=await api.mcp("optimize_prompt",{mode:"quote",model_id});
    if(!price.enabled || !Number.isInteger(price.credits) || price.credits<0) throw Error("提示词优化暂不可用。");
    if(price.credits || accepted) {
      const reason="仅预览优化结果 · "+price.credits+" 点。不会生成图片。";
      const displayReason={zh:reason,en:"Prompt preview only · "+price.credits+" credits. No image generation."};
      const stopped=await confirm({agent,toolName,callId,reason,displayReason,signal},
        {key,spec:{...spec,action,prompt:args.prompt,images:previews.map(ref=>ref.attachmentId)},credits:price.credits,recent:0},
        (next,snapshot)=>execute(ctx,args,next,confirm,policy,snapshot),accepted);
      if(stopped)return stopped;
    }
    if(selected!==policy(agent.session).model) throw Error("模型已切换，请重新优化。");
    const visuals=await promptThumbnails(ctx,previews,signal);
    const draft=await api.mcp("optimize_prompt",{mode:"preview",model_id,prompt:args.prompt,aspect_ratio:ratio,
      reference_images:refs.count,visuals,expected_credits:price.credits,idempotency_key:"dsh-"+randomUUID()});
    const note = draft.imagesRead ? "\n已参考本轮 " + draft.imagesRead + " / " + refs.count + " 张缩略图。" :
      refs.count ? "\n仅参考文字与素材数量。如需识图，请在本条消息附图或在画布点魔法棒。" : "";
    return {...draft,status:"prompt_preview",message:draft.prompt+note};
  }
  const token=model.billing==="tokens";
  if(token && args.prompt?.trim().length>500) throw Error("满血版提示词最多 500 字。");
  const price=token ? await api.tokenQuote(spec,model) : {credits:await api.quote(spec)};
  const {credits}=price;
  if (agent && selected !== policy(agent.session).model) throw Error("绘图模型已切换，请重新询价。");
  if (action === "quote") return { status: "quoted", ...spec, model_name: model.name, model_name_en: model.name_en, credits,...(token&&{billing:"tokens",maximumHold:credits}) };
  if (!agent) throw new Error("请从 DeepSeek Harness 会话中调用绘图。");

  if (!test || refs.count || accepted) {
    const settings = [model.name, quality.toUpperCase(), ratio, format?.toUpperCase()].filter(Boolean).join(" · ");
    const files = refs.paths.join(", ");
    const assets = refs.ids.map((id,i)=>id + (refs.versions[i] ? " v" + refs.versions[i] : "")).join(", ");
    const zh = "再看创作 · 图片 · " + settings + (transparent ? " · 透明背景" : "") + " · " +
      (test ? "测试模式，0 点" : token?"最多预扣 "+credits+" 点，按实际 Token 退差额":credits + " 点") +
      (refs.recent ? "。将上传本条消息中的 " + refs.recent + " 张图片" : "") +
      (files ? "。将上传 " + files : "") + (assets ? "。使用站内作品 " + assets : "");
    const en = "Zaikan · " + settings + (transparent ? " · Transparent" : "") + " · " +
      (test ? "Test, 0 credits" : token?"Hold up to "+credits+" credits. Unused credits returned.":credits + " credits") +
      (refs.recent ? ". Upload the last " + refs.recent + " image(s) from the current message" : "") +
      (files ? ". Upload " + files : "") + (assets ? ". Reuse " + assets : "");
    const prompt = args.prompt.trim();
    const describe = text => ({ zh: zh + "\n发送指令「" + text + "」", en: en + '\nSend prompt “' + text + '”' });
    const displayReason = describe(prompt);
    const stopped = await confirm({ agent, toolName, callId, reason: zh, displayReason, signal },
      { key, spec,...(token&&{tokenPrice:price}), versions:refs.versions, credits:test ? 0 : credits, quoted:credits, recent:refs.recent },
      (next, snapshot, replacement) => execute(ctx, replacement ? { ...args, prompt: replacement } : args, next, confirm, policy, snapshot),
      accepted, { prompt, describe, summary: { zh, en } });
    if (stopped) return stopped;
  }
  if (selected !== policy(agent.session).model) throw Error("绘图模型已切换，原确认已失效。请重新询价。");
  const urls = refs.ids.map((id,i)=>assetUrl(id,refs.versions[i]));
  for (let i = 0; i < refs.paths.length + refs.recent; i++) {
    const { data, mime } = await readReference(ctx, exec, refs, i);
    urls.push(await api.upload(data, mime, i + 1) + "?version=1");
  }
  if (await credential(ctx) !== key || selected !== policy(agent.session).model) throw Error("绘图模型或账户已切换，未提交生成任务。请重新询价。");
  try {
    const id = await api.create(spec.model_id,imageParams(spec,args.prompt.trim(),urls),credits,undefined,price);
    return complete(id,model,!accepted);
  } catch (error) {
    if (error instanceof UnknownSubmission) return unresolved(error.draft,"image");
    throw error;
  }
}

function render(_args, result) {
  const { image, ...summary } = result;
  const blocks = [{ type: "text", text: JSON.stringify(summary) }];
  if (image) blocks.push({ type: "image", attachment: image });
  return blocks;
}

// Harness only restores its own event vocabulary. Persist command results via
// command/done and render them through the public commandview slot.
function present(result) {
  if (result.status === "prompt_preview") return {kind:"success",text:result.message};
  if (result.task_id || result.status === "succeeded" || result.status === "unknown") {
    const {original_path,filename,...safe} = result;
    return {kind:"success",text:JSON.stringify(safe)};
  }
  return {kind:"error",text:result.message || "请核对任务记录。"};
}

export function apply(ctx, config) {
  registerConnection(ctx);
  const prefs = preferences(ctx, config);
  const confirm = registerConfirmations(ctx, present, prefs);
  registerBoard(ctx,prefs.policy,render);
  registerVideo(ctx,{finish,readReference,currentPromptImages,promptThumbnails,render,confirm,policy:prefs.policy});
  registerCanvas(ctx, { finish, readReference, render, present, confirm, policy: prefs.policy });
  ctx.tools.register({
    name: toolName,
    description: "用再看画图、生成透明 PNG、根据参考图继续编辑，或查询余额/最近作品/可用模型。action=optimize 仅润色图片提示词。视频提示词请用 zaikan_video 的 optimize。比较方案先用 zaikan_ideas，选好再报价。失败后先用 diagnose 查任务及补发结果，告知是否需调整素材，未经同意不要重做。Generate or edit one image in chat, quote prices, list models, check wallet balance, or list recent assets. Use zaikan_video for video prompts. sample_credits is illustrative. Use quote with the selected model, ratio, quality, transparency and actual references to get the total. Requote after any changes. For edits choose one source, preferring asset IDs with matching reference_versions for full resolution. Never resubmit an existing task, use status instead. Never ask for a key in chat.",
    parameters,
    output: {
      schema: { type: "object", additionalProperties: true },
      render,
    },
    execute: (args, exec) => execute(ctx, structuredClone(args), exec, confirm, prefs.policy),
  });
}
