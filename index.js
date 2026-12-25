import { randomUUID } from "node:crypto";
import { assetId, assetUrl, maxInput, taskId, zaikan } from "./zaikan.js";
import { registerCanvas } from "./canvas.js";
import { registerConfirmations } from "./confirmation.js";
import { preferences } from "./preferences.js";
export { Config } from "./config.js";

export const name = "zaikan-image";
export const inject = ["tools", "credentials", "attachments", "workingDirectory", "fs", "approval", "commands"];

const toolName = "zaikan_image";
const parameters = {
  type: "object", additionalProperties: false,
  properties: {
    action: { type: "string", enum: ["generate", "quote", "models", "status", "balance", "assets", "optimize", "diagnose"],
      description: "generate (default) quotes and follows the user's submission policy. quote, models, balance and assets are read-only. status resumes by task_id. optimize returns a draft only, using current user message thumbnails automatically (0 for text only). diagnose checks an existing task before a remake." },
    prompt: { type: "string", description: "Required for generate. Up to 2000 characters. For edits describe changes and what to preserve. Keep any literal text exact." },
    model_id: { type: "string", description: "Public Zaikan image model. The chat’s pinned drawing model takes priority. Otherwise defaults to image/i17 (GPT Image 2.6). Use models for other choices." },
    ratio: { type: "string", description: "Supported aspect ratio such as 1:1, 16:9, 9:16 or auto." },
    quality: { type: "string", enum: ["1k", "2k", "4k"], description: "Default 1k. Check model support for 2k and 4k." },
    transparent_background: { type: "boolean", description: "Request PNG with native transparency." },
    referenced_image_paths: { type: "array", items: { type: "string" }, description: "User-selected PNG, JPEG or WebP paths inside this workspace, in order." },
    num_last_images_to_include: { type: "integer", description: "Use the most recent 1–5 images from this chat, oldest first. Omit for new images. For optimize only, omit to read current attachments or pass 0 for text only." },
    reference_asset_ids: { type: "array", items: { type: "string" }, description: "Reuse Zaikan ast_ IDs, e.g. to edit a prior result without uploading again." },
    task_id: { type: "string", description: "Existing tsk_ ID for status or diagnose." },
    limit: { type: "integer", minimum: 1, maximum: 20, description: "Max recent assets to list when action=assets (default 8)." },
  },
};

function references(args) {
  const paths = args.referenced_image_paths ?? [];
  const ids = args.reference_asset_ids ?? [];
  const recent = args.num_last_images_to_include ?? 0;
  if (!Array.isArray(paths) || !paths.every(p => typeof p === "string" && p.trim() && !p.includes("\0")) ||
      !Array.isArray(ids) || !ids.every(id => typeof id === "string" && assetId.test(id)) ||
      !Number.isInteger(recent) || recent < 0 || recent > 5 ||
      [paths.length, ids.length, recent].filter(Boolean).length > 1) {
    throw new Error("参考图请选一种来源。使用工作区路径、最近 1–5 张对话图片，或再看资产编号。");
  }
  return { paths, ids, recent, count: paths.length + ids.length + recent };
}

// Prompt previews do not open local paths, follow URLs, or scan previous
// attachments. Only the user's current message can supply inline thumbnails.
function currentPromptImages(agent, refs, requested) {
  if (!agent || agent.session.header?.origin === "subagent" || refs.ids.length || refs.paths.length || requested === 0) return [];
  const last = agent.session.deriveMessages?.().findLast(m => m.role === "user");
  if (!last || last.source?.kind !== "user" || !Array.isArray(last.content)) return [];
  const images = last.content.filter(b => b.type === "image" && b.attachment?.attachmentId).map(b => b.attachment);
  if (refs.recent > images.length) return [];
  return refs.recent ? images.slice(-refs.recent) : images;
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
      throw Error("缩略图无法读取，请在画布打开图片后再优化。");
    visuals.push({role:"image",index:visuals.length + 1,
      data:"data:" + thumb.mediaType + ";base64," + Buffer.from(thumb.data).toString("base64")});
  }
  return visuals;
}

