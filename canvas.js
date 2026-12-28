import { accountScope, assetId, credential, maxInput, rememberImage, seenVersions, UnknownSubmission, zaikan } from "./zaikan.js";
import { boardEditResult, sessionDrafts } from "./board.js";
import { unresolved } from "./generation.js";
import { createHash } from "node:crypto";

const labels = {
  repaint: "选区重绘", open: "打开画布", chat_edit: "对话改图", markup: "标注改图", comment: "区域批注", resize: "调整比例",
  white_background: "白底", remove_background: "移除背景", erase: "涂抹擦除", remove_text: "去文字",
  remove_watermark: "去水印", upscale: "放大四倍", unblur: "去模糊",
};
const parameters = {
  type: "object", additionalProperties: false, required: ["action"],
  properties: {
    action: { type: "string", enum: Object.keys(labels), description: "open imports a workspace or chat image for manual editing. Other actions save a new version." },
    model_id: { type: "string", description: "Selected public image model for chat_edit, repaint, markup, comment, resize or white_background. Omit to keep the source model." },
    asset_id: { type: "string", description: "Zaikan ast_ image ID. Prefer this for existing results." },
    base_version: { type: "integer", minimum: 1, description: "Exact version to edit. Always include it for a previous result." },
    image_path: { type: "string", description: "Workspace image path instead of asset_id." },
    use_last_image: { type: "boolean", description: "Use an image from the latest user message only. Earlier images require an asset ID and version." },
    instruction: { type: "string", maxLength: 500, description: "Instructions for chat_edit, repaint or markup." },
    comments: { type: "array", maxItems: 10, items: { type: "object", additionalProperties: false, required: ["x", "y", "text"],
      properties: { x: { type: "number", minimum: 0, maximum: 1 }, y: { type: "number", minimum: 0, maximum: 1 }, text: { type: "string", maxLength: 200 } } } },
    ratio: { type: "string", enum: ["1:1", "16:9", "9:16", "4:3", "3:4", "21:9"] },
    layer_path: { type: "string", description: "For repaint and erase, an opaque PNG mask with white target areas on black. Repaint requires a source-size mask, an instruction and a still up to 2.4 MP and 3072 px per side. For markup, an annotated copy. Only use a user-selected layer." },
    layer_asset_id: { type: "string", description: "Zaikan mask or guide image ID instead of layer_path." },
    quote_only: { type: "boolean", description: "Quote and return a website canvas link without uploading or submitting." },
  },
};

