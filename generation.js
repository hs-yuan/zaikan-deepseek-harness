import { assetId, assetUrl, credential, publicAsset, taskId, UnknownSubmission, validVersion, zaikan } from "./zaikan.js";

// Shared by the agent and visual board. Estimates contain only public settings
// and counts. Submission is built from those same normalized settings.
export function imageSpec(model, args, count) {
  const defaults = count ? ["auto", "match_input_image", "source", "1:1"] : ["auto", "1:1"];
  const ratio = args.ratio ?? defaults.find(value => model.ratios.includes(value))
    ?? model.ratios.find(value => /^\d+:\d+$/.test(value));
  const quality = args.quality ?? (model.quality.includes("1k") ? "1k" : model.quality[0]);
  const transparent = args.transparent_background ?? false;
  if (!model.ratios.includes(ratio) || ratio === "custom" || !model.quality.includes(quality) ||
      typeof transparent !== "boolean" || (transparent && model.transparent === false)) {
    throw Error("模型不支持所选画幅、清晰度或透明背景，请用 models 核对。");
  }
  if (count > Math.min(model.max_references, 10) || (model.requires_reference && !count)) {
    throw Error("请核对模型的参考图数量要求。");
  }
  const format = transparent ? "png" : args.format ?? model.formats?.[0];
  if (format && model.formats?.length && !model.formats.includes(format)) throw Error("模型不支持此输出格式。");
  return { model_id:model.model_id, aspect_ratio:ratio, quality, transparent,
    reference_images:count, reference_source:"platform", ...(format && {format}) };
}

export function imageParams(spec, prompt, references) {
  return {
    prompt, quality:spec.quality, aspectRatio:spec.aspect_ratio,
    ...(spec.format && {outputFormat:spec.format}),
    ...(spec.transparent && {background:"transparent"}),
    ...(references.length && {referenceImages:references}),
  };
}

export function references(items = [], kind) {
  if (!Array.isArray(items) || items.length > 60) throw Error("请核对素材数量。");
  return items.map(item => {
    if (!item || typeof item !== "object" || typeof item.asset_id !== "string" || !assetId.test(item.asset_id) || !validVersion(item.version) ||
        !["image","video","first","last"].includes(item.role) || (kind === "image" && item.role !== "image")) {
      throw Error("请选择有明确用途、作品编号和版本的参考素材。");
    }
    const {asset_id,version,role,duration} = item;
    if (role === "video" && (!Number.isFinite(duration) || duration <= 0 || duration > 60)) {
      throw Error("参考视频需要实际时长。请在画布加载视频后再报价。");
    }
    return {asset_id,version,role,...(role === "video" && {duration})};
  });
}

function videoSpec(model, args, refs, extraImages = 0) {
  const roleCount = name => refs.filter(r => r.role === name).length;
  const images = roleCount("image") + extraImages;
  const videos = roleCount("video");
  const first = roleCount("first"), last = roleCount("last");
  const seconds = refs.reduce((s,r) => s + (r.role === "video" ? Math.ceil(r.duration) : 0), 0);
  const resolution = args.resolution ?? model.default_resolution;
  const duration = args.duration ?? model.default_duration;
  const ratio = args.ratio ?? (model.ratios.includes("16:9") ? "16:9" : model.ratios[0]);
  if (!model.resolutions.includes(resolution) || !model.ratios.includes(ratio) ||
      (model.option === "auto720" && ratio === "auto" && resolution !== "720p") ||
      (model.option === "adaptiveVideo" && ratio === "adaptive" && !videos)) {
    throw Error("所选模型与画幅、分辨率或素材不兼容，请核对模型选项。");
  }
  const limit = model.model_id === "video/v42" && resolution === "1080p" ? Math.min(10,model.duration_max) : model.duration_max;
  if (!Number.isInteger(duration) || duration < model.duration_min || duration > limit ||
      (duration-model.duration_min)%model.duration_step !== 0) {
    throw Error("本规格支持 " + model.duration_min + "–" + limit + " 秒，间隔 " + model.duration_step + " 秒。");
  }
  if ((first || last) && (!model.supports_frames || first !== 1 || last > 1 || images || videos)) {
    throw Error("首尾帧模式需要一张首帧，可加一张尾帧，不能与普通参考素材混用。");
  }
  if (images > model.max_references || videos > model.max_videos || images + videos > model.max_total ||
      (model.requires_reference && !images && !videos)) {
    throw Error("请核对参考素材数量。最多 " + model.max_references + " 图、" + model.max_videos + " 视频，共 " + model.max_total + " 份。");
  }
  if (seconds > model.max_video_seconds) throw Error("参考视频逐段向上取整后合计最多 " + model.max_video_seconds + " 秒。");
  for (const match of args.prompt.matchAll(/@(Image|Video|Audio)(\d+)\b/gi)) {
    const counts = {image:images+first+last,video:videos,audio:0};
    if (+match[2] < 1 || +match[2] > counts[match[1].toLowerCase()]) throw Error("请核对提示词中的素材编号 " + match[0] + "。");
  }
  return {
    model_id:model.model_id, resolution, duration_sec:duration, aspect_ratio:ratio, prompt_length:args.prompt.length,
    reference_images:images, reference_videos:videos, reference_seconds:seconds, reference_audios:0, frames:!!first,
  };
}

