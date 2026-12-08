# PAYATHON 2026 作品提交包｜SnackSnake · 情绪贪吃蛇

> 原始整理：2026-12-08；状态补记：2026-12-09
> 当前状态以 [STATUS.md](STATUS.md) 为准：已有笔记记录正式域名 `https://www.snack-snake.cn` 与生产模式；最终作品提交曾被交易号业务校验拒绝，尚无成功回执证据。下方静态/沙箱信息保留为历史材料，填报前按实际部署核对。
> 本文件保留填报与技术证据；旧赛事项目卡片已归档，当前产品决定统一见 PRD。
> 适用入口：支付宝 PAYATHON 2026 官方活动页（`https://aipay.alipay.com/community/events/payathon-2026`）

---

## 一、基础填报信息（可直接复制）

- **作品名称**：`SnackSnake · 情绪贪吃蛇`
- **一句话简介 / 副标题**：喂它一颗今日情绪，蜕下一段温柔时光
- **申报赛道**：**Vibe Pay（AI 网页应用收款）**
- **公开在线体验链接（静态演示版）**：`https://huangyuanchang2006.github.io/memory-snake/`
- **开源 / 代码仓库链接**：`https://github.com/huangyuanchang2006/memory-snake`
- **本地全栈支付演示地址**：`http://localhost:3001`（运行 `cd app && PORT=3001 PUBLIC_BASE_URL=http://localhost:3001 node server/dist/index.js`）

---

## 二、产品说明（核心问题与体验闭环）

### 1. 解决什么问题
很多人在情绪低落、压力大或日常碎片时刻想随手记录一句感受，但传统日记工具太像任务、通用聊天框缺乏陪伴感，也难以沉淀成回头愿意翻看的记忆。

### 2. 核心体验
- **投喂情绪果子**：用户可通过文字或语音向绘本洞屋里的小蛇倾诉一句当下心情，系统将其归类为四类情绪果子，并给出简短温和的陪伴回应（也支持静音记录模式，仅安静收下不回复）。
- **室内洞屋 + 室外全景小院**：手绘绘本风半地穴弧顶 Loft 洞屋与可左右滑动的室外霍比屯山丘小院，支持点击绿圆门进出、小蛇在多处落位互动、以及下沉街机 6230 经典贪吃蛇小游戏。
- **阶段蜕皮纪念册与导出**：每累积一个阶段的情绪记录，小蛇完成一次「蜕皮」，沉淀为带日期与色阶的回忆标本。支持一键导出免费去隐私分享卡（含二维码），以及解锁付费精装水彩回忆长卷与 3 套明信片模板（PNG 真导出）。

---

## 三、支付宝 Vibe Pay 商业化与技术实证

### 1. 收费商品与定价
- **免费层**：日常情绪记录、AI 温和回应、室内/室外互动、6230 街机小游戏、免费去隐私轻分享卡导出。
- **一次性按需付费（¥9.90）**：**精装水彩回忆画卷 & 3 套明信片模板**（按阶段解锁，无强迫订阅，适合低频高情绪价值的留念场景）。
- **月卡意向登记（¥19/月，仅意向收集）**：当前仅登记用户兴趣，不诱导未成型订阅扣款。

### 2. 支付架构与安全设计
- **接入产品**：支付宝 Vibe Pay 电脑网站支付（`alipay.trade.page.pay`），基于 `alipay-sdk@4.14.0`。
- **完整后端接口**（位于 `app/server/src/index.ts` 与 `app/server/src/pay/`）：
  - `POST /api/pay/create`：服务端校验商品与金额并生成 RSA2 签名自动提交表单；
  - `GET /api/pay/query/:outTradeNo`：服务端主动调用 `alipay.trade.query` 查单并核验状态；
  - `POST /api/pay/notify`：异步通知 RSA2 验签、幂等去重与金额/商户号校验；
  - `POST /api/pay/refund`、`GET /api/pay/refund/:outTradeNo`、`POST /api/pay/close`：支持退款、退款查询与关单。
- **防篡改权益解锁**：前端回跳页 `/payment/result` **绝不信任 URL query 参数**，仅在服务端通过 `alipay.trade.query` 或验签后的 `/api/pay/notify` 确认为 `PAID` 后才解锁 `premiumScrollUnlocked`。
- **静态页安全降级**：GitHub Pages 公开预览版无后端时自动降级展示安全提示，不报错。

### 3. 已完成的技术实测证据（2026-12-08）
- **单测与构建**：`npm run typecheck`、`npm run build`、前端 37 项单测与后端 16 项单测（含订单幂等落盘、累计退款守卫、异步通知规则校验、危机兜底）全部通过。
- **真实支付宝沙箱网关连通实证**：
  - `GET /api/health` 返回 `{"ok":true,"aiMode":"fallback","payMode":"sandbox"}`；
  - `POST /api/pay/create` 成功落盘并生成含 RSA2 签名的 `formHtml`（实测样本订单号 `SS1796721389023A31EFA`）；
  - 向官方沙箱网关 `https://openapi-sandbox.dl.alipaydev.com/gateway.do` 提交该签名表单后，**沙箱网关返回 `HTTP 302` 并签发真实收银台地址 `unitradeprod-sandbox.dl.alipaydev.com/appAssign.htm`**，实证 AppID、公私钥对、RSA2 签名与业务参数全部通过官方校验；
  - `GET /api/pay/query/:outTradeNo` 正常连通沙箱网关并返回结构化状态。
- **待人工补齐的最后一步证据**：
  - 因安全规范禁止 AI 代买方执行付款，真实买家在沙箱收银台输入密码付款并回跳 `/payment/result` 变为 `PAID` 的实测记录，需由参赛者本人在 `http://localhost:3001` 完成一次付款并留存 `outTradeNo` / 支付宝交易号。

---

## 四、配套截图清单（适用于 `webpay` 签约与赛事提交）

已生成并归档于 `assets/design/payathon-screenshots/`（统一 1280×800 PNG）：
1. **首页**：`assets/design/payathon-screenshots/01-home-attic.png`（SnackSnake 室内半地穴 Loft 洞屋主界面）
2. **商品页**：`assets/design/payathon-screenshots/02-keepsake-album-product.png`（蜕皮纪念册与 ¥9.9 精装画卷/明信片商品入口）
3. **支付页**：`assets/design/payathon-screenshots/03-alipay-paywall-modal.png`（精装水彩回忆画卷 ¥9.90 与支付宝付款弹窗）

---

## 五、隐私与安全边界声明

- **非医疗定位**：本产品仅作日常情绪记录与温和陪伴，不提供医疗诊断、心理治疗或疗效承诺；内置危机关键词检测，命中时立即停止普通互动并展示国内真实心理援助热线。
- **数据主权**：用户的原始记录默认存于本地浏览器，支持随时查看、导出与删除；免费分享卡默认去隐私脱敏处理。
