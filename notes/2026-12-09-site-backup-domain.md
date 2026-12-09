# snack-snake.site 备用域名接入

日期：2026-12-09。用户确认采用新域名作为 `.cn` 备案期间的过渡入口；本轮未暂停 `.cn` 解析，也未提交 ICP 审核。

## 已核实

- 在现有 Vercel `snack-snake` 项目绑定 `snack-snake.site` 和 `www.snack-snake.site`，根域名以 308 跳转至 `www`，后者连接 Production。
- 阿里云 DNS 新增启用：`@ A 216.198.79.1`；`www CNAME cname.vercel-dns.com`，TTL 均为 10 分钟。通用 CNAME 沿用已有大陆网络排查笔记的配置。
- 公网 HTTPS 检查：根域名返回 308，目标为 `https://www.snack-snake.site/`，目标返回 200；未回跳 `.cn`。
- Chrome 实际打开新域名，首次引导及室内外场景切换成功。未做大陆运营商真机验证。
- `/api/health` 返回 `{"ok":true,"aiMode":"fallback","payMode":"production"}`。这仅证明接口状态，不证明真实 AI 或付款交付成功。
- Vercel 已新增 Production 配置 `PUBLIC_BASE_URL=https://www.snack-snake.site`；成功提示要求重新部署。当前生产部署此前未显式配置 `PUBLIC_BASE_URL` 或 `ALIPAY_NOTIFY_URL`。

## 身份验证后的部署与复核

- 用户完成 Vercel 身份验证后，新生产部署 `FRaTif5CprvDTHs3eea2fb2piHZ3` 显示 Ready / Production / Current，仍使用既有源码 `301efde`，并非发布本地其他改动。
- 新域名 `/`、`/api/health`、`/payment/result` 均返回 HTTP 200。
- 生成未提交网关的验证订单表单，解析 form action 参数，确认 `return_url=https://www.snack-snake.site/payment/result`，网关为 `openapi.alipay.com`。未提交支付宝、未扣款，不能据此宣称付款或权益交付成功。
- `notify_url` 未配置，保持既有主动查单路径；本轮不新增异步通知配置。

## 尚未完成

后续核对补记：用户确认国内手机可打开 `.site`。代码中的分享卡默认使用当前 `window.location.origin + pathname`，App 未传入覆盖 URL，因此从 `.site` 新生成卡片按代码应指向 `.site`，尚未实测解码导出图片。Vercel 存在 `AI_API_KEY` Secret（Production and Preview），但健康接口仍为 fallback，不能仅据变量存在认定有效；Secret 旧值不可读取，本轮未修改。另有变量 `AI_BASE_UR`，与代码读取的 `AI_BASE_URL` 不一致；代码默认 SiliconFlow 地址，因此不能将该拼写问题单独认定为降级根因。现有 PAYATHON 附件下载未完成，内部网址/二维码未核实。

- 重新部署与回跳配置已完成，真实支付交付仍待验收。现有回调与 Serverless 订单持久化限制仍需单独核实。
- 未验证文字/语音 AI、游戏完整玩法、分享二维码覆盖或旧域名本地记录/权益迁移。浏览器本地数据按来源隔离，不能宣称新增域名自动继承旧记录。
- `.cn` ICP 草稿仍需符合条件的接入资源；真实收费及游戏内容的个人主体适用性未解决。备用域名不代替这些前置条件。

## ICP 申请续办（2026-12-09）

### 最新进展

- 用户已购买轻量服务器；可备案实例管理核实实例 `1c6cf8fe6ff74bdcb238bd3e6fffe1f8`，公网 `47.97.208.135`，有效期至2027-12-10，免费备案名额0/5。手机验证通过后，网站草稿页面已显示该实例被选中；点击完成填写后的最终保存结果尚未核验。
- 用户明确要求“直接暂停”后，已在阿里云将 `snack-snake.cn` 的 `@ A 216.198.79.1` 及 `www CNAME cname.vercel-dns.com` 批量暂停，页面核实两条均为“暂停”、开关0。记录值保留，TTL10分钟；未修改 `.site`。本段更新取代上文“尚未暂停”的历史状态。
- ICP申请尚未核实提交成功；勿将资源关联或DNS暂停表述为备案申请已完成。

- 用户要求继续推进至 `www.snack-snake.cn` 的ICP备案申请完成。实际备案域名为 `snack-snake.cn`，覆盖 www。
- 用户明确目前没有营业执照；用户转述的阿里云咨询答复不接受当前收费业务以个人主体备案，支持取得营业执照后按单位主体申请。个体工商户备案与 ICP 经营许可证是不同事项，不得把后者未经确认地作为前者的先决条件。
- 助手建议准备个体工商户主体；尚未获得具体登记资料或进行工商登记。经营场所、字号、经营范围及本人签署均未确定，不能冒充已有主体填写备案。
- 本次重新打开阿里云备案首页，但页面仅加载导航壳，未进入控制台，未核验草稿新状态，也未修改或提交表单。此前草稿号 `2037899867036`，以既有记录为准。
- 下一项确实缺少的资料是可用于个体户登记的经营场所及登记意愿；尚未购买接入资源、暂停 `.cn` 解析或提交备案。
