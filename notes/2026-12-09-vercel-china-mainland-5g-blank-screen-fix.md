---
title: Vercel 自定义域名在中国大陆 5G 卡白屏的排查与解决
date: 2026-12-09
type: troubleshooting-note
project: SnackSnake (Memory Snake)
tags:
  - vercel
  - dns
  - china-network
  - webp
  - performance
status: resolved
---

# Vercel 自定义域名在中国大陆 5G 卡白屏的排查与解决

## 现象

在中国大陆手机 5GA 网络下打开 `snack-snake.cn`：
- 页面刷出米色底色 `#FAF5EB`，随后完全空白；
- Safari 地址栏右侧停留在「×（停止加载）」，进度条卡在约 15%。

## 根因定位

```mermaid
flowchart LR
  A["5GA 请求 snack-snake.cn"] --> B["308 跳转至 www.snack-snake.cn（多一次 TLS 握手）"]
  B --> C["首包 index.html 683B 成功返回 → 渲染 #FAF5EB"]
  C --> D["下载 167KB JS + 2.48MB bg-attic-day.png"]
  D --> E["卡死在 Vercel Anycast IP 216.198.79.1 / 64.29.17.1 跨境链路"]
```

1. **排除代码报错与外链阻塞**：核查 `app/web/index.html` 与 `app/web/src/` 无 Google Fonts 等大陆不可达外链；进度条未结束且底色已渲染，证明卡在网络传输层而非 JS 运行时崩溃。
2. **核心瓶颈（网络层）**：阿里 DNS（`223.5.5.5`）解析原专属 CNAME `7a8f8012d00d58dd.vercel-dns-017.com` 指向 `216.198.79.1` / `64.29.17.1`，大陆蜂窝网直连该网段高丢包/限速。
3. **放大因素（资源层）**：`app/web/public/art/` 下主背景 `bg-attic-day.png` 达 `2.48 MB`、小蛇单张 `~800 KB`，总计 `26.32 MB`，在弱跨境链路上极易拖垮首屏。

## 最终解决方案

1. **前端首屏瘦身（commit `301efde`）**：
   - 将 `app/web/public/art/` 全部 20 张重型 PNG/JPG 转为保留透明通道的 WebP：
     | 素材 | 优化前 | 优化后 |
     |---|---:|---:|
     | `bg-attic-day` | 2.48 MB | 243 KB |
     | `snake-*`（8 张） | 5.88 MB | 542 KB（54–86 KB/张） |
     | `public/art/` 总计 | 26.32 MB | 2.84 MB（-89.2%） |
   - 在 `app/web/index.html` 增加极轻纯 CSS 内联「洞屋加载中…」提示；
   - 将 `ShareCardExporter` 改为按需懒加载，首屏 JS 从 `521 KB` 降至 `469 KB`。
2. **DNS 避开拥堵网段**：
   - 未启用 Cloudflare，阿里云 NS 保持默认 `dns13.hichina.com` / `dns14.hichina.com`；
   - `@` 保持 `A -> 216.198.79.1`，`www` 保持 `CNAME -> cname.vercel-dns.com`（解析到 `76.76.21.x` / `66.33.60.x`），避开了 `216.198.79.x` 网段。
   - 验证：`https://www.snack-snake.cn/api/health` 返回 `HTTP 200`（`payMode: production`），大陆 5G 恢复可打开。

## 经验沉淀

- **先看浏览器加载态再查代码**：底色已出 + 进度条卡死 +「×」未变刷新按钮 = 传输层阻塞，优先查 DNS/IP 路由与大资源体积，不要盲目排查 React 渲染。
- **静态美术上线前必转 WebP**：移动端面向国内用户时，单张首屏背景图应控制在 `<= 250 KB`，避免 MB 级 PNG 直接进 `public/`。
- **免备案域名边界**：`cname.vercel-dns.com` 仍属海外 IP，若未来需要面向全国多运营商高可用，应使用免备案的中国香港轻量服务器 + Caddy 直连，或完成 ICP 备案后套国内 CDN。
