window.__ModuleLoader__.load({
  id: "dsh-zaikan-image",
  factory(require) {
    const { createElement: h, useState, useEffect, useCallback, useRef } = require("react");
    const ns = "zaikan.image";
    const editorHtml = null;
    const ref = "ZAIKAN_API_KEY";
    const zh = {
      key: "再看 API Key", get: "获取密钥", save: "保存密钥", remove: "移除密钥",
      saved: "已配置，输入新密钥可替换", savedHint: "已保存。在对话里说「查下再看余额」或「画一张…」即可开始。", empty: "粘贴 im_test_… 或 im_live_…", invalid: "请粘贴再看密钥，无需 Bearer 前缀。",
      error: "无法更新密钥，请检查本机凭据服务。", help: "密钥由 Harness 保存。绘图和批注勾选「生成」，抠图、擦除和变清晰还需「清理」。",
      canvas: "打开画布", studio: "网站画布", failed: "画布操作未完成，请检查任务中心。",
      start: "再看 · 正在处理绘图请求", view: "打开原图", library: "再看资产库", unavailable: "预览暂不可用",
      quoted: "本次报价", cost: "点", demo: "测试图", ready: "绘图完成", preview: "保存预览图", models: "可用绘图模型",
      catalogLink: "模型与价格", refsCap: "参考图上限", transparent: "支持透明",
      balanceTitle: "再看点数余额", total: "总可用", paid: "充值点数", bonus: "体验点", bonusExpiry: "体验点到期", topup: "去充值",
      assetsTitle: "最近作品", assetsEmpty: "暂无最近作品。",
      check: "在主对话发送 /zaikan-check 查运行版本。没有确认框时，先单独发送 /zaikan-manual，再发起绘图。",
      review: "再看 · 待你确认", reviewHint: "仅最新一张卡有效，超时自动取消。",
      confirm: "确认提交", cancel: "取消", cancelled: "已取消，未上传、未扣点。", submitting: "正在处理，请勿重复提交…",
      expired: "确认已过期，请先查看任务记录。", done: "本次已提交，请查看下方结果。", lost: "暂时无法核实提交结果，请先查看再看任务中心。",
    };
    const en = {
      key: "Zaikan API key", get: "Get a key", save: "Save key", remove: "Remove key",
      saved: "Configured. Enter a new key to replace it", savedHint: "Saved. Try asking for your Zaikan balance or generating an image.", empty: "Paste im_test_… or im_live_…", invalid: "Enter a Zaikan key without the Bearer prefix.",
      error: "Check the Harness credential service and try again.", help: "Harness stores your key. Use Generate for images and pins. Add Clean for cutouts, erasing and upscaling.",
      canvas: "Open canvas", studio: "Web canvas", failed: "Could not complete the edit. Check your task center.",
      start: "Zaikan · Processing image request", view: "Open original", library: "Zaikan library", unavailable: "Preview unavailable",
      quoted: "Quote", cost: "credits", demo: "Test image", ready: "Image ready", preview: "Save preview", models: "Available image models",
      catalogLink: "Models & pricing", refsCap: "Max refs", transparent: "Transparent PNG",
      balanceTitle: "Zaikan balance", total: "Available", paid: "Paid", bonus: "Trial", bonusExpiry: "Trial expires", topup: "Top up",
      assetsTitle: "Recent assets", assetsEmpty: "No recent assets yet.",
      check: "Send /zaikan-check in your main chat to check the running version. For missing prompts, send /zaikan-manual before requesting a new image.",
      review: "Zaikan · Awaiting confirmation", reviewHint: "Only the latest review is valid. Expired requests are cancelled.",
      confirm: "Confirm once", cancel: "Cancel", cancelled: "Cancelled. No uploads or charges.", submitting: "Processing. Please do not resubmit.",
      expired: "Review expired. Check your tasks first.", done: "Submitted. See the result below.", lost: "Could not verify submission. Check Zaikan tasks before retrying.",
    };
    const row = { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 };
    const field = { borderRadius: 8, border: "1px solid #8996a966", padding: "8px 12px", color: "inherit", background: "transparent", font: "inherit" };
    const button = { ...field, cursor: "pointer" };
    const link = { color: "inherit", textDecoration: "underline", textUnderlineOffset: 3 };

    async function describe(credentials) {
      const response = await credentials.describe([ref]);
      if (!response.ok || !response.value[ref]) throw new Error("credentials.describe");
      return response.value[ref];
    }

    function Preferences({t, settings}) {
      const cn = t("canvas") === zh.canvas;
      const [entry, setEntry] = useState(null);
      const [mode, setMode] = useState(false);
      const [seconds, setSeconds] = useState("300");
      const [instructions, setInstructions] = useState("");
      const [note, setNote] = useState("");
      const [saving, setSaving] = useState(false);
      const unavailable = cn ? "无法读取配置，请检查 Harness 版本和设置权限。" : "Check your Harness version and settings access.";
      const load = useCallback(async () => {
        const reply = await settings.describe();
        const view = reply.ok && reply.value.namespaces.find(item => item.ns === "zaikan-image");
        if (!view) throw Error("settings");
        setEntry({...view,writable:reply.value.writable});
        setMode(view.value.autoSubmit === true);
        setSeconds(String(view.value.reviewSeconds ?? 300));
        setInstructions(view.value.instructions || "");
      }, [settings]);
      useEffect(() => { load().catch(() => setNote(unavailable)); }, [load, unavailable]);
      const valid = Number.isInteger(Number(seconds)) && +seconds >= 1 && +seconds <= 86400 && instructions.length <= 6000;
      const save = async () => {
        if (!entry?.writable || !valid || saving) return;
        setSaving(true);
        setNote("");
        try {
          const result = await settings.update(entry.ns, {autoSubmit:mode, reviewSeconds:Number(seconds), instructions}, entry.revision);
          if (!result.ok) throw Error("update");
          await load();
          setNote(cn ? "已保存。下次绘图将使用新设置。" : "Saved for the next drawing request.");
        } catch {
          setNote(cn ? "未保存。请重新打开设置，核对是否已在其他窗口修改。" : "Not saved. Reopen settings to check for conflicting changes.");
        } finally { setSaving(false); }
      };
      const pick = (auto,title) => h("label",{style:{...field,display:"flex",alignItems:"center",gap:7,
        background:mode===auto?"#5089e01a":"transparent",cursor:"pointer",padding:12}},
        h("input",{type:"radio",name:"zaikan-policy",checked:mode===auto,onChange:()=>setMode(auto)}),title);
      return h("section",{style:{display:"grid",gap:11,fontSize:14,padding:"16px 0",borderTop:"1px solid #8996a944"}},
        h("strong",null,cn?"提交方式":"Submission policy"),
        entry && h("fieldset",{disabled:!entry.writable||saving,style:{display:"grid",border:0,minWidth:0,padding:0,margin:0,gap:12}},
          h("div",{style:row},pick(false,cn?"每次确认":"Ask every time"),pick(true,cn?"所有会话自动提交":"Auto-submit in all chats")),
          mode && h("div",{role:"alert",style:{...field,background:"#e7a53018",lineHeight:1.6}},cn?
            "新任务将直接上传所选素材，按报价扣点。包括 Agent 发起的绘图和画布修改。建议在再看后台给密钥设置每日限额。" :
            "New requests can upload selected images and spend credits without another prompt. Set a daily key limit in Zaikan."),
          h("small",{style:{lineHeight:1.65}},cn?"只想当前会话自动提交？在对话输入框旁点「绘图」，选「仅此会话自动」，或单独发送 /zaikan-mode session。会话选择优先于全局设置。":
            "For one chat, choose Drawing → Auto in this chat, or send /zaikan-mode session. A chat override takes priority."),
          h("label",{style:row},cn?"确认有效期（秒）":"Review timeout (seconds)",
            h("input",{style:{...field,width:110},type:"number",min:1,max:86400,step:1,value:seconds,
              onChange:e=>setSeconds(e.target.value),"data-testid":"zaikan-seconds"})),
          h("small",null,cn?"1 至 86400 秒。超时取消，不自动扣点。":"1 to 86400 seconds. Expired approvals never spend credits."),
          h("label",{htmlFor:"zaikan-instructions",style:{fontWeight:600,marginTop:6}},cn?"给 Agent 的绘图指令":"Drawing instructions for the agent"),
          h("small",null,cn?"写下常用风格、构图和交付要求。内容会发给对话模型，请勿填写密钥。":"Set your style and output preferences. These go to the chat model. Never include keys."),
          h("textarea",{id:"zaikan-instructions",style:{...field,lineHeight:1.65,width:"100%",resize:"vertical",boxSizing:"border-box"},
            rows:11,maxLength:6000,value:instructions,onChange:e=>setInstructions(e.target.value)}),
          h("div",{style:row},
            h("button",{type:"button",onClick:()=>setInstructions(entry.base?.instructions??""),style:button},cn?"恢复默认指令":"Restore default instructions"),
            h("small",null,instructions.length+"/6000"),
            h("button",{type:"button",style:{...button,marginLeft:"auto",background:"#2563eb",color:"white",opacity:valid?1:.5},
              disabled:!valid,onClick:save},cn?"保存设置":"Save settings"))),
        h("span",{role:"status",style:{fontSize:13}},note));
    }

    function ChatMode({t,sessionId,commands}) {
      const cn = t("canvas") === zh.canvas;
      const dialog = useRef(null);
      const [busy,setBusy]=useState(false);
      const [notice,setNotice]=useState("");
      async function change(mode) {
        setBusy(true);
        try {
          const response=await commands.execute(sessionId,"/zaikan-mode "+mode,[]);
          if (!response.ok || response.value?.result?.kind!=="success") throw Error("mode");
          setNotice(response.value.result.text);
        } catch { setNotice(cn?"无法修改。请在主会话重试。":"Please try in the main chat."); }
        finally { setBusy(false); }
      }
      return h("div",null,
        h("button",{type:"button",style:{...button,fontSize:12,padding:"4px 8px",whiteSpace:"nowrap"},
          onClick:()=>{setNotice("");dialog.current?.showModal()}},cn?"绘图":"Drawing"),
        h("dialog",{ref:dialog,style:{maxWidth:"min(400px,92vw)",border:"1px solid #8996a955",background:"Canvas",color:"CanvasText",
          margin:"auto",borderRadius:20,padding:22,fontSize:14,lineHeight:1.65}},
          h("div",{style:{display:"grid",gap:12}},
            h("strong",{style:{fontSize:17}},cn?"此会话的绘图权限":"Drawing in this chat"),
            h("span",null,cn?"自动提交会直接上传所选图片并扣点，仅对后续请求有效。重新加载会话后跟随全局设置。":
              "Auto-submit uploads selected images and spends credits. Applies to future requests until this session is reloaded."),
            ...[["ask","每次确认","Ask every time"],["session","仅此会话自动","Auto in this chat"],["default","跟随插件全局设置","Use plugin settings"]].map(([mode,label,enLabel])=>
              h("button",{key:mode,type:"button",disabled:busy,style:button,onClick:()=>change(mode)},cn?label:enLabel)),
            notice&&h("small",{role:"status"},notice),
            h("button",{type:"button",style:{...button,background:"#2563eb",color:"#fff"},onClick:()=>dialog.current.close()},cn?"完成":"Done"))));
    }

    function Settings({ t, credentials, settings }) {
      const [info, setInfo] = useState();
      const [key, setKey] = useState("");
      const [error, setError] = useState("");
      const [notice, setNotice] = useState("");
      const [busy, setBusy] = useState(false);
      useEffect(() => {
        let active = true;
        describe(credentials).then(result => {
          if (active) setInfo(result);
        }).catch(() => { if (active) setError(t("error")); });
        return () => { active = false; };
      }, [credentials]);
      async function update(remove) {
        const value = key.trim();
        if (!remove && !/^im_(test|live)_[\w-]+$/.test(value)) return setError(t("invalid"));
        setBusy(true);
        setError("");
        setNotice("");
        try {
          const response = remove ? await credentials.unset(ref) : await credentials.set(ref, value);
          if (!response.ok) throw new Error("credentials.write");
          setKey("");
          setInfo(await describe(credentials));
          if (!remove) setNotice(t("savedHint"));
        } catch {
          setError(t("error"));
        } finally {
          setBusy(false);
        }
      }
      return h("div", null, h("form", {
        onSubmit: e => { e.preventDefault(); if (!busy && info?.writable && key) void update(false); },
        style: { display: "grid", gap: 10, margin: "16px 0", fontSize: 14 },
      },
      h("div", { style: row },
        h("label", { htmlFor: "zaikan-key", style: { fontWeight: 600 } }, t("key")),
        h("a", { href: "https://zaikan.design/agent", target: "_blank", rel: "noreferrer", style: link }, t("get")),
        h("a", { href: "https://zaikan.design/models", target: "_blank", rel: "noreferrer", style: link }, t("catalogLink"))),
      h("div", { style: row },
        h("input", {
          id: "zaikan-key", autoComplete: "off", type: "password", spellCheck: false,
          value: key, onChange: e => setKey(e.target.value), disabled: busy || !info?.writable,
          placeholder: t(info?.configured ? "saved" : "empty"), style: { ...field, flex: "1 1 230px", minWidth: 0 },
        }),
        h("button", { type: "submit", disabled: busy || !key.trim() || !info?.writable,
          style: { ...button, color: "white", background: "#265dba", opacity: key.trim() ? 1 : 0.55 } }, t("save")),
        info?.source === "file" && h("button", { type: "button", disabled: busy || !info.writable, onClick: () => update(true), style: button }, t("remove"))),
      h("span", { role: "status", style: { opacity: 0.85, fontSize: 13 } }, error || notice || t("help")),
      h("span", { style: { fontSize: 13 } }, t("check"))), h(Preferences, {t,settings}));
    }

    function ImageView({ t, image, loadImage, onOpen }) {
      const [src, setSrc] = useState();
      useEffect(() => {
        let active = true;
        loadImage(image).then(url => { if (active) setSrc(url); }).catch(() => { if (active) setSrc(null); });
        return () => { active = false; };
      }, [image.attachmentId, loadImage]);
      if (!src) return src === null ? t("unavailable") : null;
      return h(onOpen ? "button" : "a", onOpen ? { type:"button",title:t("canvas"),style:{cursor:"zoom-in",width:"fit-content",maxWidth:"100%",padding:0,border:0,background:"transparent"},onClick:onOpen } :
        { href: src, download: "zaikan." + image.mediaType.split("/")[1], title: t("preview") },
        h("img", { src, alt: image.name ?? t("ready"), style: { display: "block", maxWidth: "100%", maxHeight: 450, borderRadius: 12 } }));
    }

    function readResult(block) {
      const text = block.content.filter(x => x.type === "text").map(x => x.text).join("\n");
      try { return JSON.parse(text); } catch { return { message: text }; }
    }

    async function imageBytes(loadImage, image) {
      const url = await loadImage(image);
      if (!url || !/^(blob:|data:image\/)/.test(url)) throw Error("preview");
      const blob = await (await fetch(url)).blob();
      if (!/^image\/(png|jpe?g|webp|gif)$/.test(blob.type) || !blob.size) throw Error("image");
      return blob;
    }

    // Reuse the current chat's own attachment store and input machine. Never
    // replace the user's typed text or send a message on the user's behalf.
    async function attachToDraft(sessions, sessionId, entry, loadImage) {
      const scope = sessions?.scope(sessionId);
      const conversation = scope?.get("conversation");
      const composer = conversation?.input.for(scope);
      const binding = sessions?.binding(sessionId);
      if (!composer || !binding || !conversation.createDrafts) throw Error("composer");
      const blob = await imageBytes(loadImage, entry.image);
      if (binding !== sessions.binding(sessionId) || sessions.scope(sessionId) !== scope) throw Error("changed");
      const file = new File([blob], "zaikan-" + entry.asset_id + "-v" + entry.version + "." + blob.type.split("/")[1], {type:blob.type});
      const upload = binding.session.getSnapshot().subagent === null;
      const drafts = conversation.createDrafts(sessionId, [file], upload);
      let added = false;
      try {
        added = drafts.length === 1 && composer.addAttachments([drafts[0].id]);
        if (!added) throw Error("busy");
      } finally {
        if (!added) conversation.releaseDraftAttachments(drafts);
      }
      // A quote preserves the full-resolution reference without editing existing text.
      try {
        composer.insertQuote?.("Zaikan · asset_id=" + entry.asset_id + " · base_version=" + entry.version);
        composer.focus();
      } catch { /* The attachment has already been added. Never add it twice. */ }
    }

    function CanvasButton({ data, image, loadImage, sessionId, commands, sessions, openFile, t }) {
      const [status, setStatus] = useState("");
      const [busy, setBusy] = useState(false);
      const active = useRef(null);
      const cn = t("canvas") === zh.canvas;
      const initial = { ...data, image, version: data.version || 1 };
      const failed = cn ? "暂时不能加入输入框，请在原会话重试，或保存预览后作为附件添加。" :
        "Cannot add to this chat. Retry in the original chat or attach the saved preview.";
      async function attach(entry) {
        await attachToDraft(sessions,sessionId,entry,loadImage);
        setStatus(cn ? "已加入输入框，补充说明后发送即可。" : "Added to the composer. Add a note and send when ready.");
      }
      useEffect(() => () => active.current?.(), [sessionId]);
      async function open() {
        if (active.current) return;
        setStatus("");
        const dialog = document.createElement("dialog");
        const frame = document.createElement("iframe");
        const channel = new MessageChannel();
        const versions = new Map([[initial.version, initial]]);
        let pending = false;
        let draft;
        let disposed = false;
        function close() {
          if (disposed) return;
          disposed = true;
          channel.port1.close();
          dialog.close();
          dialog.remove();
          active.current = null;
        }
        active.current = close;
        try {
          const blob = await imageBytes(loadImage, image);
          if (disposed) return;
          dialog.setAttribute("aria-label", t("canvas"));
          dialog.style.cssText = "margin:0;padding:0;border:0;background:#141516;position:fixed;inset:0;width:100vw;max-width:none;height:100dvh;max-height:none;overflow:hidden;color-scheme:dark";
          dialog.oncancel = event => { event.preventDefault(); if (!pending) close(); };
          frame.setAttribute("sandbox", "allow-scripts");
          frame.title = t("canvas");
          frame.style.cssText = "display:block;width:100%;height:100%;border:0";
          frame.onload = () => frame.contentWindow.postMessage({
            image:blob,version:initial.version,model:initial.model_id,lang:cn?"zh":"en",
          }, "*", [channel.port2]);
          const send = message => { if (!disposed) channel.port1.postMessage(message); };
          channel.port1.onmessage = async ({ data: message }) => {
            if (!message || disposed) return;
            if (message.type === "close") return close();
            if (pending) return;
            const entry = versions.get(message.version);
            if (message.type === "download" && entry) {
              try {
                const link = document.createElement("a");
                link.href = await loadImage(entry.image);
                if (disposed || !/^(blob:|data:image\/)/.test(link.href)) return;
                link.download = "zaikan-" + entry.asset_id + "-v" + entry.version + "." + entry.image.mediaType.split("/")[1];
                link.click();
              } catch { send({error:t("unavailable")}); }
              return;
            }
            if (message.type === "original" && entry?.original_path && openFile) return openFile(entry.original_path);
            if (message.type === "attach" && entry) {
              pending = true;
              try { await attach(entry);close(); }
              catch { send({error:failed}); }
              finally { pending=false; }
              return;
            }
            const review = message.type === "submit";
            if (review ? !entry : !draft || !["confirm", "cancel"].includes(message.type)) return;
            pending = true;
            try {
              if (review) draft = crypto.randomUUID();
              const input = review ? {
                ...message.payload, type:"review", protocol:2, draft, lang:cn?"zh":"en",
                asset_id:entry.asset_id, base_version:entry.version,
              } : { type:message.type, draft };
              if (!sessions.binding(sessionId)) throw Error("session closed");
              const reply = await commands.execute(sessionId, "/zaikan-edit " + JSON.stringify(input), []);
              if (disposed) return;
              const result = reply.ok && reply.value?.result;
              if (result?.kind !== "success") return send({error:result?.text || t("failed")});
              if (message.type === "cancel") return send({cancelled:true});
              const value = JSON.parse(result.text);
              if (review && value.status === "review") {
                return send({review:value.reason,expires:value.expires,credits:value.credits});
              }
              if (value.status !== "succeeded" || !value.image || value.asset_id !== data.asset_id ||
                  !Number.isSafeInteger(value.version) || value.version < 1) {
                return send({error:cn?"任务已完成，请在对话中查看结果，勿重复提交。":"Check the completed result in chat. Do not submit again."});
              }
              draft = null;
              versions.set(value.version,value);
              const updated = await imageBytes(loadImage,value.image);
              send({image:updated,version:value.version,model:value.model_id,credits:value.credits});
            } catch {
              send({error:t("lost")});
            } finally {
              pending = false;
            }
          };
          frame.srcdoc = editorHtml;
          dialog.appendChild(frame);
          document.body.appendChild(dialog);
          dialog.showModal();
        } catch {
          close();
          setStatus(t("unavailable"));
        }
      }
      return h("div",{style:{display:"grid",gap:9}},
        h(ImageView,{image,loadImage,t,onOpen:open}),
        h("div",{style:{...row,gap:8}},
          h("button",{type:"button",disabled:busy,style:{...button,borderRadius:22,background:"#2760cb",color:"#fff"},onClick:open},t("canvas")),
          h("button",{type:"button",disabled:busy,style:{...button,borderRadius:22},onClick:async()=>{
            if(busy)return;
            setBusy(true);
            try{await attach(initial);}catch{setStatus(failed);}finally{setBusy(false);}
          }},cn?"加入当前会话":"Add to chat")),
        status && h("span",{role:"status",style:{fontSize:13}},status));
    }

    function ReviewCard({ t, data, commands, sessionId }) {
      const [status, setStatus] = useState("");
      const [prompt, setPrompt] = useState(data.prompt || "");
      const [expired, setExpired] = useState(() => Date.now() >= data.expires_at);
      const used = useRef(false);
      useEffect(() => {
        const timer = setTimeout(() => setExpired(true), Math.max(0, data.expires_at - Date.now()));
        return () => clearTimeout(timer);
      }, [data.expires_at]);
      async function decide(action) {
        if (used.current || expired) return;
        used.current = true;
        setStatus(t("submitting"));
        try {
          const edit = action === "confirm" && data.prompt && prompt.trim() !== data.prompt;
          const args = edit ? "edit " + data.draft_id + " " + JSON.stringify(prompt.trim()) : action + " " + data.draft_id;
          const reply = await commands.execute(sessionId, "/zaikan-submit " + args, []);
          const result = reply.ok && reply.value?.result;
          setStatus(result?.kind === "success" ? t(action === "confirm" ? "done" : "cancelled") : result?.text || t("lost"));
        } catch {
          setStatus(t("lost"));
        }
      }
      return h("section", { style: { display: "grid", gap: 10, padding: 14, margin: "10px 0", fontSize: 14,
        border: "1px solid #5484dc66", borderRadius: 14, background: "#5484dc0b", overflowWrap: "anywhere" } },
        h("strong", null, t("review")),
        h("div", { style: { whiteSpace: "pre-wrap", maxHeight: 200, overflowY: "auto" } },
          (data.summary || data.displayReason)[t("canvas") === zh.canvas ? "zh":"en"]),
        data.prompt && h("textarea",{value:prompt,rows:4,maxLength:2000,disabled:!!status||expired,
          "aria-label":t("canvas")===zh.canvas?"本次绘图指令":"Prompt for this image",
          style:{...field,width:"100%",boxSizing:"border-box",lineHeight:1.6,resize:"vertical"},onChange:e=>setPrompt(e.target.value)}),
        !expired && !status && h("small",null,(t("canvas")===zh.canvas?"确认截止 ":"Review by ")+new Date(data.expires_at).toLocaleString()),
        h("span", { role: "status", style: { fontSize: 13 } }, status || t(expired ? "expired" : "reviewHint")),
        !status && !expired && h("div", { style: row },
          h("button", { type: "button", style: button, onClick: () => decide("cancel") }, t("cancel")),
          h("button", { type: "button", disabled: !!data.prompt && !prompt.trim(), style: { ...button, color: "white", background: "#265dba" }, onClick: () => decide("confirm") },
            t("confirm") + " · " + data.credits + " " + t("cost"))));
    }

    function ToolView({ t, phase, block, openFile, loadImage, sessionId, commands, sessions }) {
      if (phase !== "result") return h("span", { role: "status" }, t("start"));
      const data = readResult(block);
      if (data?.status === "awaiting_confirmation" && commands && sessionId) {
        return h(ReviewCard, { key: data.draft_id, t, data, commands, sessionId });
      }
      if (data?.models) return h("details", null, h("summary", null, t("models") + "（" + data.models.length + "）"),
        data.models.map(m => h("div", { key: m.model_id, style: { padding: "4px 0", fontSize: 13 } }, [
          m.name,
          m.model_id,
          m.quality?.join(" / "),
          m.max_references > 0 ? t("refsCap") + " " + m.max_references : null,
          m.transparent ? t("transparent") : null,
        ].filter(Boolean).join(" · "))));
      if (data?.status === "balance") return h("section", { style: { display: "grid", gap: 6, padding: "8px 0", fontSize: 14 } },
        h("strong", null, t("balanceTitle") + " · " + data.total_credits + " " + t("cost")),
        h("span", { style: { fontSize: 13, opacity: 0.85 } }, [
          t("paid") + " " + data.paid_credits + " " + t("cost"),
          t("bonus") + " " + data.bonus_credits + " " + t("cost"),
          data.bonus_expires_at ? t("bonusExpiry") + " " + String(data.bonus_expires_at).slice(0, 10) : null,
        ].filter(Boolean).join(" · ")),
        h("div", { style: row },
          h("a", { href: "https://zaikan.design/#pricing", target: "_blank", rel: "noreferrer", style: link }, t("topup")),
          h("a", { href: "https://zaikan.design/models", target: "_blank", rel: "noreferrer", style: link }, t("catalogLink"))));
      if (data?.status === "assets") return h("section", { style: { display: "grid", gap: 6, padding: "8px 0", fontSize: 13 } },
        h("strong", null, t("assetsTitle") + "（" + (data.items?.length ?? 0) + "）"),
        !data.items?.length ? h("span", null, t("assetsEmpty")) : data.items.map(item =>
          h("div", { key: item.asset_id, style: row },
            h("span", null, [item.asset_id, "v" + (item.version ?? 1), item.model_id].filter(Boolean).join(" · ")),
            item.canvas_url && h("a", { href: item.canvas_url, target: "_blank", rel: "noreferrer", style: link }, t("studio")))));
      if (data?.status === "quoted") return h("span", null, t("quoted") + " · " + data.model_id + " · " + data.credits + " " + t("cost"));
      if (data?.status !== "succeeded") return h("span", null, [data?.message, data?.error, data?.task_id, data?.canvas_url].filter(Boolean).join(" "));
      const image = block.content.find(x => x.type === "image")?.attachment;
      return h("section", { style: { display: "grid", gap: 10, padding: "10px 0", fontSize: 14 } },
        h("strong", null, [t(data.test ? "demo" : "ready"), data.model_id, data.version && "v" + data.version, data.credits + " " + t("cost")].filter(Boolean).join(" · ")),
        image && data.asset_id && editorHtml && sessionId && commands
          ? h(CanvasButton, { key:image.attachmentId, data, image, loadImage, sessionId, commands, sessions, openFile, t })
          : image ? h(ImageView, { key: image.attachmentId, image, loadImage, t }) : data.message,
        h("div", { style: row },
          data.original_path && openFile && h("button", { type: "button", style: button, onClick: () => openFile(data.original_path) }, t("view")),
          data.canvas_url && h("a", { href: data.canvas_url, target: "_blank", rel: "noreferrer", style: link }, t("studio")),
          h("a", { href: "https://zaikan.design/assets", target: "_blank", rel: "noreferrer", style: link }, t("library"))));
    }

    // Completed calls fold away. Keep confirmations, failures and images visible.
    const drawings = {
      kind: "zaikan-drawings",
      match(event) {
        if (event.type === "turn/start") return { id: String(event.data.turn), role: "start" };
        if (event.type === "tool/result" || (event.type === "tool/call" && ["zaikan_image", "zaikan_canvas"].includes(event.data.name))) {
          return { id: String(event.data.turn), role: "update" };
        }
        return null;
      },
      start: (_, { event }) => ({ turn: event.data.turn, calls: [], results: [] }),
      update({ state }, { event }) {
        if (event.type === "tool/call") return { ...state, calls: [...state.calls, event.data.callId] };
        const message = event.data.message;
        if (!state.calls.includes(message.source.callId) || message.isError ||
            !["succeeded", "awaiting_confirmation", "cancelled"].includes(readResult(message)?.status)) return state;
        return { ...state, results: [...state.results, message] };
      },
      buildLocationData({ state }, scope, previous) {
        if (scope !== "turn" || !state?.results.length) return null;
        if (previous?.value === state.results) return previous;
        return { kind: "turn", turn: state.turn, key: "zaikan-drawings", value: state.results };
      },
    };

    function CommandView({ node, t, sessionId, imageUrl, commands, sessions }) {
      const loadImage = useCallback(image => imageUrl(sessionId, image), [sessionId, imageUrl]);
      const result = node.outcome;
      if (!result) return h("small", {role:"status"}, t("start"));
      const text = result.text || "";
      if (result.kind === "success" && text.startsWith("{")) {
        let value;
        try { value = JSON.parse(text); } catch { return h("small",null,t("lost")); }
        if (value.status === "review") return h("small", null, t("quoted")+" · "+value.credits+" "+t("cost"));
        if (value.status === "succeeded") {
          const { image, ...summary } = value;
          const content = [{type:"text",text:JSON.stringify(summary)}];
          if (image) content.push({type:"image",attachment:image});
          return h(ToolView, { t, loadImage, block:{content}, phase:"result", sessionId, commands, sessions });
        }
      }
      return h("small", {style:{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}, text);
    }

    function Gallery({ t, turn, openFile, sessionId, imageUrl, commands, sessions }) {
      const loadImage = useCallback(image => imageUrl(sessionId, image), [sessionId, imageUrl]);
      return turn.data.get(drawings.kind)?.map(block => h(ToolView, {
        key: block.source.callId, t, openFile, loadImage, block, phase: "result", sessionId, commands, sessions,
      })) ?? null;
    }

    return {
      inject: ["sessions", "remote.settings", "slots", "locale", "remote", "remote.credentials", "remote.commands", "uiConversation"],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(ns, { zh, en }), "zaikan: locale");
        ctx.uiConversation.events.register(drawings);
        const inject = sessionId => ({ commands: ctx.remote.commands, sessions: ctx.sessions, ...(sessionId && {sessionId}) });
        const withImage = id => ({ ...inject(id), imageUrl: (sessionId, image) => ctx.uiConversation.imageUrl(sessionId, image) });
        for (const key of ["zaikan-submit", "zaikan-edit"]) {
          ctx.slots.inject("conversation.chat.commandview", () => ctx.slots.register({
            name:"conversation.chat.commandview", key, locale:ns, inject:withImage,
          }, CommandView));
        }
        ctx.slots.inject("conversation.chat.turnTail", () => ctx.slots.register({
          name: "conversation.chat.turnTail", id: "dsh-zaikan-image", locale: ns,
          inject: withImage,
        }, Gallery));
        ctx.slots.inject("plugins.bundle.config", () => ctx.slots.register({
          name: "plugins.bundle.config", key: "dsh-zaikan-image", locale: ns,
          inject: () => ({ credentials: ctx.remote.credentials, settings: ctx.remote.settings }),
        }, Settings));
        ctx.slots.inject("conversation.input.left", () => ctx.slots.register({
          name:"conversation.input.left",id:"zaikan-mode",locale:ns,order:60,
          inject:sessionId=>({sessionId,commands:ctx.remote.commands}),
        }, ChatMode));
        for (const key of ["zaikan_image", "zaikan_canvas"]) {
          ctx.slots.inject("tool.call.toolview", () => ctx.slots.register({
            name: "tool.call.toolview", key, locale: ns, inject,
          }, ToolView));
        }
      },
    };
  },
});
