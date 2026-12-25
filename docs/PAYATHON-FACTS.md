# SnackSnake · PAYATHON 路演事实清单

2026-12-25 日本时间 · [本机固定演示版 81c5dbb](http://127.0.0.1:4318/) · [连续录屏](../assets/design/SnackSnake-Apple/final/demo/apple.mp4) · [画面对照](../assets/design/SnackSnake-Apple/index.html) · [正式站](https://www.snack-snake.site/)

**现场建议**　展示苹果树、鳞光与语音草稿时，用这台电脑的 4318 端口，首次演示用新的访客会话或独立浏览器配置。这个版本使用规则回应，未配置支付，演示停在试阅。3001 跟随工作区构建，4317 保留温室修复前的版本。三个端口的存档独立。二维码打开正式站，扫码前请先说明版本差异。

**一句话介绍**　今天说一句话，或安静地坐一会儿，屋顶的苹果就有机会成熟。只有亲手保存的日记，才会成为小蛇下一次蜕皮的记忆。

## A　线上已核实

12 月 25 日 11:46 JST，[健康接口](https://www.snack-snake.site/api/health) 连续两次返回 200，均为 `siliconflow / production / kv`。AI 模式与昨晚不同。[只读复核](../assets/design/SnackSnake-Apple/final/freeze-1225/health/evidence.json) 确认了配置，尚未验证模型实际回应、云端识别或真实交易。

11:47 JST，[线上首页主脚本](../assets/design/SnackSnake-Apple/final/freeze-1225/versions.jsonl) 为 `index-YStETAK6.js`，与本机旧版主脚本的 SHA-256 一致，仍使用「露叶」。[本机固定演示版](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/versions.jsonl)为 `index-0g1_s5as.js`，使用「鳞光」。截至此次检查，正式站尚未提供这份候选版。

## B　本地候选版已验证

12 月 25 日的固定版包含[温室角色修复](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/greenhouse/plum-390-preview.png)。雨夜温室可以免费预览，进入预览不代表已购买。上方录屏为 12 月 24 日的文字路径，未展示本次温室和语音改动。

| 现场可以展示 | 能从运行结果确认什么 |
| --- | --- |
| 给小蛇写一句话 | 可以跳过命名。小蛇倾听、点头，再显示短回应。可纠正四类情绪，或只要动作陪伴。高风险表达优先显示安全支持。 |
| 安静一会儿 | 方框呼吸、4-7-8、静坐或自由练习可暂停退出。有效练习结束可催熟一颗青苹果。选择离开不会新增日记，选择保存也只结算一次成长。 |
| 走进小院 | 新树有 5 颗熟果，每 2 小时自然成熟 1 颗，离线照算，最多 12 颗。记录可额外催熟同色苹果。满树仍可记录。轻点采摘，小蛇收下，每种苹果都换 1 枚鳞光，5 枚可换烤苹果片。 |
| 翻开纪念册 | 每 5 条有效记录形成一个蜕皮阶段，尾尖和街机配色留下这一阶段的颜色。可以查看和删除原文，免费导出 JSON、Markdown 和去隐私分享卡。自然生长和采摘不改写日记。 |

**AI 与语音的边界**　录屏使用文字输入与规则回应。[13 组模拟语音](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/voice/voice-results.json) 覆盖实时预览、暂停改字、续说、取消、迟到回调和确认发送。浏览器提供中间结果时才能实时显示，云端录音按段在暂停后转写。[Chrome 拒绝麦克风权限后](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/denied.json)，可以保留原稿、改用文字。真机识别效果待测。

**支付宝与交付**　¥9.90 购买指定阶段的两版画卷 PNG（去隐私分享版、含文字私藏版）及三张明信片 PNG。雨夜温室另售 ¥9.90，一次买断。鳞光不能充值，月卡仅收集意向。[模拟查单](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/payment/payment-results.json) 覆盖未确认、缺失阶段和写入失败恢复。刷新后仅对应阶段解锁，[实际下载清单](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/delivery/delivery-results.json) 共 8 份，含免费 3 份和精装 5 份。测试未发生资金往来。

**展示导出物**　两轮下载的 [12 张 PNG](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/qr.tsv) 均离线解出 `https://www.snack-snake.site/`，覆盖两款分享卡画框、两版画卷和三种明信片。建议展示[默认分享卡](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/delivery/snacksnake-stage1-share-card.png)，其页脚比[雨夜画框](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/rain/snacksnake-stage1-share-card.png)更清楚。对外展示只用合成内容。分享版仍可能包含蛇名、日期和情绪分布，私藏版含日记文字。

## C　仅为样片

《桥边听你说》的连续爬行和转头属于动作实验。候选版采用手绘关键姿态。两套住宅和皮肤可通过预览参数比较。

## D　尚未提供或验证

未启用自动续费，未实现长期记忆 AI。真人首次完成时间、回访意愿和付费意愿仍待实测，[浏览器自动化计时](../assets/design/SnackSnake-Apple/final/freeze-1225/new-81c5dbb/journey/journey.json) 不能代表真实用户表现。

## 录屏顺序与最后核验

用独立空白浏览器和示例文字，跳过命名 → 写一句 → 看回应和第六颗苹果 → 摘五颗换零食 → 练习并自选保存 → 再写三条 → 蜕皮 → 纪念册 → 精装试阅。上方约 64 秒的录屏止于试阅。另有七天合成体验，与个人存档隔离，禁止购买，退出或刷新即丢弃体验更改。

发布由项目方决定。正式站已报告 SiliconFlow 配置，若要展示实际模型能力，需用非隐私短句核对单次回应的 `mode`，另测真机麦克风及云端转写。真实支付片段需项目方在正式站亲自付款，核对回跳、查单、刷新后权益和 PNG 下载，遮盖订单信息与个人文字。
