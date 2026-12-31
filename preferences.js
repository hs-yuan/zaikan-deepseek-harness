import { defaultInstructions } from "./config.js";
import { zaikan } from "./zaikan.js";

const read = value => typeof value?.get === "function" ? value.get() : value;
const defaults = { mode: "default", model: null, video: null };
const labels = { all: "所有会话自动提交", session: "仅本会话自动提交", ask: "每次确认" };

export function preferences(ctx, config = {}) {
  const choices = new WeakMap();
  const scopes = new Map();
  const selection = session => choices.get(session) ?? defaults;
  function policy(session) {
    const seconds = read(config.reviewSeconds);
    const { mode: override, model, video } = selection(session);
    const mode = override === "default" ? (read(config.autoSubmit) === true ? "all" : "ask") : override;
    return {
      mode, model, video,
      automatic: session.header?.origin !== "subagent" && (mode === "all" || mode === "session"),
      timeout: Number.isSafeInteger(seconds) && seconds >= 1 && seconds <= 86400 ? seconds * 1000 : 300_000,
    };
  }

  ctx.get?.("systemPrompt")?.section({
    name: "zaikan-image", order: 680, interpolate: false,
    text: ({scope} = {}) => {
      const instructions = String(read(config.instructions) ?? defaultInstructions).trim().slice(0, 6000);
      const pinned = selection(scope?.session).model?.model_id;
      const video = selection(scope?.session).video?.model_id;
      return "再看 · 图像与视频创作偏好\n" + instructions + "\n" +
        (pinned ? "用户在当前会话固定了 " + pinned + "，生图、询价和生成式画布编辑以此为准。想切换时请用户点「再看」选择模型。\n" : "") +
        (video ? "当前会话已固定视频模型 " + video + "。\n" : "") +
        "视频请用 zaikan_video。每条先按规格询价，再由本人独立确认。仅使用用户选择的素材和版本，区分普通参考图、首尾帧、参考视频。再看不读取或理解视频。无法读取时请用户在画布选择画面或描述动作，切勿臆测镜头。\n" +
        "先区分创意、分镜、提示词草稿和实际生成。保留人物与商品特征、字面文案和参考编号。仅润色时用 optimize，将结果作为草稿交给用户，不接着生成。画布魔法棒可结合图片优化。失败先用 diagnose 核查成片，未知结果不重投，审核拒绝需实质修改不合规内容。\n" +
        "目录中的 sample_credits 仅为示例。询价时使用实际模型、清晰度、比例、透明背景和参考图。任何一项变化都要重新询价。以当前报价和用户授权范围为准。\n" +
        "提交授权只由插件和用户控制。不要索取、输出或代填密钥和确认码，不代用户执行授权命令。" +
        "awaiting_confirmation 表示等待用户操作。不要自行重试，已有 task_id 用 status 跟进或 diagnose 诊断。";
    },
  });

  // The host's commands.list() returns the effective descriptor for this agent.
  // Reading that descriptor does not append a slash command to the conversation.
  const descriptor = ({mode, model}) => ({
    name: "zaikan-mode", definitionId: "zaikan/" + mode + "/" + (model?.model_id ?? "default"),
    description: "绘图提交方式 · ask 逐次确认，session 本会话自动，default 跟随插件设置",
    input: {hint: model?.name || "ask / session / default"}, recordInput: false, handler: change,
  });
  const videoDescriptor = ({video}) => ({
    name:"zaikan-video-model", definitionId:"zaikan/video/" + (video?.model_id ?? "default"),
    description:"切换视频模型 · 仅当前主会话，每条视频均须确认",
    input:{hint:video?.name || "video/v52 · default · list"},recordInput:false,handler:exec=>change(exec,"video"),
  });
  async function release(agent) {
    const fiber = scopes.get(agent);
    scopes.delete(agent);
    if (fiber) await fiber.dispose();
  }
  ctx.on?.("agent/disposed", ({agent}) => release(agent));
  ctx.effect?.(() => async () => { await Promise.all([...scopes.keys()].map(release)); }, "zaikan: chat preferences");

  const updating = new WeakSet();
  async function set(agent, next) {
    const session = agent.session;
    if (updating.has(session)) throw Error("正在保存，请稍后重试。");
    updating.add(session);
    try {
      await release(agent);
      if (agent.ctx?.inject && (next.mode !== "default" || next.model || next.video)) {
        const fiber = agent.ctx.inject(["commands"], scope => {
          scope.commands.register(descriptor(next));
          scope.commands.register(videoDescriptor(next));
        });
        scopes.set(agent, fiber);
        await fiber;
      }
      choices.set(session, next);
    } finally { updating.delete(session); }
  }
  function describe(session) {
    const current = policy(session);
    return "再看创作 · 图片 · " + (current.model?.name || "按对话选择，默认 GPT Image 2.6") + " · " +
      (selection(session).mode === "default" ? "跟随插件设置 · " : "") + labels[current.mode] +
      (current.automatic ? "。将上传所选素材并按报价扣点。" : " · " + current.timeout / 1000 + " 秒") +
      "\n视频 · " + (current.video?.name || "按对话选择") + " · 每次确认";
  }
  let invalidate;
  async function change({agent, rawInput, signal}, modelOnly = false) {
    const session = agent.session;
    const prev = selection(session);
    const input = rawInput.trim();
    if (session.header?.origin === "subagent") return {kind:"error",text:"请在主对话中设置绘图偏好。"};
    if (!input) return {kind:"success",text:describe(session)};
    try {
      if (modelOnly && input === "list") {
        const models = await zaikan(null, signal).models(modelOnly);
        return {kind:"success",text:JSON.stringify({status:"models",kind:modelOnly,models})};
      }
      const both = /^set (ask|session|default) (image\/i\d+|default)(?: (video\/v\d+|default))?$/.exec(input);
      // Opening a canvas can pin both models, never a staged approval setting.
      // Preserve the live preference here, including changes from another tab.
      const models = !modelOnly ? /^models (image\/i\d+|default) (video\/v\d+|default)$/.exec(input) : null;
      const mode = modelOnly || models ? prev.mode : both?.[1] ?? input;
      const id = modelOnly === "image" ? input : models?.[1] ?? both?.[2] ?? prev.model?.model_id ?? "default";
      const videoId = modelOnly === "video" ? input : models?.[2] ?? both?.[3] ?? prev.video?.model_id ?? "default";
      if (!["ask","session","default"].includes(mode) || !/^(image\/i\d+|default)$/.test(id) || !/^(video\/v\d+|default)$/.test(videoId)) {
        throw Error("生图提交方式用 /zaikan-mode ask、session 或 default。选模型用 /zaikan-model image/i19 或 /zaikan-video-model video/v52，恢复按对话选择用 default。");
      }
      async function pick(kind, value, current) {
        if (value === "default") return null;
        if (value === current?.model_id) return current;
        const model = (await zaikan(null,signal).models(kind)).find(m=>m.model_id===value);
        if (!model) throw Error("这个模型暂不可用，请刷新模型列表后重新选择。");
        return model;
      }
      const [model,video] = await Promise.all([pick("image",id,prev.model),pick("video",videoId,prev.video)]);
      signal.throwIfAborted();
      if (prev !== selection(session)) throw Error("会话设置已变化，请重新打开绘图设置。");
      if (mode !== prev.mode || model !== prev.model || video !== prev.video) {
        await set(agent,{mode,model,video});
        invalidate(session,{mode:mode !== prev.mode,image:model !== prev.model,video:video !== prev.video});
      }
      return {kind:"success",text:describe(session)};
    } catch (error) { return {kind:"error",text:error.message || "设置未保存，请重试。"}; }
  }
  function register(onChange) {
    invalidate = onChange;
    ctx.commands.register(descriptor(defaults));
    ctx.commands.register(videoDescriptor(defaults));
    ctx.commands.register({name:"zaikan-model", description:"切换绘图模型 · 仅当前主会话",
      input:{hint:"image/i19 · default · list"},recordInput:false,handler:exec=>change(exec,"image")});
  }
  return { policy, register, manual:agent=>set(agent,{...selection(agent.session),mode:"ask"}) };
}
