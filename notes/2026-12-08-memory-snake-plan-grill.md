# Memory Snake（待定名 SnackSnake）下一阶段开发与产品规划: Grill / Discovery Notes
Date: 2026-12-08 · Goal: 基于最新讨论记录、PRD 与新锁定的室内场景母版，逐项拍板前置关键决策，理清开发优先级与边界。

## Summary / key decisions
- **室内场景母版**：已锁定为 `composition-04-soft-stone-retro-niche-v5.png`（1086×1448 无损版），归档至 `assets/design/bg-attic-day-master.png` 并同步至 `app/web/public/art/bg-attic-day.png`。
- **交付目标与死线**：死守 **2026-12-09 PAYATHON 2026 提交**；赛时只保最小闭环（新室内母版热区适配 + 免费分享卡/精装画卷导出 + 支付宝 Vibe Pay 沙箱闭环与签约 3 图），室外重绘、小蛇重绘、多物件深度互动延后至赛后。
- **产品名称与品牌露出**：赛时版本立即切换为 **`SnackSnake · 情绪贪吃蛇`**（遵循讨论记录的 3 条平衡原则：配固定“蜕皮留痕”副标、暖褐绘本字体排版、全站标题/分享卡/支付宝商品名/项目卡片同步更新）。
- **新室内母版交互与小蛇落位**：移除旧 `prop-arcade-cabinet.png` 叠图，对齐核心 4 热区（绿圆门 → 小院、右上 `PHOTO ALBUM` 壁架 → 纪念册、右下下沉街机 → 6230 贪吃蛇、左上 Loft → 小蛇打盹），并新增楼梯中段「椭圆软垫石台」作为小蛇第 3 个可点落位点（地面 / Loft / 软垫台切换）；水盆、树皮隧道、复古壁龛物件先作视觉氛围，赛后再扩展互动。
- **支付实装与演示部署**：采用**本机全栈演示 + 支付宝沙箱真实闭环**（`app/server` + `app/web` 完整跑通 `alipay.trade.page.pay` 沙箱收银台、`/payment/result` 主动查单解锁、退款/关单接口与签约 3 图）；GitHub Pages 静态版在无后端时自动降级展示安全提示，不报错。
- **分享卡与付费画卷/明信片规格**：零新生图，纯前端排版复用新室内母版、室外图、4 套果子与已有色卡/画卷底图，通过 `html-to-image` 真实导出 PNG（覆盖免费轻分享卡、¥9.9 双版本长卷与 3 套明信片模板，以及月卡意向登记）；底栏二维码指向当前 GitHub Pages 公开试玩链接。
- **新室内母版视觉衔接**：全部零生图微调融入 —— 复用现有 4 套透明底小蛇并微调地面/Loft/软垫台的比例与暖棕接触阴影；倾诉/夜晚氛围用 CSS 暖暗叠层 + 微光模拟；室外小院沿用现有 `bg-yard-hill.png`，赛后再统一画风升级。
- **联调、试玩与工具核验**：
  - `alipay-aipay` skill 已确认完整安装于 `~/.agents/skills/alipay-aipay` 与 `~/.codex/skills/alipay-aipay`（含 `SKILL.md`、`web-pay.md`、`notifications.md`、`common-trade.md`、`examples/`）；编码阶段直接按其规范初始化支付宝沙箱。
  - 演示前由用户在本地 `app/server/.env` 填入 `AI_API_KEY`（SiliconFlow）实测真实中文回应与语音转写（无 Key 时代码已有本地回退不阻塞开发）。
  - 完成热区、品牌改名与分享卡后，顺手推送一版更新到 GitHub Pages 供二维码扫码与 3–5 人快测，不阻塞 PAYATHON 提交。

## Q&A log

### Q1 — 当前交付目标与时间死线
- Asked: 当前这轮开发的硬性目标和截止时间是什么？（A: 死守 12 月 9 日 PAYATHON 提交 / B: 不卡赛程按正式产品打磨 / C: 其他）
- Captured: 用户选择 **A** —— 死守 12 月 9 日 PAYATHON 提交，聚焦新室内母版热区适配、分享卡/画卷导出、支付宝 Vibe Pay 沙箱闭环与签约 3 图；室外重绘、小蛇重绘与多物件深度互动延后到赛后。
- Flags: 无

