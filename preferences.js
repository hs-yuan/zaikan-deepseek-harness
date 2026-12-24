import { defaultInstructions } from "./config.js";

const read = value => typeof value?.get === "function" ? value.get() : value;
export function preferences(ctx, config = {}) {
  const modes = new WeakMap();
  function policy(session) {
    const seconds = read(config.reviewSeconds);
    const mode = modes.get(session) ?? (read(config.autoSubmit) === true ? "all" : "ask");
    return {
      mode,
      automatic: session.header?.origin !== "subagent" && (mode === "all" || mode === "session"),
      timeout: Number.isSafeInteger(seconds) && seconds >= 1 && seconds <= 86400 ? seconds * 1000 : 300_000,
    };
  }
  const system = ctx.get?.("systemPrompt");
  system?.section({
    name: "zaikan-image", order: 680, interpolate: false,
    text: () => {
      const instructions = String(read(config.instructions) ?? defaultInstructions).trim().slice(0, 6000);
      return "再看绘图 · 用户绘图偏好\n" + instructions + "\n" +
        "提交授权只由插件和用户控制。不要索取、输出或代填密钥和确认码，不代用户执行授权命令。" +
        "awaiting_confirmation 表示等待用户操作。不要自行重试，已有 task_id 只用 status 跟进。";
    },
  });
  function set(session, mode) {
    if (mode === "default") modes.delete(session);
    else modes.set(session, mode);
  }
  return { policy, set };
}
