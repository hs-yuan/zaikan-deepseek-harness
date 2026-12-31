import { randomUUID } from "node:crypto";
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
  if (count > Math.min(model.max_references, model.billing==="tokens"?14:10) || (model.requires_reference && !count)) {
    throw Error("请核对模型的参考图数量要求。");
  }
  const format = transparent ? "png" : args.format ?? model.formats?.[0];
  if (format && model.formats?.length && !model.formats.includes(format)) throw Error("模型不支持此输出格式。");
  if(args.gpt_quality && !model.gpt_qualities?.includes(args.gpt_quality))throw Error("请选择可用画质。");
  if(format==="svg" && (count || args.gpt_quality && args.gpt_quality!=="auto"))throw Error("SVG 仅支持文字和自动画质。");
  return { model_id:model.model_id, aspect_ratio:ratio, quality, transparent,
    ...(args.gpt_quality && {gpt_quality:args.gpt_quality}),
    reference_images:count, reference_source:"platform", ...(format && {format}) };
}

export function imageParams(spec, prompt, references) {
  return {
    prompt, quality:spec.quality, aspectRatio:spec.aspect_ratio,
    ...(spec.format && {outputFormat:spec.format}),
    ...(spec.gpt_quality && {gptQuality:spec.gpt_quality}),
    ...(spec.transparent && {background:"transparent"}),
    ...(references.length && {referenceImages:references}),
  };
}

export function references(items = [], kind, countsOnly = false) {
  if (!Array.isArray(items) || items.length > 60) throw Error("请核对素材数量。");
  return items.map(item => {
    if (!item || typeof item !== "object" || typeof item.asset_id !== "string" || !assetId.test(item.asset_id) || !validVersion(item.version) ||
        !["image","video","first","last","audio"].includes(item.role) || (kind === "image" && item.role !== "image")) {
      throw Error("请选择有明确用途、作品编号和版本的参考素材。");
    }
    const {asset_id,version,role,duration} = item;
    // Drafts can use counts without asking the agent to guess clip lengths.
    const needsDuration=!countsOnly || duration!==undefined;
    if (role === "video" && needsDuration && (!Number.isFinite(duration) || duration <= 0 || duration > 60)) {
      throw Error("参考视频需要实际时长。请在画布加载视频后再报价。");
    }
    if(role==="audio" && (version!==1 || needsDuration && (!Number.isFinite(duration) || duration<=0)))throw Error("请重新上传参考音频。");
    return {asset_id,version,role,...(needsDuration && (role==="video"||role==="audio") && {duration})};
  });
}

function videoSpec(model, args, refs, extraImages = 0, preview = false) {
  const roleCount = name => refs.filter(r => r.role === name).length;
  const attachedFrames=preview && args.frames;
  const images = roleCount("image") + (attachedFrames ? 0 : extraImages);
  const videos = roleCount("video"), audios = roleCount("audio");
  const first = roleCount("first") + (attachedFrames ? 1 : 0);
  const last = roleCount("last") + (attachedFrames && extraImages===2 ? 1 : 0);
  const seconds = refs.reduce((s,r) => s + (r.role === "video" && r.duration ? Math.ceil(r.duration) : 0), 0);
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
  if ((first || last) && (!model.supports_frames || first !== 1 || last > 1 || images || videos || audios)) {
    throw Error("首尾帧模式需要一张首帧，可加一张尾帧，不能与普通参考素材混用。");
  }
  if (images > model.max_references || videos > model.max_videos || audios > (model.max_audios ?? 0) ||
      images + videos + audios > model.max_total || (!preview && model.requires_reference && !images && !videos && !audios) ||
      new Set(refs.filter(r=>r.role==="audio").map(r=>r.asset_id)).size!==audios) {
    throw Error("请核对参考素材数量。最多 " + model.max_references + " 图、" + model.max_videos + " 视频、" + (model.max_audios??0) + " 音频，共 " + model.max_total + " 份。");
  }
  if (model.option==="audioImage" && audios && !images) throw Error("此版本使用音频时还需要参考图。");
  if (model.option==="combined" && (refs.some(r=>r.duration!=null&&r.duration<2)||refs.reduce((n,r)=>n+(r.duration??0),0)>30))
    throw Error("音频与视频每段至少 2 秒，总计最多 30 秒。");
  if (seconds > model.max_video_seconds) throw Error("参考视频逐段向上取整后合计最多 " + model.max_video_seconds + " 秒。");
  for (const match of args.prompt.matchAll(/@(Image|Video|Audio)(\d+)\b/gi)) {
    const counts = {image:images+first+last,video:videos,audio:audios};
    if (+match[2] < 1 || +match[2] > counts[match[1].toLowerCase()]) throw Error("请核对提示词中的素材编号 " + match[0] + "。");
  }
  return {
    model_id:model.model_id, resolution, duration_sec:duration, aspect_ratio:ratio, prompt_length:args.prompt.length,
    reference_images:images, reference_videos:videos, reference_seconds:seconds, reference_audios:audios, frames:!!first,
  };
}

