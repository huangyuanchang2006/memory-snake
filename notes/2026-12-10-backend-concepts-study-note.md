---
title: SnackSnake 后端基础概念与架构复盘笔记
date: 2026-12-10
project: SnackSnake (Memory Snake)
category: learning-note
source: grill-me-backend-quiz
tags:
  - backend
  - serverless
  - vercel
  - payment
  - idempotency
  - resilience
  - supabase
  - upstash-redis
knowledge_snapshot:
  solid:
    - payment-trust-boundary
    - server-side-secrets-isolation
    - pre-llm-safety-guardrail
  clarified_this_session:
    - build-time-vs-runtime
    - nodejs-vs-vite-layering
    - serverless-ephemeral-tmp-vs-external-db
    - idempotency-key-and-webhook-deduplication
    - graceful-degradation-vs-fail-closed
  next_to_learn:
    - database-concurrency-and-race-conditions
    - serverless-connection-pooling-vs-http-rest
    - structured-logging-and-observability
---

# SnackSnake 后端基础概念与架构复盘笔记

本笔记基于 2026-12-10 结合 SnackSnake 现有后端代码进行的 6 题架构问答整理，聚焦本轮暴露出的心智模型偏差、已理顺的核心概念，以及下一步推进「Serverless 订单持久化」会用到的延伸知识。

---

## 1. 知识盘点（Knowledge Snapshot）

| 主题领域 | 当前掌握状态 | 核心要点 |
| :--- | :--- | :--- |
| 信任边界（Trust Boundary） | 较稳 | 不信任浏览器 URL 参数、前端代码和 `localStorage`；金额与解锁状态必须以服务端为准 |
| 密钥隔离（Secrets Isolation） | 较稳 | 敏感密钥只放服务端环境变量，前端仅通过 `/api/*` 间接触达 |
| 构建期 vs. 运行期（Build Time vs. Runtime） | 本轮理顺 | Node.js 是底层 JS 运行时，Vite 是跑在 Node.js 上的前端构建工具；浏览器只运行编译后的 HTML/CSS/JS |
| Serverless 三层架构与 `/tmp` | 本轮理顺 | Vercel 上跑的是打包后的 Express 后端容器；`/tmp` 是云端临时盘而非本地文件，持久化必须外接数据库 |
| 幂等性（Idempotency） | 本轮理顺 | 重复回调/重试退款必须靠唯一键去重 + 状态机守卫，保证执行 1 次和 N 次结果一致 |
| 优雅降级 vs. 失效关闭（Fail-Open vs. Fail-Closed） | 本轮理顺 | AI 回应可降级到本地规则；支付验签与安全拦截必须严格拒绝 |

---

## 2. 核心概念逐项拆解

### 2.1 构建期 vs. 运行期（Build Time vs. Runtime）与 Node.js / Vite 关系

**常见误区**：把 Node.js 和 Vite 当成“两个并列的构建工具”，或以为浏览器运行网页时会用到 Vite / Node.js。

**准确模型**：
- **Node.js（JavaScript Runtime）**：底层 JS 运行环境，让 JavaScript 可以脱离浏览器直接在电脑或服务器上运行。
- **Vite（Frontend Build Tool / Bundler）**：跑在 Node.js 上面的前端打包工具，负责在构建期把 TypeScript + React 编译成纯静态的 HTML / CSS / JavaScript（产物在 `app/web/dist/`）。
- **上线运行期（Production Runtime）**：用户浏览器只下载并执行编译好的 HTML / CSS / JS，浏览器里没有 Vite 也没有 Node.js；而 Express 后端（`app/server/src/` 打包为 `app/api/_server.cjs`）则运行在 Vercel 云端的 Node.js 容器里。

```yaml
toolchain_vs_runtime:
  build_time:
    host: "Local Mac or Vercel Build Machine"
    engine: "Node.js (JS Runtime)"
    tools:
      frontend_bundler: "Vite -> outputs static HTML/CSS/JS to app/web/dist"
      backend_bundler: "tsc + esbuild -> outputs app/api/_server.cjs"
  runtime:
    frontend:
      host: "User's Browser (Browser Runtime)"
      executes: "Compiled HTML / CSS / JavaScript only"
    backend:
      host: "Local Node.js (dev) or Vercel Serverless Container (prod)"
      executes: "Express app via createApp()"
```

---

### 2.2 Serverless 三层架构：本地文件 vs. 云端 `/tmp` vs. 外部数据库

