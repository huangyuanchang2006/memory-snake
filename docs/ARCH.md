# SnackSnake｜Web MVP 技术架构与接口契约（ARCH）

版本：v0.3（决赛候选工程契约）
更新日期：2026-12-25
配套文档：[PRD.md](PRD.md) ｜ [VISUAL-SPEC.md](VISUAL-SPEC.md)
状态：前后端工程已存在，下文数据结构与 API 为设计契约，实际实现以源码为准；实现/验收差异见 [STATUS.md](STATUS.md)，不要重新初始化工程。

原则：全部业务代码与打包资源严格自包含在 `app/` 内，禁止引用 `app/` 之外的路径。

---

## 1. 技术栈与目录契约（路线 A：Web-first，后续可套 Capacitor）

- **前端（`app/web`）**：Vite + React 19 + TypeScript + Tailwind CSS + `shadcn/ui` 基础弹窗原语 + `Motion`（`motion/react`）+ HTML5 2D Canvas（像素贪吃蛇）+ `html-to-image`（`pixelRatio: 2`）。
- **后端（`app/server`）**：Node.js + TypeScript + Express，单进程轻量服务；开发环境前端 Vite 代理 `/api/*` 至后端，生产由后端托管或反向代理静态构建产物（SPA 兜底路由确保直接刷新 `/payment/result` 不返回 404）。
- **本机存档**　`store/worldStorage.ts` 在 Web Locks 内重读 `localStorage` 的 `memory-snake-world-v1`，将本次操作应用到最新值。没有 Web Locks 时使用 IndexedDB 空表的读写事务排队，不另存日记。跨页通知和重新进入页面时重读。读取失败暂停写入，能取出原串时可导出。写入失败显式返回失败。首次访问与坏档分开处理。
- **演示与清空**　合成体验重新挂载独立内存状态，使用本地文字回应，关闭录音和购买。退出或刷新丢弃体验更改。个人模式清空时更新首阶段标识，旧转写在发出前、旧回应在落盘前校验标识。清空保留已购场景和对应订单、鳞光与库存，重建日记阶段。
- **订单账本**　服务端沿用 `pay/orderStore.ts` 的 KV 或文件实现。跨实例恢复依赖可用的持久账本，交易号本身不含画卷阶段。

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
│       │   ├── WorldStage.tsx        # 洞屋、苹果树庭院与温室切换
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
        ├── index.ts             # 环境加载、本地监听；兼容导出 createApp / resolveRuntimeModes
        ├── app.ts               # Express 应用装配、静态资源与 SPA 回退；不自行监听或加载 .env
        ├── runtime.ts           # AI / 支付运行模式解析
        ├── routes/
        │   ├── companion.ts    # /api/respond、/api/transcribe
        │   └── payment.ts      # /api/pay 下的创建、查单、通知、退款与关单
        ├── middleware/uploadError.ts # 音频上传错误映射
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
  | 'happy_apple'     // 开心/轻快 -> 富士苹果
  | 'calm_dew'        // 平静/放空 -> 青苹果（茶青哑光）
  | 'evening_wind'    // 疲惫/委屈/难过 -> 深红蛇果（柔雾暮蓝）
  | 'amber_pinecone'; // 焦虑/杂乱 -> 金冠苹果（暖雾陶土）

export type DlcSceneId = 'greenhouse';
export type SceneId = 'attic' | 'yard' | DlcSceneId;

