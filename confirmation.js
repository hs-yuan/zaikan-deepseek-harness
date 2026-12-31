import { createHash, randomInt, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import manifest from "./package.json" with { type: "json" };
import { sessionDrafts } from "./board.js";
import { credential } from "./zaikan.js";

const plugin = "再看创作 v" + manifest.version;

const messages = {
  declined: "你已取消本次操作。",
  dismissed: "本次确认已关闭或中断。",
  expired: "确认时间已到，请重新发起。",
  delegated: "子任务无法代你确认。请在 Harness 主对话中直接发起绘图。",
  unavailable: "当前会话无法显示确认卡。请在主对话单独发送 /zaikan-manual 开启手动确认，再发起新的绘图请求。",
  invalid_response: "确认结果与本次请求不匹配。请在确认卡中选择「确认本次」，文字回复无法授权。",
  rejected: "Harness 拒绝了本次审批。若没有看到确认框，请更新 Harness，或在「工作区内修改」模式下操作。",
};

function stopped(reason) {
  return { status: "cancelled", reason, message: plugin + " · " + messages[reason] + "未上传、未建单、未扣点。请勿自动重试。" };
}

export function recentImages(session,count) {
  if (!count) return [];
  const latest = session.deriveMessages?.().findLast(m => m.role === "user");
  // Never fill an incomplete selection with an older photo, agent output or
  // generated image. Older media require an explicit versioned reference.
  const selected = latest?.source?.kind === "user" && Array.isArray(latest.content)
    ? latest.content.filter(block => block.type === "image").slice(-count).map(block => block.attachment)
    : [];
  if (selected.length !== count || selected.some(ref => !ref?.attachmentId)) {
    throw Error("本条消息的附图不足或已变化。请重新附图，旧作品请指定编号和版本。");
  }
  return selected;
}

// Only a user command can select manual review or consume a draft. Neither
// the mode switch nor the decision is part of the model-facing tool schema.
export function registerConfirmations(ctx, present, prefs) {
  const desktop = ctx.get?.("profileContext")?.name === "desktop";
  const manual = new WeakMap();
  const isManual = session => manual.get(session) ?? desktop;
  const pending = sessionDrafts();
  const labels = { all: "所有会话自动提交", session: "仅本会话自动提交", ask: "每次确认" };
  prefs.register((session, changed) => {
    const drafts = pending.current(session);
    for (const [id,entry] of drafts) {
      if (entry.snapshot.kind === "video" ? changed.video : changed.mode || changed.image) drafts.delete(id);
    }
    if (changed.mode) manual.delete(session);
  });
  ctx.commands.register({
    name: "zaikan-check", description: "查看再看创作版本和确认方式 · Check Zaikan", recordInput: false,
    handler({ agent }) {
      const session = agent.session;
      if (session.header?.origin === "subagent") return {kind:"error",text:messages.delegated};
      const policy = prefs.policy(session);
      const mode = policy.automatic ? labels[policy.mode] : (isManual(session) ? "手动确认" : "会话确认") + " · " + policy.timeout / 1000 + " 秒";
      const title = plugin + " · " + (policy.model?.name || "按对话选择，默认 GPT Image 2.6") + " · " + mode +
        "\n视频 · " + (policy.video?.name || "按对话选择") + " · 每次确认 · 本地检查 0 点";
      const drafts = pending.current(session);
      if (!drafts.size) {
        return { kind: "success", text: title + "。没有待确认任务。发送 /zaikan-manual 开启手动确认。" };
      }
      // Local command results are not tool output. Issue a one-use alternative
      // for a client unable to render plugin buttons, never to the model.
      const pins = new Set();
      const cards = [...drafts.values()].map(draft => {
        do { draft.pin = String(randomInt(100000, 1000000)); } while (pins.has(draft.pin));
        pins.add(draft.pin);
        return draft.snapshot.displayReason.zh +
          "\n仅同意此项时，单独发送 /zaikan-submit " + draft.pin + " 或点击对应确认卡。取消此项用 /zaikan-submit cancel " + draft.id;
      });
      return { kind:"success",text:title + "\n待确认请求\n" + cards.join("\n\n") };
    },
  });
  ctx.commands.register({
    name: "zaikan-manual", description: "开启当前会话的绘图手动确认 · Enable manual review", recordInput: false,
    async handler({ agent }) {
      const session = agent.session;
      if (session.header?.origin === "subagent") return {kind:"error",text:messages.delegated};
      await prefs.manual(agent);
      manual.set(session, true);
      if (pending.current(session).size) return { kind: "success", text: plugin + " · 已开启手动确认。发送 /zaikan-check 查看待确认请求。" };
      return { kind: "success", text: plugin + " · 已开启手动确认。请发起新的绘图请求，在对话下方核对报价并点击确认。旧请求不会重试。" };
    },
  });
  ctx.commands.register({
    name: "zaikan-submit", description: "处理再看确认卡 · Review a Zaikan request", recordInput: false,
    input: { hint: "输入 /zaikan-check 给出的本次确认码，或 cancel 取消" },
    async handler(exec) {
      const session = exec.agent.session;
      const drafts = pending.current(session);
      const input = exec.rawInput.trim();
      const id = /^(?:confirm|edit|cancel) ([\w-]+)(?: |$)/.exec(input)?.[1];
      const draft = id ? drafts.get(id) : input === "cancel" && drafts.size === 1
        ? drafts.values().next().value : [...drafts.values()].find(item=>item.pin === input);
      if (!draft || Date.now() >= draft.expires || session.header?.origin === "subagent") {
        return { kind: "error", text: "这张确认卡已失效或已处理。请先查看任务记录。" };
      }
      const cancel = input === "cancel" || input === "cancel " + draft.id;
      const editPrefix = "edit " + draft.id + " ";
      let replacement;
      if (draft.edit && input.startsWith(editPrefix)) {
        try { replacement = JSON.parse(input.slice(editPrefix.length)).trim(); } catch { /* invalid user input */ }
        if (!replacement || replacement.length > 2000) return {kind:"error", text:"请输入 1–2000 字的绘图指令。"};
      }
      if (!cancel && !replacement && input !== "confirm " + draft.id && input !== draft.pin) {
        return { kind: "error", text: "确认信息不匹配，未提交。发送 /zaikan-check 核对最新报价。" };
      }
      drafts.delete(draft.id); // Consume only the selected branch before async work.
      if (cancel) return { kind: "success", text: "已取消，未上传、未扣点。" };
      try {
        exec.signal.throwIfAborted();
        const expected = replacement ? { ...draft.snapshot, displayReason: draft.edit.describe(replacement) } : draft.snapshot;
        const result = await draft.resume(exec, expected, replacement);
        return present(result);
      } catch (error) {
        return { kind: "error", text: error.message || "请先核对再看任务中心，勿重复提交。" };
      }
    },
  });

  return async function requestApproval(request, details, resume, accepted, edit) {
    const { agent, signal, displayReason } = request;
    const session = agent.session;
    if (signal.aborted) return stopped("dismissed");
    if (session.header?.origin === "subagent") return stopped("delegated");
    const policy = prefs.policy(session);
    const video = details.kind === "video";
    const auto = !details.tokenPrice && policy.automatic && (request.toolName === "zaikan_canvas" ||
      (request.toolName === "zaikan_image" && details.spec.action !== "optimize"));
    const ids = () => recentImages(session,details.recent).map(ref=>ref.attachmentId);
    const attachments = ids();
    if (!accepted && !isManual(session) && !auto && (!video || ctx.get?.("userQuestions"))) {
      const expires = Date.now() + policy.timeout;
      const expiry = new AbortController();
      const timer = setTimeout(() => expiry.abort(), policy.timeout);
      const review = AbortSignal.any([signal, expiry.signal]);
      // Some clients dismiss the card without resolving the original request.
      // The user can still cancel the turn, and a late approval never submits.
      let cancel;
      const dismissed = new Promise(resolve => {
        cancel = () => resolve(stopped("dismissed"));
        review.addEventListener("abort", cancel, { once: true });
      });
      try {
        const result = await Promise.race([dismissed, confirmSubmission(ctx, { ...request, signal: review }, details.credits)]);
        if (!result && ((await credential(ctx)) !== details.key || !isDeepStrictEqual(attachments, ids()))) {
          throw Error("对话参考图或账户已变化，本次未提交。请重新确认。");
        }
        return expiry.signal.aborted || Date.now() >= expires ? stopped("expired") : result;
      } finally {
        clearTimeout(timer);
        review.removeEventListener("abort", cancel);
      }
    }
    // The credential and exact quote never go to the client. Recompute before
    // reading any files, uploading, or creating the job.
    const { key, ...terms } = details;
    const snapshot = { ...terms, displayReason, attachments, account: createHash("sha256").update(key).digest("hex") };
    if (accepted) {
      if (!isDeepStrictEqual(snapshot, accepted) || await credential(ctx) !== key) throw new Error("报价、图片或账户已变化，本次未提交。请重新确认。");
      return null;
    }
    const id = randomUUID();
    if (auto) {
      if (await credential(ctx) !== key || !isDeepStrictEqual(attachments, ids())) throw Error("账户或对话素材已变化，请重新发起。");
      return null;
    }
    const expires = Date.now() + policy.timeout;
    pending.put(session, { id, expires, snapshot, resume, edit });
    return {
      status: "awaiting_confirmation", draft_id: id, expires_at: expires, displayReason, credits: details.credits,
      ...(edit && { prompt: edit.prompt, summary: edit.summary }),
      message: plugin + " · 请在对话下方点按对应确认卡。若看不到卡片，请本人单独发送 /zaikan-check 核对报价。尚未上传、建单或扣点。此卡 " + policy.timeout / 1000 + " 秒后过期。请勿自动重试或代替用户确认。",
    };
  };
}

// Upload and spending consent belongs to the person in the conversation.
// Harness's separate escalation gate rejects every escalation in Full access.
async function confirmSubmission(ctx, request, credits) {
  const { agent, signal, displayReason } = request;
  if (signal.aborted) return stopped("dismissed");
  try {
    const questions = ctx.get?.("userQuestions");
    if (!questions) {
      // Older hosts only have the approval service. Never ask twice or
      // switch channels after a refusal, a closed card, or a failed request.
      const outcome = await ctx.approval.request(request);
      if (signal.aborted || outcome === "cancelled") return stopped("dismissed");
      if (outcome !== "allowed-once") return stopped(outcome === "rejected" ? "rejected" : "unavailable");
      return null;
    }

    const id = "zaikan-" + randomUUID();
    const approve = "确认本次";
    const reject = "取消";
    const title = { zh: "确认提交到再看？本次 " + credits + " 点", en: "Submit to Zaikan for " + credits + " credits?" };
    const result = await questions.ask({
      agent, signal,
      questions: [{
        id,
        // Generic Harness cards render detail as Markdown. Keep prompts and
        // file names in the plain-text question, never in rendered markup.
        question: displayReason.zh,
        detail: "核对后选「确认本次」，再点「提交」。跳过或输入文字都不会授权。",
        options: [{ label: reject }, { label: approve }],
        intent: {
          kind: "approval", approve, reject,
          display: { question: title, detail: displayReason, approve: { zh: approve, en: "Confirm once" } },
        },
      }],
    });
    if (signal.aborted) return stopped("dismissed");
    const answers = result?.answers;
    const answer = Array.isArray(answers) && answers.length === 1 && answers[0];
    if (answer?.id !== id || (answer.custom != null && answer.custom !== "") ||
        !Array.isArray(answer.selected)) return stopped("invalid_response");
    if (!answer.selected.length) return stopped("dismissed");
    if (answer.selected.length !== 1) return stopped("invalid_response");
    if (answer.selected[0] === reject) return stopped("declined");
    return answer.selected[0] === approve ? null : stopped("invalid_response");
  } catch (error) {
    if (signal.aborted || ["ASK_CANCELLED", "ASK_ABORTED"].includes(error?.code)) return stopped("dismissed");
    return stopped(error?.code === "DELEGATED_CALLER" ? "delegated" : "unavailable");
  }
}
