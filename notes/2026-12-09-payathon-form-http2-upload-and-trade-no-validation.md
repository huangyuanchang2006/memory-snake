---
title: PAYATHON 2026 提交页并发上传断连与支付宝交易号校验踩坑
date: 2026-12-09
type: troubleshooting-note
project: SnackSnake (Memory Snake)
tags:
  - payathon
  - alipay
  - http2
  - form-submission
status: partially-resolved
---

# PAYATHON 2026 提交页并发上传断连与支付宝交易号校验踩坑

## 坑 1：提交时并发文件上传触发 `ERR_HTTP2_PROTOCOL_ERROR`

### 现象
在 `https://aipay.alipay.com/community/events/payathon-2026/me/works/new` 填完表单并点击「提交作品」后，页面报错「网络连接中断，结果尚未确认，请重新查询参赛状态」。

### 根因
该提交页不会在选文件时立即上传，而是在点击「提交作品」时并发发送 5 个 `POST https://aipayapi.alipay.com/.../files/upload.json` 请求。原附件（图标 860 KB + 3 张 PNG 共 1.3 MB + 含未压缩 PNG 的 zip 1.3 MB，合计 ~2.8 MB）中较小文件返回 `200`，较大文件在当前网络链路下触发 `net::ERR_HTTP2_PROTOCOL_ERROR` / `net::ERR_FAILED`。

### 解决
将全部 5 个附件压缩为轻量 JPG 与轻量 zip（合计 ~400 KB，降幅 ~86%）：
- 图标 `00-app-icon.jpg`（512×512）：`36 KB`
- 3 张截图 `01/02/03-*.jpg`：`52–67 KB`/张
- 评委指南 `SnackSnake-reviewer-guide.zip`（Markdown + 3 张轻量 JPG）：`176 KB`

重传后 5 个 `files/upload.json` 请求全部返回 `200 OK`，顺利进入 `works/submit.json`。

---

## 坑 2：后端拦截交易号校验

### 现象
`POST .../works/submit.json` 返回 `HTTP 200`，但业务校验拒绝：`请提供支付成功且未退款、未关闭的支付宝交易号`。

### 根因
提交页要求的是**收款方支付宝「我的-账单」里的 28 位支付宝订单号**（非商家订单号 `outTradeNo`），且必须同时满足：
1. 真实支付成功；
2. 未退款、未关闭；
3. 与所填「收款方支付宝登录账号」一致。

## 经验沉淀

- **先查作品列表再重试提交**：提交接口报网络中断时，先开新标签检查 `me/works` 列表计数，确认未入库再重试，避免重复建单（该赛道提交后不可更改）。
- **附件提前压到百 KB 级**：向国内活动网关并发上传多图/zip 时，将图片压为 `quality=84` 的 JPG 可显著规避 HTTP/2 断连。
- **测试单不要全额退款后再当凭证**：准备一笔专门用于赛事核验、保持「交易成功且未退款」状态的真实订单，并提前核对 28 位订单号与收款方登录账号。
