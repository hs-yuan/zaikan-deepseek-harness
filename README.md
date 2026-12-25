# zaikan-deepseek-harness

[![Listed on dsh-plugin.org](https://dsh-plugin.org/badges/listed.svg)](https://dsh-plugin.org/plugins/hs-yuan/zaikan-deepseek-harness)

Image generation, editing, and interactive canvas plugin (**v1.4.0**) for **DeepSeek Harness**, powered by [zaikan.design](https://zaikan.design).

- **One-line npm install**: `dsh plugin --profile web add dsh-zaikan-image` ([npm](https://www.npmjs.com/package/dsh-zaikan-image))
- **Download packaged plugin (includes compiled interactive canvas)**: [zaikan-deepseek-harness.zip](https://www.zaikan.design/integrations/zaikan-deepseek-harness.zip)
- **Create an API key**: [zaikan.design/agent](https://zaikan.design/agent)
- **Chinese guide**: [README.zh-CN.md](./README.zh-CN.md)

## Features (v1.4.0)

- **Visual prompt previews** use up to four thumbnails from the current message or canvas. You can edit a draft before generating.
- **Task diagnosis** checks whether an output is already available and suggests a next step without submitting again.

- **Generate & edit images in chat** — quotes credits first, with desktop inline confirmation cards and web per-request confirmation dialogs
- **Flexible approval modes** — choose per-request confirmation (default), session-only auto-submit, or global auto-submit with configurable expiration (default `300s`, range `1–86400s`)
- **Editable instructions** — customize default Agent drawing instructions in plugin settings (up to 6,000 chars), or tweak a single prompt directly inside the desktop confirmation card
- **Built-in diagnostics & fallback commands** — `/zaikan-check`, `/zaikan-manual`, `/zaikan-mode ask|session|default`, `/zaikan-submit cancel`
- **Continuous interactive canvas** — brush erasing, markup annotations, numbered pins (up to 10), background removal, aspect ratio changes (`1:1`, `16:9`, `9:16`, `4:3`, `3:4`, `21:9`), 4× upscale, deblur, white background, and text/watermark cleanup while keeping version history intact
- **Send images back to the current Agent** — click **Add to current chat** from either the chat card or canvas to insert a preview plus `ast_` asset/version reference straight into the composer
- **Balance, recent assets & model discovery** — ask in chat to check wallet balance, browse recent outputs, or list available models (default: GPT Image 2.6 `image/i17`, `1k`)
- **Free test mode** — supports `im_test_...` keys (returns simulated SVG, zero charge)

## Install

![Install zaikan image in DeepSeek Harness](https://raw.githubusercontent.com/hs-yuan/zaikan-deepseek-harness/main/assets/install-cli-en.png)

### Option 1: Install from npm (recommended)

```sh
dsh plugin --profile web add dsh-zaikan-image
```

### Option 2: Install from packaged zip

1. Download and unzip [zaikan-deepseek-harness.zip](https://www.zaikan.design/integrations/zaikan-deepseek-harness.zip).
2. In DeepSeek Harness, open **Plugins → Add plugin** and select the extracted `dsh-zaikan-image` folder (keep the folder on disk; it should directly contain `package.json` and `cordis.patch.yml`).

### Configure API key

3. Create an API key at [zaikan.design/agent](https://zaikan.design/agent):
   - Enable **`gen`** for image generation, markup, and annotations.
   - Enable **`clean`** if you also use background removal, erase, upscale, or cleanup tools.
4. Save the key under **Plugins → zaikan image** (or set `ZAIKAN_API_KEY` before launch). Never paste your key into chat prompts.

![Download plugin and create API key at zaikan.design/agent](https://raw.githubusercontent.com/hs-yuan/zaikan-deepseek-harness/main/assets/install-agent-page.png)

### Updating an existing install

For an npm installation in the web profile, run `dsh plugin --profile web add dsh-zaikan-image@latest`, then restart Harness. For a ZIP installation, follow the steps below.

1. Check the plugin folder path under **Plugins → Installed → zaikan image → Source info**.
2. Fully quit DeepSeek Harness and overwrite that folder with the new files (avoid nesting a second `dsh-zaikan-image/` directory).
3. Restart Harness — no need to recreate your API key.
4. Run `/zaikan-check` inside a main chat to confirm the loaded version (`1.4.0`), active approval mode, and any pending request (free, no uploads, no tasks created).

### CLI install

From the parent directory of `dsh-zaikan-image`:

```sh
dsh plugin --profile web add ./dsh-zaikan-image
```

## Choose an image model

Open **Drawing → Change** beside the composer. Search by name or ID and choose **Apply to chat**. Your selection applies to quotes, new images and generative canvas edits in this main chat. Cleanup actions still use their dedicated tools. A model change invalidates pending review cards. Selecting a model never grants permission to spend credits.

- `/zaikan-model list` shows available image models.
- `/zaikan-model image/i19` pins GPT Image 2.6 Detail for this session.
- `/zaikan-model default` lets the prompt choose the model again. New images default to GPT Image 2.6 if no model is specified.

The host clears chat overrides when it unloads the session or restarts. Both installation methods include the interactive canvas. The plugin does not select the language model or generate videos.

| Per-chat model picker | Drawing settings & approval mode |
| :---: | :---: |
| ![Per-chat model picker](https://raw.githubusercontent.com/hs-yuan/zaikan-deepseek-harness/main/assets/usage-models.png) | ![Drawing settings and approval mode](https://raw.githubusercontent.com/hs-yuan/zaikan-deepseek-harness/main/assets/usage-settings.png) |

## Usage & Interactive Canvas

### Refine a prompt before drawing

Attach an image and ask “Refine this prompt for a product photo. Keep the label and just show me the draft.” The plugin follows the model selected for the chat. It sends up to four thumbnails from your current message, each at most 512 pixels per side. Files on disk and earlier messages are excluded from automatic previews. Ask for “text only, ignore the images” to skip them.

On the canvas, enter the edit and click the wand. The preview uses the current version and any guide image. Review the text, apply it or undo it. Check the quoted credits for optimization. Generating the image is a separate action.

### Check a failed task

Ask “Check my task tsk_… before trying again” with the original ID. Open recovered results directly. If the outcome is uncertain, check again later. When a draft can be restored, review the settings and new quote before submitting.

### Generated result card in chat

Ask in chat to generate or edit an image. Once finished, the card shows the model, version, and credits charged, with quick actions to open the interactive canvas, send the image back to the current chat, or save a preview.

![In-chat generated result card](https://raw.githubusercontent.com/hs-yuan/zaikan-deepseek-harness/main/assets/usage-result.png)

### Interactive canvas & version history (v1.3.1)

Click **Open canvas** (or the preview image) to annotate, add numbered pins, remove backgrounds, brush-erase, change aspect ratios, or run follow-up edits while preserving version history.

![Interactive canvas in DeepSeek Harness desktop v1.3.1](https://raw.githubusercontent.com/hs-yuan/zaikan-deepseek-harness/main/assets/usage-canvas.png)

<p align="center">
  <img src="https://raw.githubusercontent.com/hs-yuan/zaikan-deepseek-harness/main/assets/usage-canvas-versions.png" alt="Compact canvas showing version history 4/4 and saved status" width="320" />
</p>

## Approval modes & slash commands

Default on first install is **ask every time** (`300s` timeout; expired requests cancel and never auto-submit).

| Goal | Action |
| --- | --- |
| Confirm credits & inputs every time | Select **Ask every time** in plugin settings, or run `/zaikan-mode ask` for the current session |
| Auto-submit only in this main session | Choose **Drawing → Auto in this chat → Apply to chat**, or run `/zaikan-mode session` |
| Auto-submit across all main sessions | Select **Auto-submit for all sessions** in plugin settings and save |
| Reset this session to global default | Choose **Drawing → Use plugin settings → Apply to chat**, or run `/zaikan-mode default` |

Other helpful commands:
- `/zaikan-check` — show loaded version, approval mode, and pending confirmation details
- `/zaikan-manual` — switch the current session to manual confirmation cards if popups do not appear
- `/zaikan-submit cancel` — cancel the pending confirmation card

> Auto-submit immediately uploads selected images/layers and charges credits according to the live quote. Set a daily spending cap on your API key first.

## Changelog

- **v1.4.0** adds visual prompt previews in chat and on the canvas, plus task diagnosis and recovery guidance.

- **v1.3.2** — Added `dsh-plugin.org` listing badge plus installation, model picker, approval settings, chat result, and canvas screenshots to the English and Chinese READMEs using absolute GitHub raw URLs for npm rendering.
- **v1.3.1** — Keep canvas controls clear of the desktop title bar when opening an image in chat. The canvas uses the full window in full-screen mode.
- **v1.3.0** — Pick models per chat, see the active submission policy and open the bundled canvas directly from a result. Both installation methods include the same editor.
- **v1.2.0** — Added session/global approval modes with expiration timeout, editable global & per-request drawing instructions, continuous canvas editing with version history switching, and **Add to current chat** image/version return flow.
- **v1.1.2** — Fixed desktop confirmation card visibility using in-session quoting and local per-request verification (`/zaikan-check`, `/zaikan-manual`, `/zaikan-submit cancel`), binding session, account, quote, and attachments.
- **v1.1.1** — Fixed full-permission Harness runs auto-rejecting system approval dialogs by switching to explicit per-request confirmation cards.
- **v1.1.0** — Added in-chat wallet balance and recent asset queries plus clearer model/status prompts.

## Pricing & billing

- Pay as you go, no monthly subscription. Purchased credits never expire.
- USD: `$1 = 400 credits` (from `$5` one-time via Creem) · CNY: `¥1 = 100 credits`.
- Failed or timed-out tasks automatically refund credits.
- Local reference images must live inside your session workspace (PNG, JPEG, or WebP, ≤10 MB each; or choose the last 1–5 chat images).
- Preview images inside chat are returned as tool results. For original resolution, open the original file or download from [zaikan.design/assets](https://zaikan.design/assets).
- Watermark removal is strictly for assets you own or are authorized to edit.

## License

MIT License — see [LICENSE](./LICENSE).

This project authorizes [DSH Plugin](https://dsh-plugin.org/) to list this repository and display its plugin information.
