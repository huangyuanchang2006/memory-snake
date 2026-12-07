# Memory Snake｜Web MVP 技术架构与接口契约（ARCH）

版本：v0.1（PAYATHON 2026 赛时最小工程契约）  
更新日期：2026-12-07  
配套文档：[PRD.md](PRD.md) ｜ [VISUAL-SPEC.md](VISUAL-SPEC.md)  
原则：只冻结 12 月 9 日前 `app/` 落地的最小技术契约，不做过度抽象；全部业务代码与打包资源严格自包含在 `app/` 内，禁止引用 `app/` 之外的路径。

---

## 1. 技术栈与目录契约（路线 A：Web-first，后续可套 Capacitor）

- **前端（`app/web`）**：Vite + React 19 + TypeScript + Tailwind CSS + `shadcn/ui` 基础弹窗原语 + `Motion`（`motion/react`）+ HTML5 2D Canvas（像素贪吃蛇）+ `html-to-image`（`pixelRatio: 2`）。
- **后端（`app/server`）**：Node.js + TypeScript + Express（或 Hono），单进程轻量服务；开发环境前端 Vite 代理 `/api/*` 至后端，生产由后端托管或反向代理静态构建产物（SPA 兜底路由确保直接刷新 `/payment/result` 不返回 404）。
- **持久化**：赛时用户日记/蜕皮/小蛇状态默认存浏览器 `localStorage` / `IndexedDB`（明确标注本地存储、支持免费一键导出 Markdown/JSON 与一键清空）；服务端用轻量 JSON 文件或 SQLite 存储**支付宝支付订单与权益账本**（防止刷新丢失订单状态）。

```text
app/
├── package.json                 # workspace 脚本（dev / build / typecheck）
├── web/
│   ├── public/art/              # 运行时静态美术资源（支持热替换，绝不引用外部目录）
│   └── src/
│       ├── types/domain.ts      # 与后端对齐的共享数据结构
│       ├── store/useSnakeStore.ts
│       ├── components/
│       │   ├── OnboardingModal.tsx
│       │   ├── WorldStage.tsx        # 室内复古阁楼 + 室外山丘苹果树切换
│       │   ├── RecordDock.tsx        # 底部语音主按钮 + 文字切换 + 点击小蛇触发
│       │   ├── KeepsakeAlbum.tsx     # 蜕皮纪念册 + 日期时间线 + 免费标准导出
│       │   ├── ShareCardExporter.tsx # 免费轻分享卡 & 付费精装画卷/3套明信片导出
│       │   └── PaywallModal.tsx      # ¥9.9 单次画卷(Vibe Pay) + 月卡意向登记
│       ├── game/
│       │   ├── engine.ts             # 从旧 Nokia 6230 game.js 抽离的纯状态/关卡/音频引擎
│       │   └── NokiaSnakeCabinet.tsx # 可卸载 React 组件 + 滑动手势 + 4套蜕皮色板
│       └── pages/PaymentResult.tsx   # GET /payment/result 支付宝同步回跳页
└── server/
    ├── .env.example             # 仅提交模板；真实 .env 写入 .gitignore，严禁入库
    └── src/
        ├── index.ts             # HTTP 入口 + 静态/CORS/错误处理
        ├── safety/crisisGuard.ts# 高危自伤关键词前置拦截（优先于模型调用，返回免费热线）
        ├── ai/siliconflow.ts    # ASR(SenseVoiceSmall) + Chat(DeepSeek-V3) + 无Key回退
        └── pay/
            ├── alipayClient.ts  # 封装 alipay.trade.page.pay / query / notify / refund / close
            └── orderStore.ts    # 订单与已解锁画卷权益账本
```

---

## 2. 核心 TypeScript 数据契约

