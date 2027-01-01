# Zaikan Studio for DeepSeek Harness (1.18.4)

[![Listed on dsh-plugin.org](https://dsh-plugin.org/badges/listed.svg)](https://dsh-plugin.org/plugins/hs-yuan/zaikan-deepseek-harness)

Drag thumbnails or handles under **References** to reorder inputs (on mobile, drag the handle directly or long-press a thumbnail; tap to preview full-size).

Click **Brush** next to the chat composer, sketch, and click **Attach** to flatten visible layers into one PNG (preserving text and arrows without auto-sending; toggleable in **Settings → Zaikan**).

Generate images and videos in chat, or click **Zaikan → My Projects** to continue editing existing works. The package name remains `dsh-zaikan-image`, and existing images can still be refined in **Single-image retouch**.
Select a work and click the branch icon for **Creative trail**. See input versions in order, frame times and branches. Choose **Compare A/B** for two images or two clips made with the same inputs, order and roles. Navigation and comparison never submit a job or spend credits.

> Note: Website ZIP (**1.18.4**, with the latest sketch tools) and npm (**1.16.0**) are released separately. Back up your plugin directory before updating.

## Works view, Infinite canvas, and Cross-device Handoff

Within the same project, click **Works view** or **Infinite canvas** at the top (highlighted in blue). Mobile defaults to Works view; desktop defaults to Infinite canvas.

- **Works view**: Browse images and videos one at a time, switch via bottom thumbnails, expand **Works**, or use **Multi** to pick ordered references.
- **Infinite canvas**: Arrange cards freely, compare layouts, check lineage, and continue with **Edit** or **Animate**.
- Both views share selected versions, models, prompts, reference order, notes, and tasks without regenerating, uploading, or charging credits. Before closing a project on this device, choose **Save and return** for any un-uploaded local assets.

**Use Handoff only when switching devices, switching chats, or handing work to an Agent.** Switching views inside the same project needs no handoff.

1. Select works and click **Handoff → Start handoff**. Verify versions, reference order, and draft proposals, then save a new handoff record. Only selected works, notes, and drafts with their dependencies are included (local drafts, sticky notes, and board layout stay local). Temporary images or audio must be removed or replaced with durable assets first.
2. Open the record under **Handoff** on another device with the same account to preview, or copy instructions for an authorized Agent (`save_project`, `list_projects`, `get_project`). Handoffs pin exact versions without extending storage retention.
3. Re-check models, references, and quotes before generating. Creating or opening a handoff never charges credits. Manage or delete handoff records on [www.zaikan.design](https://www.zaikan.design/studio?view=project&handoff=open).


[Get an API key](https://www.zaikan.design/agent) · [Models and pricing](https://www.zaikan.design/models) · [Asset library](https://www.zaikan.design/assets) · [Download ZIP](https://www.zaikan.design/integrations/zaikan-deepseek-harness.zip)

## Install or update

Choose one installation method for the Harness profile you use.

**npm** — Website ZIP (`1.18.4`, including the latest sketch tools) and npm (`1.16.0`) are released independently. Back up your install folder before updating, or run the npm command on your web profile:

```sh
dsh plugin --profile web add dsh-zaikan-image@latest
```

**ZIP** — Extract the website download to a permanent location. In **Plugins → Add plugin**, choose the `dsh-zaikan-image` folder containing `package.json` and `cordis.patch.yml`. Keep this folder in place. For a local CLI installation, run `dsh plugin --profile web add ./dsh-zaikan-image` from its parent directory.

To update a ZIP installation, check the existing folder under **Plugins → Installed → Source info**. Quit Harness, replace the files inside that folder, and restart the same profile. Avoid creating a second nested plugin folder.

1. Create a Zaikan API key. Enable **Generate** for images and annotations, **Video** for video generation, and **Clean** for cutouts, watermark removal and upscaling. Consider setting a daily limit.
2. Open **Settings → Zaikan** or **Plugins → Zaikan Studio**, enter your key, click **Test key** to verify available credits without saving/replacing or charging, then save. Leave the input blank to test an already-saved key. Alternatively, set `ZAIKAN_API_KEY` before starting Harness. Keep credentials out of chat.
3. Restart the profile and send `/zaikan-check` by itself in a main chat. Website ZIP should show **1.18.4** (npm shows **1.16.0**); check the current models and approval policy. This local check uploads nothing and uses no credits.

## Make a poster and animate it

Try asking, “Quote a 9:16 poster of a small hillside station at dawn. Keep the title ‘Next stop, spring’ exactly as written. Price only.” Ask to generate it when ready. To work visually, open **Zaikan Studio → Infinite canvas** beside the composer.

1. **Set the scene.** Choose **Image**, a model, a ratio and quality. Write the prompt or select an existing work from **Library**, which lists up to 20 recent items. **Upload → Select and upload** immediately uploads the selected files to Zaikan for 2 hours. Each PNG, JPEG or WebP can be up to 10 MB. Each MP4 can be up to 20 MB. Generation has a separate review.
2. **Explore two ideas.** Choose **Save draft**, change dawn to sunset, then save a second draft. Keep up to eight drafts during this visit. Open **Drafts**, select the ideas to generate, and choose **Review price**. Check each model, prompt, input order, settings and the total before selecting **Confirm generation**. Selected jobs are submitted individually. Saving drafts or dismissing a quote starts no generation.
3. **Compare results.** Select one card, choose **Compare**, then pick a second card. **Reuse settings** starts another variation. Lines show which inputs led to a result. Moving a card leaves input order intact. Removing a card leaves the library file in place.
4. **Animate the image.** Choose **Animate** on the preferred poster. When other inputs are present, choose whether to replace them or add the poster alongside them. Try “A train rolls in slowly. Keep the camera fixed and preserve the lettering on the platform sign.” Check resolution, ratio, duration and the total clip price. To start on that exact image, select a compatible model and enable **Keyframes**.
5. **Continue from a frame.** Pause the clip and choose **Capture frame**. The frame stays on this board until you select **Upload only this frame**. Once uploaded, use it as a reference for an image or a new shot. Choose **Full clip** to use the whole video with a compatible model.
6. **Return to chat.** Select a saved card and choose **Add to chat**. This inserts only the media type, asset ID and version into your existing draft. Return to chat, add instructions such as “Use this revision and switch to a slow camera push,” and send it yourself.

Choose **Edit** to work from a particular image. Choose **Add reference** or use **Multi** to pick cards in order. The arrows in **References** change their order. You can remove one input or clear them all. In keyframe mode, supply a first frame and optionally a last frame. Use a separate draft for ordinary references. Each model has its own limits for reference counts, clip lengths, ratios and output duration.

Select the wand to optimize a prompt. **Image to prompt** uses thumbnails of selected reference images to draft a description. Check the preview and apply or undo it. The buttons show the applicable credits. Image and video generation have separate approval steps.

Select **Mark** to draw arrows, outline areas or add text to a local copy. To generate from it, upload the copy. For localized AI edits, open **Tools → Retouch** and check the image version. Confirm the price and choose **Return to board** to bring the revision back to its source.

Each result card shows the available model, prompt and time. Select its caption to copy the full prompt or reuse it. Add tags and search under **History**. If a prompt was never recorded or is unavailable, the board leaves it unknown.

Scroll to zoom. Drag empty space or hold the middle mouse button and drag to pan. Use two fingers to zoom and pan on a touch screen. Double-click an image to inspect it. The zoom percentage resets the view to 100%. **Fit all** brings the cards back into view.

## Choose models and review spending

Open **Zaikan**, set the image and video models separately, then choose **Apply to chat**. Chat quotes and requests use the pinned model for that medium. Generative edits follow the image choice. Cleanup operations use dedicated tools. On the infinite canvas, you can choose another model for an individual draft. These choices leave the Harness chat model unchanged.

| Send in a main chat | Effect |
| --- | --- |
| `/zaikan-model list` or `/zaikan-video-model list` | Show the current image or video catalog |
| `/zaikan-model image/i19` | Pin GPT Image 2.6 Detail if available |
| `/zaikan-video-model video/v52` | Pin a video model using its current catalog ID |
| `/zaikan-model default` or `/zaikan-video-model default` | Follow the prompt again for that medium. New chat images default to GPT Image 2.6 |
| `/zaikan-mode ask` | Review each chat image and single-image edit |
| `/zaikan-mode session` | Auto-submit chat images and single-image edits in this main chat |
| `/zaikan-mode default` | Follow the global image approval setting |

The default is to ask each time. On desktop, approve the matching review card. In the web client, choose **Confirm once** and submit. Each card has an independent, one-use approval. If approval dialogs are unavailable, send `/zaikan-manual` by itself before making a new request. Use `/zaikan-check` to inspect pending cards and their one-time commands. Only run the command corresponding to the request you approve. Never share the confirmation code.

Under **Plugins → Zaikan Studio**, set the global image policy and a review deadline from 1 to 86,400 seconds. The default is 300 seconds. Chat overrides take priority until the host unloads that session or restarts.

**Auto-submit uploads selected images and layers and can spend credits immediately. Every video and every infinite canvas submission requires explicit approval.** Catalog prices are examples. Review the quoted total for the chosen inputs and duration, especially for per-second models. An expired quote, price change or account switch requires a new review.

## Refine one image

Click a chat image preview or **Open canvas** to use the single-image editor. You can also attach a picture and ask Zaikan to open it. Select a version, describe the change and submit. Each completed edit creates a revision. Use markup, shapes, text, arrows and up to ten regional comments to specify where to edit. Or mask an area and enter a repaint prompt. Other actions include background removal, reframing, white background, removing text or watermarks, upscaling and deblurring. Only edit content you have permission to use.

- The single-image editor and chat image controls can add a **preview plus a revision reference** to the composer. Review it before sending. Use the infinite canvas for an ID-only reference.
- For an image prompt draft, ask “Polish this prompt only. Do not generate.” The optimizer can use up to four thumbnails from your current message. Ask for text only to skip them. The single-image editor’s wand can use the current picture and annotation thumbnails. Preview, apply or undo a suggestion. Prompt optimization and generation are priced separately.
- Edit the agent instructions in plugin settings. Up to 6,000 characters go to the chat model. Keep secrets and private information out of these instructions.
- For chat images, choose one source per request. Use supported images from the workspace, one to five images attached to the current user message, or existing Zaikan asset IDs. Include the selected revision when continuing an older result.

## Tasks, recovery and privacy

You can return to chat after submission. Reopen the same board and select an entry under **Tasks** to locate its card. If progress is unavailable, choose **Check status** or ask the agent to check the original `tsk_` ID. If the task ID has yet to arrive, keep the original card so it can look up that submission. **Never generate again just to check progress.** On an explicit failure, ask for a diagnosis and check delivery and credit adjustments before choosing **Use settings** to prepare a new quote. Closing the canvas does not cancel accepted jobs.

The board stores its layout, asset revisions, task references and selected settings locally by chat and key. To keep prompts, local annotations, frames, available original uploads and draft proposals across sessions, explicitly choose **History → Checkpoints → Save checkpoint**. Checkpoints stay on this device. They do not extend cloud retention. After two hours, re-upload the saved local copy to use it as a new reference. Restoring a checkpoint does not resubmit tasks. Download irreplaceable originals separately. Changing devices or keys, or clearing local storage, can hide the previous layout. Find originals and retention dates in your Zaikan library. Use **Reload file** to refresh expired media links.

Live keys beginning with `im_live_` create real jobs. Test keys beginning with `im_test_` return simulated results and can still upload selected files. Chat image previews may reach your chat model. **The video tool generates media and provides no video analysis.** A board reference does not send the full video to the chat model. If your model cannot view clips, attach selected stills or describe the intended motion yourself.

To uninstall, remove the saved key in plugin settings and uninstall the plugin. To revoke access, disable or delete that key on the [Zaikan Agent page](https://www.zaikan.design/agent).

## Create a shot sequence from one reference

- Write notes, goals, and product/character labels in **Projects**, then use `@pin` to insert fixed asset versions and constraints into drafts.
- Under **Tools → Retouch**, use **Mask redraw / inpaint** on static images up to 2.4M pixels (max 3072px side); original pixels outside the mask are preserved and dual-reference quotes are shown before confirmation.
- Ask the Agent to propose ideas with `zaikan_ideas` (`model_id`, `ratio`, `quality`, `resolution`, `duration`, `frames`, `refs`). Applying drafts never starts paid jobs; check dependencies and prices under **Workflows**.
- Use **Storyboard** to split scripts into shots, bind videos, trim tail frames for continuation, and export real-time MP4 or WebM clips in the foreground browser tab.

## From hand-drawn sketch to final image & clip

Click **Draw sketch** next to the prompt box. Try drawing a sailboat in three quick steps:

1. Select **Triangle** and drag out a sail; drag left/right or top/bottom edge handles to stretch width/height independently (works on library groups too).
2. Select **Line** to plot a polyline hull (click start point to close), or **Curve** to place wave points and double-click / click **Done**.
3. Pick preset **Stroke** / **Fill** colors, adjust line width, or open the color wheel for custom color & opacity; switch lines, arrows, and shapes between solid, dashed, or dotted strokes.

- **Freehand, Stabilizer & Smart Snap**: Use **Raw stroke** or live **Stabilizer** (adjustable percentage), or **Smart shapes** (pause briefly at the end of a stroke until the snapped preview appears—quick release applies smoothing only; tap **This stroke** / **Revert** anytime).
- **Basic Shapes, 9-category library & callouts**: Open **Shapes → Basic Shapes** for exact triangles, 3–24 side polygons, or 4–24 point stars with adjustable inner radius. Browse all 9 categories (Basic Shapes, People, Arrows, Scenes, Props, Animals, Vehicles, Interiors, Framing) with bilingual search. On desktop, select a prop (e.g. a chair), use **Duplicate repeatedly** (`连续复制`), **Flip horizontal** (`左右翻转`), and **Group** (`组合`) to move sets together. Click **Callouts** to rename elements, lock positions, or pin reference images. Directional arrows show motion or camera blocking—grids, guides, and arrows never appear in exported PNGs.
- **Redraw by layout vs. Keep strokes**: Choose **Redraw by layout** to use position and scale only, or **Keep strokes** to preserve your hand-drawn lines. Check the preview, add scene context, and confirm the quote. Select a final generated image before animating it—only that selected still enters video generation (the raw sketch is never sent as a video first frame).
- **Aspect ratios, guides & presets**: Switch aspect ratios with proportional fitting, toggle rule-of-thirds / crosshair / golden ratio / diagonals / fine grid / safe zone overlays, press **Ctrl / ⌘ + S** (`Quick save copy` / `快存副本`) on desktop or open **File** to save/load drafts and presets locally on this device.

### Callouts and motion blocking

1. Click **Draw sketch** in the Works view or Infinite Canvas prompt bar. Sketch freely or place labeled callouts bound to selected references, then **Save as master** if you want to keep a reusable base layout.
2. Click **Next** to review placements, inputs, and credit estimates. Image generation adds layout notes or a single composition guide; video applies motion and framing cues without using the sketch as the first frame.
3. Draw directional arrows for subject movement, gaze, or camera paths (local preview spends zero credits).
4. After applying, choose **Handoff** to save the layout, callouts, motion paths, and pinned versions across web, plugin, and Agent (`plan_creation` / `save_project`). Photo thumbnails and local masters stay on device.
5. Re-shoot individual shots in **Storyboard** and trim MP4 segments in-browser before final export.
