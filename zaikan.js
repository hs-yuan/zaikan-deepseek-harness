import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

// Only this origin receives the user's key. File grants are used without it.
const origin = "https://api.zaikan.design";
export const assetId = /^ast_[\w-]{1,100}$/;
export const taskId = /^tsk_[\w-]{1,100}$/;
export const assetUrl = id => origin + "/v1/files/" + id;
export const maxInput = 10 * 1024 * 1024;
const maxOutput = 50 * 1024 * 1024;
const hints = {
  UNAUTHORIZED: "请检查插件里的再看 API Key。",
  KEY_INACTIVE: "密钥已停用，请在插件里更换。",
  SCOPE_NOT_ALLOWED: "请检查密钥权限。绘图、批注、调整比例需要「生成」，抠图、擦除和变清晰还需「清理」。",
  INSUFFICIENT_CREDITS: "点数不足，请前往 https://zaikan.design/#pricing 充值。",
  QUOTA_EXCEEDED: "已达到额度上限，请检查再看账户与密钥的限额。",
  MODEL_NOT_FOUND: "模型暂不可用，请重新查模型目录。",
  PARAM_INVALID: "请检查模型、参考图、画幅和清晰度。",
  CONFLICT: "报价或任务参数已变化，请重新核对并确认。",
};

function apiError(response, body) {
  const code = body?.error?.code;
  const label = typeof code === "string" && /^[A-Z_]{2,50}$/.test(code) ? code : "HTTP " + response.status;
  return new Error("再看 " + label + "。 " + (hints[label] || "请在再看任务中心核对记录。"));
}

function signedUrl(raw, path) {
  const url = new URL(raw, origin);
  if (url.origin !== origin || url.username || url.password || !path.test(url.pathname) || !url.searchParams.get("token")) {
    throw new Error("再看文件地址无效。");
  }
  return url;
}

async function request(url, options, signal) {
  signal.throwIfAborted();
  return fetch(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
  });
}

class ResponseLost extends Error {}

async function readResult(response) {
  const body = await response.json().catch(() => null);
  if (!body && response.ok) throw new ResponseLost("再看返回内容不完整，请核对任务状态。");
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
    const replayable = body?.idempotencyKey || body?.idempotency_key;
    for (let attempt = 0; ; attempt++) {
      let response;
      try {
        response = await request(origin + path, options, signal);
        return await readResult(response);
      } catch (error) {
        signal.throwIfAborted();
        if (response && !(error instanceof ResponseLost)) throw error;
        if (!replayable) throw new Error("无法取得再看响应，请检查网络。");
        if (attempt > 0) throw new Error("任务受理状态未知，请先查再看任务中心，勿重新提交。");
      }
    }
  }

  return {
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
      }, signal);
      const raw = await response.text();
      let payload = null;
      const contentType = response.headers.get("content-type") ?? "";
      if (contentType.includes("text/event-stream")) {
        const line = raw.split(/\r?\n/).find(l => l.startsWith("data:"));
        payload = line ? JSON.parse(line.slice(5).trim()) : null;
      } else {
        payload = raw ? JSON.parse(raw) : null;
      }
      if (!response.ok || payload?.error) {
        const code = payload?.error?.code;
        const msg = payload?.error?.message || "HTTP " + response.status;
        throw new Error("再看 " + (code ?? msg) + "。 " + (hints[code] || "请检查插件里的再看 API Key。"));
      }
      const text = payload?.result?.content?.find(c => c.type === "text")?.text;
      const parsed = text ? JSON.parse(text) : null;
      if (parsed?.error?.code) {
        const code = parsed.error.code;
        throw new Error("再看 " + code + "。 " + (hints[code] || parsed.error.message || "请检查密钥或稍后重试。"));
      }
      return parsed;
    },

    canvas(input) {
      return api("/v1/tasks/canvas", input.mode === "apply" ? { ...input, idempotency_key: "dsh-" + randomUUID() } : input);
    },

    async models() {
      const data = await api("/v1/models", undefined, false);
      return data.models.filter(m => m.scope === "gen" && m.enabled).map(m => ({
        model_id: m.id, name: m.nameZh, name_en: m.nameEn, ratios: m.ratios, quality: m.qualityLevels,
        max_references: m.maxReferenceImages,
        requires_reference: m.requiresReferenceImage ?? (m.id === "image/i03"),
        ...(m.supportsTransparentBg !== undefined && { transparent: m.supportsTransparentBg }),
      }));
    },

    async quote(spec) {
      const result = await api("/v1/models/estimate", spec, false);
      if (!Number.isSafeInteger(result.credits) || result.credits < 1) throw new Error("再看报价无效。");
      return result.credits;
    },

    async upload(data, mime, index) {
      const fileName = "reference-" + index + "." + mime.split("/")[1];
      const grant = await api("/v1/uploads/presign", { fileName, mime, sizeBytes: data.byteLength, kind: "image" });
      if (!assetId.test(grant.assetId) || grant.method !== "PUT") throw new Error("再看上传凭据无效。");
      const url = signedUrl(grant.uploadUrl, /^\/v1\/uploads\/raw\/uploads\/[\w-]+\/[\w.-]+$/);
      await readResult(await request(url, { method: "PUT", headers: { "Content-Type": mime }, body: data }, signal));
      return assetUrl(grant.assetId);
    },

    async create(spec, prompt, references, expectedCredits) {
      const params = {
        prompt, quality: spec.quality, aspectRatio: spec.aspect_ratio,
        ...(spec.transparent && { background: "transparent", outputFormat: "png" }),
        ...(references.length && { referenceImages: references }),
        ...(["image/i03", "image/i04"].includes(spec.model_id) && references.length && { image: references[0] }),
      };
      const { task } = await api("/v1/tasks/create", {
        modelId: spec.model_id, params, expectedCredits, idempotencyKey: "dsh-" + randomUUID(),
      });
      if (!taskId.test(task?.id)) throw new Error("未取得任务编号，请先查再看任务中心，勿重新提交。");
      return task.id;
    },

    async status(id) {
      // Always poll once, including synchronous results. Only the GET provides
      // the short-lived file grant. Return control after a bounded wait.
      for (let attempt = 0; ; attempt++) {
        if (attempt) await delay(10_000, undefined, { signal });
        const { task } = await api("/v1/tasks/" + id);
        if (task?.id !== id || !/^(image\/i\d+|tool\/t0[1-6])$/.test(task.modelId)) throw new Error("无效的绘图任务。");
        if (attempt >= 8 || !["queued", "processing"].includes(task.status)) return task;
      }
    },

    async download(output) {
      if (!assetId.test(output?.assetId)) throw new Error("暂未取得成图。");
      const url = signedUrl(output.url, /^\/v1\/files\/ast_[\w-]+$/);
      if (url.pathname !== "/v1/files/" + output.assetId) throw new Error("成图编号不一致。");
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
