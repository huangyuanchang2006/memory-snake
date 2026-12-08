---
title: Codex 与 Antigravity 共享 Handoff Skill 的路径与触发机制
date: 2026-12-09
type: tooling-note
project: SnackSnake (Memory Snake)
tags:
  - skills
  - handoff
  - codex
  - antigravity
status: resolved
---

# Codex 与 Antigravity 共享 Handoff Skill 的路径与触发机制

## 现象

在 Antigravity 会话中检查 Matt Pocock 的 `handoff` skill 时，系统内置 `<skills>` 列表与 `~/.agents/skills/` 均未出现该 skill。

## 根因

1. **目录路径隔离**：该 skill 仅安装在 `~/.codex/skills/handoff`，未同步到 `~/.agents/skills/`。
2. **显式触发配置**：其 `SKILL.md` frontmatter 中包含 `disable-model-invocation: true`，这是 Matt Pocock 的刻意设计——该 skill 不会暴露给模型自动触发，仅在用户手动输入 `/handoff` 时生效。

## 解决

使用软链接打通目录，保持单一真源、避免双份拷贝漂移：

```bash
ln -sfn ~/.codex/skills/handoff ~/.agents/skills/handoff
```

## 经验沉淀

- 跨 Codex 与 Antigravity 复用本地 skill 时，优先用软链挂到 `~/.agents/skills/`。
- `handoff` skill 的四个硬约定：写入 OS 临时目录（如 `/tmp/`）不污染工作区、包含 `Suggested Skills` 章节、只引用已有文档路径不重复抄写、严格脱敏手机号/密钥/订单号等敏感信息。

## 补充复盘：真源分裂的三层原因与分工边界

此前仓库出现多份过时/矛盾文档，原因不只是 `handoff` skill 未软链，而是三层叠加：

1. **工具缺位**：未软链 `handoff` 时，交接内容直接落盘为 `docs/HANDOFF-*.md` 永久文件，且重复抄写了 PRD/ARCH 摘要。
2. **文档结构（主因）**：旧规范要求把变更只追加进 `MEMORY-SNAKE-PRODUCT-DISCUSSION.md`（滚至 54 KB）而不覆写 `PRD.md` / `STATUS.md`，导致最新决策沉在流水账末尾、主文档持续过时。
3. **临时交接边界**：`/tmp/` 下的 handoff 是一次性会话接力棒，不是长期状态库；若会话产生了新事实（部署、DNS、验收边界等），需同步回写 `docs/STATUS.md`，避免 `/tmp/` 清理或新会话未指明路径时断层。

**固化分工**：

- **仓库永久真源**：仅维护 `PRD.md`（决策）、`ARCH.md`（工程契约）、`VISUAL-SPEC.md`（美术规范）、`STATUS.md`（当前事实与下一步）；决策确认后直接覆写对应章节，不再维护只增不减的 discussion 或永久 `HANDOFF-*.md`。
- **跨会话临时交接**：统一由 `/handoff` 写入 `/tmp/`，只做路径指针与收尾摘要，用完即弃。