```ts
export type EmotionFruitType =
  | 'happy_apple'     // 开心/轻快 -> 红苹果
  | 'calm_dew'        // 平静/放空 -> 青露果（茶青哑光）
  | 'evening_wind'    // 疲惫/委屈/难过 -> 晚风果（柔雾暮蓝）
  | 'amber_pinecone'; // 焦虑/杂乱 -> 琥珀松果（暖雾陶土）

export type SceneId = 'attic' | 'yard';

export interface JournalEntry {
  id: string;
  createdAt: string;           // ISO 8601
  source: 'voice' | 'text';
  rawText: string;             // 原始输入/原始 ASR 转写（永久保留，用户可查可删）
  cleanedText: string;         // 错字轻校版（允许用户手动编辑或切回 rawText）
  fruitType: EmotionFruitType; // 可由用户轻点改选
  reply: string;               // <=40字克制短回应（纯静默模式可隐藏）
  stageId: string;             // 归属的蜕皮阶段 ID
  isSyntheticDemo?: boolean;   // 标记合成体验数据
}

export interface MoltStage {
  id: string;
  index: number;               // 第 N 次蜕皮
  startedAt: string;
  completedAt?: string;        // 完成蜕皮后填充
  dominantFruit: EmotionFruitType;
  fruitCounts: Record<EmotionFruitType, number>;
  premiumScrollUnlocked: boolean; // 仅在服务端验签/查单确认付款后置 true
  unlockedOrderNo?: string;
}

export interface SnakeThemePalette {
  id: 'classic' | EmotionFruitType;
  label: string;
  screen: string;
  grid: string;
  wall: string;
  tail: string;
  apple: string;
  gold: string;
  leaf: string;
  goldLeaf: string;
  highlight: string;
}

export type OrderStatus = 'CREATED' | 'PAID' | 'CLOSED' | 'REFUNDED';

export interface OrderRecord {
  outTradeNo: string;
  stageId: string;
  sku: 'stage_keepsake_scroll';
  totalAmount: string;         // 固定两位小数，如 "9.90"
  subject: string;
  status: OrderStatus;
  alipayTradeNo?: string;
  createdAt: string;
  paidAt?: string;
}
```

---

## 3. 前后端 REST API 契约

### 3.1 AI 与安全接口（SiliconFlow OpenAI-compatible 双模式）
- `GET /api/health` → `{ ok: true, aiMode: 'siliconflow' | 'fallback', payMode: 'sandbox' | 'production' | 'unconfigured' }`
- `POST /api/transcribe`（`multipart/form-data`，字段 `audio`）：
  - 转发至 `POST ${AI_BASE_URL}/audio/transcriptions`，默认模型 `FunAudioLLM/SenseVoiceSmall`（可由 `AI_ASR_MODEL` 切换 `TeleAI/TeleSpeechASR`）。
  - 返回：`{ rawText: string }`；无 `AI_API_KEY` 时返回 `501`，前端无缝提示改用浏览器语音输入或文字输入。
- `POST /api/respond`（`application/json`，`{ text: string, source: 'voice' | 'text', silentMode?: boolean }`）：
  1. **前置安全门禁**：先过 `crisisGuard.ts`；若命中自伤/轻生高危表达，跳过普通闲聊，直接返回 `{ isCrisis: true, cleanedText: text, fruitType: 'evening_wind', reply: '<克制温和安全提示>', crisisResources: [...] }`（永久免费，无任何游戏化阻挡）。
  2. **单次 LLM JSON 调用**：调用 `POST ${AI_BASE_URL}/chat/completions`，默认模型 `deepseek-ai/DeepSeek-V3`（可由 `AI_CHAT_MODEL` 切 `Qwen/Qwen3-32B` 非思考模式），强制严格 JSON 输出：
     ```json
     {
       "cleanedText": "仅修正同音错别字与标点，绝不改写用户原意与口吻",
       "fruitType": "evening_wind",
       "reply": "<=40字极短克制回应，不评判、不给建议、不追问"
     }
     ```
  3. **无 Key / 超时优雅回退**：自动走本地关键词归类 + 温和短句库，绝不阻塞倾诉闭环。

### 3.2 支付宝 Vibe Pay 网页收款接口（严格遵循 `~/.agents/skills/alipay-aipay` `web-pay.md`）
- **唯一默认下单接口**：`alipay.trade.page.pay`，`product_code` 固定 `FAST_INSTANT_TRADE_PAY`（统一覆盖 PC 与手机 H5，不混用 `wap.pay` / `app.pay`）；Node.js SDK 使用 `pageExec`（POST）。
- `POST /api/pay/create`（`{ stageId: string, sku: 'stage_keepsake_scroll' }`）：
  - 服务端生成唯一 `out_trade_no` 与 `OrderRecord`，服务端定价 `total_amount = "9.90"`（禁止前端篡改金额），传入项目实际 `return_url`（`${PUBLIC_BASE_URL}/payment/result`）与可选 `notify_url`（`${PUBLIC_BASE_URL}/api/pay/notify`）。
  - 返回：`{ outTradeNo: string, formHtml: string }`（前端渲染并自动提交 HTML 表单唤起支付宝收银台）。
