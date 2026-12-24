# 再看绘图（v1.3.2）

[![Listed on dsh-plugin.org](https://dsh-plugin.org/badges/listed.svg)](https://dsh-plugin.org/plugins/hs-yuan/zaikan-deepseek-harness)

> English guide: [README.md](./README.md) · npm 包：[dsh-zaikan-image](https://www.npmjs.com/package/dsh-zaikan-image)

![在 DeepSeek Harness 中安装再看绘图插件](https://raw.githubusercontent.com/hs-yuan/zaikan-deepseek-harness/main/assets/install-cli-zh.png)

**方式一：npm 一行安装（推荐）**

```sh
dsh plugin --profile web add dsh-zaikan-image
```

**方式二：下载压缩包安装**

[下载最新版 ZIP](https://www.zaikan.design/integrations/zaikan-deepseek-harness.zip)，解压到固定位置。在 DeepSeek Harness 的「插件 → 添加插件」中选择解压后的 `dsh-zaikan-image` 文件夹。目录内应直接包含 `package.json` 和 `cordis.patch.yml`。安装后请保留此目录。如果提示重启，重启当前配置并新建会话。

1. 在[再看 Agent 页面](https://zaikan.design/agent)创建 API Key。绘图、标注和批注勾选「生成」。移除背景、擦除、变清晰等还需勾选「清理」。
2. 打开「插件 → 再看绘图」，填写密钥并保存。也可在启动 Harness 前设置环境变量 `ZAIKAN_API_KEY`。请勿将密钥发给模型。若在测试时使用 `im_test_` 密钥，网站返回模拟 SVG，正式绘图使用 `im_live_` 密钥。
3. 直接说「用再看画一张 16:9 的山间小站海报，标题写『下一站，春天』」。在主对话核对模型、点数、指令和素材。桌面版默认在对话下方点「确认提交」，网页版默认在确认框里选「确认本次」再点「提交」。每次只授权一笔。要先看价格，可说「只查询这张图需要多少点」。

![再看 Agent 页面下载插件与创建 API Key](https://raw.githubusercontent.com/hs-yuan/zaikan-deepseek-harness/main/assets/install-agent-page.png)

## 更新与版本检查

通过 npm 安装的网页版可运行 `dsh plugin --profile web add dsh-zaikan-image@latest` 更新并重启。

通过 ZIP 安装时，在「插件 → 已安装 → 再看绘图 → 来源信息」核对代码目录。完全退出 Harness，把新版文件覆盖到此目录，注意不要嵌套第二层 `dsh-zaikan-image`。重启后无需重新申请密钥。

- 在已有主对话单独发送 `/zaikan-check` 查看实际加载的版本、确认方式和待确认请求。检查不上传、不建单、不扣点。
- 如果显示「会话确认」但不弹框，请单独发送 `/zaikan-manual`，再发起新的绘图请求。该命令只在当前会话启用手动确认，不会重试之前的请求。子任务不能代为确认。
- 看不到手动确认卡时，发送 `/zaikan-check` 查看本次指令、点数和确认命令。只在核对无误后使用最新命令。请勿把确认码发给别人。若要放弃，发送 `/zaikan-submit cancel`。
- 每个会话只保留最新的待确认绘图卡，默认 5 分钟后失效。确认前会复查报价、账号和所选对话附件。若已有任务编号，请查询进度，避免重复提交。

## 在对话里切换绘图模型

点输入框旁的「绘图 → 切换」，按名称或编号搜索。选好模型和提交方式，点「应用到本会话」。蓝色勾选表示当前选择，按钮旁的闪电表示会自动提交。关闭面板或点「取消」会放弃未保存的修改。

- 「按对话选择」会采用对话指定的模型。没有指定时，新图默认使用 GPT Image 2.6，画布依照原图和编辑操作选择模型。
- 固定模型后，本会话的询价、生图、对话改图、批注、标注、调整比例和白底都优先用该模型。移除背景、擦除等仍用专用工具。模型不支持当前要求时会停止，保留原来的选择。切换后请重新询价，旧确认卡会失效。
- 也可以在主会话单独发送 `/zaikan-model list` 查可用模型，发送 `/zaikan-model image/i19` 选择 GPT Image 2.6 精绘版，或发送 `/zaikan-model default` 恢复按对话选择。
- 本会话的模型和提交方式在宿主卸载会话或重启后重置。绘图模型不会改变 Harness 的聊天模型。

| 按会话选择绘图模型 | 绘图设置与提交方式 |
| :---: | :---: |
| ![按会话选择绘图模型](https://raw.githubusercontent.com/hs-yuan/zaikan-deepseek-harness/main/assets/usage-models.png) | ![绘图设置与提交方式](https://raw.githubusercontent.com/hs-yuan/zaikan-deepseek-harness/main/assets/usage-settings.png) |

## 选择提交方式

首次安装默认跟随插件设置，实际为每次确认。修改本会话的选项后点「应用到本会话」。打开「插件 → 再看绘图」，选择提交方式、设置确认有效期并点「保存设置」。确认有效期默认 300 秒，可填写 1 到 86400 的整数。过期取消，超时不会转为自动提交。

| 想怎么用 | 操作 |
| --- | --- |
| 每次核对点数与素材 | 在插件设置选「每次确认」。单独覆盖当前会话可在输入框旁点「绘图 → 每次确认」，或发送 `/zaikan-mode ask`。 |
| 只让当前主会话自动提交 | 点「绘图 → 仅此会话自动」，或发送 `/zaikan-mode session`。 |
| 所有主会话默认自动提交 | 在插件设置选「所有会话自动提交」并保存。 |
| 清除本会话的例外 | 点「绘图 → 跟随插件设置」，或发送 `/zaikan-mode default`。 |

当前会话的选择优先，宿主卸载该会话或重启后恢复全局设置。切换模式只影响后续请求。可随时发送 `/zaikan-check` 核对实际生效的方式。

**自动提交会直接上传所选图片和图层，正式绘图与画布修改会按报价扣点。** 建议先为密钥设置每日限额。仅询价、打开已有成图或加入输入框不会创建新的绘图任务。

## 自定义绘图指令

「插件 → 再看绘图 → 给 Agent 的绘图指令」里可修改默认指令，最多 6000 字。保存后用于后续请求，可点「恢复默认指令」再保存。指令会交给对话模型，勿写入密钥或隐私资料。适合写常用的构图、风格、文案和保留要求。例如「商品图一律保留包装原文、商标与瓶盖颜色。主光从左上方照入，右侧留出约三分之一用于排版。除非指定，不主动添加文字」。

只想修改这一次的生图指令，可在桌面版的确认卡里直接编辑后点「确认提交」。网页版可先发送 `/zaikan-manual` 切换至手动确认卡，再提出绘图要求。

## 继续编辑

- 附图后说「保留杯子的轮廓和文字，把背景改成透明」，或说「把刚才那张图改成雨天，构图不变」。引用已有作品优先使用返回的 `ast_` 编号，可以免去再次上传。
- 本地参考图须在会话工作目录内。支持每张最大 10 MB 的 PNG、JPEG 和 WebP。还可选最近 1–5 张对话图片，同一请求只用一种来源。张数、画幅和清晰度受所选模型限制。
- 每次生成一张图，默认模型是 GPT Image 2.6（`image/i17`），默认清晰度为 1K。可指定其他再看模型。要了解选项，可说「列出再看可以用的绘图模型」。
- 也可以直接在对话里查询余额或最近作品：说「查下再看余额」或「看看最近在再看生成的作品」。

## 打开画布

点成图预览或「打开画布」。也可以附图后说「用再看画布打开这张图」。下方输入修改要求，按回车或点发送。完成后画布保持打开并切到新版本，下一次修改接着这个版本进行。点顶部版本记录或左右箭头，选择本次打开画布期间的旧版再改，不覆盖原图。重新打开时从所点击的那版开始。点「网站画布」可登录同一账号查看作品。

![会话中的成图结果卡片](https://raw.githubusercontent.com/hs-yuan/zaikan-deepseek-harness/main/assets/usage-result.png)

![DeepSeek Harness v1.3.1 桌面端交互画布](https://raw.githubusercontent.com/hs-yuan/zaikan-deepseek-harness/main/assets/usage-canvas.png)

<p align="center">
  <img src="https://raw.githubusercontent.com/hs-yuan/zaikan-deepseek-harness/main/assets/usage-canvas-versions.png" alt="窄屏画布与版本历史 4/4 保存状态" width="320" />
</p>

### 把图片发回当前 Agent

1. 在画布选中需要的版本，点右上角「加入当前会话」。也可在聊天成图下直接点同名按钮。
2. 插件将图片预览和作品版本引用放进原会话输入框，保留已有文字。补充「保留这个版本的构图，只修改背景」等要求，检查附件后自行发送。Agent 可通过作品编号和版本继续编辑原图。
3. 如遇不支持附件的客户端，可将保存的预览作为附件加入，或复制作品编号和版本给 Agent。没有图片预览时请用作品编号或在资产库下载原图。

### 画布工具

| 操作 | 用法 |
| --- | --- |
| 标注 | 用画笔、文字、矩形、椭圆或箭头标明位置，输入修改说明。标注图只用于引导。 |
| 区域批注 | 点击图片放置编号，逐个填写说明。可以拖动位置，最多 10 处。 |
| 移除背景 | 保留主体并输出透明背景。 |
| 擦除 | 涂抹要移除的区域，支持调整笔刷和撤销。请单独提交擦除操作。 |
| 调整比例 | 选择 1:1、16:9、9:16、4:3、3:4 或 21:9，按目标构图延展。 |

还可以对话改图，或使用去文字、去水印、4 倍放大、去模糊和白底快捷操作。仅处理有权编辑的作品。点数以当次报价为准。

## 更新日志

- **v1.3.2**：在英文和中文 README 中加入 `dsh-plugin.org` 收录徽章，以及安装流程、Agent 密钥入口、模型选择、提交设置、会话成图与画布截图，图片改用 GitHub 绝对链接以便 npm 包页直接展示。
- **v1.3.1** 修复从会话打开画布时，窗口按钮遮挡「更多工具」「保存预览图」和「加入当前会话」的问题。进入全屏后画布会自动铺满窗口。
- **v1.3.0** 支持按会话选择绘图模型，显示生效的提交方式，优化画布过渡、图片操作和网页链接。npm 和 ZIP 包均内置画布。
- **v1.2.0**：支持会话授权模式（`ask` / `session` / `default` / 全局自动提交与确认有效期）、可编辑默认与单次绘图指令、画布续改与版本历史切换、「加入当前会话」把图片和作品版本回传输入框。
- **v1.1.2**：修复桌面端未显示绘图确认卡，改用会话内报价与本地逐笔确认（`/zaikan-check`、`/zaikan-manual`、`/zaikan-submit cancel`），绑定会话、账户、报价与附件。
- **v1.1.1**：修复 Harness 完全权限下系统审批自动拒绝绘图，改用主会话逐笔确认卡。
- **v1.1.0**：支持对话查余额、查最近作品，并优化模型与状态提示。

## 结果和计费

任务与网站共用账户、点数和资产库。绘图指令发送到再看，所选参考图按生效的提交方式上传，测试密钥也可能上传素材。成图预览会作为工具结果进入 Harness 会话，所用的对话模型也可能收到预览。正式任务按当次报价扣点。取消等待不会撤回已被网站受理的任务。

图片以附件保存，在画布顶部可下载当前版本的预览。需要原始分辨率时请打开原图或到[再看资产库](https://zaikan.design/assets)下载。SVG 和预览失败的文件不内嵌显示。如果任务仍在处理，可说「继续查再看任务 tsk_…」，无需再次付费生成。

## CLI 安装

在解压目录的上级目录运行以下命令，然后重启所用配置。

```sh
dsh plugin --profile web add ./dsh-zaikan-image
```

卸载可在插件页先移除保存的密钥，再卸载插件。如需彻底停用密钥，在再看 Agent 页面禁用或删除对应密钥。

This project authorizes [DSH Plugin](https://dsh-plugin.org/) to list this repository and display its plugin information.