export function generationParams(plan, uploads = []) {
  const {kind, spec, prompt, refs} = plan;
  const urls = role => refs.filter(r=>r.role===role).map(r=>assetUrl(r.asset_id, r.version));
  const images = [...urls("image"), ...uploads];
  if (kind === "image") return imageParams(spec, prompt, images);
  const videos = urls("video"), audios=urls("audio"), first = urls("first")[0], last = urls("last")[0];
  return {
    prompt, aspectRatio:spec.aspect_ratio, resolution:spec.resolution, duration:spec.duration_sec,
    ...(images.length && {referenceImages:images}),
    ...(audios.length && {referenceAudios:audios}),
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
  const price = kind === "video" ? await api.quoteVideo(spec) : model.billing==="tokens"?await api.tokenQuote(spec,model):{credits:await api.quote(spec)};
  return {kind, model, prompt, refs, spec, price};
}

export function quoteResult({kind,model,spec,price}) {
  return {status:"quoted", kind, model_name:model.name, model_name_en:model.name_en, ...spec, ...price};
}

export function reasonFor({kind,model,spec,refs,price,prompt}, test, extraImages = 0) {
  const terms = [spec.resolution ?? spec.quality, spec.aspect_ratio, spec.duration_sec && spec.duration_sec + "s", spec.format].filter(Boolean).join(" · ");
  const credits = test ? 0 : price.credits;
  const label = {first:"首帧",last:"尾帧",image:"图",video:"视频",audio:"音频"};
  const materials = en => refs.map(r=>(en?r.role:label[r.role])+" "+r.asset_id+" v"+r.version+(r.duration?" · "+r.duration+"s":"")).join(", ");
  return {
    zh:[(kind === "video" ? "生成视频" : "生图") + " · " + model.name,terms,(test?"测试 · ":"")+credits+" 点",
      extraImages && "将上传本条消息中的 "+extraImages+" 张图片",materials(false)].filter(Boolean).join(" · ")+"\n"+prompt,
    en:[kind === "video"?"Video":"Image",model.name_en,terms,(test?"Test · ":"")+credits+" credits",
      extraImages && "Upload "+extraImages+" images from the current message",materials(true)].filter(Boolean).join(" · ")+"\n"+prompt,
  };
}

function outputDetails(issue,notice=false){
  if(notice?issue?.code!=="aspect_drift":!["video_specs","video_unreadable","image_specs"].includes(issue?.code))return;
  const {code,messageZh,messageEn}=issue;
  if([messageZh,messageEn].some(text=>typeof text!=="string"||!text.trim()||text.length>650||
      /(?:https?|blob|file):|data:[\w+.-]+\/|im_(?:live|test)_/i.test(text)))return;
  const numbers=(spec,fields)=>Object.fromEntries(fields
    .filter(key=>Number.isFinite(spec?.[key])&&spec[key]>=0).map(key=>[key,spec[key]]));
  const requested=numbers(issue.requested,["seconds","width","height"]);
  const {aspectRatio,resolution}=issue.requested??{};
  if(typeof aspectRatio==="string"&&/^(?:\d{1,5}:\d{1,5}|auto)$/.test(aspectRatio))requested.aspectRatio=aspectRatio;
  if(typeof resolution==="string"&&/^\d{1,5}(?:p|k|x\d{1,5})$/i.test(resolution))requested.resolution=resolution;
  const actual=numbers(issue.actual,["seconds","movieSeconds","width","height"]);
  const deviationPercent=issue.deviationPercent;
  return {code,messageZh,messageEn,requested,...(Object.keys(actual).length&&{actual}),
    ...(notice&&Number.isFinite(deviationPercent)&&{deviationPercent})};
}

export function taskSummary(task, test, model, withFile = false) {
  const kind = task.modelId.startsWith("video/") ? "video" : "image";
  const progress = task.response?.progress;
  const result = {
    task_id:task.id, status:task.status, model_id:task.modelId, kind, test,
    ...(task.status==="refunded"&&{refunded:true}),
    ...(task.status==="succeeded"&&task.frameNotice&&{frameNotice:outputDetails(task.frameNotice,true)}),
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
    const outputIssue=outputDetails(task.outputIssue);
    const error=typeof task.errorCode==="string"&&/^[A-Z][A-Z0-9_]{1,60}$/.test(task.errorCode)?task.errorCode:task.status;
    return {...result,message:outputIssue?outputIssue.messageZh+" "+message:message,error,...(outputIssue&&{outputIssue})};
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
    asset_id:{type:"string"},version:{type:"integer",minimum:1},role:{type:"string",enum:["image","video","first","last","audio"]},
    duration:{type:"number",description:"Actual seconds required for video and audio references when quoting or generating. Optional for prompt drafts. Never guess."},
  }}};

