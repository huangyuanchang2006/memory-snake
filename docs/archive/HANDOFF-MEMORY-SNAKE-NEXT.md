---
title: Memory Snake 开发交接（进入 app/ 实现阶段）
updated: 2026-12-07
status: ready-for-mvp-implementation
---

# Memory Snake｜开发新线程交接

## 一分钟恢复上下文

产品探索、商业模式（版本 1）、视觉规范（方案 A）与 PAYATHON 2026 赛时 MVP 技术契约**已全部冻结并经用户确认**。本线程已升级为**开发执行阶段**，用户已确认 [PRD.md](../PRD.md)、[ARCH.md](../ARCH.md) 与 [VISUAL-SPEC.md](../VISUAL-SPEC.md)，新线程无需重复确认基础产品闭环，可直接按切片顺序在 `app/` 启动编码。

协作规则见根目录 [AGENTS.md](../../AGENTS.md)：所有代码与打包资源严格自包含在 `app/` 内，**禁止通过相对路径引用 `app/` 之外的文件**；讨论或架构变更继续按事实/假设边界追加至 [MEMORY-SNAKE-PRODUCT-DISCUSSION.md](MEMORY-SNAKE-PRODUCT-DISCUSSION.md)，不覆盖历史。

---

## 核心规范文件（按需直接读取）

| 文档 / 资源 | 用途 | 状态 |
|---|---|---|
| [PRD.md](../PRD.md) | 赛时 Web MVP 功能闭环、4 组情绪果实映射、版本 1 付费规格、非医疗/隐私红线 | 已确认冻结 |
| [ARCH.md](../ARCH.md) | 路线 A 目录结构、核心 TS 类型、REST API 契约、SiliconFlow 双模式、支付宝 `page.pay` 状态机、旧 `game.js` 抽离契约 | 已确认冻结 |
| [VISUAL-SPEC.md](../VISUAL-SPEC.md) | 锁定的「视觉方案 A（独立游戏手绘箱庭风）」色盘、4 组果实/蜕皮色表、分层资产清单、去 AI 味生图前缀 | 已确认冻结 |
| [MARKET-RESEARCH.md](../research/MARKET-RESEARCH.md) | 新版商业骨架与双阶段验证设计（赛前快测 + 赛后 10–15 人验证） | 已更新 |
| [VALIDATION-48H-KIT.md](../research/VALIDATION-48H-KIT.md) | 网页做出后给 3–5 人真机试玩访谈用的提纲与记录表 | 就绪 |
| [PAYATHON-FIT.md](../research/PAYATHON-FIT.md) | 赛事适配与合规边界（合作方资料所列提交日期 2026-12-09，最终以官方规则为准） | 参考 |

---

## 已锁定的关键工程决策

1. **技术栈（路线 A：Web-first，后续可套 Capacitor 打包 App）**：
   - 前端 `app/web`：Vite + React 19 + TypeScript + Tailwind CSS + `shadcn/ui` 原语 + `Motion`（`motion/react`）+ HTML5 2D Canvas + `html-to-image`（`pixelRatio: 2`）。
   - 后端 `app/server`：Node.js + TypeScript（Express 或 Hono）；SPA 路由回退确保刷新 `/payment/result` 不返回 404。
2. **AI 服务（SiliconFlow OpenAI-compatible，国内免 VPN 直连）**：
   - `AI_BASE_URL=https://api.siliconflow.cn/v1`
   - ASR：`FunAudioLLM/SenseVoiceSmall`（`.env` 可切 `TeleAI/TeleSpeechASR`）
   - 错别字轻校 + 情绪果子归类 + ≤40 字克制短回应（单次严格 JSON 调用）：`deepseek-ai/DeepSeek-V3`（`.env` 可切 `Qwen/Qwen3-32B` 非思考模式）
   - 无 `AI_API_KEY` 时自动走本地回退，绝不阻塞演示；**前置 `crisisGuard.ts` 拦截高危自伤内容并展示免费求助热线**。
   - **安全提醒**：用户已在上一对话准备好 SiliconFlow Key，但交接文件**不存储任何明文密钥**；切片 2 初始化 `app/server/.env` 时由用户本地填入（确保 `.env` 在 `.gitignore` 内）。
3. **支付宝 Vibe Pay 网页收款（官方 Skill 已安装）**：
   - 本机已安装 `@alipay/alipay-aipay` 至 `~/.agents/skills/alipay-aipay`（及 `~/.codex/skills/alipay-aipay`）。
   - 已核实官方契约（`references/integration/vibe-pay/web-pay.md`）：**唯一默认下单接口为 `alipay.trade.page.pay`（`product_code: FAST_INSTANT_TRADE_PAY`）**，统一覆盖 PC 与手机 H5，不混用 `wap.pay` / `app.pay`；Node.js 使用 `pageExec` POST 表单跳转。
   - 必须完整覆盖：下单、主动查单（`alipay.trade.query`）、退款、退款查询、关闭交易、异步通知 RSA2 验签（`notify_url`）与同步回跳页（`GET /payment/result`）；**解锁 ¥9.9 精装回忆画卷权益只认服务端验签通知或主动查单结果**。
   - 正式签约入驻需要 3 张网站截图（首页、商品页、展示支付宝付款方式的支付页）。
   - **进入切片 3 触发 `alipay-aipay` 沙箱/签约脚本前，须先按其 `SKILL.md` 完成采集偏好确认。**