function fromEditor(input) {
  const { asset_id, base_version, quickAction, instruction, comments, aspectRatio, maskDataUrl, markupImageDataUrl } = input;
  const action = quickAction || (comments?.length ? "comment" : "chat_edit");
  if (!assetId.test(asset_id) || !Number.isInteger(base_version) || !Object.hasOwn(labels, action) || action === "open" ||
      (maskDataUrl && markupImageDataUrl) || (maskDataUrl && action !== "erase" && action !== "repaint")) throw new Error("无效的画布操作。");
  const args = { asset_id, base_version, action };
  if (["chat_edit", "comment", "markup", "repaint"].includes(action)) Object.assign(args, { instruction, comments });
  if (action === "resize") args.ratio = aspectRatio;
  const dataUrl = maskDataUrl || markupImageDataUrl;
  if (!dataUrl) return { args };
  if (typeof dataUrl !== "string" || dataUrl.length > 14_000_000 || !dataUrl.startsWith("data:image/png;base64,")) {
    throw new Error("请使用 10 MB 以内的 PNG 图层。");
  }
  const data = Buffer.from(dataUrl.slice("data:image/png;base64,".length), "base64");
  if (data.length > maxInput || data.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") throw new Error("无效的画布图层。");
  return { args, layer: { data, mime: "image/png" } };
}

export function registerCanvas(ctx, { readReference, finish, render, present, confirm, policy }) {
  async function run(args, exec, layer, visual, accepted) {
    const { agent, signal, callId } = exec;
    if (!agent?.session || agent.session.header?.origin === "subagent") throw Error("请在主会话中使用画布。");
    const key = await credential(ctx);
    const board=visual?.board;
    if (board && board.scope!==accountScope(key)) throw Error("账户已切换，请重新打开画布。");
    const api = zaikan(key, signal);
    const seen = seenVersions(agent.session,key);
    if (args.asset_id && args.base_version === undefined) {
      const version = seen.get(args.asset_id);
      if (!version) throw Error("无法确定素材版本。请指定 base_version 或先查询最近作品。");
      args = {...args,base_version:version};
    }
    const { action, asset_id, base_version, image_path, use_last_image, layer_path, layer_asset_id, quote_only, ...options } = args;
    const opening = action === "open";
    const generative = ["chat_edit", "repaint", "markup", "comment", "resize", "white_background"].includes(action);
    const selected = generative && (board ? board : policy(agent.session).model);
    const modelChanged = () => generative && !board && selected !== policy(agent.session).model;
    if (selected) options.model_id = selected.model_id;
    if (args.model_id !== undefined && !generative) {
      throw new Error("只有生成式画布修改可以指定生图模型。");
    }
    if (!Object.hasOwn(labels, action) || Object.keys(args).some(k => !Object.hasOwn(parameters.properties, k)) ||
        [asset_id, image_path, use_last_image].filter(Boolean).length !== 1 ||
        [layer, layer_path, layer_asset_id].filter(Boolean).length > 1 ||
        (asset_id && !assetId.test(asset_id)) || (layer_asset_id && !assetId.test(layer_asset_id)) ||
        (base_version !== undefined && (!asset_id || !Number.isInteger(base_version) || base_version < 1))) {
      throw new Error("画布需要一张图。请选择再看作品、工作目录内图片或本条消息的附图。");
    }
    const hasLayer = layer || layer_path || layer_asset_id;
    const layerKey = action === "erase" || action==="repaint" ? "mask_asset_id" : "markup_asset_id";
    if (hasLayer && !["repaint","erase", "markup", "comment"].includes(action)) throw new Error("此操作不接受额外图层。");
    if (opening && asset_id) return { status: "open", asset_id, version:base_version,kind:"image",message: "https://www.zaikan.design/studio?edit=" + asset_id + (base_version ? "&version=" + base_version : "") };
    if (opening && quote_only) return { status: "quoted", model_id: "Canvas", credits: 0 };
    const spec = { action, asset_id, base_version, ...options, ...(layer_asset_id && { [layerKey]: layer_asset_id }) };
    const quote = opening ? { credits: 0, base_version: 1 } : await api.canvas({ ...spec, mode: "quote" });
    if (modelChanged()) throw Error("绘图模型已切换，请重新询价。");
    if (board && quote.base_version!==base_version) throw Error("报价与所选版本不一致，请重新选择。");
    if (options.model_id && options.model_id !== quote.model_id) throw new Error("报价模型与所选模型不一致，请重新选择。");
    if (quote.model_id?.startsWith("image/")) spec.model_id = quote.model_id;
    if (quote_only) return quote;
    if (!opening && (!Number.isSafeInteger(quote.credits) || quote.credits <= 0 || !Number.isSafeInteger(quote.base_version))) {
      throw new Error("未取得画布报价。");
    }
    if ((["erase", "markup", "repaint"].includes(action) && !hasLayer) ||
        (["chat_edit", "markup", "repaint"].includes(action) && !options.instruction?.trim()) ||
        (action === "comment" && !options.comments?.length) || (action === "resize" && !options.ratio)) {
      return { status: "needs_input", message: "请在画布中补充遮罩、标注、指令或比例。请勿自行猜测选区。", canvas_url: quote.canvas_url };
    }
    const test = key.startsWith("im_test_");
    const sources = (recent, overlay, picture) => [selected?.name ?? options.model_id,
      board?.index ? picture + String(board.index).padStart(2,"0") + " · v" + quote.base_version :
        asset_id ? asset_id + " v" + quote.base_version : image_path || recent,
      layer_path || layer_asset_id || (layer && overlay), options.ratio, options.instruction,
      ...(options.comments?.map(pin => pin.text) ?? [])].filter(Boolean).join(" · ");
    const credits = test ? 0 : quote.credits;
    const reason = "再看 · " + labels[action] + " · " + credits + " 点。" +
      ((!asset_id || layer || layer_path) ? "会上传所选图片或图层。" : "") + sources("本条消息中的最后一张附图", "画布图层", "图 ");
    const displayReason = { zh: reason, en: "Zaikan · " + action.replaceAll("_", " ") + " · " + credits + " credits. " +
      ((!asset_id || layer || layer_path) ? "Upload the selected image or layer. " : "") + sources("Last image in this message", "Canvas layer", "Image ") };
    if (visual) {
      // Manual commands run between turns, when Harness cannot issue an
      // approval event. Bind the editor confirmation to the exact stored draft.
      const account = createHash("sha256").update(key).digest("hex");
      if (visual.prepare && !(visual.automatic && policy(agent.session).automatic)) {
        return { status: "review", displayReason, model_id: quote.model_id, credits: quote.credits, test, account, base: quote.base_version };
      }
      if (!visual.prepare && (visual.model_id !== quote.model_id || visual.credits !== quote.credits ||
        visual.account !== account || visual.base !== quote.base_version || Date.now() >= visual.expires)) {
        throw new Error("确认超时或模型、报价、版本、账户已变化，请重新确认。");
      }
    } else {
      const stopped = await confirm({ agent, toolName: "zaikan_canvas", callId, signal, reason, displayReason },
        { key, spec, credits, recent: use_last_image ? 1 : 0, baseVersion: quote.base_version, model: quote.model_id },
        (next, snapshot) => run(args, next, undefined, undefined, snapshot), accepted);
      if (stopped) return stopped;
    }
    if (modelChanged()) throw Error("绘图模型已切换，请重新询价。");
    const read = path => readReference(ctx, exec, { paths: path ? [path] : [], recent: path ? 0 : 1 }, 0);
    const upload = async (file, i) => (await api.upload(file.data, file.mime, i)).split("/").pop();
    if (layer) await ctx.attachments.validateImage({ data: layer.data, mediaType: layer.mime });
    if (layer_path) layer = await read(layer_path);
    if (!asset_id) {
      const file = await read(image_path);
      spec.asset_id = await upload(file, 1);
      if (opening) {
        const image = await ctx.attachments.saveImage({ data: file.data, mediaType: file.mime, name: "zaikan-canvas." + file.mime.split("/")[1] });
        return rememberImage(seen, {status:"succeeded",kind:"image",asset_id:spec.asset_id,version:1,model_id:"Canvas",
          credits:0,image,message:"已打开画布，尚未生成。"});
      }
    }
    if (layer) spec[layerKey] = await upload(layer, 2);
    if (modelChanged()) throw Error("绘图模型已切换，未提交画布修改。请重新询价。");
    if (await credential(ctx) !== key) throw Error("账户已切换，请重新确认。");
    try {
      const job = await api.canvas({ ...spec, mode: "apply", base_version: quote.base_version, expected_credits: quote.credits },
        board ? visual.draft : undefined);
      if (board) {
        // The board reopens this exact version via /zaikan-board file. Do not
        // create a chat attachment, save a file or alter the chat's last image.
        // Give immediate results a short head start. The board takes over
        // pending/unknown jobs, so the editor never holds the user for 30 s.
        const firstPoll=zaikan(key,AbortSignal.any([signal,AbortSignal.timeout(2000)]));
        const task=await firstPoll.status(job.task_id).catch(()=>null);
        if (!task) return {status:"unknown",task_id:job.task_id,kind:"image",message:"正在核对进度，请在画布「任务」里查看。"};
        const result=boardEditResult(task,{asset_id,version:base_version},test);
        if (result.status!=="succeeded") return result;
        return {kind:"image",status:"succeeded",asset_id,version:result.version,model_id:result.model_id,
          task_id:job.task_id,createdAt:task.createdAt,elapsedMs:task.durationMs,credits:result.credits,prompt:options.instruction,
          frameNotice:result.frameNotice};
      }
      return rememberImage(seen,await finish(ctx, api, job.task_id, test, signal, selected, !!visual));
    } catch (error) {
      if (error instanceof UnknownSubmission) return unresolved(error.draft,"image");
      throw error;
    }
  }

  ctx.tools.register({
    name: "zaikan_canvas", parameters,
    description: "再看画布。小改动先锁定原图版本，分别写明要改动和必须保留的内容。用户只想构思时用 zaikan_ideas。局部位置不明时请用户在画布上标注，不猜选区。Open an attached image for visual editing, or edit a previous result by asset_id. Supports markup, region comments, cutout, masked erase, resize, white background, removing text or watermarks, 4x upscale and unblur. New versions preserve the original. For missing masks open the editor. Resume by task_id with zaikan_image status, diagnose failures before considering a new edit.",
    output: { schema: { type: "object", additionalProperties: true }, render },
    execute: (args, exec) => run(structuredClone(args), exec),
  });

  // Only the local visual editor uses this command. The PNG layer is never
  // placed in the model prompt or persisted as a slash-command argument.
  // Unlike prompt-only drafts, these may contain a full-size PNG layer.
  const drafts = sessionDrafts(4);
  ctx.commands.register({
    name: "zaikan-edit", description: "从再看画布提交编辑 · Submit a Zaikan canvas edit", recordInput: false,
    async handler(exec) {
      try {
        if (!exec.rawInput.trim()) return { kind: "success", text: "在成图下方点击「打开画布」。也可以在对话中说「用再看画布打开附件」。" };
        const input = JSON.parse(exec.rawInput);
        const session = exec.agent.session;
        if (session.header?.origin === "subagent") throw new Error("请在主会话中使用画布。");
        if (typeof input.draft !== "string" || !/^[\w-]{8,64}$/.test(input.draft)) throw new Error("请从图片下方打开画布。");
        const board=input.board ? {
          scope:input.board.scope,model_id:input.board.model_id,
          name:typeof input.board.name==="string" ? input.board.name.replace(/[\r\n]/g," ").trim().slice(0,100) || undefined : undefined,
          index:Number.isSafeInteger(input.board.index)&&input.board.index>0 ? input.board.index : undefined,
        } : undefined;
        if (board && (typeof board.scope!=="string" || !/^[a-f0-9]{64}$/.test(board.scope) ||
            typeof board.model_id!=="string" || !/^image\/i\d+$/.test(board.model_id))) throw Error("请在「我的项目」选择生图模型。");
        if (input.type === "prompt-price" || input.type === "prompt-preview") {
          const key = await credential(ctx);
          if (board && board.scope!==accountScope(key)) throw Error("账户已切换，请重新打开画布。");
          const selected=board??policy(session).model;
          const model_id=selected?.model_id || (/^image\/i\d+$/.test(input.model_id) ? input.model_id : "image/i17");
          const preview=input.type==="prompt-preview";
          if(preview && model_id!==input.model_id) throw Error("模型已切换，请重新打开画布。");
          const result=await zaikan(key,exec.signal).mcp("optimize_prompt",preview?{
            mode:"preview",model_id,edit:true,aspect_ratio:"source",prompt:input.prompt,
            reference_images:input.visuals?.length===2?2:1,visuals:input.visuals,
            expected_credits:input.expected_credits,idempotency_key:"canvas-"+input.draft,
          }:{mode:"quote",model_id,edit:true});
          return {kind:"success",text:JSON.stringify({...result,model_id,...(board&&{boardOnly:true})})};
        }
        if (input.type === "review") {
          const { args, layer } = fromEditor(input);
          const modern = input.protocol === 2;
          const { timeout, automatic, model } = policy(session);
          const review = await run(args, exec, layer, { prepare: true, automatic: !board && modern && automatic, board });
          if (review.status !== "review") return present(review);
          const expires = Date.now() + timeout;
          const entry = { id: input.draft, args, layer, model, review: { ...review, expires, board, draft:input.draft }, expires };
          drafts.put(session,entry);
          const reason = review.displayReason[input.lang === "en" ? "en" : "zh"];
          if (!modern) return { kind: "success", text: reason };
          return { kind: "success", text: JSON.stringify({ status: "review", expires, reason, credits: review.test ? 0 : review.credits, ...(board&&{boardOnly:true,model_id:review.model_id}) }) };
        }
        const active = drafts.current(session);
        const draft = active.get(input.draft);
        if (!draft || draft.id !== input.draft || draft.expires <= Date.now()) throw new Error("画布报价已过期，请重新确认。");
        active.delete(input.draft);
        if (input.type !== "confirm") return { kind: "success", text: "已取消，未提交。" };
        if (draft.review.board?.scope!==board?.scope) throw Error("画布已切换，请重新核对报价。");
        if (draft.review.board?.model_id!==board?.model_id || (!board && draft.model !== policy(session).model))
          throw Error("绘图模型已切换，请重新核对报价。");
        const { args, layer, review } = draft;
        const result = await run(args, exec, layer, review);
        return present(board?{...result,boardOnly:true}:result);
      } catch (error) {
        return { kind: "error", text: error instanceof SyntaxError ? "请从图片下方打开画布。" : error.message };
      }
    },
  });
}