### Q2 — 赛时对外产品名称与品牌露出
- Asked: 明天提交的版本保持 `Memory Snake` 还是立即切换为 `SnackSnake · 情绪贪吃蛇`？（A / B）
- Captured: 用户选择 **B** —— 立即切换为 `SnackSnake · 情绪贪吃蛇`，趁切片 3 开发一次性同步全站标题、分享卡底栏、支付宝商品名与项目卡片。
- Flags: 最终采用的固定副标文案（默认先沿用「喂它一颗今日情绪，蜕下一段温柔时光」，如有指定可随时替换） -> 用户确认

### Q3 — 新室内母版的交互热区与小蛇落位
- Asked: 明天提交的版本，室内需要开放到哪一层交互？（A: 核心 4 热区 / B: 核心 4 热区 + 椭圆软垫石台小蛇落位 / C: 同步给水盆/隧道/收音机加互动）
- Captured: 用户选择 **B** —— 移除旧 `prop-arcade-cabinet.png` 叠图，对齐核心 4 热区（绿圆门、右上 `PHOTO ALBUM`、右下下沉街机、左上 Loft），并增加楼梯中段「椭圆软垫石台」作为小蛇第 3 处可切换落位点；其余新物件先作氛围，赛后再加互动。
- Flags: 无

### Q4 — 支付宝 Vibe Pay 实装深度与演示部署形态
- Asked: 明天 PAYATHON 2026 提交与演示，采用哪种部署与支付验收形态？（A: 本机全栈支付宝沙箱 + 静态版降级 / B: 公网全栈部署 / C: 当天走完正式 webpay 签约）
- Captured: 用户选择 **A** —— 本机全栈跑通支付宝沙箱真实闭环（`page.pay` 收银台、`/payment/result` 查单解锁、退款/关单与签约 3 图），GitHub Pages 静态版在无后端时安全降级提示。
- Flags: 无

### Q5 — 免费轻分享卡与 ¥9.9 精装画卷/明信片的交付规格
- Asked: 分享卡、双版本精装画卷与 3 套明信片模板的素材及底栏二维码如何定？（A: 零新生图纯前端排版复用现有资产 + GitHub Pages 链接二维码 / B: 新生插画底图 / C: 简化明信片数量）
- Captured: 用户选择 **A** —— 零新生图，纯前端排版复用新室内母版与已有资产，通过 `html-to-image` 真实导出 PNG；底栏二维码指向当前 GitHub Pages 链接。
- Flags: 无

### Q6 — 新室内母版与其他画面的视觉衔接
- Asked: 明天交稿前，小蛇材质、室内雨夜态与室外小院如何处理？（A: 全部零生图微调融入 / B: 仅补 1 张雨夜底图 / C: 重绘小蛇材质）
- Captured: 用户选择 **A** —— 复用现有 4 套透明底小蛇并微调尺寸与暖棕接触阴影；雨夜/倾诉氛围用 CSS 暖暗叠层；室外小院保持现有 `bg-yard-hill.png` 不动，赛后再统一画风升级。
- Flags: 无

### Q7 — 联调密钥就绪度、赛前试玩与查漏补缺
- Asked: 支付宝沙箱初始化、SiliconFlow Key 实测与 3–5 人赛前试玩如何安排？（A: 两项联调今天都补齐 + 顺手推 GitHub Pages 快测 / B: 纯本地回退 AI / C: 跳过赛前试玩）
- Captured: 用户选择 **A**，并要求核实 `alipay-aipay` skill 是否安装就绪。已核实 `~/.agents/skills/alipay-aipay` 与 `~/.codex/skills/alipay-aipay` 均已完整安装（含 `SKILL.md`、`web-pay.md` 等完整参考文件）。
- Flags: `app/server/.env` 中 `AI_API_KEY` 仍为空 -> 演示前由用户本地填入；`app/server/.alipay-sandbox.json` 尚未生成 -> 进入切片 3 时按 `alipay-aipay` 技能初始化

## Open flags (pending input)
- 固定副标最终措辞（默认先用「喂它一颗今日情绪，蜕下一段温柔时光」，如需调整可随时指定） -> 用户
- `app/server/.env` 本地填入 SiliconFlow `AI_API_KEY`（当前为空） -> 用户（不阻断开发，演示前填入）
- `alipay-aipay` 采集偏好确认与沙箱初始化（生成 `.alipay-sandbox.json`） -> 进入切片 3 编码前执行
