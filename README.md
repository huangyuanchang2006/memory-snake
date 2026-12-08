# SnackSnake · 情绪贪吃蛇

喂它一颗今日情绪，蜕下一段温柔时光。

原项目代号 Memory Snake。通过语音/文字倾诉、情绪果子与阶段蜕皮，在手绘洞屋和山丘小院里留下记忆；室内街机提供独立的 Nokia 风格贪吃蛇。

当前处于 **Web MVP 实现与联调阶段**，已存在前后端工程。验收与赛事提交状态见交接，不把需求确认视为功能完成。

## 文档入口

- [PRD](docs/PRD.md)：当前产品方向、范围与待决项，已确认新决定直接更新到这里。
- [当前状态与交接](docs/STATUS.md)：实现证据、验收限制与下一步。
- [工程架构](docs/ARCH.md) · [视觉规范](docs/VISUAL-SPEC.md) · [赛事提交包](docs/PAYATHON-2026-SUBMISSION.md)。

## 目录

| 路径 | 用途 |
|---|---|
| `app/` | 自包含的前后端源代码、配置、测试和运行时资源 |
| `docs/` | 当前需求、工程/视觉规范、状态与赛事材料 |
| `docs/research/` | 市场与赛事研究、旅行青蛙参考、验证执行包（按需阅读，注意研究日期） |
| `docs/archive/` | 已被替代的讨论、旧交接与旧项目卡片，仅供追溯 |
| `assets/design/`、`assets/bug/`、`assets/reference/` | 设计、缺陷和外部参考图片 |
| `notes/` | 工程排查、访谈决策原始笔记与学习记录 |
| [AGENTS.md](AGENTS.md) | 工作区协作规范 |

本地开发在 `app/` 执行 `npm run dev`；校验脚本为 `npm run typecheck`、`npm run build`、`npm test`。密钥仅放本地忽略文件或部署环境变量。