- `POST /api/pay/notify`：接收支付宝异步通知，**RSA2 验签 + 校验 `out_trade_no` / `total_amount` / `app_id`**，幂等将订单置为 `PAID` 并返回纯文本 `success`。
- `GET /api/pay/query/:outTradeNo`：服务端主动调用 `alipay.trade.query` 核验真实交易状态；若 `TRADE_SUCCESS` / `TRADE_FINISHED` 则同步落账为 `PAID` 并返回 `{ order, unlocked: boolean }`。
- `POST /api/pay/refund` / `GET /api/pay/refund/:outTradeNo` / `POST /api/pay/close`：按官方契约补齐退款、退款查询与关闭交易接口。
- **前端结果页 `GET /payment/result`**：
  - 无参数直接访问时展示安全中性态（不报错、不绕过验签）；
  - 带回跳 `out_trade_no` 时**仅把 `return_url` 当跳转通知**，立即请求 `GET /api/pay/query/:outTradeNo`，**只认服务端返回 `unlocked: true`** 才解锁该阶段精装画卷与 3 套定制明信片。

---

## 4. 环境变量契约（`app/server/.env`，严禁提交至 Git）

```env
PORT=3001
PUBLIC_BASE_URL=http://localhost:5173

# SiliconFlow (OpenAI-compatible)
AI_BASE_URL=https://api.siliconflow.cn/v1
AI_API_KEY=
AI_CHAT_MODEL=deepseek-ai/DeepSeek-V3
AI_ASR_MODEL=FunAudioLLM/SenseVoiceSmall

# Alipay Vibe Pay (alipay.trade.page.pay)
ALIPAY_ENV=sandbox
ALIPAY_APP_ID=
ALIPAY_PRIVATE_KEY=
ALIPAY_PUBLIC_KEY=
ALIPAY_GATEWAY=https://openapi-sandbox.dl.alipaydev.com/gateway.do
ALIPAY_NOTIFY_URL=
```

---

## 5. 旧 Nokia 6230 源码抽离契约（切片 1）

- **参考只读源路径（项目目录外，严禁直接 import 或修改原文件）**：`/Users/huagong/Documents/Codex/2026-09-08/referenced-chatgpt-conversation-this-is-an/game.js`（及 `styles.css` 配色参考）。
- **重构目标**：在 `app/web/src/game/` 中抽离纯 TypeScript 引擎 + `<NokiaSnakeCabinet activeMoltPalette={...} onExit={...} />`：
  1. 保留 12 关迷宫数据、4 档速度、撞墙/穿墙模式、Signal Fruit、Web Audio 8-bit 音效；
  2. 彻底清除全局 `document.querySelector` 与未销毁定时器——组件 `unmount` 时必须释放 `setInterval`/`setTimeout`/`keydown`/`AudioContext`；
  3. 剥离旧网页深色外壳，改为机台屏幕画中画视图，补充移动端触摸滑动手势（swipe）与「经典诺基亚绿 / 主世界最新蜕皮色」一键切换；
  4. 零玩法耦合：游戏结束/过关仅存本地最高分，不修改 `JournalEntry` 或 `MoltStage`。

---

## 6. 切片执行与验证门禁

1. **切片 1**：初始化 `app/web` + `app/server` 工程脚手架、占位美术复制至 `app/web/public/art/`、完成 `<NokiaSnakeCabinet />` 抽离与 4 色板测试。验证：`npm run typecheck && npm run build`。
2. **切片 2**：实现主世界双场景、初见仪式、语音/文字倾诉、SiliconFlow 双模式后端 + `crisisGuard`、果实改选、阶段蜕皮、纪念册时间线与免费 Markdown/JSON 导出。验证：单测覆盖 `crisisGuard` 与蜕皮主导色计算 + 浏览器走通完整倾诉→蜕皮闭环。
3. **切片 3**：实现 `html-to-image` 免费轻分享卡 & 付费精装画卷/3 套明信片导出；按 `~/.agents/skills/alipay-aipay` 官方流程配置沙箱（`.alipay-sandbox.json`），打通 `alipay.trade.page.pay` 下单、沙箱收银台付款与 `/payment/result` 查单解锁；截取首页/商品页/支付页 3 图用于签约入驻。