async function readReference(ctx, exec, refs, index) {
  const { agent, signal } = exec;
  let data;
  if (refs.recent) {
    const images = agent.session.deriveMessages().flatMap(m => m.content.filter(b => b.type === "image"));
    if (images.length < refs.recent) throw new Error("当前对话图片不足，请重新附图。");
    const ref = images.at(index - refs.recent).attachment;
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

async function finish(ctx, api, id, test, signal, model) {
  const base = { task_id: id, test };
  let task;
  try {
    task = await api.status(id);
  } catch (error) {
    signal.throwIfAborted();
    return { ...base, status: "unknown", message: "进度暂不可用，请用原任务编号查询，勿重复提交。" };
  }
  const result = { ...base, model_id: task.modelId, status: task.status, credits: task.creditsHeld ?? 0 };
  if (model && task.modelId === model.model_id) {
    result.model_name = model.name;
    result.model_name_en = model.name_en;
  }
  if (["queued", "processing"].includes(task.status)) {
    return { ...result, message: "任务进行中，用 action=status 和 task_id 继续查询，勿重新生成。" };
  }
  if (task.status !== "succeeded") {
    const msg = task.status === "refunded"
      ? "任务未成功，消耗的点数已自动退回，可在再看任务中心核对。"
      : task.status === "blocked"
        ? "未通过内容安全审核，本次点数已自动退回，请调整指令或素材后重试。"
        : "任务未成功，请在再看任务中心核对扣退点。";
    return { ...result, message: msg, error: task.errorCode ?? task.status };
  }
  const output = task.response?.outputs?.[0];
  if (assetId.test(output?.assetId)) {
    result.asset_id = output.assetId;
    result.version = output.version ?? 1;
    result.canvas_url = "https://zaikan.design/studio?edit=" + output.assetId + "&version=" + result.version;
  }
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
    signal.throwIfAborted();
    result.message = "任务已成功，本地下载或预览失败。用原任务编号重查，或在再看资产库下载，勿重复提交。";
  }
  return result;
}

async function execute(ctx, args, exec, confirm, policy, accepted) {
  const { agent, signal, callId } = exec;
  const action = args.action ?? (args.task_id ? "status" : "generate");
  if (!["generate", "quote", "models", "status", "balance", "assets", "optimize", "diagnose"].includes(action) ||
      Object.keys(args).some(k => !Object.hasOwn(parameters.properties, k))) throw new Error("不支持的绘图参数。");
  if (action === "models") return { models: await zaikan(null, signal).models() };
  if (["generate", "optimize"].includes(action) && (typeof args.prompt !== "string" || !args.prompt.trim() || args.prompt.length > 2000)) {
    throw new Error("请提供 1–2000 字的绘图或修改指令。");
  }
  const key = action === "quote" ? null : (await ctx.credentials.resolve("ZAIKAN_API_KEY"))?.value?.trim();
  if (action !== "quote" && !/^im_(live|test)_[\w-]+$/.test(key ?? "")) {
    throw new Error("请在「插件 → 再看绘图」中填写再看 API Key。不要在聊天中发送密钥。");
  }
  const test = key?.startsWith("im_test_");
  const api = zaikan(key, signal);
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
    const data = await api.mcp("list_recent_assets", { limit });
    const items = (data?.items ?? data?.assets ?? []).map(a => ({
      asset_id: a.id,
      kind: a.kind,
      model_id: a.modelId ?? null,
      version: a.version ?? a.latestVersion ?? 1,
      canvas_url: a.id ? "https://zaikan.design/studio?edit=" + a.id : null,
      created_at: a.createdAt ?? null,
    }));
    return { status: "assets", items, total: items.length };
  }
  if (action === "diagnose") {
    if (!taskId.test(args.task_id ?? "")) throw new Error("请提供原任务编号。");
    const result = await api.mcp("diagnose_task",{task_id:args.task_id});
    return { ...result, status:"diagnosis", message:[result.message,result.studioUrl].filter(Boolean).join(" ") };
  }
  if (action === "status") {
    if (typeof args.task_id !== "string" || !taskId.test(args.task_id)) throw new Error("请提供原任务编号。");
    return finish(ctx, api, args.task_id, test, signal);
  }
  if (args.task_id !== undefined) throw new Error("已有任务请用 status 查询。");
  const refs = references(args);
  const previews = action === "optimize" ? currentPromptImages(agent,refs,args.num_last_images_to_include) : [];
  if (previews.length) refs.count = previews.length;
  const selected = agent && policy(agent.session).model;
  const models = await api.models();
  const model = models.find(m => m.model_id === (selected?.model_id ?? args.model_id ?? "image/i17"));
  if (!model && selected) throw new Error("本会话选定的模型暂不可用，点「绘图」换一个模型。未自动切换或扣点。");
  if (!model) throw new Error("该绘图模型暂不可用，请用 models 查询可用模型。");
  const ratio = args.ratio ?? (model.ratios.includes("auto") ? "auto" : "1:1");
  const quality = args.quality ?? "1k";
  const transparent = args.transparent_background ?? false;
  if (!model.ratios.includes(ratio) || ratio === "custom" || !model.quality.includes(quality) ||
      typeof transparent !== "boolean" || (transparent && model.transparent === false)) {
    throw new Error("模型不支持所选画幅、清晰度或透明背景，请用 models 核对。");
  }
  if (refs.count > Math.min(model.max_references, 10) || (model.requires_reference && !refs.count)) {
    throw new Error("请核对模型的参考图数量要求。");
  }
  const spec = {
    model_id: model.model_id, aspect_ratio: ratio, quality, transparent,
    reference_images: refs.count, reference_source: "platform", ...(transparent && { format: "png" }),
  };
  if (action==="optimize") {
    if(!agent) throw Error("请在主会话中使用提示词优化。");
    const model_id=model.model_id;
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
  const credits = await api.quote(spec);
  if (agent && selected !== policy(agent.session).model) throw Error("绘图模型已切换，请重新询价。");
  if (action === "quote") return { status: "quoted", ...spec, credits };
  if (!agent) throw new Error("请从 DeepSeek Harness 会话中调用绘图。");

  if (!test || refs.count || accepted) {
    const settings = [model.name, quality.toUpperCase(), ratio].join(" · ");
    const files = refs.paths.join(", ");
    const assets = refs.ids.join(", ");
    const zh = "再看绘图 · " + settings + (transparent ? " · 透明背景" : "") + " · " +
      (test ? "测试模式，0 点" : credits + " 点") +
      (refs.recent ? "。将上传最近 " + refs.recent + " 张对话图片" : "") +
      (files ? "。将上传 " + files : "") + (assets ? "。使用站内作品 " + assets : "");
    const en = "Zaikan · " + settings + (transparent ? " · Transparent" : "") + " · " +
      (test ? "Test, 0 credits" : credits + " credits") +
      (refs.recent ? ". Upload the last " + refs.recent + " chat image(s)" : "") +
      (files ? ". Upload " + files : "") + (assets ? ". Reuse " + assets : "");
    const prompt = args.prompt.trim();
    const describe = text => ({ zh: zh + "\n发送指令「" + text + "」", en: en + '\nSend prompt “' + text + '”' });
    const displayReason = describe(prompt);
    const stopped = await confirm({ agent, toolName, callId, reason: zh, displayReason, signal },
      { key, spec, credits: test ? 0 : credits, recent: refs.recent },
      (next, snapshot, replacement) => execute(ctx, replacement ? { ...args, prompt: replacement } : args, next, confirm, policy, snapshot),
      accepted, { prompt, describe, summary: { zh, en } });
    if (stopped) return stopped;
  }
  if (selected !== policy(agent.session).model) throw Error("绘图模型已切换，原确认已失效。请重新询价。");
  const urls = refs.ids.map(assetUrl);
  for (let i = 0; i < refs.paths.length + refs.recent; i++) {
    const { data, mime } = await readReference(ctx, exec, refs, i);
    urls.push(await api.upload(data, mime, i + 1));
  }
  const id = await api.create(spec, args.prompt.trim(), urls, credits);
  return finish(ctx, api, id, test, signal, model);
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
  if (result.status !== "succeeded") return { kind: "error", text: [result.message, result.task_id].filter(Boolean).join(" ") };
  const { status, asset_id, version, model_id, model_name, model_name_en, credits, image, task_id, test, canvas_url, message } = result;
  return { kind: "success", text: JSON.stringify({ status, asset_id, version, model_id, model_name, model_name_en, credits, image, task_id, test, canvas_url, message }) };
}

export function apply(ctx, config) {
  const prefs = preferences(ctx, config);
  const confirm = registerConfirmations(ctx, present, prefs);
  registerCanvas(ctx, { finish, readReference, render, present, confirm, policy: prefs.policy });
  ctx.tools.register({
    name: toolName,
    description: "用再看画图、生成透明 PNG、根据参考图继续编辑，或查询余额/最近作品/可用模型。只优化时 action=optimize 返回文字草稿，失败后先用 diagnose 查任务及补发结果。Generate or edit one image in chat, quote prices, list models, check wallet balance, or list recent assets. For edits choose one source, preferring the previous asset ID for full resolution. Never resubmit an existing task, use status instead. Never ask for a key in chat.",
    parameters,
    output: {
      schema: { type: "object", additionalProperties: true },
      render,
    },
    execute: (args, exec) => execute(ctx, structuredClone(args), exec, confirm, prefs.policy),
  });
}
