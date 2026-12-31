import { createHash, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

// Only this origin receives the user's key. File grants are used without it.
const origin = "https://api.zaikan.design";
export const assetId = /^ast_[\w-]{1,100}$/;
export const taskId = /^tsk_[\w-]{1,100}$/;
export const validVersion = value => Number.isSafeInteger(value) && value > 0;
export const assetUrl = (id, version) => origin + "/v1/files/" + id + (version ? "?version=" + version : "");
export const accountScope = key => createHash("sha256").update("zaikan-board-v1:" + key).digest("hex");
const seen = new WeakMap();
export function seenVersions(session,key) {
  const scope = accountScope(key);
  if (seen.get(session)?.scope !== scope) seen.set(session,{scope,versions:new Map()});
  return seen.get(session).versions;
}
export function rememberImage(versions,item) {
  if (item?.kind === "video" || !assetId.test(item?.asset_id) || !validVersion(item.version)) return item;
  versions.delete(item.asset_id);
  versions.set(item.asset_id,item.version);
  if (versions.size > 100) versions.delete(versions.keys().next().value);
  return item;
}
export async function credential(ctx) {
  const key = (await ctx.credentials.resolve("ZAIKAN_API_KEY"))?.value?.trim();
  if (!/^im_(live|test)_[\w-]+$/.test(key ?? "")) throw Error("请在插件设置中保存再看 API Key，不要在对话中发送密钥。");
  return key;
}
export const maxInput = 10 * 1024 * 1024;
const maxOutput = 50 * 1024 * 1024;
const hints = {
  UNAUTHORIZED: "请检查插件里的再看 API Key。",
  KEY_INACTIVE: "密钥已停用，请在插件里更换。",
  SCOPE_NOT_ALLOWED: "请检查密钥权限。生图需要「生成」，视频需要「视频」，抠图、去水印和变清晰还需「清理」。",
  ASSET_STORAGE_FULL: "空间已满，请清理再看资产库和回收站。",
  TEMP_STORAGE_FULL: "临时素材空间已满，请稍后重试。",
  NOT_FOUND: "请核对任务或素材版本是否仍可用，以及当前密钥是否正确。",
  INSUFFICIENT_CREDITS: "点数不足，请前往 https://www.zaikan.design/#pricing 充值。",
  QUOTA_EXCEEDED: "已达到额度上限，请检查再看账户与密钥的限额。",
  MODEL_NOT_FOUND: "模型暂不可用，请重新查模型目录。",
  PARAM_INVALID: "请检查模型、参考图、画幅和清晰度。",
  UPSTREAM_TIMEOUT: "请求超时，请先核对任务状态，请稍后重试。",
  PROMPT_INCOMPLETE: "草稿未写完，已保留原文，请缩短提示词再试。",
  CONTENT_REVIEW_FAILED: "审核暂时不可用，请稍后重试。",
  RATE_LIMITED: "操作频繁，请稍等一分钟再试。",
  CONFLICT: "报价或任务参数已变化，请重新核对并确认。",
};

function apiError(response, body) {
  const code = body?.error?.code;
  const label = typeof code === "string" && Object.hasOwn(hints, code) ? code : "HTTP " + response.status;
  const error=new Error("再看 " + label + "。 " + (hints[label] || "请在再看任务中心核对记录。"));
  error.checkCode = label==="KEY_INACTIVE" ? label : response.status===401 ? "UNAUTHORIZED" : response.status===403 && label.startsWith("HTTP") ? "FORBIDDEN" : response.status===429 ? "RATE_LIMITED" : label;
  const details=body?.error?.details;
  if(details?.retryable===false&&typeof details.taskId==="string"&&taskId.test(details.taskId))
    error.receipt=details.taskId;
  return error;
}

function signedUrl(raw, path) {
  const url = new URL(raw, origin);
  if (url.origin !== origin || url.username || url.password || !path.test(url.pathname) || !url.searchParams.get("token")) {
    throw new Error("再看文件地址无效。");
  }
  return url;
}

// A grant is valid only for this exact public asset and revision. Never pass
// the temporary token to an agent or reuse it as a generation input.
export function publicAsset(asset, withFile = false) {
  const id = asset?.id ?? asset?.assetId;
  const version = asset?.version ?? asset?.latestVersion;
  const kind = asset?.kind ?? asset?.mime?.split("/")[0];
  if (typeof id !== "string" || !assetId.test(id) || !validVersion(version) || !["image", "video"].includes(kind)) {
    throw Error("无法核实素材版本，请刷新资产库。");
  }
  const result = {
    asset_id:id, version, kind, mime:asset.mime, width:asset.width, height:asset.height, duration:asset.durationSec,
    model_id:asset.modelId, created_at:asset.createdAt, expires_at:asset.expiresAt,
    ...(kind === "image" && {canvas_url:"https://www.zaikan.design/studio?edit=" + id + "&version=" + version}),
  };
  if (withFile) {
    const url = signedUrl(asset.url, /^\/v1\/files\/ast_[\w-]+$/);
    if (url.hash || url.searchParams.has("preview") ||
        url.pathname !== "/v1/files/" + id || url.searchParams.get("version") !== String(version) ||
        url.searchParams.getAll("version").length !== 1 || url.searchParams.getAll("token").length !== 1) {
      throw Error("文件版本不一致，请刷新。");
    }
    result.url = url.href;
    if (kind === "image" && typeof asset.previewUrl === "string") {
      // A broken optional thumbnail must not prevent opening the original.
      try {
        const preview = signedUrl(asset.previewUrl, /^\/v1\/files\/ast_[\w-]+$/);
        const params = preview.searchParams;
        if (!preview.hash && preview.pathname === url.pathname && [...params].length === 3 &&
            params.get("version") === String(version) && params.get("preview") === "small" &&
            /^[\w.-]{1,2048}$/.test(params.get("token")) && params.get("token") !== url.searchParams.get("token")) {
          result.previewUrl = preview.href;
        }
      } catch { /* Fall back to the original. */ }
    }
  }
  return result;
}

async function request(url, options, signal, timeout = 60_000) {
  signal.throwIfAborted();
  return fetch(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)]),
  });
}