4. **旧 Nokia 6230 贪吃蛇源码位置（只读参考，严禁修改原文件或从 `app/` 直接 import）**：
   - `/Users/huagong/Documents/Codex/2026-09-08/referenced-chatgpt-conversation-this-is-an/game.js`（640 行）与 `styles.css`（404 行）。
   - 已有 `CANVAS_THEMES` 双色板、12 关迷宫、4 档速度、撞墙/穿墙、Signal Fruit 与 Web Audio 音效；切片 1 抽离重构为独立可卸载 `<NokiaSnakeCabinet />` 组件，补上触摸滑动手势与 4 套蜕皮色板联动。
5. **美术资产策略（开发与换图解耦）**：
   - 切片 1 先把 [assets/design/validation-48h/](../../assets/design/validation-48h) 下已审图通过的 4 张水彩 PNG **复制**到 `app/web/public/art/` 作为热占位图，保证立刻跑通可点击网页；
   - 随时可按 [VISUAL-SPEC.md](../VISUAL-SPEC.md) 的方案 A 规范（通过 `cospan-codex` `$imagegen`，先定 1 张母图再 `view_image` 锚定生成透明底分层素材）生成更去 AI 味的正式美术，直接覆盖 `app/web/public/art/` 热替换。
   - `assets/reference/` 已归档 `ref-01-interior-loft-layout.jpg` 与 `ref-02-exterior-yard-layout.jpg`；另两张（手绘女巫小屋与月兔树屋）因前次上传缓存为 0 字节，待用户手动将原图放进 `assets/reference/` 为 `ref-03-handdrawn-attic-ui.jpg`、`ref-04-treehouse-outline-palette.jpg`（仅供内部风格参考，严禁进入 `app/`）。
6. **分工方式**：
   - 主控负责接口契约把关、安全/隐私/支付宝规范验收与浏览器端到端验证；
   - 通过 `cospan-codex` 派发边界清晰、文件不重叠的模块给 Codex 落地代码与 `$imagegen` 无字美术素材。

---

## 新线程执行顺序（按 `docs/ARCH.md` 3 切片推进）

1. **切片 1（基础工程 + 旧贪吃蛇抽离）**：
   - 在 `app/` 初始化 `app/web`（Vite + React 19 + TS + Tailwind + Motion + `html-to-image`）与 `app/server`（Node + TS + `.env.example` + `.gitignore`）；
   - 复制占位水彩图至 `app/web/public/art/`；
   - 抽离重构旧 `game.js` 为 `app/web/src/game/engine.ts` + `<NokiaSnakeCabinet />`（支持卸载清理、滑动手势与 4 套蜕皮色板切换）；
   - 验收：`npm run typecheck && npm run build` 通过 + 本地运行验证游戏组件。
2. **切片 2（主世界核心陪伴闭环 + SiliconFlow 双模式后端）**：
   - 实现初见仪式（起名可跳过 + 轻邀第一句话）、室内外双场景切换、底部语音/文字/点击小蛇触发倾诉、小蛇回应与果实改选、纯静默模式、阶段蜕皮、室内「蜕皮纪念册」+ 日期时间线 + 原始记录免费 Markdown/JSON 导出；
   - 实现 `app/server` 的 `crisisGuard.ts` + `siliconflow.ts`（`SenseVoiceSmall` + `DeepSeek-V3` 单次 JSON + 无 Key 回退）+ 演示模式“载入 7 天合成体验包”；
   - 验收：核心单测（危机拦截、蜕皮主导色计算）通过 + 引导用户本地填入 SiliconFlow Key 实测一次真实中文回应。
3. **切片 3（分享卡/画卷导出 + 支付宝 Vibe Pay 网页收款沙箱联调）**：
   - 实现免费去私密化「阶段蜕皮轻分享卡」（底栏带 Logo/链接/二维码，`html-to-image` 导出 PNG）与付费「¥9.9 单阶段精装水彩回忆画卷 + 3 套定制明信片模板」+ 陪伴月卡意向登记页；
   - 按 `~/.agents/skills/alipay-aipay` 规范实现 `alipay.trade.page.pay` 全套接口、`/payment/result` 查单解锁页与沙箱收银台体验；
   - 验收：浏览器实机走通完整闭环，截取「首页、商品页、支付页」3 张网站截图用于 `webpay` 签约入驻。
4. **热替换方案 A 正式分层美术 & 3–5 人真机快测**：
   - 按 `docs/VISUAL-SPEC.md` 批量生成方案 A 分层水彩资产热替换 `app/web/public/art/`；
   - 给出可访问链接，按 `docs/VALIDATION-48H-KIT.md` 跑 3–5 人真实试玩访谈并核验 PAYATHON 最终提交清单。

---

## 给新开发线程的启动语（直接复制发送）

> 请先阅读 `AGENTS.md`、`docs/HANDOFF-MEMORY-SNAKE-NEXT.md`、`docs/PRD.md`、`docs/ARCH.md` 和 `docs/VISUAL-SPEC.md`。产品范围、视觉方案 A 与技术契约均已确认冻结，不要重复询问已定稿方向；直接按 `docs/HANDOFF-MEMORY-SNAKE-NEXT.md` 中的「切片 1」开始在 `app/` 搭建工程并重构旧 Nokia 6230 贪吃蛇组件（可用 `cospan-codex` 协助明确边界的代码模块，由你负责契约核验与构建验收）。注意不要把任何 API Key 写入仓库文档。
