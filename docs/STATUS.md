# SnackSnake｜当前状态与交接

更新：2026-12-26。本文件只记录实现证据、限制与下一步；需求以 [PRD](PRD.md) 为准，不重复抄写产品规格。

## 2026-12-26 · 付费入口、收银弹窗/回执页与 9:16 分享卡体系改版（方向 B + 深度打磨）

本轮改动仅在本地工作区完成验证（全部代码位于 `app/web/`），未提交、未推送、未部署，未触碰后端、`alipay.trade.page.pay`（`FAST_INSTANT_TRADE_PAY`）契约、`4318` 固定演示版与生产环境配置。

- **旧 AI 拼图素材全面退场与现行素材统一**：新增 [KeepsakeVisuals.tsx](../app/web/src/components/KeepsakeVisuals.tsx)（`CompanionStaticPose`、`KeepsakeMiniFanPreview`、`EmptyAlbumSpecimen`、`OrchardColorStrip`、`SpecimenPostmark`、`StampFrameMark`、`LockedVeilOverlay`、`BotanicalPaperMotif`），全面复用已过审的 R04/R05 资产（`apple-hill.webp`、`pet/{A3,B3,plum,pear}.webp`、`orchard/*.webp`、`bg-greenhouse-rain.webp`）；`WorldStage.tsx`、`KeepsakeAlbum.tsx`、`PaywallModal.tsx` 与 `ShareCardExporter.tsx` 运行时已清零 `card4-keepsake-scroll-art.webp`、`card3-molt-teal-swatch.webp`、`bg-attic-day.webp`、`snake-*.webp` 引用，消除上一轮备注的跨组件画风割裂。
- **实体手账分享卡与 9:16 竖屏社交海报**：沿用已过 WebKit/Safari 验证的 `exportImage.ts` 客户端导出管线（拒绝引入服务端 `satori/resvg` 避免隐私日记上行与 10MB+ 中文字体体积），扩展 [share.ts](../app/web/src/lib/share.ts) `ShareCardRatio = '3:4' | '9:16'`；[ShareCardExporter.tsx](../app/web/src/components/ShareCardExporter.tsx) 在免费轻分享卡与极简色卡明信片新增 `3:4 标本画幅 / 9:16 竖屏海报` 无滚动分段切换，重构全部 5 类卡片版式并将手写批注栏移至实时预览下方（390px 首屏先见卡）；未解锁态增加克制防截屏试阅保护（长卷下段暖纸磨砂封缄腰封 `data-locked-veil="scroll"` + 明信片 12% 斜向标本水印 `data-locked-veil="postcard"`）。
- **付费入口收敛与移动顶栏减载**：[App.tsx](../app/web/src/App.tsx) 将移动端 `体验工具` 收为 44×44 图标按钮（保留 `aria-label="体验工具"`），消除 390px 副标题截断；[WorldStage.tsx](../app/web/src/components/WorldStage.tsx) 与 [RecordDock.tsx](../app/web/src/components/RecordDock.tsx) 接入 12 秒温室雨声试听结束提示，强化「蜕皮完成 / 雨声试听结束」两个仪式时刻的解锁引导。
- **收银弹窗与回执页去便当盒化与多态深度打磨**：
  - [PaywallModal.tsx](../app/web/src/components/PaywallModal.tsx) 与 [ScenePaywallModal.tsx](../app/web/src/components/ScenePaywallModal.tsx) 改用三段式架构（轻量顶栏或全出血 `16:10` 温室头图 → 无嵌套框开放正文 → 固定粘性底栏 CTA 始终落在视口内），统一命名为「精装水彩回忆画卷」，补齐全触点 `tactile-press`、对话框焦点管理与 `Escape` 捕获隔离。
  - 经两轮独立视觉盲审（仅看 17 张 WebKit 多态截图，不读源码）排查并修复：已解锁态移除冲突的未购价格与「支付宝支付 ¥9.90」按钮、统一切换为唯一深青靛导出/返回主操作；待核验态将「立即核验订单」升为全宽朱砂红主按钮并将底部重付降级为描边次级按钮、单号完整单行不腰斩；离线态去掉粉红嵌套盒、灰置禁用按钮与冲突的付款后引导文案，将「重新检测连接」升为唯一主操作；加深双弹窗遮罩至 `bg-[#241C16]/72` + `8px` 模糊消除底层红色按钮重影；优化温室头图暗角对比度、360px 永久免费边界双行平衡及月卡折叠箭头去重。
  - [PaymentResult.tsx](../app/web/src/pages/PaymentResult.tsx) 重构为无嵌套框暖绘本凭证回执单，与新收银页共享 `modal-surface` / 虚线分隔 / 统一底栏语言，中文化交易状态（`TRADE_SUCCESS` → `支付成功`），区分输入占位示例单号与本机待核验单号，强化等待付款态主操作权重，并核验 360px 下 28 位支付宝交易号单行清晰不挤压。
- **本机全量校验与跨引擎回归**：
  - 静态检查与单测：`npm --prefix app run typecheck` 通过；`npm --prefix app run test` **480/480 通过**（前端 37 文件 446 项、后端 34 项）；`npm --prefix app run build` 通过（主包 `index-B33IMnmH.js` 640.41 kB / gzip 204.42 kB、`ShareCardExporter-BgBFitNO.js` 91.46 kB / gzip 29.64 kB、`BreathworkModal-KrcU7v9Q.js` 22.22 kB / gzip 9.21 kB、`index-jRjRzxiI.css` 70.42 kB / gzip 14.63 kB，仍有 500 kB 体积提示）。
  - 隔离本地生产服跨引擎回归（测后均已关闭）：终版构建（`127.0.0.1:4299`）通过 Playwright **WebKit 27.2** [webkit-export.mjs](../app/web/tests/regression/webkit-export.mjs) **4/4**（扩展至 8 张独立 PNG，含免费卡 9:16 193 KB 与色票 9:16 429 KB，CoreImage 全部解码为 `https://www.snack-snake.site/`，360/390 0px 溢出、5 处支付入口 ≥44px、比例/子切换全部单行、未解锁封缄与水印可见、离线重试/待核验/短轮询全通）及 Chromium `payment.mjs`（**5/5**）；同轮完整 Chromium 回归（`127.0.0.1:4298`，位于最终 2 行遮罩/断行微调前，仅涉及 `PaywallModal`/`ScenePaywallModal`）通过 `delivery.mjs`（**8/8**）、`greenhouse.mjs`（**5/5**）、`journal.mjs`（**15/15**）、`apple-journey.mjs`（**3/3**），0 页面报错。
- **待真机与真人核验项（未验证）**：
  1. 物理 iPhone Safari 实测新旧共 8 套导出卡（尤其是新增 2 张 `9:16` 竖屏海报）的长按保存相册 / Web Share 系统分享清晰度与手机相机扫码结果。
  2. 支付宝真实/沙箱付款闭环（按 `web-pay.md`）：非演示模式发起 ¥9.90 实付或沙箱付款，实测回跳 `/payment/result?out_trade_no=...`、暖绘本回执单解锁、刷新持久保留及 iOS Safari 侧滑返回 bfcache 静默核验切换到已解锁底栏。
  3. 真实移动端触屏连续交互与键盘 `:focus-visible` 走查（本轮独立视觉复核基于静态截图与 DOM 遥测，未做真机连续动效手感验收）。

## 2026-12-26 · 支付宝收银、WebKit 导出与支付入口/动效本地加固

本轮改动仅在本地工作区完成验证，未提交、未推送、未部署，未触碰 `4318` 固定演示版与生产环境配置。

- **支付闭环加固与订单恢复（Workstream 1）**：新增 `app/web/src/lib/pendingOrder.ts`（`snacksnake-pending-order-v1`，24h TTL，坏 JSON 自动清理，合成体验模式读写清零隔离）与统一结账状态机 `usePaymentCheckout.ts`。`PaywallModal` / `ScenePaywallModal` 共享支付宝标识、环境披露、离线 `/api/health` 自动与手动重试（`>=44px`）、以及 iOS Safari bfcache `pageshow`/`visibilitychange` 返回重置与单次静默查单提示（`检测到待确认订单，点击核验`）。`PaymentResult.tsx` 支持 `WAIT_BUYER_PAY` 有限自动短轮询（`2s / 4s / 6s`，卸载或手动刷新即取消），无参数访问保留安全中性壳并提供一键「核验本机最近订单」与手动输入 `out_trade_no` 查单表单。后端 `alipayClient.ts` / `routes/payment.ts` / `app.ts` 保持 `alipay.trade.page.pay`（`FAST_INSTANT_TRADE_PAY`）与服务端验签/查单解锁，`resolveRequestReturnUrl` 仅允许受信任同源、`www`/apex 兄弟域与本机回环地址，健康/查单/退款查询接口返回 `Cache-Control: no-store`，`/payment/assets/*` 与 `/payment/art/*` 缺失资源返回 404 不被 SPA 回退吞掉。
- **WebKit/iOS Safari 导出管线重写与画幅素材统一（Workstream 2）**：定位并修复三大根因——`html-to-image` 模块级失败缓存投毒（且 `cacheBust: true` 破坏缓存、HTTP 200 HTML 回退未拦截）、嵌套路由 `/payment/result` 下相对路径 `./art/...` 解析偏移、以及 WebKit SVG `foreignObject` 首帧空白与 `background-size: 100% 900%` 精灵裁剪异常。新增 `app/web/src/lib/exportImage.ts`：导出前显式抓取并 `img.decode()` 内联所有 `<img>` 与 CSS `background-image` 为已校验 `data:` URL（失败绝不入缓存），WebKit 侧栅格化为限宽 PNG 并裁剪单帧角色图、`cacheBust: false, skipFonts: true` 加 2–3 轮预热绘制与显存降档重试；导出失败按 `asset_load / webkit_render / canvas_memory / share_aborted / unknown` 分类提示并提供重试；导出卡内图像缺失时切至纯 SVG 植物占位并支持单图重试，避免 `[?]` 或原 `alt` 文本泄漏。`ShareCardExporter.tsx` 画卷与 3 套明信片统一采用现行 `apple-hill.webp`、`pet/A3.webp`、`pet/{plum,pear}.webp` 与 R05 `orchard/*.webp`（雨夜画框底栏移入羊皮纸内框保证对比度）；导出后固定呈现高清预览面板（支持 iOS `长按图片可保存到相册`、支持时调起 Web Share `系统分享保存`，否则同步触发直接下载）；顶栏与子切换栏改为单行定高分段条（`>=44px`，360/390 不折行）。
- **5 处支付入口与克制动效系统（Workstream 3）**：新增 `app/web/src/lib/motion.ts`（`EASE_OUT_EXPO = [0.16, 1, 0.3, 1]`，进入 `0.26s`、退出严格更快 `0.16s`，无弹性过冲，仅合成层 `transform/opacity`，`prefers-reduced-motion` 在 React 与 `index.css` 中均移除位移并保留透明度与状态反馈）。升级 5 处支付入口至 `>=44px` 触点与清晰主次层级：顶栏 `精装画卷 ¥9.9 / 待核验 / 精装画卷 ✓` 及待核验恢复条（与合成体验严格隔离）、场景切换 `温室 🔒预览` 标签与 `layoutId` 滑块、温室预览底栏 `¥9.90 解锁温室` 与 `返回继续记录`、纪念册/蜕皮完成卡、山丘小铺温室限定货架。危机护栏优先级保持不变（`!store.onboardingDone && !latestReply?.isCrisis`，待核验横幅与所有弹窗在危机态让位）。
- **全量构建、跨引擎回归与动效审校（Workstream 4）**：
  - 静态检查与单测：`npm --prefix app run typecheck` 通过；`npm --prefix app run test` **480/480 通过**（前端 37 文件 446 项、后端 34 项）；`npm --prefix app run build` 通过（主包 `index-GDmLdLgl.js` 625.63 kB / gzip 200.38 kB、`ShareCardExporter-Cr-K9aev.js` 85.20 kB / gzip 28.52 kB、`index-DVBs_nAZ.css` 61.91 kB，仍有 500 kB 体积提示）。
  - 隔离本地生产服 `127.0.0.1:4291`（测后已关闭）跨引擎实测：Chromium `payment.mjs`（5/5）、`delivery.mjs`（8/8 文件，含 6 张 69–575 KB PNG）、`greenhouse.mjs`（5/5）、`apple-journey.mjs`（360/390/1366 3/3）均 0 页面报错通过；新增 Playwright **WebKit 27.2**（模拟 iOS Safari UA 与触控）回归 [webkit-export.mjs](../app/web/tests/regression/webkit-export.mjs) 4/4 通过：6 套导出界面全部 `<img>` `complete && naturalWidth > 0`、0 破图/alt 泄漏、长按预览图有效，导出 6 张独立 PNG（`free-card` 259 KB、`scroll-deprivatized` 378 KB、`scroll-private` 464 KB、`postcard-attic` 487 KB、`postcard-journal` 81 KB、`postcard-swatch` 56 KB）经 macOS CoreImage `CIDetectorTypeQRCode` 全部解码为 `https://www.snack-snake.site/`；360×800 与 390×844 下 6 个页面/弹窗 0px 横向溢出、5 处支付入口均达 44px、导出器标签全部单行无换行；离线健康恢复、`pendingOrder` 落盘与 demo 隔离、`pageshow` 恢复、`/payment/result` 无参表单查单与 `WAIT_BUYER_PAY` 自动短轮询（2 次查询自动解锁）全部通过。HTTP 复核 `GET /api/health` 200（`no-store`）、`GET /payment/result` 200、`GET /payment/assets/missing.js` 404。
  - `impeccable motion-capture`（正常 + `prefers-reduced-motion: reduce`）：验证 `PaywallModal` 进入（220/260ms vs 减弱 140ms 纯透明渐变）与退出（150/160ms vs 减弱 100ms，严格快于进入）以及导出器标签切换；首轮 WebKit 实测发现 `ShareCardExporter` 在滚动后切换画卷版本时 `layoutId` 滑块向下偏移约 14px，已将子切换栏移出滚动区并改为状态更新前同步滚顶（`<motion.div layoutScroll>`），重构建后在 WebKit 与二次 `motion-capture` 中复验消除。
  - 非阻塞视觉备注：`PaywallModal.tsx`（L243/248/276）、`KeepsakeAlbum.tsx`（L419）与 `WorldStage.tsx`（L961）的小尺寸缩略图仍引用既有 `card4-keepsake-scroll-art.webp` / `snake-*.webp` / `bg-attic-day.webp`（均正常返回 200 OK），与 `ShareCardExporter.tsx` 新统一素材存在轻微画风差异，留作后续顺手统一，不阻塞本次功能验收。