export function generationParams(plan, uploads = []) {
  const {kind, spec, prompt, refs} = plan;
  const urls = role => refs.filter(r=>r.role===role).map(r=>assetUrl(r.asset_id, r.version));
  const images = [...urls("image"), ...uploads];
  if (kind === "image") return imageParams(spec, prompt, images);
  const videos = urls("video"), first = urls("first")[0], last = urls("last")[0];
  return {
    prompt, aspectRatio:spec.aspect_ratio, resolution:spec.resolution, duration:spec.duration_sec,
    ...(images.length && {referenceImages:images}),
    ...(videos.length && {referenceVideos:videos.map(url=>({url}))}),
    ...(first && {firstFrame:first}), ...(last && {lastFrame:last}),
  };
}

export async function generationPlan(api, args, selected, {quoteOnly = false, extraImages = 0} = {}) {
  const kind = args.kind;
  if (!["image","video"].includes(kind)) throw Error("请选择生图或视频。");
  const modelId = selected?.model_id ?? args.model_id ?? (kind === "image" ? "image/i17" : null);
  if (!modelId) throw Error("请先用 models 查看视频模型，再选择型号和时长询价。");
  const model = (await api.models(kind)).find(item => item.model_id === modelId);
  if (!model) throw Error("选定的模型暂不可用，请重新选择。");
  const prompt = typeof args.prompt === "string" ? args.prompt.trim() : "";
  if ((!quoteOnly && !prompt) || prompt.length > (model.prompt_limit ?? 2000)) throw Error("请提供 1–" + (model.prompt_limit ?? 2000) + " 字的提示词。");
  const refs = references(args.references, kind);
  const spec = kind === "video" ? videoSpec(model,{...args,prompt},refs,extraImages) : imageSpec(model,args,refs.length);
  const price = kind === "video" ? await api.quoteVideo(spec) : {credits:await api.quote(spec)};
  return {kind, model, prompt, refs, spec, price};
}

export function quoteResult({kind,model,spec,price}) {
  return {status:"quoted", kind, model_name:model.name, model_name_en:model.name_en, ...spec, ...price};
}

export function reasonFor({kind,model,spec,refs,price,prompt}, test, extraImages = 0) {
  const terms = [spec.resolution ?? spec.quality, spec.aspect_ratio, spec.duration_sec && spec.duration_sec + "s", spec.format].filter(Boolean).join(" · ");
  const credits = test ? 0 : price.credits;
  const label = {first:"首帧",last:"尾帧",image:"图",video:"视频"};
  const materials = en => refs.map(r=>(en?r.role:label[r.role])+" "+r.asset_id+" v"+r.version+(r.duration?" · "+r.duration+"s":"")).join(", ");
  return {
    zh:[(kind === "video" ? "生成视频" : "生图") + " · " + model.name,terms,(test?"测试 · ":"")+credits+" 点",
      extraImages && "将上传本条消息中的 "+extraImages+" 张图片",materials(false)].filter(Boolean).join(" · ")+"\n"+prompt,
    en:[kind === "video"?"Video":"Image",model.name_en,terms,(test?"Test · ":"")+credits+" credits",
      extraImages && "Upload "+extraImages+" images from the current message",materials(true)].filter(Boolean).join(" · ")+"\n"+prompt,
  };
}

export function taskSummary(task, test, model, withFile = false) {
  const kind = task.modelId.startsWith("video/") ? "video" : "image";
  const progress = task.response?.progress;
  const result = {
    task_id:task.id, status:task.status, model_id:task.modelId, kind, test,
    credits:test ? 0 : task.creditsHeld ?? 0, progress:task.status === "succeeded" ? 100 :
      Number.isFinite(progress) ? Math.max(0,Math.min(100,progress)) : null,
    ...(model?.model_id === task.modelId && {model_name:model.name,model_name_en:model.name_en,wait_seconds:model.wait_seconds}),
  };
  if (["queued","processing"].includes(task.status)) {
    return {...result,message:"任务在后台进行中。用 action=status 和原 task_id 跟进，勿重复生成。"};
  }
  if (task.status !== "succeeded") {
    const message = task.status === "refunded" ? "任务未成功，点数已自动退回，可在再看任务中心核对。"
      : task.status === "blocked" ? "未通过内容审核，请调整指令或素材。"
      : "任务未成功，请在再看任务中心核对扣退点。";
    return {...result,message,error:task.errorCode ?? task.status};
  }
  const output = task.response?.outputs?.[0];
  try {
    const file = publicAsset({...output,kind},withFile);
    return {...file,...result,message:test ? "测试完成，未扣点。" : kind === "video" ? "视频已生成。可在画布播放或下载。" : "图片已生成。"};
  } catch {
    return {...result,message:"已生成，暂时未取得对应版本的文件。请用原任务编号刷新，勿重新提交。"};
  }
}

export const unresolved = (draft,kind) => ({
  status:"unknown",kind,draft,message:"暂时不能确认是否受理，请用 action=lookup 和原 draft 查询，勿重复提交。",
});

