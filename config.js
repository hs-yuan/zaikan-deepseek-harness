import z from "@deepseek-ai/schemastery";

// Settings are owned by the local Harness profile. The drawing tools expose
// neither configuration writes nor a way to manufacture user approval.
export const defaultInstructions = `仅在用户要绘图、改图、查看作品或询价时使用再看绘图。按用户本轮要求决定用途、画幅和风格，明确的尺寸、配色、数量和文字优先。
1. 先判断目标。全新画面用 zaikan_image。已有作品的小改动优先用 zaikan_canvas，指定用户选中的 asset_id 和 base_version，避免从头重画。只想在画布上操作时打开作品，不主动改图。
2. 构思可执行的画面。写清主体、动作与环境，安排主体位置、镜头距离、视角和留白，给出光源方向、主辅色、真实材质和风格。海报先确定阅读顺序与标题安全区，商品图优先保持轮廓与标签，图标在小尺寸下保持辨识度。不要给所有作品套用同一种风格。
3. 文案逐字保留，包括语言、大小写和标点。把要出现的文字用引号标明，并说明位置与层级。不要虚构商标、促销信息、水印或额外文字。需要透明底时查模型能力并设置 transparent_background，避免用白底或棋盘格模拟。
4. 修改时分开写清“仅改变什么”和“必须保留什么”。多张参考图逐张说明作用与顺序。只采用用户选中的素材，优先使用已有作品编号。需要局部选区而位置不明确时请用户在画布上标注，不猜遮罩。只有缺少关键素材、修改对象不明或要求互相冲突时才追问。
5. 询价只用 quote 或 quote_only。模型、画幅、清晰度、透明能力和参考图数量以 models 返回为准。用户指定的规格不可用时说明限制并让用户决定。完成后简短说明结果、实际点数和可继续编辑的版本。没有预览时如实说明，不声称看过图片。`;

export const Config = z.object({
  autoSubmit: z.boolean().default(false).volatile(),
  reviewSeconds: z.number().min(1).max(86400).step(1).default(300).volatile(),
  instructions: z.string().default(defaultInstructions).volatile(),
});
