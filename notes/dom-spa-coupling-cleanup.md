# DOM、SPA 与耦合清理笔记（Legacy Snake 迁移前置）

> 背景：评估将旧版 Nokia 6230 贪吃蛇源码（`game.js`）迁入 Memory Snake 主应用（React SPA）时的核心前端工程概念。

---

## 1. What（核心概念是什么）

- **DOM (Document Object Model / 文档对象模型)**
  - 浏览器将 HTML 源码解析后生成在内存中的**树状对象结构（Object Tree）**。
  - JavaScript 修改界面文字、样式或绑定点击时，操作的是内存里这棵活的 DOM 树，而不是硬盘上的 HTML 文件；DOM 本身不包含后端数据，也不负责后端请求次序。
- **SPA (Single Page Application / 单页应用)**
  - 整个应用自始至终只有一张网页，切换界面时不触发整页刷新（Full Page Reload）。
  - 界面切换本质上是框架（如 React）在同一页面内动态**挂载（Mount）**新节点、**卸载（Unmount）**旧节点，JS 运行环境持续存在。
- **Coupling（耦合）**
  - 指模块之间相互依赖、绑定的程度。
  - **Tight Coupling（紧耦合 / 强耦合）**：内部逻辑与外部全局环境或特定 DOM 结构死绑，无法独立拆装复用。
  - **Loose Coupling（松耦合）**：边界清晰，仅通过明确的输入/输出接口（如 Props / Callbacks）通信。
- **Cleanup & Leaks（清理与泄漏）**
  - **Memory Leak（内存泄漏）**：组件卸载后，未用 `clearInterval` / `clearTimeout` 停止的定时器仍在后台空转，持续占用 CPU 与引用内存。
  - **Event Listener Leak（事件泄漏）**：在全局 `document` / `window` 上绑定的监听（`addEventListener`）在组件卸载时未用 `removeEventListener` 解绑，导致旧逻辑在后台持续偷听按键或被重复绑定多次。

---

## 2. So What（在旧版 `game.js` 中意味着什么）

旧版 `game.js` 按“独立静态网页”思路编写，直接放进 Memory Snake 的 SPA 架构会产生明显副作用：

1. **全局 DOM 强耦合**：顶层（L1–L29）直接通过 `document.querySelector('#gameCanvas')` 等抓取全局 ID，默认整个页面为其独占。
2. **全局状态散落**：`snake`、`score`、`state` 等变量（L118–L141）直接暴露在模块最外层，无法安全地按需创建与销毁。
3. **缺少卸载清理（Missing Unmount Cleanup）**：
   - `startTick()`（L306）与 `startClock()`（L316）启动了 `setInterval`，但没有统一的销毁入口；
   - L625 在全局 `document` 上绑定了 `keydown` 监听（拦截方向键、空格、回车）。
   - **后果**：用户在 SPA 中退出“复古落地游戏机”回到“水彩小屋”后，游戏定时器继续空转，且用户在小屋打字写日记时按空格/回车仍可能触发游戏逻辑；再次打开游戏机还会叠加重复的监听器。

---

## 3. Now What（迁移时的工程改造动作）

将旧版贪吃蛇抽离为可插拔的 React 组件时，只需做三步轻量封装：

1. **DOM 引用局部化（Scoped Refs）**：用 React `useRef` 绑定当前组件实例自己的 `<canvas>`，移除对全局页面 ID 的 `querySelector` 依赖。
2. **状态收拢与接口松耦合（Encapsulated State & Props）**：将游戏状态封装在组件/Hook 实例内；主世界只通过 Props 向游戏传入必要配置（例如最新褪皮色板 `themePalette`）和关闭回调。
3. **生命周期清理（Lifecycle Cleanup）**：在 `useEffect` 的清理函数（`return () => { ... }`）中统一执行：
   - `clearInterval` / `clearTimeout` 停掉所有游戏时钟与提示定时器；
   - `document.removeEventListener('keydown', handleKey)` 解绑全局键盘监听。
