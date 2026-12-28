# 再看创作 · DeepSeek Harness 1.12.1

在主会话里用文字生成图片和视频，或打开**无限画布**，把参考图、不同方案和成片放在一起比较。旧版「再看绘图」沿用同一个安装包 `dsh-zaikan-image`，已有图片仍可用原来的单图画布精修。
选中作品后点分支图标打开「创作脉络」。可以查看来源版本、参考顺序、截帧时刻和后续分支。同一组素材按相同顺序和用途生成的同类成片可点「并排对比」。定位和对比不提交任务、不扣点。


## 在网页、插件和 Agent 之间接力

在插件里切换「工作区」和「画布」可继续编辑同一批作品。在手机上查看单张和切换版本时可以用工作区，比较构图、整理多组素材时可以切回画布。

1. 选好作品后点「接力 → 发起接力」，检查版本、引用顺序和准备交出的草稿，保存为新接力。只带入选中的作品、说明和草稿及其依赖，不上传其他本机草稿、便签或布局。临时参考图、音频须先移除或换成可持续读取的素材。
2. 另一端使用同一账号，在「接力」选择刚才的记录并预览，也可以复制指令给具有相应权限的 Agent。接力保留指定版本，不会跟随最新版本或延长存储期限。缺失的素材需要重新选择。
3. 接入后核对待选方案，重新检查模型、参考素材和报价。接力本身不发起任务、不扣点。需要交回修改方案时，保存为新的接力。可在[网页](https://www.zaikan.design/studio?view=project&handoff=open)删除接力记录，已导入的本机副本和原作品保留。

## 安装、更新与检查

1. [下载网站 ZIP](https://www.zaikan.design/integrations/zaikan-deepseek-harness.zip)，解压到固定目录。在 Harness 的「插件 → 添加插件」中选择 `dsh-zaikan-image` 文件夹。目录内应直接看见 `package.json` 和 `cordis.patch.yml`。保留该目录，按提示重启当前配置。
2. 在[再看 Agent 页面](https://www.zaikan.design/agent)创建或检查 API Key。生图、标注和批注需要「生成」，生视频需要「视频」，抠图、擦除和变清晰等需要「清理」。建议设置每日限额。
3. 打开「插件 → 再看创作」，填写密钥并保存。也可以在启动 Harness 前配置环境变量 `ZAIKAN_API_KEY`。切勿在对话中发送密钥。
4. 在主会话单独发送 `/zaikan-check`。确认显示 **1.12.1**，再核对两个模型与确认方式。检查不上传、不建单、不扣点。

**更新 ZIP** 时，在「插件 → 已安装 → 来源信息」找到原目录。完全退出 Harness，覆盖该目录里的文件，再启动同一个配置。避免在目录内嵌套第二层同名文件夹。一般无需重新申请密钥。

**CLI 安装** 时，如果使用 web 配置，可从解压目录的上级目录运行以下命令。

```sh
dsh plugin --profile web add ./dsh-zaikan-image
```

此版仅提供网站 ZIP，npm 仍为 1.6.0。使用 npm 安装的人可运行 `dsh plugin --profile web add dsh-zaikan-image@latest` 获取 npm 上已经发布的最新版。重启后用 `/zaikan-check` 核对实际版本。两种安装方式选一种即可。

## 从海报到短片

可以先试一句「先给这张 9:16 海报询价，只看价格。画面是晨雾中的山间小站，标题逐字写『下一站，春天』」。准备好再说「按这版生成」。也可以直接点输入框旁的「再看创作 → 无限画布」。

1. **定画面**。点「生成图片」，选模型、画幅和清晰度，输入提示词。也可从资产库选图，或上传自己的素材。每张 PNG、JPEG、WebP 最多 10 MB，每段 MP4 最多 20 MB。上传的文件在再看临时保存 2 小时，生成需另行确认。
2. **试两个方向**。先点「存方案」，把晨雾改为夕阳再存一版。打开「待选方案」，只勾选想做的版本，再点「查看报价」。核对每项模型、提示词、素材顺序、规格和合计点数后点「确认生成」。一次最多暂存 8 个方案，勾选多项后会逐项提交。取消报价或只存方案不会发起生成。
3. **比较结果**。点一张卡片的「对比」，再点另一张。选中作品可「用同款参数」继续创作。连线表示来源，移动卡片不会改变素材顺序。从画布移除卡片会保留资产库里的原件。
4. **让图片动起来**。在满意的图上点「做视频」，检查「本次参考」里的素材。描述动作和镜头，例如「列车缓慢进站，镜头固定，保持站牌文字不变」。检查分辨率、画幅、时长，再查看整条报价。若要求第一帧从这张图开始，选支持首尾帧的模型。
5. **从成片继续**。暂停视频，点「截取当前帧」。截帧先留在本机，点「仅上传这一帧」后，在截帧卡片上点「改图」做海报或「做视频」继续下个镜头。需要参考整段视频时，请选支持参考视频的模型，再点「参考整段」。
6. **回到对话**。选中作品点「加入会话」。要让支持看图的模型看到图片，选「添加图片附件和版本」。只需指定素材时，选「仅引用此版本」。视频只加入版本引用。两种方式都会保留原有草稿，等你自行发送。返回后可补一句「沿用这个版本，镜头改为缓慢推进」，核对后自行发送。

## 我选了这张图，下一步怎么做？

- **挑参考素材**。点卡片只选中作品。想换光线、改背景，点「改图」。想加第二张图，点「添加参考」。多选后点「用2张生图」或「一起做视频」，在「本次参考」核对顺序、移除单项或清空。上传时可选择是否加入参考。切换图片后选「仅用新选择」，重新写本轮要求，也可以点「沿用上次提示词」。首尾帧模式的第一张是首帧，可再加一张尾帧。首尾帧与普通参考图、参考视频、参考音频分开使用。数量、总时长和可用比例取决于模型。

**添加旁白或节奏参考**时，在视频模型里按「音频参考」筛选，回到创作面板后点「参考音频」，可选择 MP3 或 WAV，每段最多 15 MB。试听后点 @Audio1 可把编号插入提示词。报价页核对文件名和时长。到期的临时音频需要重新上传。使用音频参考不能保证成片逐字复现原音。
- **查模型和提示词**。在作品卡上看模型、提示词和生成时间。原始上传素材没有生成提示词。如果旧作品缺少记录，按提示核对原任务。打开「创作脉络」可以找到来源、截帧位置和不同分支。
- **从图提词**。有参考图时，点「读图提词」提取主体、构图、光线和风格，得到一份新描述。已有文字时点魔法棒润色。两种方式都会用到本次参考中最多 4 张图片的缩略图，不会读取整段视频。预览后可以应用或关闭，应用后可以撤销。若预览收费，会先提示确认，成功返回草稿即扣点。预览和应用都不会发起生成。
- **指出修改位置**。点「标注」，可画线、加箭头、圈选或加文字。点「保存副本」，保留原图。点「上传标注图」后再添加参考，并写清要修改和保留的内容。例如「把圈内的蓝色站牌改成红色，保留站名文字，去掉标注」。
- **局部精修**。在图片卡片上点「工具 → 精修工具」。可以批注、局部擦除、移除背景或调整尺寸。确认版本和报价后提交，即使对话开启了自动提交，这里仍需确认。提交后回到画布，在「任务」里看进度。新版本会自动加入画布。遇到超时请先查原任务，避免重复提交。
- **查找和多选**。打开「历史 → 全部作品」定位卡片。点「多选」，依次选中卡片并添加参考、打标签或移除。选两张可直接对比。误移除时点「历史 → 全部作品 → 撤销上次移除」。移除卡片不会删除资产库原件或取消已提交的任务。

**手机创作**时，点卡片上的「改图」或「做视频」可使用所选版本，点「草稿」继续原方案。向上拖动面板顶端横条可全屏编辑，向下拖动可收起。选择模型可按用途筛选，点「首尾帧」后选择支持的模型，再检查首帧和尾帧。预估点数以确认页实际报价为准。退出时选「保存并返回」，下次打开同一会话即可继续。

**移动画布**时，滚轮缩放，按住中键拖动或拖动空白处平移。触屏可双指缩放和平移。双击图片放大查看，点「全景」查看全部。点百分比选择「定位已选作品」或 100%。电脑按住 Shift 拖空白处框选多张。

**整理画布**。底部「整理」按创作关系自动排版。可以撤销、重做，手机在「整理」菜单里操作。五张及以上可用小地图快速定位。点「＋参考」按顺序添加多张，用「对比 → 滑动对比」检查细节。预览先显示小图，下载、精修和生成使用对应的原文件。

## 对话选模型与确认费用

点「再看创作」，分别切换图片和视频模型。选「应用模型并打开画布」只应用模型，保持原确认方式。要同时更改提交方式，点「应用到本会话」。固定后，对话询价与生成使用对应模型，生成式单图编辑跟随生图模型。清理类工具使用各自的处理方式。在无限画布中仍可为当前方案单独选择模型。选择生成模型不会更换 Harness 的聊天模型。

| 在主会话单独发送 | 作用 |
| --- | --- |
| `/zaikan-model list` 或 `/zaikan-video-model list` | 查看当前可用的生图或视频模型 |
| `/zaikan-model image/i19` | 固定一个生图型号，以精绘版为例 |
| `/zaikan-video-model video/v52` | 固定一个视频型号，示例需在当前目录可用 |
| `/zaikan-model default` 或 `/zaikan-video-model default` | 分别恢复按对话选择。新图未指定型号时默认用 GPT Image 2.6 |
| `/zaikan-mode ask` | 对话生图和单图编辑每次确认 |
| `/zaikan-mode session` | 仅当前主会话的生图和单图编辑自动提交 |
| `/zaikan-mode default` | 恢复跟随插件设置 |

默认逐次确认。桌面版点对应卡片的「确认提交」，网页版在确认框中选「确认本次」再提交。多张卡片可以并存，每张有效一次。没看到确认框时，先单独发送 `/zaikan-manual`，再提出新请求。已有待确认卡可用 `/zaikan-check` 查看对应的指令和一次性确认命令，核对后仅执行所选那一项。不要转发确认码。

「插件 → 再看创作」可调整全局生图提交方式和确认有效期，默认 300 秒，可设 1–86400 秒。会话设置优先，宿主卸载该会话或重启后恢复全局设置。**自动提交会直接上传选中的图片和图层，并按报价扣点。每次视频生成和无限画布提交均需明确确认。** 示例点数仅用于初选，按秒收费的视频请核对本次总价。报价过期、价格或账户变化时须重新确认。

## 先润色视频提示词

选好视频模型后，在会话里说「只优化视频提示词，先别生成。竖屏 6 秒，小船离开码头，镜头固定」。插件按本会话的视频模型、画幅和时长返回文字草稿。确认草稿后仍需单独询价和确认才能生成视频。

- **普通参考图**。直接在这条消息附图，最多读取 4 张缩略图。想忽略附图时说「仅优化文字，不看附图」。不会读取之前消息的图片。
- **指定首尾帧**。选择支持首尾帧的模型，按顺序附图并说「用第一张做首帧，第二张做尾帧，只优化两帧之间的运镜」。只有首帧时附一张即可。
- **引用已有版本**。从画布加入版本引用后，优化时只传素材数量和用途。需要结合画面时，请改为在本条消息附图。插件不会观看视频或收听音频。
- **核对点数**。免费预览直接返回。收费预览先显示点数，经你确认并成功返回草稿才扣点，即使你没有采用草稿。生图自动提交设置不会跳过这次确认。

若你编辑过插件指令，请把视频润色指定为 `zaikan_video` 的 `action=optimize`，图片润色继续用 `zaikan_image`。仅优化文字传 `num_last_images_to_include=0`。在本轮附图中指定首尾帧时传 `frames=true`，已有作品则用 `references` 中的 `first`、`last` 角色。

## 继续精修一张图

点击聊天中的图片预览或「打开画布」进入单图编辑器，也可附图后说「用再看画布打开这张图」。点选版本再输入修改要求，完成的修改追加为新版本。可用画笔、文字、形状和箭头标注位置，添加最多 10 处区域批注，或单独提交涂抹擦除。也可使用移除背景、调整比例、白底、去文字、去水印、放大和去模糊。请只编辑有权使用的作品。

- 在单图画布或聊天成图上点「加入当前会话」可把**图片预览和版本引用**放进输入框，检查后再发送。若仅需编号与版本，请用无限画布的「加入会话 → 仅引用此版本」。
- 要先优化绘图提示词，可说「只润色这段提示词，暂时不画」。默认会使用本条消息最多 4 张附图的缩略图，想忽略附图可说「只优化文字，不看图」。单图画布的魔法棒可参考当前画面和标注图，预览后再应用或撤销。提示词优化与生成分别计价。
- 插件设置中可编辑给 Agent 的创作指令，最多 6000 字。指令会交给聊天模型，请勿写入密钥或隐私信息。
- 对话生图可使用工作目录内的 PNG、JPEG 或 WebP、当前用户消息中的 1–5 张附图或再看作品编号，同一请求选一种来源。继续用旧版本时，请同时给出作品编号和版本号。

## 任务、文件与隐私

任务提交后可返回对话。重新打开同一画布，在「任务」里点对应记录即可定位。进度暂时不可用时点「查询原单」，或让 Agent 用原 `tsk_` 编号查进度。未取得任务编号时保留原卡片，按原请求查回。**请勿为了查进度再次提交。** 若明确失败，可先诊断原单，确认结果和扣退点后再决定是否用「恢复参数」重新报价。已受理的任务不会因关闭画布而取消。

**对照讨论与作品**。桌面宽屏可在「与会话并排」和「全屏画布」间切换。有原消息的卡片可从详情回到讨论。多选后按点选顺序标明用途，再加入会话草稿。只引用版本不会让大模型看到画面。

**先挑方向**。请 Agent 用 `zaikan_ideas` 提两版方案，也可以在「导入方案」里每行粘贴一条。核对对应面板的模型和参考，再勾选要生成的方案。保存草稿没有模型费用。调整参考顺序时，提示词中的「图 1」「视频 1」会跟着更新。移除引用后，先替换或删除 [?]。

**复用创作步骤**。打开「创作流程」，从示例或作品提取步骤。已有结果可以直接指定，只为重做的步骤确认报价。导出文件包含提示词，分享前请检查。用「尾帧续拍」只上传最后一帧，支持首帧的模型会把它作为开场。普通参考不固定首帧。

**下次继续做**。草稿按会话和密钥在本机自动保存。在「历史 → 暂存点」可手动保存多个进度和可用的本地素材。网页版和插件分别保存。离开前请为本地截帧和标注创建暂存点。换设备或清理本机数据前请另存重要原件。

**临时参考过期**。暂存点不会延长文件在服务器的保留时间。短期链接失效先重新读取。临时上传超过 2 小时，可恢复暂存点中的本地副本再上传。没有副本时请重新选择原文件。核对「本次参考」和报价后才能生成。已生成的作品可以在[再看资产库](https://www.zaikan.design/assets)保留期内下载。

## Infinite canvas quick start

In the main chat, open **Zaikan Studio → Infinite canvas**. Start with **Create image**, upload a file or select a work from your library. A test key returns simulated results. Keep your live key in plugin settings and out of chat.

1. Select a card to focus it. Choose **Edit** for a new version or **Animate** to make a clip. Use **Add reference** to include another image. Review the order in **References** before requesting a price. Video and canvas generation always require confirmation.
2. Check the model, prompt and creation time on a result card. Original uploads have no generation prompt. For older results with missing details, check the original task. Use **Image to prompt** to draft a new description, or tap the wand to refine your own prompt. Both use up to four reference image thumbnails. A paid preview requires approval and costs credits when it succeeds, even if discarded. Apply or undo the draft without starting a generation.
3. Choose **Mark** to draw, add arrows, circle an area or place text. **Save copy** keeps the original intact. Upload the copy to use it as a reference. For a video still, pause the clip, choose **Capture frame**, then **Upload only this frame**. The prompt tools do not interpret video.
4. Open **History → All works** to locate a card. Choose **Multi**, pick multiple cards, then add them as inputs, tag them or remove them. You can undo the last removal. Removing a card keeps the original in Assets. Submitted jobs keep running.
5. **Save draft** keeps variations for comparison. To resume later, choose **History → Checkpoints → Save checkpoint** for your layout, prompts, tags, drafts and available local files. It stays on this device, tied to the current chat and key. Website checkpoints are separate. Keep backups of important originals. Temporary uploads last two hours. Reload expired links first, then re-upload a local copy or choose the source file again if the upload itself expired.
6. Open **Tools → Retouch** on an image card for local edits, erasing and background removal. Confirm the version and quote before submitting, even when chat auto-submit is enabled. Select your result and choose **Back to canvas**. No message or attachment is sent to chat.

再看使用同一账户和点数。正式密钥 `im_live_` 会产生真实任务。测试密钥 `im_test_` 返回模拟生成结果，仍可能上传选中的文件。聊天图片预览可能进入模型上下文。**视频生成工具不提供视频理解。** 引用编号不会把整段视频送给聊天模型。若模型无法读取视频，可自行选取关键帧作为图片附上，或描述需要保留的动作和镜头。

卸载时可在插件设置移除密钥并卸载插件。如需彻底停用密钥，请在[再看 Agent 页面](https://www.zaikan.design/agent)禁用或删除。

## 从同一张参考图做一组镜头

- 在「项目」写下要求、创建便签，给商品或人物命名。用「@设定」把固定版本和保留要求一起插入草稿。多选作品后进入「分组与定稿」可锁定位置、确定主版本。已交付的镜头继续引用原版。
- 在「工具 → 精修工具」点「重绘」，涂选修改范围再写要求。支持上限 240 万像素、单边 3072 像素的静态图。服务端保留选区外原像素，选区内效果取决于模型。每次确认前核对双参考报价。
- 请 Agent 用 zaikan_ideas 提案。可附 model_id、ratio、quality、resolution、duration、frames 和引用已命名作品的 refs 数组。应用草稿不会提交任务。打开「流程」检查材料、已知费用和需手动接续的步骤。
- 「分镜」可从脚本拆镜、指定动作和运镜。为已拍镜头绑定视频，裁剪后续拍会读取剪辑后的尾帧。重拍时核对后续镜头，连播确认再导出。保持窗口在前台，浏览器会按支持情况实时导出 MP4 或 WebM。
- 自动草稿按会话隔离。要换会话，在「项目」保存版本，再从同设备、同密钥的其他会话主动打开。临时文件有效期不会延长。
