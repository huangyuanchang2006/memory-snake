# SnackSnake · Quiet Moments｜和小蛇一起，安静地待一会儿

2026-12-18　呼吸模块本地试用稿。主世界角色仍在探索。本文为独立评审和集成记录，不变更产品定稿或共享状态。

[打开本地画册](../../assets/design/Quiet-Moments/index.html)　·　[三个角落同步播放](../../assets/design/Quiet-Moments/final/comparison.mp4)　·　[自然呼吸完整录屏](../../assets/design/Quiet-Moments/final/practice.mp4)　·　[放松呼吸完整录屏](../../assets/design/Quiet-Moments/final/guided.mp4)

![炉边暖意、日光地毯、荷叶小舟。三个 390 × 844 浏览器视口原尺寸排列](../../assets/design/Quiet-Moments/final/comparison.png)

## 走进去

在[本机页面](http://127.0.0.1:5196/)点「呼吸」。首次进入可先点「先逛逛」。点 1、2、3 分钟便开始。入口的「自然呼吸 · 正念静坐」可以换成方盒或放松呼吸，右上角调节键可以换场景。左上角始终可以直接离开。

**用户明确要求**　短时安静陪伴、保留较长练习与两种节拍，允许暂停、静音、减少动态、随时退出和自愿记录。不决定主角，不改住宅和街机。

**本轮设计选择**　默认用日光地毯。它把初稿 02 的斜光、青灰织物和花被接到了近景。月夜是美术评审最愿意留下来的方案。像素稿的炉火和粗像素能让宠物轮廓在小屏上很快被看见。三种场景都能使用所有模式。场景与局部开关只保留到本次关闭，未增加个人偏好存储。

- 自然呼吸没有节拍。开场一句话约 5 秒后消失，剩余时间只在暂停时显示。「更多时长」保留 5 分钟。
- 方盒依次吸 4 秒、停 4 秒、呼 4 秒、停 4 秒。放松依次吸 4 秒、停 7 秒、呼 8 秒。线条舒展、保持、收回。数字只说明本阶段剩余秒数。小蛇保持自己的呼吸。
- 整分钟按完整轮次引导，余下时间自由呼吸。1、2、3 分钟方盒分别留 12、8、4 秒，放松分别留 3、6、9 秒。「按轮数练习」保留 3、4、6 轮。按「改为自然呼吸」立刻撤下节拍，结束时间不变。
- 点暂停、练习中开设置或切到后台会暂停，返回后手动继续。暂停时可重选或「到这里就好」。直接返回和自然结束都不写日记。记录只在点「记一颗青露果」时发生，按实际时长填写，提前结束不写成完成，也不替玩家描述心情。
- 通过现有回调在本机写入青露果，沿用已有日期、方式、时长、阶段归档、花园和蜕皮逻辑。保留纪念册中原始记录的查看、删除和 Markdown / JSON 导出权。清除浏览器数据可能丢失记录。呼吸模块不取麦克风、不调用云端识别或支付。没有医疗或疗效承诺。

## 三轮独立观察与修改

独立观察由三位 AI 评审完成，分别看图、看动作和看流程。以下为意见摘要与本轮处理。没有真人偏好、留存或实体手机结论。

| 轮次 | 看到的画面与意见 | 调整和复核证据 |
| --- | --- | --- |
| 01 美术 | [像素](../../assets/design/Quiet-Moments/r1/hearth-12000.png) · [午后](../../assets/design/Quiet-Moments/r1/afternoon-12000.png) · [月夜](../../assets/design/Quiet-Moments/r1/moon-12000.png)。入睡比正面注视更亲近，圆环加细尾让身体归属不清，阴影显得悬浮。 | 身体改成从头后向右折返的一条连续曲线。近侧托住下巴，向左收细。分开头下、腹下、尾根的接触阴影。[第二版午后](../../assets/design/Quiet-Moments/r2/afternoon-11000.png) · [月夜](../../assets/design/Quiet-Moments/r2/moon-11000.png) |
| 02 动画 | 三段 63 秒样片每 0.5 秒取样，眨眼原速率 24 帧、睡醒和尾动局部每秒 12 帧抽查。[像素眼睛](../../assets/design/Quiet-Moments/r2/motion-review-hearth-wake.jpg)切换突然，[姿势变化](../../assets/design/Quiet-Moments/r2/motion-review-pose-pngs.jpg)不明显，炉火像定格。 | 加半闭眼和炉膛内两处极小明暗变化。头部短暂抬起后向一侧靠下去，尾尖稍后跟随。侧靠时颈后直边在[首录局部](../../assets/design/Quiet-Moments/studies/neck-33.png)明显，已调整颈根位置，[复录同一秒](../../assets/design/Quiet-Moments/final/neck-33.png)能看到完整衔接。 |
| 03 体验 | [旧版](../../assets/design/Quiet-Moments/baseline/mindful.png) · [第三轮入口](../../assets/design/Quiet-Moments/r3/entry.png) · [引导中](../../assets/design/Quiet-Moments/r3/hold.png) · [提前结束](../../assets/design/Quiet-Moments/r3/early.png)。能直接选一分钟，暂停退出容易理解。两处倒计时让人紧张，初次记录的内容不明确。 | 自然模式只在开头短暂提示，暂停才显示总剩余时间。引导中只留阶段秒数，加随时自由呼吸的按钮。结尾明确内容和本机数据权利。[引导](../../assets/design/Quiet-Moments/final/hold.png) · [暂停](../../assets/design/Quiet-Moments/final/pause.png) · [提前结束](../../assets/design/Quiet-Moments/final/early.png) · [自愿保存](../../assets/design/Quiet-Moments/final/saved.png) |

**一分钟观察。** 首次实录过程中按时间顺序查看了连续一分钟里的手机画面，并用[全段逐秒图](../../assets/design/Quiet-Moments/r2/minute.jpg)和局部密集帧复查。开头的眨眼让视线有回应。约第 4 秒闭眼，15–20 秒尾尖抬起再短短动一下。第 26–29 秒换姿势，保持到第 42 秒左右，最后约 4.6 秒先抬头再睁眼。最长的安静段让人可以看向地毯和光斑。保留空档，不给花被、窗帘和水面加循环。这个主观判断来自按真实进度观察和抽帧，不能替代连续盯屏三分钟的真人反馈。

**有分歧的地方。** 第二轮提出月夜尾尖附近有直边。对照[叠加角色](../../assets/design/Quiet-Moments/studies/moon-overlay.png)和[空白荷叶](../../assets/design/Quiet-Moments/studies/moon-paper.png)，并每 250 毫秒检查 0–60 秒共 241 帧，画布四边的最大 alpha 为 0。复查未复现硬遮挡，保留原画叶脉。真机上还应留意录屏压缩与色阶。

## 样片与制作

[五个静态姿势并排看](../../assets/design/Quiet-Moments/final/poses.png)　·　[像素炉边](../../assets/design/Quiet-Moments/final/hearth.mp4)　·　[手绘午后](../../assets/design/Quiet-Moments/final/afternoon.mp4)　·　[纸雕月夜](../../assets/design/Quiet-Moments/final/moon.mp4)

- 参考了第一轮[世界观 02](../../assets/design/SnackSnake-R01/02-quilt.png)、B1 / B3，第二轮 Lab L2 休息图，第三轮当时可见的 P2 / P3。取柔软脸部、克制眼神、暖光与花被的关系。没有把这些原稿当作运行资源。
- A 用 152 × 292 逻辑像素网格逐笔绘制炉膛、书、杯子、地毯与小蛇。借鉴 [Pixel Scene Craft](https://github.com/cayden970207/nb3-pixel-scene-craft) 的小画幅试色、1 像素轮廓、固定落点和局部复核。没有引入其代码、素材和外部服务。
- B 和 C 的空场景由内置 imagegen 生成。原图保存在 [afternoon.png](../../assets/design/Quiet-Moments/studies/afternoon.png) 和 [moon.png](../../assets/design/Quiet-Moments/studies/moon.png)，从本轮生成结果直接编码为 [afternoon.webp](../../app/web/public/art/quiet/afternoon.webp) 和 [moon.webp](../../app/web/public/art/quiet/moon.webp)。没有调用外部付费 API。角色是单独绘制的动态 Canvas 路径，眼睑、脸、承重弯、背部和尾尖分别重绘，未缩放或扭曲整张插画。

<details><summary>内置 imagegen 最终提示词</summary>

**日光地毯**

Portrait 2:3 full-bleed picture-book painting. Come very close to the floor of a little wooden burrow on a sleepy afternoon. A diagonal patch of honey sunlight falls across the empty centre of a big, soft faded blue-green woven rug. A rumpled cream quilt with large persimmon flowers slips in from the lower right. A low bookshelf, the foot of a gauzy curtain, leaf shadows. Luminous watercolour, matte gouache, broken coloured-pencil edges, broad planes of warm umber shade. Leave the middle of the rug bare for a pet to be added later. No animals, lettering or borders.

**荷叶小舟**

A moonlit paper-cut theatre, portrait 2:3. One broad, empty pale jade lily pad lies flat at the very centre of a still midnight-blue pond, spanning two thirds of the picture. A small ivory crescent reflected in the water above, slender reeds at the edges, a single folded apricot waterlily beside the pad. Tangible layers of torn, dyed Japanese paper with fine fibres and real cast shadows. Dreamlike, spare, deep indigo. No animals or lettering.

</details>

## 验证与集成

- 录屏为本地 Chrome 390 × 844 CSS 像素，24 fps，静音 H.264。自然呼吸和放松呼吸从点选到显示记录选项的实际等待分别为 60.16 和 60.20 秒。含片头片尾的视频为 64.21 和 63.71 秒。未快进，两次均校验未主动记录时条目为空。画册中的 6 支视频在 Chrome 均可播放。
- 真实浏览器点击覆盖[320 × 568](../../assets/design/Quiet-Moments/final/entry-320.png)、[360 × 800](../../assets/design/Quiet-Moments/final/entry-360.png)、[390 × 844](../../assets/design/Quiet-Moments/final/entry-390.png)、[844 × 390](../../assets/design/Quiet-Moments/final/entry-844.png)入口的可见性、点击中心和横向溢出。验证 5 分钟、6 轮、自然切换、暂停冻结、续练、提前不存、直接退出、Esc、手动与系统减少动态、青露果双击防重。以独立组件夹具模拟[已解锁](../../assets/design/Quiet-Moments/final/rain.png)、[静默](../../assets/design/Quiet-Moments/final/silent.png)和失去权益，不动正式订单。测试对应用健康检查使用本地替身，未联调线上服务。
- 前端 19 个文件、285 项测试通过，其中计时和记录 34 项、姿态 4 项、已有雨声 4 项。类型检查和 Vite 构建通过，呼吸模块独立 JS 约 23.54 kB，gzip 10.81 kB。主包仍有超过 500 kB 的提示。只运行了前端验证。完整测试与样片工具在 [app/web/tests/breathwork](../../app/web/tests/breathwork)，Playwright 仅为本目录的开发依赖。
- 已有主界面继续提供名字、蜕皮色、静默状态、温室权益、保存与关闭回调。未改动共享入口、主角色、游戏、存储结构、PRD 或 STATUS。危机状态依旧由主页面优先处理，卸载时释放音频。后续若要替换主角，仅需复核四种配色、头部和尾尖的活动范围、地面接触线，再接入两种绘制器。偏好是否跨次保留、像素风是否长期开放，均待用户决定。
- 待验证项包括实体手机与 Safari 的安全区、雨声听感、低电量表现、长时间观看及玩家是否愿意再次打开。资料在本机，设计目录按仓库既有规则被 Git 忽略。本轮没有部署或提交。

### 本机复核

在项目根目录运行以下命令。浏览器测试使用已安装的 Chrome，录屏还需要 FFmpeg。下列手动复核命令不改动正式存档。

```sh
npm --prefix app/web run dev -- --host 127.0.0.1 --port 5196 --strictPort
```

另开终端即可复核。

```sh
npm --prefix app/web run test
npm --prefix app/web run build
node app/web/tests/breathwork/browser.mjs
node app/web/tests/breathwork/record.mjs assets/design/Quiet-Moments/recheck practice guided
```