class ResponseLost extends Error {}
export class UnknownSubmission extends Error {
  constructor(idempotencyKey) {
    super("受理状态未知，请查询原请求，勿重复提交。");
    this.draft = idempotencyKey.slice(4);
  }
}

async function readResult(response) {
  const body = await response.json().catch(() => null);
  if (!body?.data && response.ok) throw new ResponseLost("再看返回内容不完整，请核对任务状态。");
  if (!response.ok || !body?.data) throw apiError(response, body);
  return body.data;
}

export function zaikan(key, signal) {
  async function api(path, body, auth = true) {
    const headers = { Accept: "application/json" };
    if (auth) headers.Authorization = "Bearer " + key;
    if (body) headers["Content-Type"] = "application/json";
    const options = { headers, method: body ? "POST" : "GET", body: JSON.stringify(body) };
    // A lost response can mean a task was accepted. Replay only this exact
    // idempotent body, once. A business rejection is never retried.
    const replayable = path === "/v1/tasks/native" || path === "/v1/tasks/create" || path === "/v1/tasks/canvas"
      ? body?.idempotencyKey || body?.idempotency_key : null;
    for (let attempt = 0; ; attempt++) {
      let response;
      try {
        response = await request(origin + path, options, signal);
        return await readResult(response);
      } catch (error) {
        // Some failed jobs have already settled and carry a task receipt.
        // Read it through normal authenticated status, never retry creation.
        if(replayable&&error.receipt){
          return path==="/v1/tasks/canvas"?{task_id:error.receipt}:{task:{id:error.receipt}};
        }
        if (replayable && (signal.aborted || attempt > 0)) throw new UnknownSubmission(replayable);
        signal.throwIfAborted();
        if (response && !(error instanceof ResponseLost)) {
          if (replayable && (response.status >= 500 || response.status === 408)) throw new UnknownSubmission(replayable);
          throw error;
        }
        if (!replayable) throw new Error("无法取得再看响应，请检查网络。");
      }
    }
  }

  return {
    async project({type,id,offset=0,body}) {
      if(type==="relay-list"&&Number.isInteger(offset)&&offset>=0&&offset<=100)return api("/v1/projects?offset="+offset+"&limit=20");
      if(type==="relay-open"&&typeof id==="string"&&/^prj_[a-f0-9]{32}$/.test(id))return api("/v1/projects/"+id);
      if(type==="relay-save"&&body&&typeof body.name==="string"&&Array.isArray(body.items)&&Array.isArray(body.assets))
        return api("/v1/projects",body);
      throw Error("请核对项目编号与接力内容。");
    },
    async mcp(toolName, args = {}) {
      const response = await request(origin + "/mcp/v1", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: toolName, arguments: args },
        }),
      }, signal, toolName === "optimize_prompt" ? 75_000 : 60_000);
      const raw = await response.text();
      let payload = null;
      const contentType = response.headers.get("content-type") ?? "";
      if (!response.ok && !contentType.includes("json") && !contentType.includes("text/event-stream")) throw apiError(response);
      if (contentType.includes("text/event-stream")) {
        const line = raw.split(/\r?\n/).find(l => l.startsWith("data:"));
        payload = line ? JSON.parse(line.slice(5).trim()) : null;
      } else {
        payload = raw ? JSON.parse(raw) : null;
      }
      if (!response.ok || payload?.error) throw apiError(response, payload);
      const text = payload?.result?.content?.find(c => c.type === "text")?.text;
      const parsed = text ? JSON.parse(text) : null;
      if (payload?.result?.isError || parsed?.error) throw apiError(response, parsed);
      return parsed;
    },

    async canvas(input,draft = randomUUID()) {
      if (input.mode !== "apply") return api("/v1/tasks/canvas",input);
      if (typeof draft !== "string" || !/^[\w-]{8,60}$/.test(draft)) throw Error("请从原画布重新询价。");
      const idempotency_key = "dsh-" + draft;
      const result = await api("/v1/tasks/canvas", {...input,idempotency_key});
      if (!taskId.test(result.task_id) || (result.asset_id!=null && result.asset_id!==input.asset_id) ||
          (result.base_version!=null && result.base_version!==input.base_version)) throw new UnknownSubmission(idempotency_key);
      return result;
    },

    async models(kind = "image") {
      const data = await api("/v1/models", undefined, false);
      if (kind === "video") {
        const limit = data.policy?.maxVideoSeconds;
        return data.models.filter(m => m.enabled && m.health?.health !== "down" && m.health?.enabled !== false && m.scope === "video" && /^video\/v\d+$/.test(m.id)).map(m => {
          const p = m.videoProfile ?? {};
          const duration_max = Math.min(m.durationMax, limit < 30 ? limit : 60);
          const duration_min = m.durationMin;
          const default_duration = p.defaultDuration >= duration_min && p.defaultDuration <= duration_max
            ? p.defaultDuration : duration_min;
          return {
            model_id:m.id, recentTasks:m.health?.recentTasks, name:m.nameZh, name_en:m.nameEn, ratios:m.ratios,
            resolutions:m.resolutions, default_resolution:m.defaultResolution,
            duration_min, duration_max, default_duration, duration_step:p.durationStep ?? 1,
            max_references:m.maxReferenceImages, max_videos:m.maxReferenceVideos ?? 0,
            max_video_seconds:m.maxReferenceVideoTotalSeconds ?? 0, max_audios:p.maxAudio ?? 0,
            max_total:p.maxTotal ?? m.maxReferenceImages + (m.maxReferenceVideos ?? 0),
            supports_frames:!!m.supportsFirstLastFrame, requires_reference:p.option === "reference",
            option:p.option, prompt_limit:p.promptLimit ?? 2000, billing:m.samplePrice?.billing ?? p.billing ?? "second",
            wait_seconds:p.waitSeconds || (m.health?.avgLatencyMs>0 ? Math.ceil(m.health.avgLatencyMs/1000) : undefined),
            sample_credits:m.samplePrice?.credits,sample_unit:m.samplePrice?.unitCredits,
            sample_duration:m.samplePrice?.durationSec,sample_resolution:m.samplePrice?.resolution,
          };
        }).filter(m => m.duration_max >= m.duration_min);
      }
      const native = key?.startsWith("im_test_") ? [] : data.tokenModels ?? [];
      return [...data.models,...native].filter(m => m.scope === "gen" && m.enabled).map(m => ({
        model_id: m.id, recentTasks:m.health?.recentTasks, name: m.nameZh, name_en: m.nameEn, ratios: m.ratios, quality: m.qualityLevels,
        ...(["image/i18","image/i19"].includes(m.id) && m.qualityLevels?.includes("2k") && m.qualitySurcharge?.["2k"]===0 && m.qualitySurcharge?.["1k"]===0 && {default_quality:"2k"}),
        max_references: m.maxReferenceImages,
        formats: m.outputFormats,
        ...(m.billing==="tokens"?{billing:"tokens",tariff:m.tariff,sample_credits:m.hold,prompt_limit:m.promptLimit,transparent:false}:
          m.gptQualityOptions?{gpt_qualities:m.gptQualityOptions}:{}),
        ...(m.health?.avgLatencyMs>0 && {wait_seconds:Math.ceil(m.health.avgLatencyMs/1000)}),
        ...(Number.isSafeInteger(m.samplePrice?.credits) && m.samplePrice.credits > 0 && { sample_credits: m.samplePrice.credits }),
        requires_reference: m.requiresReferenceImage ?? (m.id === "image/i03"),
        ...(m.supportsTransparentBg !== undefined && { transparent: m.supportsTransparentBg }),
      }));
    },

    async estimates(items) {
      // Only public pricing dimensions may leave the sandbox, never the
      // prompt, attachment IDs, temporary grants or the account credential.
      const fields = {
        model_id:/^(image\/i|video\/v)\d+$/,aspect_ratio:/^(auto|adaptive|source|match_input_image|\d{1,5}:\d{1,5})$/,
        gpt_quality:/^(auto|low|medium|high)$/,format:/^(png|jpe?g|webp|gif|svg)$/,quality:/^[124]k$/,resolution:/^\d{1,4}[kp]$/,reference_source:/^platform$/,
      };
      const allowed = ([k,v]) => Object.hasOwn(fields,k) ? typeof v==="string" && fields[k].test(v) :
        ["frames","transparent"].includes(k) ? typeof v==="boolean" :
          ["reference_images","reference_videos","reference_seconds","reference_audios","duration_sec","prompt_length"].includes(k) &&
          Number.isSafeInteger(v) && v>=0;
      if (!Array.isArray(items) || !items.length || items.length>80 ||
        items.some(row=>!row?.model_id || !Object.entries(row).every(allowed))) throw Error("请检查报价参数。");
      const data = await api("/v1/models/estimates", {items}, false);
      return data.prices;
    },

    async tokenQuote(spec,model) {
      if(!key?.startsWith("im_live_"))throw Error("按量版需要正式生图密钥。");
      const result=await api("/v1/models/estimate",spec,false);
      const size={"1:1":"1024x1024","2:3":"1024x1536","3:2":"1536x1024"}[spec.aspect_ratio];
      if (!validVersion(result.credits) || result.billing!=="tokens" || !model.tariff ||
        result.native_tariff!==model.tariff || !size || size!==result.size) throw Error("预扣报价已变化，请重新询价。");
      return {credits:result.credits,billing:"tokens",tariff:model.tariff,size};
    },

    async quote(spec) {
      const result = await api("/v1/models/estimate", spec, false);
      if (!Number.isSafeInteger(result.credits) || result.credits < 1) throw new Error("再看报价无效。");
      return result.credits;
    },

    async quoteVideo(spec) {
      const data = await api("/v1/models/quote", spec, false);
      if (data.taskCreationEnabled === false) throw Error("视频提交已暂停。");
      if (!validVersion(data.credits) || (data.modelId && data.modelId !== spec.model_id) ||
          (data.durationSec && data.durationSec !== spec.duration_sec) || (data.resolution && data.resolution !== spec.resolution)) {
        throw Error("视频报价与设置不一致，请重新询价。");
      }
      return { credits:data.credits, unit_credits:data.unitCredits, billing:data.billing, wait_seconds:data.waitSeconds };
    },

    async recent(limit, withFiles = false) {
      const data = await this.mcp("list_recent_assets", {limit});
      return (data?.items ?? data?.assets ?? []).map(a => publicAsset(a, withFiles));
    },

    async file(id, version) {
      if (typeof id !== "string" || !assetId.test(id) || !validVersion(version)) throw Error("请选择有效的作品和版本。");
      const {asset} = await api("/v1/tasks/asset", {assetId:id,version});
      if (asset?.id !== id || asset?.version !== version) throw Error("素材版本不一致。");
      return publicAsset(asset, true);
    },

    async uploadAudio(data,mime) {
      if (!["audio/mpeg","audio/wav"].includes(mime)||data.length<44||data.length>15*1024*1024)
        throw Error("请选择有效的 MP3 或 WAV，每段最多 15 MB。");
      const result=await readResult(await request(origin+"/v1/uploads/audio",{
        method:"POST",headers:{"Content-Type":mime,"Content-Length":String(data.byteLength),Authorization:"Bearer "+key},
        body:data
      },signal));
      if (!assetId.test(result.assetId)||result.mime!==mime)throw Error("无法核实音频素材，请重试。");
      return result.assetId;
    },

    async upload(data, mime, index) {
      const fileName = "reference-" + index + "." + mime.split("/")[1];
      const grant = await api("/v1/uploads/presign", { fileName, mime, sizeBytes: data.byteLength, kind: mime.split("/")[0] });
      if (!assetId.test(grant.assetId) || grant.method !== "PUT") throw new Error("再看上传凭据无效。");
      const url = signedUrl(grant.uploadUrl, /^\/v1\/uploads\/raw\/uploads\/[\w-]+\/[\w.-]+$/);
      await readResult(await request(url, { method: "PUT", headers: { "Content-Type": mime }, body: data }, signal));
      return assetUrl(grant.assetId);
    },

    async create(modelId, params, expectedCredits, draft = randomUUID(), price) {
      const idempotencyKey = "dsh-" + draft;
      const { task } = price?.billing==="tokens"
        ? await api("/v1/tasks/native",{prompt:params.prompt,tariff:price.tariff,size:price.size,
          ...(params.referenceImages?.length&&{referenceImages:params.referenceImages}),expectedCredits,idempotencyKey})
        : await api("/v1/tasks/create", {modelId, params, expectedCredits, idempotencyKey});
      if (!taskId.test(task?.id)) throw new UnknownSubmission(idempotencyKey);
      return task.id;
    },

    async lookup(draft) {
      if (typeof draft !== "string" || !/^[\w-]{8,60}$/.test(draft)) throw Error("请提供原请求编号。");
      const {taskId:id} = await api("/v1/tasks/lookup", {idempotencyKey:"dsh-" + draft});
      if (id !== null && !taskId.test(id)) throw Error("任务编号无效。");
      return id;
    },

    async status(id,wait = false) {
      // A single poll also returns the short-lived grant on synchronous jobs.
      // The board can resume later without holding a conversation turn open.
      if (typeof id !== "string" || !taskId.test(id)) throw Error("请提供原任务编号。");
      for (let attempt=0;;attempt++) {
        if (attempt) await delay(5_000,undefined,{signal});
        const { task } = await api("/v1/tasks/" + id);
        if (task?.id !== id || !/^(image\/i\d+|video\/v\d+|tool\/t0[1-6])$/.test(task.modelId)) throw new Error("无效的生成任务。");
        if(task.request?.billing==="tokens" && /^image\/i9[0-6]$/.test(task.request.editionId)) task.modelId=task.request.editionId;
        if (!wait || attempt>=6 || !["queued","processing"].includes(task.status)) return task;
      }
    },

    async download(output) {
      if (!assetId.test(output?.assetId)) throw new Error("暂未取得成图。");
      const url = publicAsset({...output,kind:"image"},true).url;
      const response = await request(url, {}, signal);
      if (!response.ok) throw apiError(response);
      const mime = response.headers.get("content-type")?.split(";")[0].trim();
      if (!["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"].includes(mime)) {
        await response.body?.cancel();
        throw new Error("成图格式不受支持。");
      }
      const chunks = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.byteLength;
        if (size > maxOutput) throw new Error("成图超过下载上限。");
        chunks.push(chunk);
      }
      if (!size) throw new Error("成图为空。");
      return { data: Buffer.concat(chunks), mime };
    },
  };
}