const referenceSchema = {type:"array",maxItems:60,items:{type:"object",additionalProperties:false,
  required:["asset_id","version","role"],properties:{
    asset_id:{type:"string"},version:{type:"integer",minimum:1},role:{type:"string",enum:["image","video","first","last"]},
    duration:{type:"number",description:"Required actual seconds for each video reference. Never guess."},
  }}};

export function registerVideo(ctx, {policy,confirm,readReference,render,finish}) {
  const properties = {
    action:{type:"string",enum:["models","quote","generate","status","lookup","assets","diagnose"]},
    model_id:{type:"string",description:"Choose a public video/vNN from models. The user's pinned video model takes priority."},
    prompt:{type:"string",maxLength:45000}, ratio:{type:"string"}, resolution:{type:"string"},
    duration:{type:"integer",minimum:1,maximum:60,description:"Output seconds. Follow the selected model's range and step."},
    references:referenceSchema,
    num_last_images_to_include:{type:"integer",minimum:1,maximum:5,description:"Use images from the latest user message only, oldest first. For earlier images pass versioned references."},
    task_id:{type:"string"},draft:{type:"string",description:"Only for looking up a submission if no task ID was received."},
  };
  async function execute(args,exec,accepted) {
    const {agent,signal,callId} = exec;
    const session = agent?.session;
    if (!session || session.header?.origin === "subagent") throw Error("请在主会话中使用视频。");
    const action = args.action ?? (args.task_id ? "status" : "generate");
    if (!properties.action.enum.includes(action) || Object.keys(args).some(k=>!Object.hasOwn(properties,k))) throw Error("不支持的视频参数。");
    const selected = policy(session).video;
    if (action === "models") return {status:"models",kind:"video",selected:selected?.model_id,models:await zaikan(null,signal).models("video")};
    const key = action === "quote" ? null : await credential(ctx);
    const api = zaikan(key, signal);
    const test = key?.startsWith("im_test_");
    if (action === "assets") return {status:"assets",items:await api.recent(20)};
    if (action === "lookup") {
      const id = await api.lookup(args.draft);
      return id ? finish(ctx,api,id,test,signal) : unresolved(args.draft,"video");
    }
    if (action === "status" || action === "diagnose") {
      if (typeof args.task_id !== "string" || !taskId.test(args.task_id)) throw Error("请提供原任务编号。");
      if (action === "diagnose") return {...await api.mcp("diagnose_task",{task_id:args.task_id}),status:"diagnosis"};
      return finish(ctx,api,args.task_id,test,signal);
    }
    if (args.task_id !== undefined || args.draft !== undefined) throw Error("已有任务请先查询。");
    const recent = args.num_last_images_to_include ?? 0;
    if (!Number.isInteger(recent) || recent < 0 || recent > 5 || (recent && args.references?.length)) {
      throw Error("请仅选择一种来源。可选本条消息中的 1–5 张附图，或已有的站内素材。");
    }
    const plan = await generationPlan(api,{...args,kind:"video"},selected,{extraImages:recent,quoteOnly:action==="quote"});
    const check = () => { if (policy(session).video !== selected) throw Error("会话视频模型已变化，请重新询价。"); };
    check();
    if (action === "quote") return quoteResult(plan);
    const displayReason = reasonFor(plan,test,recent);
    const stop = await confirm({agent,signal,callId,toolName:"zaikan_video",displayReason,reason:displayReason.zh},
      {key,kind:"video",spec:plan.spec,refs:plan.refs,credits:test?0:plan.price.credits,quoted:plan.price.credits,recent},
      (next,snapshot)=>execute(args,next,snapshot),accepted);
    if (stop) return {...stop,kind:"video",model_id:plan.model.model_id};
    check();
    const extra = [];
    const attachments = {recent};
    for (let i=0;i<recent;i++) {
      const file = await readReference(ctx,exec,attachments,i);
      extra.push(await api.upload(file.data,file.mime,i+1) + "?version=1");
    }
    if (await credential(ctx) !== key) throw Error("账户已切换，未提交。请重新确认。");
    check();
    try {
      const id = await api.create(plan.model.model_id,generationParams(plan,extra),plan.price.credits);
      return finish(ctx,api,id,test,signal,plan.model);
    } catch (error) {
      if (error instanceof UnknownSubmission) return unresolved(error.draft,"video");
      throw error;
    }
  }

  ctx.tools.register({
    name:"zaikan_video",
    description:"再看视频生成。Use models, then quote for actual duration, resolution, aspect ratio and reference inputs. Generate only on request. Each video requires its own approval. Images or video references need user-selected asset_id and version, or use images attached to the current user message. First frame and optional last frame are separate from references. This tool generates media only. It cannot watch, caption or understand videos. Do not invent details or claim to have watched a result. For existing tasks use status, lookup for an unknown submission, or diagnose. Never resubmit to check progress.",
    parameters:{type:"object",additionalProperties:false,properties},
    output:{schema:{type:"object",additionalProperties:true},render},
    execute:(args,exec)=>execute(structuredClone(args),exec),
  });
}