export function registerVideo(ctx, {policy,confirm,readReference,currentPromptImages,promptThumbnails,render,finish}) {
  const properties = {
    action:{type:"string",enum:["models","quote","generate","optimize","status","lookup","assets","diagnose"],
      description:"Use optimize for a video prompt draft only. Do not follow it with generation. Use quote to price actual video generation."},
    model_id:{type:"string",description:"Choose a public video/vNN from models. The user's pinned video model takes priority."},
    prompt:{type:"string",maxLength:45000}, ratio:{type:"string"}, resolution:{type:"string"},
    duration:{type:"integer",minimum:1,maximum:60,description:"Output seconds. Follow the selected model's range and step."},
    references:referenceSchema,
    num_last_images_to_include:{type:"integer",minimum:0,maximum:5,description:"Use 1–5 images from the latest user message, oldest first. For optimize, omit to include current attachments or pass 0 for text only. Existing versioned references replace attachments."},
    frames:{type:"boolean",description:"Only for optimize with attached images. Set true if the user wants one starting frame or two images as first and last frames, in order. Use role first/last for versioned references."},
    task_id:{type:"string"},draft:{type:"string",description:"Only for looking up a submission if no task ID was received."},
  };
  // A draft never enters generationPlan, uploads, or task creation. Only the
  // current message's thumbnails and counts (never file IDs) reach the editor.
  async function optimize(args,exec,accepted,api,key,selected,check) {
    const {agent,signal,callId}=exec;
    const model_id=selected?.model_id??args.model_id;
    if (!model_id) throw Error("请先选定视频模型，或用 models 查询可用型号。");
    const prompt=typeof args.prompt==="string"?args.prompt.trim():"";
    if (!prompt || prompt.length>8000 || /(?:https?|blob|file):\/\/|data:[\w+.-]+\/|im_(?:live|test)_/i.test(prompt))
      throw Error("请输入 1–8000 字的视频提示词，不含链接、文件或密钥。");
    const refs=references(args.references,"video",true);
    const attachments=()=>currentPromptImages(agent,args.num_last_images_to_include,refs.length);
    const images=attachments();
    const ids=images.map(ref=>ref.attachmentId);
    if (args.frames && (refs.length || !images.length || images.length>2))
      throw Error("请在本条消息附一张首帧或按顺序附上首尾两张图。站内作品请在 references 指定 first 和 last。");
    const model=(await api.models("video")).find(item=>item.model_id===model_id);
    if (!model) throw Error("选定的视频模型暂不可用，请重新选择。");
    if (images.length && !args.frames && !model.max_references && model.supports_frames)
      throw Error("当前模型只支持首尾帧。请确认附图是否作为首帧或首尾帧，也可选择仅润色文字。");
    const spec=videoSpec(model,{...args,prompt},refs,images.length,true);
    const {duration_sec,aspect_ratio,reference_images,reference_videos,reference_audios}=spec;
    const first_frame=spec.frames,last_frame=args.frames?images.length===2:refs.some(r=>r.role==="last");
    const price=await api.mcp("optimize_prompt",{mode:"quote",model_id});
    if (!price.enabled || !Number.isSafeInteger(price.credits) || price.credits<0 || price.credits>999)
      throw Error("视频提示词优化暂不可用。");
    const limit=Math.min(8000,model.prompt_limit??2000,price.maxChars??8000);
    if (prompt.length>limit) throw Error("当前视频模型单次最多优化 "+limit+" 字。");
    const verify=async()=>{
      const activeKey=await credential(ctx);
      const current=attachments();
      if (activeKey!==key || current.length!==ids.length || current.some((ref,i)=>ref.attachmentId!==ids[i]))
        throw Error("会话附图或账户已变化，请重新优化。");
      signal.throwIfAborted();
      check();
    };
    await verify();
    if (price.credits || accepted) {
      const count=Math.min(images.length,4);
      const label=last_frame?"首尾帧":first_frame?"首帧":"参考图";
      const terms=aspect_ratio+" · "+duration_sec+"s";
      const displayReason={
        zh:"只优化视频提示词 · "+price.credits+" 点 · "+model.name+" · "+terms+"。返回草稿即扣点，不生成视频。"+
          (count?"读取"+count+" 张"+label+"缩略图。":refs.length?"仅使用站内素材数量和用途。":"")+"\n"+prompt,
        en:"Video prompt preview · "+price.credits+" credits · "+model.name_en+" · "+terms+". A successful draft is billed. No video generation."+
          (count?" Read "+count+(first_frame?" keyframe":" reference")+" thumbnails.":refs.length?" Use saved input counts and roles only.":"")+"\n"+prompt,
      };
      const stop=await confirm({agent,signal,callId,toolName:"zaikan_video",displayReason,reason:displayReason.zh},
        {key,kind:"video",spec:{...spec,action:"optimize",prompt,last_frame},refs,credits:price.credits,recent:images.length},
        (next,snapshot)=>execute(args,next,snapshot),accepted);
      if (stop) return {...stop,kind:"video",model_id};
      await verify();
    }
    const thumbnails=await promptThumbnails(ctx,images,signal);
    if (images.length&&!thumbnails?.length) throw Error("无法读取附图缩略图，可改用仅优化文字。");
    const visuals=args.frames?thumbnails.map((thumb,i)=>({...thumb,index:1,role:i?"last":"first"})):thumbnails;
    await verify();
    const result=await api.mcp("optimize_prompt",{mode:"preview",model_id,prompt,aspect_ratio,duration_sec,
      reference_images,reference_videos,reference_audios,first_frame,last_frame,visuals,
      expected_credits:price.credits,idempotency_key:"dsh-"+randomUUID()});
    if (!result?.prompt?.trim() || result.credits!==price.credits) throw Error("未能核对优化结果，请先查看点数记录，不要重复提交。");
    const note=result.imagesRead?"\n已读取本条消息的 "+result.imagesRead+" 张缩略图。":
      refs.length?"\n站内素材仅按数量和用途提供，未读取文件内容。":"";
    return {status:"prompt_preview",kind:"video",model_id,submitted:false,credits:result.credits,
      prompt:result.prompt,imagesRead:result.imagesRead,message:result.prompt+note};
  }

  async function execute(args,exec,accepted) {
    const {agent,signal,callId} = exec;
    const session = agent?.session;
    if (!session || session.header?.origin === "subagent") throw Error("请在主会话中使用视频。");
    const action = args.action ?? (args.task_id ? "status" : "generate");
    if (!properties.action.enum.includes(action) || Object.keys(args).some(k=>!Object.hasOwn(properties,k))) throw Error("不支持的视频参数。");
    if (args.frames!==undefined && (action!=="optimize" || typeof args.frames!=="boolean"))
      throw Error("仅优化附图提示词时可用 frames。生成时请在画布指定首尾帧，或在 references 选择对应作品版本。");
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
    const check = () => { if (policy(session).video !== selected) throw Error("会话视频模型已变化，请重新询价。"); };
    if (action==="optimize") return optimize(args,exec,accepted,api,key,selected,check);
    const plan = await generationPlan(api,{...args,kind:"video"},selected,{extraImages:recent,quoteOnly:action==="quote"});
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
    description:"优化视频提示词用 action=optimize，按当前视频模型、时长和画幅只返回草稿，不接着生成。明确仅优化文字时传 num_last_images_to_include=0。比较运镜方案可先用 zaikan_ideas。生成前确认哪一版作首帧还是普通参考、动作和时长，再核对整条点数。Use optimize for a video prompt draft only. Review up to four current image thumbnails or use counts and roles of versioned assets. Never upload originals for optimization. For generation use models, then quote for duration, resolution, aspect ratio and references. Generate only on request. Each video requires its own approval. First and last frames are separate from ordinary references. Do not claim to have watched a result. For existing tasks use status, lookup for an unknown submission, or diagnose. Never resubmit to check progress.",
    parameters:{type:"object",additionalProperties:false,properties},
    output:{schema:{type:"object",additionalProperties:true},render},
    execute:(args,exec)=>execute(structuredClone(args),exec),
  });
}