// Settings-only read. Do not send credentials via chat, commands or tool results.
// The host resolves saved keys locally and only returns a bounded status.
export async function checkConnection(ctx, candidate) {
  if (typeof candidate !== "string" || candidate.length > 1024) return {status:"format"};
  const draft = candidate.trim();
  let key;
  try { key = draft || (await ctx.credentials.resolve("ZAIKAN_API_KEY"))?.value?.trim(); }
  catch { return {status:"store"}; }
  if (!key) return {status:"missing"};
  if (!/^im_(live|test)_[\w-]+$/.test(key)) return {status:"format"};
  try {
    const result = await zaikan(key, AbortSignal.timeout(9000)).mcp("get_wallet_balance");
    const credits = result?.wallet?.totalCredits;
    if (!Number.isSafeInteger(credits) || credits < 0) return {status:"unavailable"};
    return {status:"ok",mode:key.startsWith("im_test_")?"test":"live",credits};
  } catch (error) {
    const code=error?.checkCode;
    const status = ({UNAUTHORIZED:"invalid",KEY_INACTIVE:"inactive",FORBIDDEN:"denied",
      SCOPE_NOT_ALLOWED:"scope",QUOTA_EXCEEDED:"quota",RATE_LIMITED:"limited"})[code];
    return {status: typeof status==="string" ? status : error?.name==="TimeoutError" ? "timeout":"unavailable"};
  }
}

export function registerConnection(ctx) {
  ctx.inject?.(["typert"], scope => {
    const service = "zaikanConnection";
    const bridge = {check: candidate => checkConnection(ctx, candidate)};
    bridge.typertRemote = Object.freeze({service:bridge,serviceKey:service,namespace:service});
    scope.provide(service, bridge);
    scope.typert.register({
      package:"dsh-zaikan-image", face:"host", model:{}, schemas:[],
      invocations:[{
        id:service+"/check",service,namespace:service,method:"check",invocation:{kind:"direct"},
        parameters:[{name:"candidate",wire:"candidate",source:"json",codec:{
          mode:"strict",typeSymbol:"string",create:()=>({parse(value){
            if(typeof value!=="string"||value.length>1024)throw Error("Invalid key format");
            return value;
          }}),
        }}],
        result:{mode:"src-json"},
      }],
    });
  });
}