**常见误区**：把 `/tmp/snacksnake-orders.json` 当成本地文件，或把 Vercel Serverless 当成某种“专门写 `/tmp` 的特殊函数”。

**准确模型**：
- **Vercel Serverless Function** 运行的就是你的整个 Express 后端（`app/api/index.js` 导出 `createApp()`，`app/vercel.json` 把 `/api/*` 重写到 `/api/index`）。
- 它与传统常驻服务器（long-running server）的区别在于**无状态、按需拉起、用完即弃（stateless & ephemeral）**：
  - 空闲后容器被回收，下次请求触发**冷启动（cold start）**，临时盘清空；
  - 并发高时会同时拉起多个实例（**水平扩缩容，horizontal scaling**），各实例之间磁盘不共享。
- 代码里的两套路径对应两种完全不同的机器：
  - `app/server/.data/orders.json`：仅在**本机开发**时写入你的 Mac 硬盘，云端没有这个文件，且 Vercel 代码目录默认是**只读文件系统（read-only filesystem）**。
  - `/tmp/snacksnake-orders.json`：写入**Vercel 云端当前临时容器**的临时目录，容器销毁或换实例即丢失。
- **Vercel 本身不是数据库**：Vercel 后台的 Storage / Marketplace 是第三方托管数据库（如 Upstash Redis、Supabase、Neon Postgres）的集成入口，负责代建/绑定并把连接凭证注入环境变量。

```yaml
three_tier_architecture:
  tier_1_frontend:
    where: "User's Browser"
    role: "Render UI, collect input, call /api/* via fetch"
  tier_2_backend:
    where: "Vercel Serverless Function (app/api/index.js -> Express)"
    role: "Auth/signature verification, server-authoritative pricing, AI proxy, payment orchestration"
    storage_limitation: "Code dir is read-only; /tmp is per-instance and ephemeral"
  tier_3_persistence:
    where: "External Managed Database (e.g., Supabase Postgres or Upstash Redis)"
    role: "Shared persistent ledger across all Serverless instances and cold starts"
    examples:
      supabase_postgres:
        pros: "Relational SQL table (orders), visual dashboard, easy future expansion"
        tradeoffs: "Requires table schema + RLS/service_role config; free tier pauses when idle"
      upstash_redis:
        pros: "Key-Value JSON store matching OrderStore 1:1, HTTP REST API works with native Node 20 fetch"
        tradeoffs: "Not designed for complex relational queries"
```

---

### 2.3 支付信任边界（Payment Trust Boundary）

**核心原则**：**客户端不可信（never trust the client）**。

1. **服务端权威定价（Server-Authoritative Pricing）**：`POST /api/pay/create` 在服务端写死 `'9.90'`（`app/server/src/routes/payment.ts`），绝不接收前端传来的金额。
2. **同步回跳不可信（Unreliable Synchronous Redirect）**：
   - `return_url`（`/payment/result?out_trade_no=...`）可能被用户在地址栏手动伪造或重放（**URL spoofing / tampering**），从而在未付款、取消付款或支付失败时绕过付费；
   - 正常流程下也可能因用户关闭页面而丢跳，或无法反映后续退款/关单状态。
3. **正确核验链路**：
   - 前端只把 `return_url` 当页面入口触发器，拿到 `out_trade_no` 后请求 `GET /api/pay/query/:outTradeNo`；
   - 后端执行**服务端对账查单（server-to-server trade query）**，同时配合支付宝直连后端的**异步通知（async webhook / notify）**，核验交易状态与实付金额（`amountCents === order.totalCents`）全部一致后才返回 `unlocked: true`。

---

### 2.4 幂等性（Idempotency）与异步回调处理（Webhook Handling）

**定义**：同一个操作执行 1 次和执行 N 次，对系统最终状态产生的效果完全一致，不会重复入账或重复退款。

- **为什么必须做**：支付宝异步通知采用**至少一次投递（at-least-once delivery）**，超时或网络抖动时会重发同一条通知；退款请求也可能因客户端超时而重试。
- **SnackSnake 中的两处落地**（`app/server/src/pay/orderStore.ts`）：
  1. **支付回调幂等**：`markPaid()` 记录已处理的 `notify_id`（**去重日志，deduplication log**），并用**状态机守卫（state-machine guard）**保证仅当 `status === 'CREATED'` 时才推进到 `PAID`；重复收到时无副作用，且仍返回纯文本 `success` 告知支付宝停止重试（返回 `500` 或 `fail` 会触发指数退避重试，exponential backoff）。
  2. **退款幂等键校验（Idempotency Key Check）**：`canRefund()` 通过唯一退款请求号 `outRequestNo` 判断是否为同一笔退款的重试；若已存在且金额一致则复用原结果，若金额不一致则直接拒绝（`OUT_REQUEST_NO_AMOUNT_MISMATCH`），防止网络重试导致重复退款。

