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