- **待真机与真人核验项**：
  1. 支付宝真实/沙箱付款闭环（按 `web-pay.md`）：本地全栈或正式站非演示模式下发起 ¥9.90 下单，在支付宝收银台二选一完成「沙箱买家账号密码付款」或「Android 沙箱支付宝扫码付款」（或正式站 ¥9.90 实付），核对同步回跳 `/payment/result?out_trade_no=...`、服务端查单解锁、刷新持久保留，以及 iOS Safari 侧滑返回 bfcache 的待核验横幅恢复。
  2. 真机 iPhone Safari 相册保存：在物理 iOS Safari 实测导出精装长卷（私藏/留白）、免费轻卡与 3 套明信片，确认「系统分享保存」（Web Share API）与长按预览图保存至系统相册清晰度及手机相机扫码结果。

## 2026-12-25 · 19:05 JST 正式站发布（R05 午后苹果树 + 呼吸重构 + 危机护栏）

- 用户验收本地预览并授权后，在 `main` 上按模块分 6 次提交（`60de229` R05 苹果树、`f286708` 陪伴动作与危机护栏、`129c7d0` 普通回应与文案、`274d922` 语音草稿、`8237476` 呼吸模块重构与录屏脚本、`9ee0d57` 文档同步；排除 `canvas/` 与实验目录），已推送至 `origin/main` 并触发 Vercel 自动部署。
- **危机边界加固**：首次引导弹窗在命中危机支持时直接让位（`!store.onboardingDone && !latestReply?.isCrisis`），避免写盘失败或等锁时遮住求助卡；危机卡显示期间禁用苹果树与温室花盆采收点击及异步结算音效。
- **本机全量校验与回归**：`npm run typecheck`、前端 30 文件 395 项、后端 31 项单测及生产构建通过（主包 `index-CDumqF6o.js` 581.85 kB / gzip 190.41 kB，呼吸块 `BreathworkModal-CErFyOf2.js` 22.22 kB / gzip 9.21 kB，仍有 500 kB 体积提示）。隔离生产服 `127.0.0.1:4288` 复跑通过：`browser.mjs`（4 组）、`box-site.mjs`、`orchard.mjs`（4 档）、`companionship.mjs`（5 组）、`greenhouse.mjs`（5 组）、`apple-storage.mjs`（Web Locks + IndexedDB 双路径）、`journal.mjs`（15 组）、`voice.mjs`（13 组）、`payment.mjs`（5 组）、`delivery.mjs`（8 文件），以及新增 P0/P1 危机浏览器实测（含模拟 `QuotaExceededError` 与危机态采收拦截）和 `?skin=pear` 呼吸 6 图视觉质检。
- **正式站复核**：[正式站](https://www.snack-snake.site/) 已切换为 `index-CDumqF6o.js` 与 `index-DGX0GOcx.css`，[健康接口](https://www.snack-snake.site/api/health) 200（`siliconflow / production / kv`），`/payment/result` 返回 200。
- **新版演示实录与分镜同步**：在 `4288` 用 `apple-journey.mjs --film` 重录 [63.36 秒实录](../assets/design/Finals-1225/demo-1225/apple.mp4)（覆盖 R05 午后苹果树 + 新版 33×33 像素盒子呼吸 + 蜕皮试阅，0 页面报错，6 张关键帧经独立看图质检通过）；已同步替换 [Storyboard.html](../assets/design/Finals-1225/Storyboard.html) 内 P3/P4 共 6 处旧版 base64 图与时长并重新导出 [Storyboard.pdf](../assets/design/Finals-1225/Storyboard.pdf)。未触碰 `4318` 固定演示版。
- **剩余真人环节**：正式站真实支付宝 ¥9.90 脱敏链路验收、今晚 3–5 位目标用户无提示快测（回填 [FINALS-FEEDBACK-1225.csv](research/FINALS-FEEDBACK-1225.csv) 替换 P6）及钉钉计时彩排。

## 2026-12-25 · R05 午后苹果树与陪伴动作（本机）

[14 秒实测](../assets/design/SnackSnake-Orchard/settled/afternoon.mp4) · [五颗](../assets/design/SnackSnake-Orchard/settled/orchard/390-initial.png) · [满树](../assets/design/SnackSnake-Orchard/settled/orchard/390-full.png) · [静默](../assets/design/SnackSnake-Orchard/settled/quiet.png) · [三轮美术与提示词](VISUAL-SPEC.md#62-可变果实层)。截图、视频与测试记录保存在本机，Cowart 的「SnackSnake R05 · 午后苹果树」另存有三轮原稿、同底图对照与采摘过程。

- 全游戏遵循 [Show, Don't Tell](PRD.md#2-已确认的核心体验)。去掉等待和静默旁白，调整初见、录音、纪念册、呼吸、小铺、温室、分享、支付和体验工具文案。前后端共用普通回应规则，缺少具体内容时只做动作。历史旁白只在展示时过滤，原始记录、删除和导出保留。求助卡直接出现。
- [五组陪伴回归](../assets/design/SnackSnake-Orchard/settled/companionship/stage.json)覆盖两套洞屋和皮肤。普通短句出现在点头开始后约 249～256 毫秒。输入框收起时为改选行留位，各组从抬头到待机的舞台顶边位置不变。另查无文字、静默、减少动态、再次输入、改选和求助流程。
- 外景保留原底画，树上用第三轮短枝、叶簇和花果，离枝及小图标用第二轮果身。两套洞屋与温室内饰未改。[四档果位回归](../assets/design/SnackSnake-Orchard/settled/orchard/orchard.json)覆盖宽度 320、360、390 和 1366，检查 12 颗果实在展开和收起输入框时的 44 像素触点、中心及周边、拖动不误摘、采青果后其余位置稳定。
- [类型检查、前端 394 项、后端 31 项及构建](../assets/design/SnackSnake-Orchard/settled/build.log)通过。工作区包含并行的语音与呼吸调整。隔离构建与本机默认构建的前端文件一致，主包 `index-BDLAf1_J.js` 约 582 kB，仍有体积提示。[三档完整流程](../assets/design/SnackSnake-Orchard/settled/apple-journey/journey.json)均走到五条蜕皮和画卷试阅。保存呼吸记录前后等结束动作收完再比较，三档待机画面逐像素一致。
- Chrome 另通过[模拟语音 13 组](../assets/design/SnackSnake-Orchard/settled/voice/voice-results.json)、[日记 15 组](../assets/design/SnackSnake-Orchard/settled/journal/journal-results.json)、[温室 5 组](../assets/design/SnackSnake-Orchard/settled/greenhouse.log)、[双标签](../assets/design/SnackSnake-Orchard/settled/apple-storage/apple-storage.json)、[模拟查单](../assets/design/SnackSnake-Orchard/settled/payment/payment-results.json)、[导出](../assets/design/SnackSnake-Orchard/settled/delivery/delivery-results.json)、[盒子呼吸](../assets/design/SnackSnake-Orchard/settled/box-site.log)及[开发测试页的呼吸练习](../assets/design/SnackSnake-Orchard/settled/breathwork/)。使用合成记录、规则回应和模拟接口。尚未验证手机真机、真人转写、线上模型措辞或实付。本轮未发布，未修改 4318 固定版。

## 2026-12-25 · 15:10 JST 盒子呼吸已恢复并上线

- 12 月 22 日的 `5adf828` 保留了方盒计时，但把入口收进下拉菜单，移除了像素屏。本次从 `d2d54d0` 恢复原绘制逻辑，使用现有练习时钟。洞屋或小院左下角「呼吸」内可直接选择「盒子呼吸」。每圈 16 秒，可选 1、2、3 分钟或 3、4、6 轮。减少动态时只更新文字和倒数。
- 用户授权后，[GitHub main 的 2bc1185](https://github.com/huangyuanchang2006/memory-snake/commit/2bc1185bf9d32cae60bd763e44bfdf88f83d091e) 在 `4556da0` 上仅追加呼吸相关的 9 个文件，和本地 `96d7d84` 的 `app/web` 一致。[Vercel 部署](https://vercel.com/huangyuanchang2006/snack-snake/9HS5o8izpUfiam1qPchwXjHvWwcU) 成功。[正式站](https://www.snack-snake.site/) 与回跳页均引用 `index-DMcu5jrX.js`，主脚本、呼吸脚本 `BreathworkModal-CkM3E2PL.js` 和两份样式与本机构建逐字节一致。健康接口正常。原有 4318 固定演示版未改动。
- 前端 385 项、后端 29 项、类型检查、正式构建通过。[本机 Chrome 回归](../app/web/tests/breathwork/browser.mjs) 覆盖竖屏与横屏、四拍、暂停继续、重选、静默、减少动态、自然呼吸与按轮完成。使用[线上检查脚本](../app/web/tests/breathwork/box-site.mjs)在本机构建和正式站用独立浏览器存档各跑一次，实际走过四拍后主动结束，新增一颗苹果，未保存前零日记，主动连点保存只生成一条日记且苹果不重复。未调用写入接口、实付或使用真机。
- 本机正式构建另用 1366×900 青梨皮肤与模拟时钟检查结算边界。练习 4 秒主动结束、6.2 秒直接关闭均保持 5 颗。5 秒主动结束增加到 6 颗，后续 5.5 秒练习逐次增加到 12 颗，满树后再练一次仍为 12 颗且不显示新增提示。全程不保存，日记为零。
- 正式站截图（仅本机）　[入口](../assets/bug/20261225-box/live/entry.png) · [预览](../assets/bug/20261225-box/live/box.png) · [吸](../assets/bug/20261225-box/live/轻吸气.png) · [屏](../assets/bug/20261225-box/live/轻屏息.png) · [呼](../assets/bug/20261225-box/live/缓呼气.png) · [停](../assets/bug/20261225-box/live/静停顿.png) · [结束与成长](../assets/bug/20261225-box/live/finish.png)。

## 2026-12-25 · 14:45 JST 正式站发布复核

- 用户授权后，GitHub `main` 从 `5adf828` 快进至 [4556da0](https://github.com/huangyuanchang2006/memory-snake/commit/4556da097ffcd12aae3088d93bf2229108f41b3a)。远端回读一致，[Vercel 构建](https://vercel.com/huangyuanchang2006/snack-snake/ETgM1g1i172HzpDbsojTDU68aTyr) 状态成功。该版本与已验收的 `81c5dbb` 具有相同的 app 目录树。保留本地 `caf6ee5` 的实验、画布、笔记等，正式应用源码无差异。
- [正式站](https://www.snack-snake.site/) 已切换为 `index-BJ5hT6fP.js`。主脚本、样式、A3/B3、梅子/青梨、温室、苹果树、呼吸和导出模块与本机正式构建逐字节相同。首次复核回跳路径遇到连接超时，重试后 `/payment/result`、对应主脚本及 [健康接口](https://www.snack-snake.site/api/health) 均为 200，配置为 `siliconflow / production / kv`。旧标签刷新前先另存未发草稿，勿清除浏览器存储。
- 本次线上验证为 HTTP 只读请求。浏览器检查被中止，未完成线上交互、模型输出、真机听写或实付验证。路演前按[决赛验收清单](research/PAYATHON-PITCH-CHECKLIST-1225.md)复测。下文端口与构建描述是历史记录，若要用 4318 备用，需先确认已启动。

## 2026-12-25 · 11:55 JST 含温室修复的固定演示版

**现场首选 [4318 · 81c5dbb](http://127.0.0.1:4318/)**　[青梨](http://127.0.0.1:4318/?room=B3&skin=pear) · [审阅页](../assets/design/SnackSnake-Apple/index.html) · [路演事实](PAYATHON-FACTS.md) · [备用录屏](../assets/design/SnackSnake-Apple/final/demo/apple.mp4)。4317 留作温室修复前的备用，3001 随工作区重建。端口之间存档独立。现场用新的访客会话，文字演示停在试阅。4318 只监听本机，[规则回应、未配置支付](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/health.json)。未推送、部署、改生产配置、实付或提交参赛材料。

- 从 Git 单独导出 `81c5dbb:app`，复用已装依赖。[构建](../assets/design/SnackSnake-Apple/final/freeze-1225/current-81c5dbb/build.log)、[类型检查](../assets/design/SnackSnake-Apple/final/freeze-1225/current-81c5dbb/typecheck.log)、[前端 384 和后端 29 项](../assets/design/SnackSnake-Apple/final/freeze-1225/current-81c5dbb/tests.log) 通过。主包约 584 KB，仍有体积提示。4318 在测试前后的主脚本与[独立构建](../assets/design/SnackSnake-Apple/final/freeze-1225/current-81c5dbb/built.sha256)一致。3001 和 4318 的样式产物不同，去掉文件名中的构建标识后[三份 JS 内容一致](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/compare.log)。两版均通过温室、三档流程和模拟交付，见 [3001](../assets/design/SnackSnake-Apple/final/freeze-1225/current-81c5dbb/result.log) 与 [4318](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/result.log)。
- 4318 [三档全流程](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/journey/journey.json) 均到达画卷试阅，含呼吸暂停、结束和自选保存。[温室 5 组](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/greenhouse.log)、[日记 15 组](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/journal/journal-results.json)、[语音模拟 13 组](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/voice/voice-results.json)、[拒绝麦克风后改用文字](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/denied.json)、[双标签](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/apple-storage/apple-storage.json)、[旧档升级与分别恢复](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/upgrade.json)、[模拟查单 5 组](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/payment/payment-results.json) 通过。两轮分别使用[默认](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/delivery/delivery-results.json)与[雨夜](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/rain/delivery-results.json)画框，下载文件齐全。[12 张 PNG](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/qr.tsv) 的二维码均指向正式站，11:47 该站仍是旧前端。线上 AI 仅核对了健康配置。手机真机、实际模型回应、云端识别及真实交易均待核验。
- 若本机服务停止，从项目根目录进入 `app/dist/frozen-81c5dbb/` 后执行下列命令。此目录和验收素材仅在本机，未随 Git 提交。

```sh
env -i PATH="$PATH" NODE_ENV=production node --input-type=module -e "import {createApp} from './server/dist/app.js'; createApp().listen(4318, '127.0.0.1')"
```

## 2026-12-25 · 温室角色修复 · 本机 3001

- [开发版](http://127.0.0.1:3001/) 已构建本地提交 `81c5dbb`。温室预览和解锁后共用洞屋、小院的 `StoryCompanion`，移除旧 SVG 角色和动画。默认梅子，可用 [青梨](http://127.0.0.1:3001/?skin=pear) 核对。未更新 4317 固定演示版，未推送或发布。
- [原画面](../assets/bug/20261225-greenhouse/before.png) · [修复后预览](../assets/bug/20261225-greenhouse/plum-390-preview.png) · [藤椅盘睡](../assets/bug/20261225-greenhouse/plum-390-chair.png) · [花架](../assets/bug/20261225-greenhouse/pear-360-shelf.png) · [倾听](../assets/bug/20261225-greenhouse/plum-390-listen.png) · [点头与尾尖阶段色](../assets/bug/20261225-greenhouse/plum-390-nod.png)。截图仅本机。
- [温室回归](../app/web/tests/regression/greenhouse.mjs) 5 组通过，覆盖 320、360、390 宽度、两套皮肤、减少动态、预览限制、花盆可点及第五条记录蜕皮。[洞屋与小院回归](../assets/bug/20261225-greenhouse/companion/stage.json) 5 组、前端 384 项测试、前后端类型检查与构建通过。使用隔离 Chrome 和合成存档，未实付或真机验收。

## 2026-12-25 · 11:52 JST 备用版复核（温室修复前）

[本机固定演示版 6ae03d2](http://127.0.0.1:4317/) · [连续录屏备用](../assets/design/SnackSnake-Apple/final/demo/apple.mp4) · [路演事实](PAYATHON-FACTS.md) · [审阅页](../assets/design/SnackSnake-Apple/index.html)

- **版本与现场风险**　11:46 正式站[两次 GET](../assets/design/SnackSnake-Apple/final/freeze-1225/health/evidence.json) 均为 200、`siliconflow / production / kv`，与昨晚的规则模式不同。11:47 [首页主脚本](../assets/design/SnackSnake-Apple/final/freeze-1225/versions.jsonl) 与本机旧版基线的 SHA-256 一致，仍用露叶。未调用线上模型、转写或支付。固定版按提交独立构建，`fallback / unconfigured / file`，仅在本机监听。3001 仍供开发，两端存档不互通。
- **构建切换**　11:49 工作区重建时，3001 已打开的 360 宽页面在[进入呼吸时中断](../assets/design/SnackSnake-Apple/final/freeze-1225/apple-journey.log)。[原呼吸脚本地址](../assets/design/SnackSnake-Apple/final/freeze-1225/local-assets.log) 在重建后的 3001 返回 HTML，在 4317 返回 JavaScript。演示用 4317，重建或发布后请先备好未发草稿再刷新旧标签。此处验收仅覆盖 `6ae03d2`，不覆盖同期温室及其他工作区改动。
- **固定版**　复用本机依赖，独立导出提交中的 `app/`。[构建](../assets/design/SnackSnake-Apple/final/freeze-1225/build.log)、[类型检查](../assets/design/SnackSnake-Apple/final/freeze-1225/typecheck.log)、[前端 384、后端 29 项](../assets/design/SnackSnake-Apple/final/freeze-1225/tests.log) 通过，仍有主包体积提示。[三档完整流程](../assets/design/SnackSnake-Apple/final/freeze-1225/frozen-journey/journey.json) 均完成首条记录、采收兑换、练习保存、五条蜕皮与试阅。未下单。服务停止后，在现有本机目录 `app/dist/frozen-6ae03d2/` 运行下方命令。该目录和证据均未纳入 Git。
- **升级演练**　用与线上主脚本一致的本机旧版、合成日记和模拟权益完成[同源迁移及备份恢复](../assets/design/SnackSnake-Apple/final/freeze-1225/upgrade.json)。旧版写入、采收后余 6 个成熟位和 1 枚余额，新版重载后相同，再摘一次后余 5 颗和 2 枚。原文、库存、摆放、温室及画卷权益保留。升级前后分别用各自版本在隔离环境重开浏览器存储副本。不能用日记导出代替全量备份，也没有让旧版写回新档。[双标签两种锁](../assets/design/SnackSnake-Apple/final/freeze-1225/apple-storage/apple-storage.json) 均通过。
- **语音与导出**　[13 组模拟语音](../assets/design/SnackSnake-Apple/final/freeze-1225/voice/voice-results.json)、[日记 15 组](../assets/design/SnackSnake-Apple/final/freeze-1225/journal/journal-results.json)、[陪伴 5 组](../assets/design/SnackSnake-Apple/final/freeze-1225/companionship/stage.json)、[模拟查单 5 组](../assets/design/SnackSnake-Apple/final/freeze-1225/payment/payment-results.json) 通过。Chrome [预先拒绝麦克风](../assets/design/SnackSnake-Apple/final/freeze-1225/denied.json) 后，320 和 390 两档保留输入，改用文字并发送后刷新，均只有 1 条日记和 6 颗苹果。未使用真人音频或手机。[默认](../assets/design/SnackSnake-Apple/final/freeze-1225/delivery/delivery-results.json)及[雨夜画框](../assets/design/SnackSnake-Apple/final/freeze-1225/rain/delivery-results.json)各下载 8 份文件。Core Image [解码全部 12 张 PNG](../assets/design/SnackSnake-Apple/final/freeze-1225/qr.tsv)，均指向正式站。雨夜版页脚对比度偏低，建议演示默认卡。

```sh
env -i PATH="$PATH" NODE_ENV=production node --input-type=module -e "import {createApp} from './server/dist/app.js'; createApp().listen(4317, '127.0.0.1')"
```

## 2026-12-25 · 本机候选版增量 · 语音听写

[本机试玩](http://127.0.0.1:3001/) · [实时转写](../assets/design/SnackSnake-Apple/final/voice-draft/voice-interim-360.png) · [改字](../assets/design/SnackSnake-Apple/final/voice-draft/voice-paused-edit-360.png) · [续说后待发送](../assets/design/SnackSnake-Apple/final/voice-draft/voice-ready-360.png)

- 话筒改为暂停，用户可以改字、续说或取消本段，明确确认后才发送。浏览器中间结果实时预览，只有最终结果的设备及云端录音在暂停后出字。仅内存草稿，页面刷新不会恢复未发内容。
- [模拟识别与转写 13 组](../assets/design/SnackSnake-Apple/final/voice-draft/voice-results.json) 覆盖首访切语音、实时修订、暂停、编辑、续说、撤销、云端回退、跨页清空及重复发送。[日记 15 组](../assets/design/SnackSnake-Apple/final/voice-draft/journal-results.json) 与 [陪伴 5 组](../assets/design/SnackSnake-Apple/final/voice-draft/companion/stage.json) 同步复测。[类型检查](../assets/design/SnackSnake-Apple/final/voice-draft/typecheck.log)、[前端 384 和后端 29 项](../assets/design/SnackSnake-Apple/final/voice-draft/tests.log)、[生产构建](../assets/design/SnackSnake-Apple/final/voice-draft/build.log) 通过。尚未部署，未使用真人音频或核验真机识别准确度。下方 12 月 24 日录屏展示文字路径。

## 当前接手入口 · 2026-12-24 苹果树本地候选版

[直接试玩](http://127.0.0.1:3001/) · [B3 青梨](http://127.0.0.1:3001/?room=B3&skin=pear) · [新旧手机画面、原画与实际导出](../assets/design/SnackSnake-Apple/index.html) · [63.68 秒连续录屏](../assets/design/SnackSnake-Apple/final/demo/apple.mp4) · [路演事实清单](PAYATHON-FACTS.md)

**发布判断**　正式应用已在本机跑通，适合本地演示和发布前真机验收。分支 `feat/payathon-apple-home-1224` 基于 `5adf828`，规则回应 `e4e791e`、产品实现 `946401f`、浏览器验证 `3d3e598`。未推送、部署、改生产配置、发起支付或提交参赛材料。未获用户审美批准。21:00 首轮节点已错过，22:59 首次提供本机候选地址，23:18 JST 完成最后一轮产品回归和录屏，随后复核审阅页。早期九株实验与动作样片保留备查。

**线上与本机**　12 月 24 日 23:24 JST 在一次连接超时后以 IPv4 只读复查，[正式站](https://www.snack-snake.site/) 首页与 [健康接口](https://www.snack-snake.site/api/health) 均返回 200，`fallback / production / kv`。本机 3001 为 `fallback / sandbox / file`，已有本地沙箱配置可被读取。演示停在试阅，不去收银台。自动化的支付结果全部由隔离测试模拟。健康模式只表示配置，未证明真实模型、交易或到账。

### 证据与已知限制

| 模块 | 状态和证据 | 边界 |
|---|---|---|
| 记录与陪伴 | 本机自检通过。[5 组姿态与触控实测](../assets/design/SnackSnake-Apple/final/check/stage.json)，点头领先普通正文约 249–266 ms。中文输入法确认不发送，静默不改旧记录，安全支持优先。[日记 15 组](../assets/design/SnackSnake-Apple/final/check/journal-results.json) 与 [模拟语音 7 组](../assets/design/SnackSnake-Apple/final/check/voice-results.json) 通过 | 真实麦克风、浏览器识别和云端转写待真机。首屏命名可跳过 |
| 休息与日记 | [呼吸回归](../assets/design/SnackSnake-Apple/final/breath-final.log) 通过，含暂停、退出、减少动态、静默和温室雨声。完成或主动结束且有效计时 ≥5 秒可促熟，保存日记自选。同次练习不重复增长，保存前后休息画面像素一致 | 5 秒为过滤误触的暂定值。直接关闭不结算。满树不提示新增。无保存不留日记、不计蜕皮 |
| 苹果树与小铺 | [双标签页迁移、采收与消费](../assets/design/SnackSnake-Apple/final/check/apple-storage.json) 通过 Web Locks 及 IndexedDB 两条路径。旧余额 1:1，保留库存、摆放、温室与订单。12 个成熟果中心均能点中，每个区域 44×44 CSS 像素。新树自带 5 颗，可以换 1 份苹果片 | 自然成熟不代表个人情绪。旧床按成熟数量及最高未熟进度折算，不能保留九条独立时钟。第一次采摘有提示，新增苹果未逐颗标亮 |
| 蜕皮与交付 | 第五条记录后尾尖、纪念册与街机显示阶段色。[查单回归 5 组](../assets/design/SnackSnake-Apple/final/check/payment-results.json) 与 [导出清单](../assets/design/SnackSnake-Apple/final/check/delivery-results.json) 通过，刷新复验权益，实际下载 JSON、Markdown、免费卡、两张画卷和三张明信片 | 去隐私版本去掉日记正文，仍可显示蛇名、日期和情绪分布。私藏版含文字。清空前先导出已购画卷，已清空的阶段内容不能恢复或移到新阶段 |
| 视觉与性能 | [三档用户旅程](../assets/design/SnackSnake-Apple/final/check/journey.json) 覆盖 360×800、390×844 和 1366×900，均无页面异常。手机自动从打开到第一次回应约 3.97 / 3.67 秒，提交至可见均约 1.87 秒，含界面时序。本机首屏加载住宅和角色约 367 KB，未预载另一套和小院 | 含脚本输入及停顿，无法证明真人能在 30 秒内完成。主 JS 约 589 KB，gzip 约 193 KB，构建仍有体积提示。未测真实移动网络 |
| 动作 | [倾听到点头](../assets/design/SnackSnake-Apple/final/demo/listen.png)、[采收抽帧](../assets/design/SnackSnake-Apple/final/demo/pick.png)、[全程抽帧](../assets/design/SnackSnake-Apple/final/demo/contact.png)。原速与慢放见审阅页。独立模型读图发现旧版跳过命名、采摘、保存练习及阶段色含义不清，已调整入口与提示并复测 | 室内外换位为短淡出，接果为轻量姿态。复杂爬行仍是独立样片，未做精准咬合。无真人审美、复访或付费意愿证据 |

**工程验证**　[类型检查](../assets/design/SnackSnake-Apple/final/typecheck.log) · [前端 382、后端 29 项测试](../assets/design/SnackSnake-Apple/final/tests.log) · [生产构建](../assets/design/SnackSnake-Apple/final/build.log) · [独立导出应用源码再检查](../assets/design/SnackSnake-Apple/final/clean-build.log) · [审阅页 27 张图片、链接、倍速与循环](../assets/design/SnackSnake-Apple/final/review.log)。独立检查复用了本机已装依赖，未重新联网安装。存档异常时暂停写入并提供原串备份。第一次静默断言错误地检查首条记录，已改为验证前两条不变且第三条原文正确、回应为空。

### 本机复现与发布

1. 在 `app/` 执行 `npm run typecheck && npm test && npm run build`。若 3001 未运行，执行下列命令，仅监听本机。两个审阅地址共用存档，使用全新浏览器配置录制，勿清空个人数据。
2. 在 `app/web`，使用 `tests/breathwork` 已安装的 Playwright 和 Chrome，设置 `SNACK_URL=http://127.0.0.1:3001` 并导出变量，依次执行 `node tests/regression/<名称>.mjs <新证据目录>`。名称为 journal、voice、payment、delivery、apple-storage、companionship、apple-journey。录屏另加 `--film` 并使用独立目录与 FFmpeg。呼吸测试含专用 HTML，须另起 Vite，设 `QUIET_URL` 后运行 `node tests/breathwork/browser.mjs <新证据目录>`。视觉材料在本机设计目录，Git 不携带审阅页和录屏。

```sh
env -i PATH="$PATH" NODE_ENV=production node --input-type=module -e "import {createApp} from './server/dist/app.js'; createApp().listen(3001, '127.0.0.1')"
```

3. **发布由项目方决定。** 建议先保留规则回应。要开启模型与云端转写，由项目方在 Vercel 的 Production 环境设置服务端 `AI_API_KEY`，按需确认 `AI_CHAT_MODEL`、`AI_ASR_MODEL`、`AI_BASE_URL`，重新部署后逐项验证健康模式、无隐私示例的实际响应 `mode`、麦克风与拒绝权限后的文字回退。无需向聊天提供密钥。
4. 先用同源隔离测试档演练迁移、备份与回退。确认后由项目方按既有发布流程发布指定提交，Vercel 根目录 `app`，构建 `npm run build`，静态输出 `web/dist`，保留 API 函数与 `/payment/result` 回跳。正式站复核健康、原有日记、一次记录、苹果、练习。真实支付仅由项目方在普通个人模式用测试内容进行，核对 ¥9.90、SKU 和阶段、支付宝回跳、查单、刷新及实际 PNG。勿在七天合成体验中下单。不要把静态 Pages 当成生产后端。
5. **回退**　出现坏档、重复扣款或权益不符先停止推广与新增交易，保留同源数据，关闭旧标签。优先保留新读写层回退问题界面，必要时提供只读维护页，修复后以隔离副本重放测试。禁止让整个旧版直接写入已迁移档，不能用日记 JSON 替代全量备份。详见 [ARCH 2.2](ARCH.md#22-存档迁移与回退)。

## 历史实验 · 2026-12-24 九株庭院试玩（已由上方候选版替代）

[视觉审阅页](../assets/design/SnackSnake-Finals/index.html) · [连续录屏 67.48 秒](../assets/design/SnackSnake-Finals/new-journey.mp4) · [录屏抽帧](../assets/design/SnackSnake-Finals/contact.png) · [A3 青梨](http://127.0.0.1:4276/?room=A3&skin=pear&demo=1) · [B3 梅子](http://127.0.0.1:4276/?room=B3&skin=plum&demo=1)

- 21:17 JST 接手，约 21:00 的第一轮审阅已迟。原任务附件缺失，按交接中明确的本地目标推进。未改正式 web/server 源码，未提交、推送或发布。两套住宅与皮肤通过预览参数选择，非产品定案。试玩默认链接进入合成体验，退出后可用本机存档，原文查看、导出、删除沿用原应用。服务器仅监听回环地址，API 返回 404，文字走已有本地回退。无真实支付、转写、远程 AI 或真机验证。
- **Integrated 仅指独立试玩构建**。复用现有 React 应用，在构建时替换洞屋舞台与热区、G7 全景、九株作物锚点、桥栏和角色。支持点蛇倾听及喂食。室内移动仍为换位，卧床未呈现独立入睡表演，长输入可能回待机；户外短距离折返可能突变，返程容易出画。作物沿用原 SVG，尚未完成绘本化。温室保留旧角色。完整转身和桥边互动仍有独立 Prototype，不能用它们替代实玩证据。
- **验收**。Chrome 模拟 360×800 和 390×844，舞台约 334×445 和 364×485，四组住宅尺寸组合通过床、茶点、相册、街机、进出门、采收、桥面往返与点蛇输入。最终录屏 390×844，使用合成日记、预置苹果片和离线回应，断言原文、采收、库存、场景与记录数。旧版类型检查与单测前端 351、后端 29 通过，不计为实验代码单测。初测暴露街机定位词过时、支付返回页相对路径失败。仅在实验测试副本调整街机定位，构建改为根路径。复测 [日记 14](../assets/design/SnackSnake-Finals/retest/journal-results.json)、[模拟语音 7](../assets/design/SnackSnake-Finals/retest/voice-results.json)、[模拟支付 5](../assets/design/SnackSnake-Finals/retest/payment-results.json) 均通过。
- **视觉判断**。两名模型分别无字首看倾听与改后进食，认出歪头、点头及接食回味。B3 366×488 样片 0.6 秒果片与柴堆重合，1.55–1.9 秒吞咬难分。无真人证据。六项自评和改进见审阅页，76/100，建议暂缓发布。先修休息换位、输入期间的持续倾听、回程视野与咬合，再做真机和真人观察。用户保留审美、定位和发布决定权。
- **复现**。进入 `app/experiments/finals` 运行 `node build.mjs` 和 `node serve.mjs`。另一终端在同目录设 `OUT=../../../assets/design/SnackSnake-Finals`，运行 `node check.mjs "$OUT"`、`node regression.mjs "$OUT/retest"`、`SNACK_URL=http://127.0.0.1:4276 node ../baseline/capture.mjs "$OUT" new --film --offline`、`node review-check.mjs "$OUT"`。依赖本机 Chrome、Playwright、FFmpeg。审阅页、证据和 dist 仅本机，实验源码尚未提交。构建期按源码片段适配，正式合并前应改为明确组件接口。

## 较早实验 · 2026-12-24

**《桥边听你说》独立动作实验**　[离线单文件](../app/experiments/snake-motion/dist/SnackSnake.html) · [源码入口](../app/experiments/snake-motion/index.html) · [同步视频](../assets/design/SnackSnake-Motion-Lab/SnackSnake.mp4) · [十二格动作图](../assets/design/SnackSnake-Motion-Lab/contact.png) · [手机对照](../assets/design/SnackSnake-Motion-Lab/pair-360.png)。默认无声 14.4 秒，行进中点蛇可改写轻唤时机，也可再次轻唤。对照模式同帧播放，支持 0.25×、0.5×、原速、逐帧和拖动。没有麦克风或远程请求。

- 本轮仅做室外单向行进、停下倾听、点头与继续上桥。角色用 Canvas 2D 程序绘制，双皮肤共享曲线与局部姿势，绘本笔触也由程序生成。实验目录内独立复制 G7 和 Full，仅取 Full 的菜畦区域。没有改动正式游戏、生产依赖或发布配置。角色定稿、最终工艺和接入均未确认。
- 按用户要求并行制作及多代理对抗审查。独立看图后调整头颈、笔触和接触影，按计算结果限制颈根网格折叠并抬高过桥时的下巴。修复再次唤起倒退、时间轴获焦后不能逐帧、窄屏对照按钮遮挡风险。后续沿用 [视觉规范第 8 节](VISUAL-SPEC.md)。
- [Chrome 本地检查](../assets/design/SnackSnake-Motion-Lab/QA/) 通过 1366×900、360×800、390×844、390×844 减少动态、320×480 离线单文件五种情况。[几何抽查](../assets/design/SnackSnake-Motion-Lab/geometry.json) 覆盖 33,844 个采样姿势，三花中心贴图坐标稳定，无网格翻面、退化、越界或近栏遮脸，桥栏局部遮腹。手机为浏览器模拟，尚无真机性能和用户体验结论。
- 复测时在 `app/experiments/snake-motion/` 依次执行 `node pack.mjs`、`node geometry.mjs`、`node check.mjs`。后者可带绝对截图目录，`node proof.mjs <绝对输出目录> --film` 导出检查图和视频。浏览器检查复用项目已有的 Playwright 和本机 Chrome，视频编码用 FFmpeg。单文件及导出物仅在本机。
- 下一步先看原速下歪头和点头是否自然，再看双皮肤慢放。双向转身、室内及喂食仍待另验。正式游戏沿用旧资源，未获新授权前不接入、不发布。

## 上轮交接 · 2026-12-22

- 已推送 [5adf828](https://github.com/huangyuanchang2006/memory-snake/commit/5adf8286d9667146acb9898750a228f491ca61ae) 到 `origin/main`。提交前从暂存区导出的副本通过类型检查、351 项前端和 29 项后端测试及生产构建。Vercel 和 [GitHub Pages](https://github.com/huangyuanchang2006/memory-snake/actions/runs/50835027118) 自动部署均成功。下文未推送的描述仅指当时的检查阶段。
- 下一轮先单独讨论美术与动画。重新打开 [A3](../assets/design/SnackSnake-R04/Originals/A3.png)、[B3](../assets/design/SnackSnake-R04/Originals/B3.png)、[Full](../assets/design/SnackSnake-R04/Proofs/Full.png) 和 [模块规划页](../assets/design/SnackSnake-Plan/index.html)。运行版仍用旧场景及 SVG。两套室内都保留，排除 R03E1，角色与动画工艺待定。
- 上述原稿、Cowart 新增内容和验收截图仅在本机。保留现有画布、笔记及文档移动，勿批量暂存。先讨论样片与验收标准，未获新授权前不改游戏、不生成正式素材、不发布。

## 本地修复验收 · 2026-12-21

- **记录与支付修复已在本地通过回归**　[截图和前后对照](../assets/bug/snacksnake-fixes-20261221/index.html) · [单测日志](../assets/bug/snacksnake-fixes-20261221/test.log) · [日记](../assets/bug/snacksnake-fixes-20261221/journal-results.json) · [语音](../assets/bug/snacksnake-fixes-20261221/voice-results.json) · [支付](../assets/bug/snacksnake-fixes-20261221/payment-results.json)。验收材料按项目规则保存在本机忽略目录。自动化脚本在 `app/web/tests/regression/`。
- D1 合成体验与个人存档隔离。D2 单删、清空、多页并发和旧请求回写已复测，包括禁用 Web Locks。D3 结构损坏时停止覆盖，可导出原始存档。D4 转写中改用文字或另一页清空后，过期语音新增回应请求和日记均为 0。D5 无效回应保留草稿，旧记录缺少果实时可查看原文并改选。另验证浏览器识别重启保留两段、支持卡出现时不能重开雨声。
- D6 画卷缺绑定、阶段丢失或写盘失败时不报已解锁。模拟恢复订单关联并重查后只解锁匹配阶段，刷新后能打开对应的导出页。已知待退款期间暂停新授权。永久丢失的阶段映射无法仅靠交易号重建。未实现跨设备找回或追溯撤销既有本机权益。
- 隔离副本四轮前端 / 后端通过数为 329 / 28、350 / 28、351 / 29、351 / 29。末轮类型检查和生产构建通过，主包 577.23 kB（gzip 188.03 kB），仍有 500 kB 提示。Chrome 生产构建 14 项日记与存档、7 项语音、5 项支付均通过，Express 回跳与 Vite 预览均复核。开发测试页另过呼吸练习 3 组。使用合成数据和接口模拟，未测真机、云端模型、真实录音或实际交易。未动美术、动画，未暂存、提交、推送或部署。
- 复测时在 `app/` 构建并启动本地服务，在同一目录以 `SNACK_URL=http://127.0.0.1:端口 node web/tests/regression/journal.mjs` 运行，另两项脚本为 `voice.mjs`、`payment.mjs`。可在脚本名后指定截图和 JSON 输出目录。依赖本机 Chrome 和 `web/tests/breathwork` 的 Playwright。

### 修复前的项目体检与美术规划 · 2026-12-21

- 用户确认 R04 室内 A3、B3 都保留，室外按 Full。先看[模块与拆件规划页](../assets/design/SnackSnake-Plan/index.html)、[体检报告和代码证据](research/SNACKSNAKE-MODULE-AUDIT-20261221.md)及[模块图源](research/snacksnake-modules.mmd)。图稿和规划页为本机审阅材料，运行版仍是旧场景和 SVG。房屋切换及动画路线未定。
- 本轮在隔离快照做审查。类型检查、构建、前端 285 项、呼吸浏览器检查通过。后端缺本地沙箱文件时通过 23/24，隔离副本用占位配置复核通过 24/24。未做真实交易、云端模型或实机验收。
- 合成数据复现了体验包覆盖、旧页写回已删记录、坏档回写、取消转写后仍提交、异常响应导致纪念册白屏等。两个手机视口下旧庭院圆门按钮中心误开倾诉。过桥可以返回，但输入打断后位置与目标不一致。一次普通回应采样中，输入时已有倾听，正文先于点头约一秒。下方旧验收记录仅供历史对照。
- 下一步由用户审阅优先级、拆件与样片范围。本轮未改游戏或正式资源，未提交、推送或部署。

## 2026-12-15 小院 U3–U5

- 主场景小蛇改为四色情绪 SVG，眼、嘴、头、身体和尾部分组。成功喂零食和新倾诉回应分别触发独立动作链。输入和录音切到倾听，危机卡出现时小蛇静止。
- 室外三处目的地共用石径路网，途中改向从当前脚点继续。桥面使用原画桥拱前侧的裁切层遮住脚边，栅门前景与全景同坐标。
- 类型检查、前后端构建和 169 项测试通过（前端 145、后端 24，含新增路网 9 项、动作状态 10 项）。Vite 仍有主包体积提示。
- **本地浏览器端到端实测通过（`http://localhost:5174/`，390×844 与 360×800 双视口）**：0 控制台报错、0 失败网络请求（50/50 全部 200 OK，含 `/api/health` 与 `/api/respond`）、0px 横向溢出、顶栏/底栏无遮挡重叠。实测确认：室外 0 个可采苹果槽、9 处多年生植株采收后保留叶丛且露叶递增（`0 → 1`）；点击石桥/长椅/门前沿路径连贯移动且桥栏前景自然遮挡脚边；文本倾诉触发「察觉→倾听→点头」回应链与短气泡且不阻塞界面。未执行 `git push` 或线上部署。

## 2026-12-15 小院 U1 / U2

- 两侧菜畦共 9 个固定根点。采收只移除果簇，保留草莓叶丛、覆盆子枝架和黑加仑灌冠。按钮以底部中心对齐土面，热区下限为 44 × 44 CSS 像素。
- 已用旧 14 槽及温室三盆的混合存档验证迁移。前端 126 项、后端 24 项通过，类型检查与生产构建通过；Vite 提示主包超过 500 kB。
- 360px、390px 浏览器实测待验。当前沙箱拒绝 Chromium 注册系统端口，尚无本轮移动端点击与根点实测数据。

## 2026-12-15：雨夜温室 DLC 升级与 Quabble 风格视觉减法

- **Part A · 雨夜温室扩展包**：已接入橱窗预览（玻璃落雨动效、落地风灯试按、12s 原生 Web Audio 落雨白噪音试听与淡出、预览态锁定 `RecordDock` 原位倾诉并隐藏温室内呼吸入口、点击藤椅/花架/花盆弹就地轻气泡）、3 个室内限定花盆（4 阶段生长与双倍露叶/翻倍稀有率）、山丘小铺「温室限定货架」（3 件带「温室专属」徽章商品）、`BreathworkModal` 伴雨呼吸开关与分享卡「雨夜花房」专属画框，以及 `ScenePaywallModal` 4 项具体交付清单（¥9.90 单次买断，不改后端 `/api/pay/*` 契约，零新增 npm 依赖）。
- **Part B · Quabble 风格视觉减法**：已统一全站奶油暖底（`#FDFBF7` / `#F7F2E8` / `#FFFDF9`）、`1px solid var(--border-soft)` 轻描边、轻弥散阴影与对称大圆角；移除 `.paper-grain` SVG 噪点与硬边位移阴影；4 组情绪色去浊提净；`GardenArt.tsx` 作物与摆件及全站弹窗统一收轻，保留危机提示醒目红色与街机屏幕像素风。
- **主机全量校验通过**：`npm --prefix app run typecheck && npm --prefix app run test && npm --prefix app run build` 全部退出码 0（前端 11 文件 116 项通过，含新增 18 项单测；后端 24 项通过）。构建提示主 JS 包超过 500 kB（非报错）。
- **本地浏览器端到端实测（`http://localhost:5173/`，仅启动 `dev:web`）**：390×844 与 360×800 双视口下 0 控制台报错、0px 横向溢出、顶栏/底栏无遮挡重叠；主世界 Quabble 浅色视觉、小铺「温室限定货架」、温室预览态边界与 `ScenePaywallModal` 4 项清单均实测通过。
- **验证边界**：浏览器实测仅启动前端 `dev:web`，故初始 `GET /api/health` 代理返回 500（所有前端资源均正常加载）；尚待真机检查雨声听感与分享图成品，未执行真实支付、`git push` 或线上部署；未触碰 `notes/2026-12-10-backend-concepts-study-note.md`。
- **文档同步**：已更新 [PRD.md](PRD.md) 与 [VISUAL-SPEC.md](VISUAL-SPEC.md)（v1.5）。

## 小院与宠物体验交接｜2026-12-13

用户在 12-13 轮次仅授权调研与文档更新；不修改 `app/`、不制作正式素材、不部署。本节记录当时的小院交接与开发顺序，历史测试和“已对齐”表述不能覆盖最新用户反馈。

### 已确认目标

- 《星露谷物语》仅参考浆果灌木与采集逻辑；《旅行青蛙》参考柔和手绘与轻量生活感，不做主世界像素风。
- 移除小院采收苹果，背景苹果树暂保留；不等于移除情绪红苹果或烤苹果片商品。
- 植物要有可信分区、形态与连续生长；角色需正确落脚、连贯移动、有前后遮挡。
- 动作回应为主、简短语言为辅，要自然细腻、有真实宠物般的可爱感；允许重新设计小蛇。物种组合、植株数量、角色造型与制作管线未定。

### 用户反馈交接（来自本对话，不冒充本轮浏览器复现）

| 编号 | 问题 | 完成标准 |
|---|---|---|
| U1 | 山坡冒出不明小苗、苹果像从土里长出 | 新方案无可采苹果点；植物种类和生长区域有明确理由 |
| U2 | 果实过小、与田地/灌木未对应 | 各阶段根点固定，冠幅与透视一致，成熟可辨且可点 |
| U3 | 小蛇像贴图，门上落位、桥下悬浮 | 门前地面与桥面落脚可信，前后遮挡正确，无悬空/穿物 |
| U4 | 点击目的地像飞过去，缺少生活空间关系 | 沿可通行路线到达，停下姿态与阴影连续 |
| U5 | 倾诉/喂食回应弱，变色后没有被回应的感觉 | 两种互动都有可辨、自然动作，短语言辅助；不挡输入与求助 |

用户称曾在开发计划反馈桥面问题；本轮查 PRD/STATUS/ARCH/VISUAL-SPEC 及 12-08 规划笔记，未定位到明确描述桥底悬浮的旧条目，不能声称旧记录已找回。现已在 U3/U4 补记，避免再次遗漏。

### 已核实现场与证据边界

- 最新应用发布基线为功能提交 `470d6ff`，文档提交 `5ebe651`；12-12 公网核验记录见文末，本轮未重新检查部署。
- 本地源码仍是 14 槽位与五物种、采收回嫩芽，含树下苹果；小蛇室外三落点用 CSS 位置过渡和固定层级，尚非路径/遮挡系统。当前代码没有实现本次新版目标。
- 当前角色已经有姿态与图像变换动画；反馈是强度与自然度不足，不是“完全无动画”。
- 植物习性、竞品机制、公开逆向资料及 Astra 核实见 [本轮调研](research/YARD-PET-EXPERIENCE-20261213.md)。没有官方完整源码证据，不宣称已经一比一复刻《旅行青蛙》的坐标和动画系统。

### 分步计划与关口

1. **调研与需求归档（本轮已完成）**：同步 PRD、技术/视觉目标，保存资料来源、反馈及未定项；不改代码。
2. **空间与植物方案（下一步，尚未制作）**：提交可审阅的分区/层级/根点/路径标注和植物状态表。建议多年生灌木采后保留植株；物种、数量、与既有货币节奏的映射待审阅，不直接照搬 14 槽。
3. **角色与短动作样片（待方案审阅）**：对比候选造型与逐帧/骨骼/三渲二路线；先验证倾听、接食、移动停下及静态待机的衔接，再批量生产。自主闲逛频率和打断规则待定。
4. **分步实现（尚未授权本轮执行）**：先空间与植物，再动作事件链；旧存档去掉苹果槽时需保留余额、购买物与记录，迁移策略先说明，不能清空存档。
5. **Human QA 后发布**：390×844、360×800 和较宽屏核对全景横移后根点、热区、落脚与遮挡；近远两个方向的门口/桥面移动；采收前后植株连续；首次和重复倾诉/喂食反馈；静默、减少动态、输入/求助打断。记录截图/视频与实际通过项，再由用户验收。
6. **后置**：温室付费扩展、地下洞穴，不混进空间/宠物修正。温室限定权益在 12-15 Part A 中确认，见上方记录。

### 本轮完成范围

仅公开检索、源码只读检查与文档修改。未改业务代码、未生成图片/动画、未运行测试或浏览器 QA、未提交推送或部署；这些新目标均不标记为已实现。

## 2026-12-09 文档整理时核实的本地事实

- `app/web` 与 `app/server` 已存在，包含世界场景、记录、纪念册、导出、独立贪吃蛇、AI、安全与支付模块；不能继续称为“尚未开始开发”。模块存在不等于所有交互已验收。
- 工程脚本提供 `dev`、`typecheck`、`build`、`test`；后端使用 Express，`app/vercel.json` 配有 API、静态资源和 SPA 回退路由。
- 本轮仅整理文档，未运行应用测试、浏览器验收、部署或付款，未更改业务代码。

## 既有记录与证据边界

2026-12-09 后台复核：PAYATHON 参赛作品列表显示 1 件作品；本人作品详情显示「当前生效内容 / 已生效」，且 AI付接入凭证「已通过核验」。此前“尚无成功提交证据”的限制由本轮后台事实更新。用户明确同意原创/合法授权与持续可用声明后，恢复过期登录并重新提交网址修改；返回作品详情已确认「当前生效内容 / 已生效」中的体验地址为 `https://www.snack-snake.site/`，支付凭证再次通过核验。标题、正文、原图片与附件未修改，未核对附件内部链接和二维码。支付宝开放平台应用已上线，网址字段原为空，开发设置未发现旧 `.cn` 配置；补填网址会触发应用审核，尚未改动。AI付控制台显示「暂无已接入产品」，与开放平台已上线应用分属不同页面，不能据此推断收款失效。

| 记录时间/来源 | 记录内容 | 边界 |
|---|---|---|
| 12-08 讨论补记、提交包 | `301efde` 已进行 WebP、导出按需加载和启动提示；记录 typecheck/build 及前端 37、后端 16 项测试通过 | 历史结果，非本轮重跑；当轮浏览器因监听权限受阻未完成 |
| 12-08 提交包 | 沙箱签名表单获网关 302 收银台地址，查单接口连通 | 不等于买方已付款或权益端到端交付完成 |
| 12-09 网络排查笔记 | 记录 Vercel 正式域名 `https://www.snack-snake.cn` 可访问、health 返回 production，大陆 5G 恢复 | 本轮未重新访问；production 标记不证明真实付款 |
| 12-09 提交排查笔记 | 附件压缩后上传成功，作品提交接口业务校验仍拒绝交易号 | 不能宣称已成功提交赛事；最终结果待核对 |

## 历史下一步核对（2026-12-09；当前顺序见顶部接手入口）

2026-12-09 备用域名接入：`https://www.snack-snake.site/` 已绑定现有 Vercel 项目，HTTPS、根域名 308、首页和室内外切换已验证；健康接口为 `aiMode: fallback` / `payMode: production`。用户完成身份验证后，同一既有源码重新部署已为 Ready / Production / Current，生成的未提交支付表单确认回跳至 `.site/payment/result`，未配置异步通知；未真实付款、未大陆真机验收、未暂停 `.cn` 或提交 ICP。详见 [备用域名记录](../notes/2026-12-09-site-backup-domain.md)。

1. 确认赛事作品列表/回执中的最终提交状态；既有失败记录要求成功且未退款、未关闭、与收款方匹配的支付宝交易号。不要重复上传后就认定提交成功。
2. 在实际运行环境验证文字/语音、果实纠正、5 条蜕皮、原始记录访问/删除/导出、室内外热区、小游戏、分享卡 PNG 与付费交付。
3. 核对当前部署的 AI 配置和真实回应、支付通知/查单/退款、持久化订单与权益恢复；不在文档记录密钥。
4. 核对免费卡和付费导出中的品牌、链接与二维码，明确正式域名与 GitHub Pages 的各自用途。
5. 保存 3–5 人实际试玩反馈，赛后进行完整需求与付费验证；现有文件没有证明这些验证已完成。

## 按需阅读

- [ARCH.md](ARCH.md)：工程契约与实现入口。
- [VISUAL-SPEC.md](VISUAL-SPEC.md)：已定母图、色盘与美术约束。
- [PAYATHON-2026-SUBMISSION.md](PAYATHON-2026-SUBMISSION.md)：填报内容、截图和历史技术证据；以本文件的最新状态边界补充阅读。
- [网络排查](../notes/2026-12-09-vercel-china-mainland-5g-blank-screen-fix.md)、[提交排查](../notes/2026-12-09-payathon-form-http2-upload-and-trade-no-validation.md)：当时操作与结果，不代替当前实测。

## 本轮文档整理

旧 discussion 中用户已采用方向合入 PRD，原文连同两份旧 handoff、旧赛事项目卡片移至 `archive/`；市场研究、赛事评估、旅行青蛙研究和快测执行包归入 `research/`。历史正文保留，仅修正相对链接。旧讨论中本轮开始前未提交的补充也一并保留，不丢弃。


## 2026-12-09：小红书发布素材准备

- 已有 5 张竖版配图位于 `assets/design/xiaohongshu-20261209/`。
- 按本地小红书标题与正文 skill 准备推荐标题、正文、9 个话题与 24 条备选标题，见 [发布文案](XIAOHONGSHU-LAUNCH-COPY.md)。待用户审阅，未发布。
- 点赞与排名关系沿用用户陈述，未核实计分细则；赛事作品页入口与公开付费交付状态需在发布前核对。当前配图没有赛事投票二维码。

## 2026-12-09：后端架构改进

- 原 380 行后端入口拆为启动入口、应用装配、运行模式解析、AI/支付路由与上传错误中间件；保留 `index.ts` 的公开导出以及既有本地与 Serverless 启动方式。目录与边界见 [ARCH](ARCH.md)。
- 新增本地 HTTP 回归覆盖：路由挂载、无 Key 回应、参数校验、未配置 ASR、无效支付通知、音频缺失与超限错误。未进行真实 AI、支付、浏览器或线上验收。
- 本轮重跑通过：前端 37 项、后端 20 项（含父测试与 3 项 HTTP 子测试）、`npm run typecheck`、`npm run build`（含 Serverless bundle）。HTTP 测试首次受沙箱监听限制，获准在沙箱外重跑后通过。
- 后续架构候选：前端录音/场景组件职责与状态更新、Serverless 订单持久化。仅为助手建议，尚未实施。

## 2026-12-09：贪吃蛇街机模块升级与实测

- 通过 `cospan` 委派 Codex 完成街机升级，并同步更新 [PRD.md](PRD.md) 第 3.3 节：
  - 基准速度放慢至 `BASE_TICK = 350ms`（保留 `0.75x / 1x / 1.5x / 2x` 显示，默认 `1x` 对应原 `0.5x` 节奏），默认边界改为穿墙（`wrap`），`queueDirection` 支持最多 2 步方向缓冲。
  - 新增「泛黄黑白」第 3 套主题（与经典诺基亚绿、最新蜕皮色并列），支持随时暂停并在菜单修改速度/主题/边界后返回继续原局。
  - 情绪配色下接入主世界最近 7 条日记的情绪占比加权刷果、4 种情绪果子独立像素造型、蛇身节段染色、分色 8-bit 音效，以及「格子色波 + 4px 阶梯像素外环」叠加的水波纹涟漪与粒子反馈（已移除原底部脉冲条）。
  - 机台弹窗改为从室内右下角街机位置推镜拉近；LCD 覆盖层拆入 `app/web/src/game/CabinetOverlays.tsx`。
- 本机重跑通过：`npm --prefix app run typecheck`、前端 `50` 项测试（含 `engine.test.ts` `39` 项）、后端 `20` 项测试及 `npm --prefix app run build`（含 `api/_server.cjs`）。
- 浏览器实测：首轮已通过浏览器子代理验证推镜、默认穿墙/`1x`、吃果子得分与配色；终版（水波纹、泛黄黑白、暂停改设置）已由用户在 `http://localhost:5173/` 人工实测确认完成。
- 下一步优先模块待选：**Serverless 订单持久化**（`app/server/src/pay/orderStore.ts`）或主世界前端组件（`WorldStage` / `RecordDock` / 分享卡导出与二维码核对）。

## 2026-12-09 街机波纹、主题与暂停菜单

- 双层像素波纹已接入普通果子和信号果。前端测试覆盖了五套波纹参数、绘制顺序、单色效果和旧主题偏好的读取。
- Chromium 本地机台检查覆盖了三档色板循环与保存、三种暂停入口、局中设置返回、保留棋盘与 HUD、按新速度续玩、暂停期间保留信号果，以及结束本局后清空 HUD。
- 类型检查、生产构建及 50 项前端测试通过。后端 16 项测试通过，1 项 HTTP 集成测试因沙箱拒绝监听 `127.0.0.1` 返回 `EPERM`。

## 2026-12-10：Serverless 订单持久化（外部存储环境变量缺失，按熔断规则停止）

- **已核实代码现场**：
  - `app/server/src/pay/orderStore.ts` 在 `process.env.VERCEL` 下仅写入易失路径 `/tmp/snacksnake-orders.json`（本地写入 `app/server/.data/orders.json`）。
  - `app/server/src/routes/payment.ts` 仅在 `GET /api/pay/query/:outTradeNo` 未命中 `/tmp` 时回退调用 `queryAlipayTrade` 并返回临时拼装的 `stageId: 'verified'`；`POST /api/pay/notify`、`POST /api/pay/refund`、`POST /api/pay/close` 均依赖 `defaultOrderStore`，在 Serverless 冷启动或跨实例命中时会返回 `fail` 或 `ORDER_NOT_FOUND`。
- **已核实环境阻塞（仅检查变量名，未读取或记录密钥值）**：
  - `app/server/.env` 仅存在 `PORT`、`PUBLIC_BASE_URL`、`AI_*`、`ALIPAY_ENV`、`AIPAY_*`，缺少外部持久化存储环境变量（无 `KV_REST_API_*`、`UPSTASH_REDIS_REST_*`、`POSTGRES_URL`、`DATABASE_URL`、`BLOB_READ_WRITE_TOKEN`、`SUPABASE_*`、`TURSO_*` 等）。
  - 宿主 shell 环境中同样不存在上述存储或 Vercel 相关环境变量。
  - 本机未安装 `vercel` CLI（`vercel not found`），且 `app/` 下无 `.vercel/` 项目链接，无法从本机核查或配置 Vercel 线上环境变量。
  - `app/server/package.json` 未安装外部存储客户端依赖，`docs/PRD.md` 与 `docs/ARCH.md` 也未选定外部存储服务商。
- **执行边界**：触发「缺少线上外部存储环境变量 / 外部阻塞」熔断规则，已直接停止；未发起 `cospan` 委派，未改动 `app/` 业务代码，未运行本轮 `typecheck`/`test`/`build`。
- **解除阻塞所需条件（待用户确认与配置）**：
  1. 在 Vercel 项目中选定并开通一个外部持久化存储（例如 Upstash Redis / Vercel KV REST API，零额外 SDK 即可用 Node 20 原生 `fetch` 对接；或 Postgres / Supabase）。
  2. 在 Vercel Production/Preview 环境变量中写入对应连接凭证，并告知选定的服务与变量名（如需本机联调也同步填入 `app/server/.env`）。
  3. 条件齐备后，再通过 `cospan` 委派 Codex 实现 `OrderStore` 异步持久化适配与回归测试，并在主机执行全量 `typecheck`/`test`/`build`。

## 2026-12-10：Serverless 订单持久化（按方式 2 完成代码适配与本机全量校验）

- **方案与改动范围**（经用户确认按方式 2 先落地代码，通过 `cospan` 委派 Codex 完成，零新增 npm 依赖）：
  - `app/server/src/pay/orderStore.ts`：保留本地同步文件版 `OrderStore` 与公共状态迁移逻辑；新增基于 Node 20 原生 `fetch` 的 `KvOrderStore`（Upstash Redis / Vercel KV REST API，使用 `SET ... NX` 与 Lua `EVAL` 原子比较替换防并发覆盖）；兼容 `KV_REST_API_URL`/`KV_REST_API_TOKEN` 与 `UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN`，缺失时回退本地 `.data/orders.json` 或 Vercel `/tmp/snacksnake-orders.json`；导出 `OrderStoreLike`、`resolveKvConfig`、`getOrderStoreMode`、`createOrderStore`。
  - `app/server/src/routes/payment.ts`：所有支付路由改为异步 `await` 订单存储（支持注入自定义 `store`），`/notify` 存储异常返回纯文本 `fail` 供支付宝重试，保留 `/query/:outTradeNo` 的 Vercel 查单回退逻辑。
  - `app/server/src/app.ts`、`app/server/src/index.ts`、`app/server/src/loadEnv.ts`、`.env.example`、`app/server/.gitignore`：`/api/health` 新增 `orderStoreMode`（`'kv' | 'file' | 'tmp'`）；入口先加载 `.env` 再初始化默认订单存储；模板补充 KV/Upstash 可选变量说明。
  - `app/server/src/pay/pay.test.ts`：新增跨实例生命周期、并发通知/退款合并、环境变量选择与 HTTP/Redis 错误透传的 mock 单测。
- **主机全量校验通过**：
  - `npm --prefix app run typecheck` 通过（前后端 `tsc --noEmit` 零报错）。
  - `npm --prefix app run test` 通过：前端 5 个文件 **50/50** 通过；后端 **23/23** 通过（含 `app.test.ts` 本地 HTTP 监听测试及 `pay.test.ts` 新增 KV 测试）。
  - `npm --prefix app run build` 通过（前端 Vite、后端 `tsc` 与 Serverless bundle `app/api/_server.cjs` 均构建成功）。
- **尚未验证 / 线上生效前提**：
  - 尚未在真实 Upstash Redis / Vercel KV 凭据下做在线连通实测，也未部署到 Vercel。
  - 需在 Vercel 项目的 Storage / Marketplace 开通 Upstash Redis（自动注入 `UPSTASH_REDIS_REST_*` 或 `KV_REST_API_*`），重新部署后访问 `https://www.snack-snake.site/api/health` 确认 `orderStoreMode` 返回 `"kv"`。
- **2026-12-10 线上开通与实测更新**：
  - 已在 Vercel `huangyuanchang2006/snack-snake` 项目绑定 Upstash for Redis（Tokyo），`vercel env ls` 核实 `KV_REST_API_URL` 与 `KV_REST_API_TOKEN` 已注入 Preview/Production。
  - 通过本机 `vercel --prod` 发布新生产部署 `6owNKUEToHcEiEAyNruwbjhBBNbm`（Ready，33s）。
  - 线上实测 `GET https://www.snack-snake.site/api/health` 返回 `{"ok":true,"aiMode":"fallback","payMode":"production","orderStoreMode":"kv"}`。
  - 线上执行不提交支付宝收银台的下单与查单验证（`POST /api/pay/create` → `GET /api/pay/query/SS1796859519069F200DA`），成功从 Upstash Redis 读回完整订单（`stageId: "kv-smoke-20261210"`、`status: "CREATED"`、`unlocked: false`）。
  - 边界：本轮未提交真实支付宝付款、未验证真实异步通知回调或退款；本次 CLI 直接部署了当前本地工作区（含此前已验收的贪吃蛇街机升级与本次订单持久化改动），本地 Git 尚未提交与推送。

## 2026-12-10：主世界前端入口、分享导出核对与商业化下单转化优化

- **方案与改动范围**（通过 `cospan` 委派 Codex 完成，仅改动 `app/web/`，零新增依赖，不改后端 `/api/pay/*` 契约与 ¥9.90 定价）：
  - `app/web/src/lib/share.ts` 与 `app/web/src/lib/share.test.ts`：新增 `CANONICAL_PUBLIC_URL`（`https://www.snack-snake.site/`）、`resolveSharePublicUrl`（统一正式站/本地/旧域名回退）、`selectPreferredCommercialStage`（优先定位最近已完成且未解锁的阶段）与 `summarizeStageKeepsake`（阶段摘要），补充 17 项 Vitest 单测。
  - `app/web/src/components/ShareCardExporter.tsx`：移除旧 GitHub Pages 默认链接，统一免费轻分享卡、精装水彩长卷（双版本）与 3 套定制明信片底栏品牌、副标、`https://www.snack-snake.site/` 链接与二维码；补充实体纪念编号与未解锁「样张试阅」角标；免费卡继续保持严格去私密化与永久免费导出。
  - `app/web/src/components/PaywallModal.tsx`：新增结合本阶段真实数据的长卷封套 + 3 套明信片缩略预览区、`永久免费` vs `本阶段精装 · ¥9.90` 对比块、「先看完整大图试阅」跳转与明确单阶段支付宝 CTA，保留原有支付宝表单提交、安全说明、¥19/月意向登记与永久免费承诺。
  - `app/web/src/App.tsx`、`WorldStage.tsx`、`KeepsakeAlbum.tsx`、`PaymentResult.tsx`：顶栏按钮改为智能定位目标阶段并展示 `精装画卷 · ¥9.9` / `✓`；蜕皮完成仪式卡新增「预览精装画卷 · ¥9.9」与「免费轻分享卡」直达按钮；纪念册每阶段拆出「先预览版式」与「¥9.9 解锁」双路径；支付结果页验签解锁后提供一键直达该阶段长卷导出入口。
- **主机全量校验通过**：
  - `npm --prefix app run typecheck` 通过（前后端 `tsc --noEmit` 零报错）。
  - `npm --prefix app run test` 通过：前端 6 个文件 **67/67**（含新增 `share.test.ts` 17 项）、后端 **23/23** 全部通过。
  - `npm --prefix app run build` 通过（Vite、Server `tsc` 与 `app/api/_server.cjs` 均构建成功）。
- **本地浏览器实测通过（`http://localhost:5173/`）**：
  - 载入 7 天合成体验包并触发阶段蜕皮，确认顶栏 `精装画卷 · ¥9.9`、蜕皮仪式卡快捷入口、纪念册双路径入口渲染无裁切。
  - 验证 `PaywallModal` 正确命中已完成未解锁的 Stage 2，展示个性化长卷与 3 款明信片缩略预览、免费/付费对比，点击「先看完整大图试阅」平滑跳转至 `ShareCardExporter`。
  - 验证免费轻分享卡、精装长卷双版本与 3 套明信片的品牌、副标、`https://www.snack-snake.site/` 链接（无 `github.io`）与二维码渲染正常，免费轻分享卡点击「导出高清 PNG」触发下载并显示成功提示；全程 0 控制台报错、0 网络失败请求。
  - 边界：本轮未点击真实生产支付宝支付提交，未在真机/线上环境验证付款回跳与部署；本地改动尚未提交 Git 与发布到 Vercel。
  - **2026-12-10 线上发布更新**：商业化前端优化与 PRD 决策更新已提交推送 `a3ece75` 至 `origin/main`，并通过 `vercel --prod` 发布生产部署 `8HdP4E1j2DWLSom1fgrrYAvePmAh`（Ready，37s）。

## 2026-12-10：P1 Breathwork 极简呼吸与正念模块

- **方案与改动范围**（通过 `cospan` 委派 Codex 完成，仅改动 `app/web/`，零新增依赖，不改后端代码）：
  - `app/web/src/lib/breathwork.ts` 与 `app/web/src/lib/breathwork.test.ts`：实现纯计时与动画状态引擎 `getBreathworkSnapshot`（支持方盒呼吸 `4-4-4-4`、放松呼吸 `4-7-8`、极简正念静坐 `1/3/5 分钟` 预设、平滑呼吸光晕缩放 `orbScale`）及非医疗克制文案生成 `buildBreathworkCalmEntry`，新增 20 项 Vitest 单测。
  - `app/web/src/components/BreathworkModal.tsx` 与 `app/web/src/components/breathwork.css`：水彩同心光晕呼吸动画、小蛇静伴、轮数/时长切换、开始/暂停/继续/重置/提前结束、默认关闭的可选 Web Audio 阶段提示音，以及零强迫完成页（「收下这份平静 · 记一颗青露果」与「直接返回洞屋」平权并列，防重复提交）。
  - `app/web/src/components/WorldStage.tsx` 与 `app/web/src/App.tsx`：在室内洞屋与室外小院场景左下角接入克制的「呼吸」暖纸入口（录音/输入展开态自动避让），按需懒加载 `BreathworkModal` 并打通静默模式与青露果落果反馈。
- **主机全量校验通过**：
  - `npm --prefix app run typecheck` 通过（前后端零报错）。
  - `npm --prefix app run test` 通过：前端 7 个文件 **87/87**（含新增 `breathwork.test.ts` 20 项）、后端 **23/23** 全部通过。
  - `npm --prefix app run build` 通过（`BreathworkModal` 按需拆包 `9.09 kB` / gzip `4.11 kB`，Server 与 `api/_server.cjs` 均构建成功）。
- **本地浏览器实测通过（`http://localhost:5173/`）**：
  - 验证洞屋与小院左下角「呼吸」入口无重叠；验证 3 种模式切换与预设、`4-7-8` 开始/暂停/续计/提前结束、完成页点击「收下这份平静 · 记一颗青露果」后纪念册计数 +1 且防重复提交、返回洞屋后展示青露果回应与 `/art/fruit-calm_dew.webp`（HTTP 200）；全程 0 控制台报错、0 网络失败请求。
  - **方盒 4-4-4-4 像素冥想屏升级与实测**：将方盒呼吸主画布升级为 33×33 奇网格严格居中的暖纸像素屏（80 格 45° 切角顺时针轨道，无外角顶点、拐角微光露珠果 + 吃果阶梯涟漪、7 节渐隐像素小蛇、中心多层像素莲环与微光尘、4 套主世界蜕皮色联动）及 `.font-handwritten` 手写拙感字体栈（`"Wawati SC", "Yuppy SC", "HanziPen SC", "Chalkboard SE", ...`）；重跑主机全量校验通过（前端 **89/89** 含 `breathwork.test.ts` 22 项、后端 **23/23**、`typecheck` 与 `build` 均通过），本地浏览器实测 4 秒拐角换拍、手写字体渲染与三模式切换全部通过（0 控制台报错、0 网络失败）。
  - 边界：本轮尚未提交 Breathwork 改动到 Git 或部署到线上；下一步可按确认方向推进 **P0 场景 DLC**（需先定首批新场景主题与美术底图方案）或先提交部署 Breathwork。


## 2026-12-10：P0 付费场景 DLC（雨夜温室花房框架、占位底图与 SKU 支付闭环）

- **方案与改动范围**（经用户确认首批做 1 个场景「雨夜温室花房」、先用占位底图、前后端同步扩展 SKU 支付与权益分发，通过 `cospan` 委派 Codex 完成，零新增依赖）：
  - 后端（`app/server/src/pay/orderStore.ts`、`app/server/src/routes/payment.ts`、`app/server/src/app.test.ts`）：扩展 `OrderSku` 支持 `scene_dlc_greenhouse`（服务端权威定价 `¥9.90`、`sceneId: 'greenhouse'`、`SSGH` 订单前缀），支持下单、异步通知验签、主动查单、退款与 Vercel KV 未命中时的 `SSGH` 查单回退识别，既有 `stage_keepsake_scroll` 订单与导出流程保持兼容。
  - 前端（`app/web/src/types/domain.ts`、`app/web/src/lib/scenes.ts`、`scenes.test.ts`、`app/web/src/lib/api.ts`、`app/web/src/store/useSnakeStore.ts`、`app/web/src/components/GreenhouseBackdrop.tsx`、`app/web/public/art/bg-greenhouse-rain-placeholder.svg`、`app/web/src/components/WorldStage.tsx`、`app/web/src/components/ScenePaywallModal.tsx`、`app/web/src/pages/PaymentResult.tsx`、`app/web/src/App.tsx`）：
    - 顶左场景切换栏新增「温室」Tab，未解锁时点击可直接在 3:4 舞台中进入原位预览态，底部展示克制暖纸预览条与「¥9.9 解锁场景 / 回洞屋」操作；预留 `art/bg-greenhouse-rain.webp` 单点切换位以便后续置入正式水彩母图。
    - 新增 `ScenePaywallModal` 复用支付宝网页支付闭环；`PaymentResult` 按 `order.sku` 分流发放画卷或温室权益，解锁后提供「立即进入雨夜温室花房」直达按钮；解锁后开放地毯/藤椅/花架 3 处歇脚点；`clearAllRecords` 清空日记时保留已解锁的场景权益。
- **主机全量校验通过**：
  - `npm --prefix app run typecheck` 通过（前后端零报错）。
  - `npm --prefix app run test` 通过：前端 8 个文件 **91/91**（含新增 `scenes.test.ts` 2 项）、后端 **24/24**（含温室 SKU 验签/查单/退款 HTTP 回归测试）全部通过。
  - `npm --prefix app run build` 通过（Vite、Server `tsc` 与 `app/api/_server.cjs` 均构建成功）。
- **本地浏览器实测（`http://localhost:5173/`，390×844）**：
  - 核实顶左「洞屋 / 小院 / 温室」与顶右「纪念册」单行排布无重叠裁切；核实「温室」原位预览态加载 `/art/bg-greenhouse-rain-placeholder.svg`（HTTP 200）、小蛇落位与底部预览条；核实 `ScenePaywallModal` 价格（¥9.90 单场景买断）、4 条亮点、支付宝入口与永久免费承诺展示正常；关闭弹窗并点击「回洞屋」恢复正常；全程 0 控制台报错、预览流程 0 网络失败。
  - 边界：本轮未点击真实支付宝付款提交，未在浏览器工具内拦截 `/api/pay/query/` 模拟付款成功回跳（支付结果页访问未知单号正常呈现 404 错误提示与返回洞屋；真实 SKU 查单/验签/退款由后端自动化集成测试覆盖）；正式水彩母图待生成定稿后替换占位图；改动尚未提交 Git 或部署到 Vercel。
- **2026-12-10 正式水彩母图定稿与替换更新**：
  - 按用户定稿（方案 A v2 全室内视角 + 丰富底部前景层次），归档母版 `assets/design/bg-greenhouse-rain-master.jpg`，压缩导出 `app/web/public/art/bg-greenhouse-rain.webp`（864×1152，300 KB）；切换 `GreenhouseBackdrop.tsx` 启用正式底图，微调 `WorldStage.tsx` 温室地毯/藤椅/花架 3 处落位与热区坐标，并更新 `scenes.ts` 卖点文案（移除「水彩母图上线后免费升级」旧文案）。
  - 同步在 `docs/PRD.md` 与 `docs/VISUAL-SPEC.md` 写入 2 条已确认设计决策（复古街机固定留在洞屋；后续场景架构采用「水彩基础底图 + 轻量环境叠层 + 预留插槽」路线，全室内视角规范）。
  - 替换后重跑主机全量校验（`typecheck`、前端 91/91、后端 24/24、`build`）与本地浏览器实测（390×844）：`/art/bg-greenhouse-rain.webp` 加载 HTTP 200、旧「水彩母图待置入」角标已消失、椭圆地毯小蛇落位与底部预览条间距自然、`ScenePaywallModal` 缩略预览正常，全程 0 控制台报错、0 网络失败。
  - **2026-12-10 线上发布与窄屏打磨更新**：
    - 首批 P0 场景 DLC 与正式水彩母图已提交推送 `e7fb246` 至 `origin/main`，并发布 Vercel 生产部署 `6MZS9veo7xtWgc93hrpvVLUS3hJk`（Ready，41s）；线上核实 `/api/health`（`payMode: production`、`orderStoreMode: kv`）、`/art/bg-greenhouse-rain.webp`（HTTP 200、`307 KB`）与非法 SKU 拦截（`400 INVALID_SKU`）。
    - 随后修复 360px/390px 窄屏顶栏「情绪贪吃蛇」折行与底部 `RecordDock` 紧凑间距，并为 `html, body` 补充 `overflow-x: clip`（提交 `76174a7`、生产部署 `2Jj7k7kiFWyjNnqbabbrByC1mwJb`）；重跑主机全量校验通过，本地浏览器 360×800 与 390×844 复测均确认 0px 横向溢出、单行顶栏与温室预览排布正常、0 控制台报错、0 网络失败；线上 `https://www.snack-snake.site` 实测 `SSGH` 温室订单创建与 Upstash Redis 读回通过（未提交真实支付宝付款）。

## 2026-12-10：P2 室外自然生长菜地与山丘小铺（首版轻量 SVG/CSS，待 Human QA）

- **方案与改动范围**（纯前端 `app/web/`，零新增依赖，不改后端 `/api/*` 与人民币付费闭环）：
  - `app/web/src/lib/garden.ts` 与 `app/web/src/lib/garden.test.ts`：借鉴《旅行青蛙》`CloverFarm` 逐株独立时间差结算与 `Item` 消耗品/永久品二分法，实现 14 个室外左侧锚点槽位（覆盖树下小苹果、嫩露叶、山坡草莓、红覆盆子、黑加仑 5 种外观，6% 概率长出稀有金叶/满露浆果），单株独立 25 分钟～3 小时离线自然生长、无进度条、零枯萎；首次进入小院默认 5 株可采；记录情绪或 Breathwork 青露果静默催熟 1–2 株；采收统一结算为免费院子货币「露叶」（普通 +1、稀有 +3）。内置 6 件小铺商品（3 款小蛇零嘴：烤苹果片/蜂蜜松仁/洋甘菊温茶；3 款永久小物：暖光小提灯/编织小背篓/粗陶小多肉），全量预留单点 `assetPath` 透明 WebP 替换位与 `caveCarry` 远期地下洞穴携带字段；新增 6 项 Vitest 单测。
  - `app/web/src/store/useSnakeStore.ts`：扩展 `garden` 与 `shop` 本地持久化、旧存档平滑迁移、切入小院与每分钟自动结算、`recordEntry` 静默催熟、`clearAllRecords` 清空日记时保留露叶余额与已购物品。
  - `app/web/src/components/GardenArt.tsx`、`YardShopModal.tsx`、`WorldStage.tsx`、`App.tsx`：接入暖褐手绘 SVG 作物与物品、采收微放大上浮 `+1/+3 露叶` 动效与轻量 Web Audio 采摘音效、室外右下角「露叶 · 小铺」暖纸入口、山丘小铺弹窗（购买/递给小蛇喂食轻回应不写入日记/永久小物一键摆出与收起）、洞屋与小院 3 处永久摆件挂点；危机预警触发时自动收起小铺弹窗。
- **主机全量校验通过**：
  - `npm --prefix app run typecheck` 通过（前后端零报错）。
  - `npm --prefix app run test` 通过：前端 9 个文件 **97/97**（含新增 `garden.test.ts` 6 项）、后端 **24/24** 全部通过。
  - `npm --prefix app run build` 通过（Vite、Server `tsc` 与 `api/_server.cjs` 均构建成功）。
- **本地浏览器实测（`http://localhost:5173/`，390×844 与 360×800）**：
  - 核实室外小院左滑可见 5 种初生作物并成功采收 3 株，露叶计数由 `0` 增至 `3`，已采收作物消失；核实左下「呼吸」与右下「露叶 · 小铺」无重叠（390px 间距 189px、360px 间距 159px），360px 顶栏单行且 0 横向溢出；核实「山丘小铺」6 件商品及余额不足禁用态渲染正常；全程 0 控制台报错、0 网络失败请求（50 个请求 48×200 + 2×304）。
  - **边界**：因浏览器测试沙箱禁用 `localStorage` 直接注入，余额充足后的「购买 → 喂食轻回应 → 永久小物摆出/收起」流程在浏览器中未模拟，其状态迁移逻辑已由 `garden.test.ts` 覆盖；改动尚未提交 Git 或部署到线上，待用户完成本地 Human QA 并确认后决定后续水彩 WebP 素材替换或发布。
- **2026-12-10 室外底图重绘、坐标精确对齐与 4 阶段生长过程素材升级**：
  - 按 Human QA 反馈，基于 `assets/design/bg-yard-hill-master.jpg` 局部重绘出空泥土菜畦版室外母图 `assets/design/bg-yard-hill-garden-master.jpg` 并导出运行时 `app/web/public/art/bg-yard-hill.webp`（1248×832，严格 3:2 与 200% 宽画幅零裁切对齐），去除底图左右围栏内画死的成熟果丛及石板地苹果篮，保留全部霍比屯山丘建筑与光影。
  - 参照 5% 网格叠加图逐点标定 14 处锚点坐标（左菜畦 8 处、右菜畦 4 处、苹果树下草坡 2 处），在 `WorldStage.tsx` 中改用相对 200% 画幅的百分比宽度（`3.6%–5.0%` 远小近大透视）、底部根系对齐（`translate(-50%, -84%)` 与 Framer Motion 动画分层防偏移）及按 `yPct` 深度排序。
  - 在 `garden.ts` 与 `GardenArt.tsx` 中将生长过程升级为 4 个可见阶段（`sprout` 破土嫩芽 → `leafy` 抽叶开花 → `unripe` 青果初成 → `ready` 饱满成熟 / `rare` 稀有金光），采收后立刻退回嫩芽态，点击未熟作物触发轻晃不误收割；每阶段均预留 `stageAssets` 单点透明 WebP 替换位。
  - 重跑主机全量校验通过（`typecheck`、前端 **98/98** 含 `garden.test.ts` 7 项、后端 **24/24**、`build`），本地浏览器 390×844 复测与截图目检确认左右菜畦作物严格落在泥土田垄内、采收草莓后露叶 +1 并立即转为 `sprout` 嫩芽、点击未熟作物不加币、0 控制台报错、0 网络失败。

## 2026-12-12：接手现有菜地版本并发布（发布前核验）

- 用户要求将当前已实现版本推送 GitHub 并更新公开体验网址；本轮不实现温室扩展包或其他新玩法。
- 本机重新执行 `npm --prefix app run typecheck`、`npm --prefix app run test`、`npm --prefix app run build` 均通过：前端 98/98、后端 24/24。构建有前端主包超过 500 kB 的提示，不影响构建通过。
- 发布内容为已有室外背景重绘、14 个作物锚点与四阶段 SVG、露叶及六件商品小铺；保留现有实现，不将历史浏览器检查视为本轮已复验。
- 当前视觉效果仍待用户 Human QA；PRD 的左侧种植描述与实现的左右菜畦分布、记录额外推进一株阶段的行为，留待后续核对。
- 已推送功能提交 `470d6ff` 至 `origin/main`；Vercel 自动生产部署 `dpl_HsRM2Pgy7LjqnzPEfUfEWH8LNNSG`（`snack-snake-8zvp2uco1-huangyuanchang2006.vercel.app`）已 Ready。
- 正式网址 `https://www.snack-snake.site/` 返回 200；线上主 JS `index-DTLhrsjQ.js`、CSS `index-DlxplSnI.css` 及 `bg-yard-hill.webp`（179294 字节）均与本机最新构建/资源 SHA-256 一致。健康接口返回 `ok: true`、`aiMode: fallback`、`payMode: production`、`orderStoreMode: kv`。
- 本轮线上浏览器冒烟核实：切入小院可见 14 株的生长阶段与采收入口，小铺弹窗展示六件商品和余额不足禁用态。未实测购买/喂食/摆件全流程，未重新完成坐标视觉验收，未触发真实支付。