---

### 2.5 密钥与环境变量边界（Secrets & Environment Variable Boundary）

- **前端打包内联陷阱（Bundle Inlining Trap）**：Vite 会把所有 `VITE_*` 环境变量以及前端 `import` 的文件内容直接打包进公开下发给浏览器的 JS 中；哪怕文件在 `.gitignore` 里不提交 Git，打开浏览器 DevTools 依然明文可见。
- **编码 ≠ 加密（Encoding ≠ Encryption）**：Base64 只是编码格式，一行 `atob()` 就能还原，不能用来隐藏密钥。
- **权限边界**：`SUPABASE_SERVICE_ROLE_KEY` 会绕过**行级安全策略（RLS, Row Level Security）**，连同 `ALIPAY_PRIVATE_KEY`、`AI_API_KEY`、Upstash REST Token 都只能放在 `app/server` 对应的服务端环境变量里（本地放 `app/server/.env`，线上放 Vercel Environment Variables）。

---

### 2.6 优雅降级（Graceful Degradation / Fail-Open）vs. 失效关闭（Fail-Closed）

```yaml
failure_strategy_matrix:
  graceful_degradation_fail_open:
    when_to_use: "Non-critical enhancements (AI reply, text cleanup, optional enrichment)"
    project_example: "app/server/src/ai/siliconflow.ts -> generateCompanionResponse()"
    triggers:
      - "Missing AI_API_KEY"
      - "Upstream timeout (>15s via AbortSignal.timeout)"
      - "Non-2xx HTTP error (429 rate limit / 5xx outage)"
      - "Malformed JSON or invalid fruitType enum from LLM"
    fallback_behavior: "buildFallbackResponse() runs local regex keyword scoring + preset short reply (mode: 'fallback'), keeping core journaling unbroken"
  explicit_recoverable_error:
    when_to_use: "Capabilities that cannot be emulated locally (cloud ASR)"
    project_example: "app/server/src/routes/companion.ts -> POST /api/transcribe"
    behavior: "Return explicit 501 ASR_UNCONFIGURED / 502 ASR_FAILED so frontend guides user to browser speech or text input"
  fail_closed:
    when_to_use: "Security, money, and user safety boundaries"
    project_examples:
      - "crisisGuard.ts: pre-LLM deterministic safety guardrail runs BEFORE any LLM call"
      - "payment.ts: Alipay signature / amount mismatch must return 'fail' and never unlock"
      - "uploadError.ts: enforce 15 MB limit server-side (413 Payload Too Large)"
```

---

## 3. 下一步延伸学习清单（对接外部数据库时直接会用到）

1. **并发竞争与原子更新（Concurrency & Race Conditions）**：
   - 当支付宝异步通知（`POST /api/pay/notify`）和前端回跳查单（`GET /api/pay/query/:outTradeNo`）在毫秒级同时到达两个 Serverless 实例时，直接“先读整个 JSON → 改内存 → 整份写回”会产生**覆盖写丢失（lost update）**。
   - 接外部数据库时应按单笔订单 `outTradeNo` 独立存取，并结合条件更新 / 事务（optimistic locking / SQL transaction / Redis atomic ops）保证状态流转安全。
2. **Serverless 下的数据库连接方式（HTTP REST vs. TCP Connection Pooling）**：
   - 传统 Postgres 长连接（TCP connection）在 Serverless 高并发冷启动时容易把数据库连接数打满（connection exhaustion）。
   - 因此在 Vercel Serverless 上优先使用 **HTTP/REST API**（如 Upstash Redis REST、Supabase PostgREST）或带连接池的 Serverless 驱动（transaction pooler / PgBouncer）。
3. **脱敏日志与可观测性（Sanitized Logging & Observability）**：
   - 线上排查支付或外部存储故障时，日志只能记录非敏感元信息（如 `outTradeNo`、HTTP 状态码、耗时、`mode`），严禁打印环境变量、私钥、完整请求头或用户原始日记内容（参考 `siliconflow.ts` 第 137 行的固定告警日志做法）。