export interface JournalEntry {
  id: string;
  createdAt: string;           // ISO 8601
  source: 'voice' | 'text';
  rawText: string;             // 发送时确认的原文（语音含手动校对，可查看、删除、导出）
  cleanedText: string;         // 错字轻校版（允许用户手动编辑或切回 rawText）
  fruitType: EmotionFruitType; // 可由用户轻点改选
  reply: string;               // <=40字克制短回应（纯静默模式可隐藏）
  stageId: string;             // 归属的蜕皮阶段 ID
  isSyntheticDemo?: boolean;   // 标记合成体验数据
  needsFruitReview?: boolean;  // 旧记录缺少果实，待用户更正，不参与果实统计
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
  id: 'classic' | 'vintage' | EmotionFruitType;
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
  stageId?: string;
  sceneId?: DlcSceneId;
  sku: 'stage_keepsake_scroll' | 'scene_dlc_greenhouse';
  totalAmount: string;         // 固定两位小数，如 "9.90"
  subject: string;
  status: OrderStatus;
  alipayTradeNo?: string;
  createdAt?: string;
  paidAt?: string;
}
```

---

### 2.1 记录、练习与苹果树 · 2026-12-24

产品规则见 [PRD 第 2、3 节](PRD.md)。以下为本地工程做法，时间阈值、字段布局和动效时序均可调整。按钮只发出请求，成功反馈依据存档提交结果。计时器、动画回调和组件重挂载不能决定余额。

| 边界 | 实现与不变量 |
|---|---|
| 记录 | `App.tsx` 防止同时提交，`eventId()` 生成不含原文的标识。`useSnakeStore.recordEntry` 在锁内检查首阶段与重复记录 ID，一次写入原文、轻校文本、情绪、阶段与树。第五条在同次提交结束旧阶段、建立新阶段。仅 `appleGrew` 为真时显示成熟反馈 |
| 练习 | `BreathworkModal` 每次开始生成一个 `practiceId`。当前工程暂定计时结束或主动选择「到这里就好」且实际练习至少 5 秒时请求 `completePractice`。暂停时长不计，直接关窗不触发此结算。5 秒仅用于过滤误触，界面不设置奖励倒计时。更短的练习仍可自愿保存记录 |
| 一次结算 | `lib/appleTree.ts` 的 `applySelfCareEvent` 用同一练习 ID 处理结束和选存，先到者结算，后到者可关联尚未摘取的苹果。满树也保留去重凭据，避免后续补发。未选存时无日记、阶段统计或虚构情绪。仅 `grew` 显示熟果提示 |
| 时钟 | `APPLE_RULES` 集中配置 5 颗起始、12 颗容量、2 小时周期、每颗 1 鳞光。`settleAppleTree` 用注入的毫秒时间减 `cycleStart`，只认完整周期并保留不足一周期的余量。时间倒退不扣果。满树后采下第一颗重启时钟，无超额库存 |
| 采摘 | `AppleCanopy` 只呈现树上的 `id / spot / fruitType`。位置可复用，果实 ID 由 `nextSerial` 递增。按果实 ID 从锁内最新状态采收，重复请求找不到同一果实。去果、累计采收和余额同次写入，独立于日记。仅温室仍能按旧花盆 ID 采收 |
| 小铺 | `lib/garden.ts` 的 `SHOP_ITEMS` 定价。余额保留 `garden.dewLeaves` 原字段，显示为鳞光。按商品、余额、库存、所有权和场景权益校验后扣款。当前暂以同商品前后点击小于 450 毫秒防连点，消耗品库存上限 99。人民币订单另走服务端 |
| 隐私 | 苹果仅在与一条仍存在的记录关联时带 `entryId`。纠正时同步尚未采摘的果色。删除时 `reviseApple` 去关联，颜色回到与情绪无关的自然序列。练习凭据只含随机 ID 与可选的未采苹果 ID，清空日记会解除全部关联并清除凭据 |

### 2.2 存档迁移与回退

继续使用同一来源下的 `memory-snake-world-v1`。已有 `garden.appleTree` 时校验树、果位、序号、凭据后读取，禁止重新发初始苹果。旧档缺树时，按已有主庭院成熟及离线到期根点数量一比一映射，未成熟部分取进度最高者折算到两小时周期。没有可识别的旧主庭院根点才使用新树初值。旧根点留作兼容，不再逐株计时或发奖。温室独立保留花盆与收益规则。

保留姓名、偏好、原文、纠正、历史阶段、订单、已购权益、摆放、库存、累计采收和原余额。先验证数据，再补齐允许缺省的旧字段。无法辨认的存档暂停写入并提供原串备份。切勿通过换键或清空数据处理异常。

**跨版本保护**　首阶段内的 `appleRecovery` 与本机世界同次原子写入，保留数量、序号、计时起点、累计采收和旧庭院最新时钟。进入视图、分享和导出前剥离。旧页面丢弃树但保留此字段时，可恢复数量、扣除能确认的旧园采摘并换用新果实 ID，避免旧点击重放。无法恢复被旧客户端覆盖的逐果关联、颜色、练习凭据或所有跨版本更改。该字段不能替代备份。

**清空**　主动清空日记会创建新的日记标识、断开旧果色关联、删除练习凭据，保留余额、物品和温室。已购画卷只保留有订单号的阶段 ID 与订单号至 `clearedScrollOrders`，不会重新解锁新阶段。原阶段内容无法凭订单重建，清空前提示先导出。多标签写入先取 Web Locks，无此接口时通过 IndexedDB 读写事务串行化，锁库不存日记副本。

**回退建议**　旧代码写回时可能丢失新树字段，旧根点也不再随新树更新。优先保留新存档读写层，回退问题界面或暂时关闭采摘，避免旧版和新版并行写入。上线与回退前均应在隔离副本演练旧档、已迁移档和损坏档，并提示关闭旧页、备份个人数据。不得把日记导出当作可恢复全部余额与权益的全量存档。

### 2.3 表现与数据解耦

`WorldStage` 按 `petMotion` 调度姿态，`StoryCompanion` 显示相应帧，`useYardWalk` 管理室外移动。普通回应进入点头姿态后再显示正文。输入和录音可打断移动，静默与减少动态保留静态反馈，危机支持跳过普通动作等待。基础外观与 `FRUIT_META` 的果色和阶段色分开。复杂连续动作仅留在实验目录。

## 3. 前后端 REST API 契约

### 3.1 AI 与安全接口（SiliconFlow OpenAI-compatible 双模式）
- `GET /api/health` → `{ ok: true, aiMode: 'siliconflow' | 'fallback', payMode: 'sandbox' | 'production' | 'unconfigured', orderStoreMode: 'kv' | 'file' | 'tmp' }`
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
  3. **无 Key / 超时优雅回退**：由前后端共用的 `ai/ordinary.ts` 归类，命中合适的具体情境才返回短句。

2026-12-25 普通回应　`reply` 可以是空字符串。模型输出与旧服务响应都经过 `cleanOrdinaryReply`，命中动作旁白、套话或超出 40 个字符时整句隐藏。空回复保留动作、果实纠正和读屏保存状态。纪念册与私藏画卷用 `JournalReply` 过滤旧回复的展示，原始日记、轻校文本及 Markdown / JSON 备份不做替换。危机支持独立校验并立即展示。

2026-12-25 语音草稿　`RecordDock` 将已确认的前文与当次临时识别分开。浏览器支持时优先实时听写，`SpeechTranscript` 合并自动重启的分段。`appendDictation` 只把当前段追加到用户校对后的前文。暂停时冻结可见文字，尚无文字的浏览器最多等 1.8 秒接收停止后的结果。无浏览器识别且已配置云端时，或识别失败后用户主动切换时，录音按段在暂停后调用 `/api/transcribe`。同一草稿续说沿用主动选择的云端通道。取消时作废当前会话并释放麦克风，迟到结果无法改写新草稿。只有明确发送时才调用 `/api/respond` 并沿用原有写入与危机处理。语音原文是用户确认的校对稿，不落盘音频、实时字幕或早期版本。

2026-12-24 模式边界　服务端根据 `AI_API_KEY` 是否非空选择模式。健康接口反映配置状态，逐条回应以契约里的 `mode` 为准。云端文字调用超时 15 秒，转写超时 25 秒。客户端文字请求设 19 秒限时。无密钥或模型不可用时用规则短句，浏览器识别取决于设备支持及权限，合成体验只使用本地文字。查验模型和支付需分别保留真实调用证据，勿记录密钥、原文或音频。

2026-12-21 客户端边界　转写会话取消时废弃会话并中止请求。浏览器识别重启时拼接分段。`/api/respond` 网络不可达或静态站返回 404/405 时可以使用本地回应。业务错误、其他 HTTP 错误以及字段不完整的成功响应不入档。普通与支持卡的返回值分别校验，支持卡不写入日记。

### 3.2 支付宝 Vibe Pay 网页收款接口（严格遵循 `~/.agents/skills/alipay-aipay` `web-pay.md`）
- **唯一默认下单接口**：`alipay.trade.page.pay`，`product_code` 固定 `FAST_INSTANT_TRADE_PAY`（统一覆盖 PC 与手机 H5，不混用 `wap.pay` / `app.pay`）；Node.js SDK 使用 `pageExec`（POST）。
- `POST /api/pay/create`（`{ stageId: string, sku: 'stage_keepsake_scroll' }`）：
  - 服务端生成唯一 `out_trade_no` 与 `OrderRecord`，服务端定价 `total_amount = "9.90"`（禁止前端篡改金额），传入项目实际 `return_url`（`${PUBLIC_BASE_URL}/payment/result`）与可选 `notify_url`（`${PUBLIC_BASE_URL}/api/pay/notify`）。
  - 返回：`{ outTradeNo: string, formHtml: string }`（前端渲染并自动提交 HTML 表单唤起支付宝收银台）。
- `POST /api/pay/notify`：接收支付宝异步通知，**RSA2 验签 + 校验 `out_trade_no` / `total_amount` / `app_id`**，幂等将订单置为 `PAID` 并返回纯文本 `success`。
- `GET /api/pay/query/:outTradeNo` 返回 `{ order, tradeStatus, unlocked }`。已支付账本要核对订单、金额、商品及待退款状态。主动查单核对成功码、回显订单、状态和金额。Vercel 实例缺账本时，只能恢复可唯一识别的温室。画卷即使查到交易成功也返回 `unlocked: false`，不能用占位阶段或当前阶段补发。已知待退款暂停新授权，匹配的退款回查成功后幂等落账。
- `POST /api/pay/refund` / `GET /api/pay/refund/:outTradeNo` / `POST /api/pay/close`：按官方契约补齐退款、退款查询与关闭交易接口。
- **前端结果页 `GET /payment/result`**：
  - 无参数直接访问时展示安全中性态（不报错、不绕过验签）；
  - 带回跳 `out_trade_no` 时，只有服务端结果、订单、商品和本机目标一致且保存成功才展示解锁。无法核验、缺绑定、本机阶段不存在、保存失败均有重查入口。Vite 预览与 Express、Vercel 对齐 `/payment/assets/` 和 `/payment/art/` 映射，继续支持相对资源路径。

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

## 5. Nokia 6230 引擎维护边界（保留来源说明）

- **参考只读源路径（项目目录外，严禁直接 import 或修改原文件）**：`/Users/huagong/Documents/Codex/2026-09-08/referenced-chatgpt-conversation-this-is-an/game.js`（及 `styles.css` 配色参考）。
- **重构目标**：在 `app/web/src/game/` 中抽离纯 TypeScript 引擎 + `<NokiaSnakeCabinet activeMoltPalette={...} onExit={...} />`：
  1. 保留 12 关迷宫数据、4 档速度、撞墙/穿墙模式、Signal Fruit、Web Audio 8-bit 音效；
  2. 彻底清除全局 `document.querySelector` 与未销毁定时器——组件 `unmount` 时必须释放 `setInterval`/`setTimeout`/`keydown`/`AudioContext`；
  3. 剥离旧网页深色外壳，改为机台屏幕画中画视图，补充移动端触摸滑动手势（swipe）与「经典诺基亚绿 / 主世界最新蜕皮色」一键切换；
  4. 零玩法耦合：游戏结束/过关仅存本地最高分，不修改 `JournalEntry` 或 `MoltStage`。

---

## 6. 开发与验证

已有工程位于 `app/`，不再按旧切片计划重复搭建。室内外母图、品牌、交互和付费范围以 PRD/VISUAL-SPEC 为准。

- 工作区校验：在 `app/` 运行 `npm run typecheck`、`npm run build`、`npm test`；通过不等于浏览器、真实付款或线上验收通过。
- 本地启动：`npm run dev`；生产构建另通过 esbuild 生成 `api/_server.cjs`。`app/vercel.json` 配置 Serverless API、前端静态输出与 SPA 回退。
- 支持本机全栈、Vercel 部署及 GitHub Pages 静态降级；域名、线上支付模式、持久化可靠性与未完成验收见 [STATUS.md](STATUS.md)。早期 JSON/SQLite 账本契约不能代替对 Serverless 持久化能力的检查。
- 模型 ID、支付宝接口与密钥配置沿用既有工程契约；此处保留历史接入选择，不表示本轮重新核实服务商规范或线上可用性。

### 2026-12-09：后端职责拆分

启动入口 `index.ts` 调用 `app.ts` 创建应用；应用装配健康检查、AI/支付 Router、静态资源与上传错误中间件。Router 继续调用原有 AI、支付客户端与订单存储，原 API 路径、业务规则和默认路径解析保持不变。`api/index.js` 仍通过打包入口导出的 `createApp` 创建 Serverless 应用。

`app.test.ts` 在本地临时端口验证路由挂载、离线回应、参数校验及 15 MB 上传限制，不发起真实 AI 调用或支付操作。测试需要允许本地端口监听。此轮仅拆分后端职责；前端状态与录音大组件、Serverless 订单持久化仍需分别评估，不视为已解决。

## 7. 历史技术提案 · 2026-12-13 场景空间与角色回应

下列内容仅用于追溯。主庭院与数据迁移以第 2.1、2.2 节为准，复杂运动研究不阻挡本轮发布。

- 场景共用原图逻辑坐标与同一套缩放/横移映射；明确对象根点/角色身体接地点，素材透明留白须在配置中补偿，不用每个断点手写偏移碰运气。
- 候选场景数据分别描述通行面、路径节点与边、落脚点、物体基底/冠幅、遮挡层和桥面高度层；点击热区与角色落脚点分开，桥热区的矩形中心不能直接用作脚点。
- 前后关系不能仅靠统一 z-index 或屏幕 y 排序；门框、灌木、桥栏需按空间拆分或遮罩，桥面和水面分属不同承载面。先在标注稿中验证，再定最小数据结构。
- 植物定义与固定种植点/物种绑定；随机变化可用于同类外观或果实数量，不应使同一灌木采收后变成另一物种。建立期与果实再生循环分离为候选方案，保留现有免费经济边界。
- 角色候选动作状态链：察觉 → 倾听/接食 → 回应 → 自然回待机，移动有起步/转向/停下；语义事件驱动动作，不仅由当前颜色或全局 toast 驱动。输入/求助优先，装饰动作可打断、防重复执行与计账。
- 逐帧/骨骼/三渲二均未选定；同一接地点与体积规范适用于各管线。样片需检查移动端解码/内存、透明边缘、低动态替代与动作接缝，不先承诺帧率或引入重型运行时。
- 去掉苹果种植点时旧存档必须保留露叶、已购物品、日记与付费权益；槽位/果簇映射与数据版本策略待设计。不能用改 storage key 或删除 localStorage 代替迁移。
- 本轮未更改后端、AI 模型、支付或存储契约。Astra 作为制作工具候选，不自动替换情绪回应服务。
