# SnackSnake · Pixel Arcade Lab

2026-12-18　｜　独立试玩版与洞屋机台　｜　设计取舍、操作说明和验收记录

[在本机试玩](http://127.0.0.1:5186/src/game/play.html) · [打开离线单文件](../../app/web/src/game/dist/SnackSnake.html) · [看 26 秒带音效的触控实录](../../assets/design/pixel-arcade/SnackSnake-touch.mp4) · [并排看三个方向的动态样片](../../assets/design/pixel-arcade/studies.mp4)

![果园标题、河谷船闸、夜航棋盘，均为 390 × 844 浏览器截图](../../assets/design/pixel-arcade/preview.png)

## 先玩这三局

1. **01 苹果初熟**　让小蛇自己吃到第一颗，观察下一颗在上方还是下方。吃完第二颗，试着决定要不要多绕几步去拿星果。
2. **03 回声隧道**　从起点向右走四格，向上转。蛇会从右下的洞口出来，保持向上，正好遇上第一颗果实。下一次经过这里时留心尾巴。
3. **06 三级船闸**　先向右两格，再向上四格，吃到第一颗就转右。沿着这一行连吃两颗，看前方的门依次打开。试试在第三颗之前折返去追星果，下半场的走法就会改变。

12 关从一开始都能选。只想安静游一会儿，点[经典无尽](../../assets/design/pixel-arcade/final/classic.png)，没有关内障碍、步数上限或下一关。边界可选穿墙或实墙。两个模式分别记最高分。

### 手指、按键与得分

- 在棋盘上朝想走的方向短滑，手指不离屏可以划出 L 形。左手十字键也能按住滑过中心转弯，右手 A 或中心键暂停、继续、进下一关或重试。B 在首页打开选关，局中打开设置，在面板中返回。按键下方的字会随状态变化。
- 电脑用方向键或 WASD。Esc 可暂停、继续或返回。回车和空格确认当前操作，焦点在按钮上时按该按钮的原生行为执行。切去后台、打开设置都会暂停。修改后回到暂停页，主动继续。
- 普通果加 10 分、长一格、计入目标。星果加 25 分、长一格，**不计入过关果数，也不开门**。第 2 颗普通果后有机会出现星果，目标至少 5 颗时第 4 颗后再有一次机会。无尽每 3 颗触发一次。已有星果或没有合适位置时不会叠加生成。星果最多停留 16 步，过关就离场。
- 进洞保持方向，入口和出口都要避开身体。第一座花门吃一颗就开，后面的数字代表累计普通果数。门打开后会一直开到本关结束。重试仅清空这关的得分，保留前面各关成绩。

## 旧版试玩与改动

先从洞屋进入原机台，再用手机尺寸的 Chromium 操作旧版。下图左为旧版第 1 关，右为新版第 6 关，用于比较画面和按键布局。两张均为实际运行画面。

![同一手机视口的新旧机台对照](../../assets/design/pixel-arcade/comparison.png)

| 观察项 | 原机台 | 这次的处理 |
| --- | --- | --- |
| 屏幕 | 390 × 844 下棋盘宽 300 px。375 × 667 的菜单边框压过上下文字。蛇身快速转向时读起来像几块分开的方块 | 同一大视口下棋盘约 317 px。主菜单单独一屏，分数、果数、余步分栏。头、转角、身、尾按邻接方向绘制 |
| 输入 | 旧滑动阈值 24 px，实测 20 px 的竖滑漏掉一次转弯。独立小按键约 48 × 40 px | 阈值随棋盘宽度取 10–14 px，过滤近对角线。支持按下即转、跨键拖动、两个方向排队及反向拦截。右上角可看排队中的箭头 |
| 出生 | 实墙直行安全格数依次为 13、13、13、13、13、13、13、3、9、0、0、0。第 11 关头压在障碍上。第 10–12 关在 2× 下约 112、105、98 ms 就会撞上第一格 | 12 关都可直走至少 12 格，首步上下都安全。开场留 650 ms 看图，主动转向可提前出发。重开和换关同样留时间 |
| 果实 | 第 12 关有 6 格被封死，两种边界均无法进入，零起点坐标为 x 9–11、y 12–13 | 每个开门阶段都测地形连通和死路。普通果优先从设计区域内可达的位置选，星果另查 4–10 步的路径和退路。密集蛇身仍可能由玩家自己围死 |
| 节奏 | 同样 30 秒的首关，0.75× 理论上约能走 64 步，2× 约 171 步 | 改为每关固定步数，慢速玩家拥有相同的路线选择。1× 从 252 ms/格每关减 7 ms 到 175 ms/格。另有 0.75×、1.5×、2×，最快间隔 95 ms |
| 失败 | 失败后从头来，难以练习指定路线 | 显示撞墙、撞边、自咬或步尽的原因。可一键重试本关、直接换关或回首页。过关显示步数和星果数，鼓励试另一条路 |

更多原图可对照 [旧首页](../../assets/design/pixel-arcade/before-menu.png)、[旧小屏](../../assets/design/pixel-arcade/before-small.png)、[旧滑动](../../assets/design/pixel-arcade/before-swipe.png)、[新小屏](../../assets/design/pixel-arcade/checks/home-375.png)、[横屏选关](../../assets/design/pixel-arcade/checks/levels-568.png)、[新版暂停](../../assets/design/pixel-arcade/final/pause.png) 与 [局中设置](../../assets/design/pixel-arcade/final/options.png)。

## 像素方向

先在 390 × 844 下制作三套动画样片。样片用于对比美术，采用预设动作。上面的触控实录来自最终游戏。下表的偏好和默认选择是本轮设计判断，尚未做玩家偏好调查。

| 方向 | 画面与运动 | 取舍 |
| --- | --- | --- |
| [绿屏静帧](../../assets/design/pixel-arcade/study-lcd.png) · [动态](../../assets/design/pixel-arcade/study-lcd.mp4) | 深绿剪影、浅绿山脊。把背景压到少数明度，让眼睛、尾尖和转角支撑辨认 | 保留为专注模式。色彩线索少，普通果和星果必须靠外形区分。[正式棋盘](../../assets/design/pixel-arcade/final/skin-2.png) |
| [果园静帧](../../assets/design/pixel-arcade/study-mint.png) · [动态](../../assets/design/pixel-arcade/study-mint.mp4) | 杏色机壳，薄荷小蛇、红苹果和围巾。树冠、风车、帆船与远山交代旅程 | 设为新玩家默认。果、蛇、地形能用不同色块快速识别，关卡从暖黄转河谷浅青再到山岩灰紫。[正式棋盘](../../assets/design/pixel-arcade/final/skin-0.png) |
| [夜航静帧](../../assets/design/pixel-arcade/study-night.png) · [动态](../../assets/design/pixel-arcade/study-night.mp4) | 深靛棋盘、金色蛇、月亮与灯塔。让少量高明度像素跟着运动物体走 | 金星和蛇身过近，定稿用白边粉心星果。适合喜欢暗背景的玩家。[正式标题](../../assets/design/pixel-arcade/final/title-1.png) · [正式棋盘](../../assets/design/pixel-arcade/final/skin-1.png) |

保留[旧纸](../../assets/design/pixel-arcade/final/skin-3.png)和[蜕皮](../../assets/design/pixel-arcade/final/skin-4.png)，尊重已有主题偏好。街机标题、蛇和道具均为本模块绘制的原创像素图形，未替换主产品角色。

每格 16 × 16 像素，棋盘 16 × 16 格。标题画面给大眼睛、脸颊、围巾、舌尖和苹果留空间，局中把动作收敛为朝向、进食、增长和碰撞。前景轮廓用深色连接，树叶、水纹和积雪只落在障碍上，远景单独占上方 32 像素。蛇过边界和隧道时按可见段连接，避免横穿整个棋盘的假身体。

### 研究与工具

实际读过 [nb3-pixel-scene-craft 的 SKILL.md](https://github.com/cayden970207/nb3-pixel-scene-craft/blob/main/SKILL.md)。V6.2 的主要对象是从 640 × 360 小景起步的 2:1 等距场景。这里采用先在小尺寸验证、用一像素结构边区分层次、让地面保持安静和逐处检查接缝的做法。正交棋盘需要在运行时接合四个方向的身体和门，等距场景生成及放大重绘流程收益很小。[Derek Yu 的像素画教程](https://www.derekyu.com/makegames/pixelart.html)也有助于检查剪影、轮廓与颜色取舍。

比较了 [Aseprite 的逐帧动画](https://aseprite.org/docs/animation/)和[精灵表导出](https://aseprite.org/docs/sprite-sheet/)，以及支持洋葱皮、色板和瓦片的 [Pixelorama](https://pixelorama.org/)。后续若要交给画师逐帧调表情，可用前者管理动作，或用后者做开源编辑。本轮直接用 Canvas、像素遮罩和邻接规则，能把转角、穿墙和姿态组合交给自动测试。未安装新工具，未调用额外收费 API。

## 从四张试验地图到十二关

像素、关卡和操作先分别试做，工程接入后由独立评审检查学习顺序、操作和失败成本。前四关的浏览器试跑使用键盘输入和可控时钟，各取一颗星果，共 250 分。下列步数来自这次原型试跑，正式版随机落果时会变化。

| 原型 | 试跑 | 评审后采取的改动 |
| --- | --- | --- |
| [苹果初熟](../../assets/design/pixel-arcade/pilot-01.png) | 25 步 | 首果放在直线上，让注意力留给第二颗和首次转弯 |
| [双拱花园](../../assets/design/pixel-arcade/pilot-02.png) | 37 步 | 中央有短路，边缘也通，允许新手多绕一圈 |
| [回声隧道](../../assets/design/pixel-arcade/pilot-03.png) | 49 步 | 把第一颗放到[出口前方](../../assets/design/pixel-arcade/pilot-03-exit.png)，使穿洞的方向规则立即可见 |
| [花开小径](../../assets/design/pixel-arcade/pilot-04-open.png) | 31 步 | 首果曾在相邻两列间浮动，按预期线试跑会错过。固定在第一个入口正下方。此关承担教学，后面才组合多级闸门 |

[Playdate 对 Snak 创作者的访谈](https://podcast.play.date/episodes/s01e18/transcript/)展示了单一新动作如何改变蛇的走位。这里把变化放到地图上，让玩家只需转向。参考 [Celeste 的输入宽容设计](https://www.mattmakesgames.com/articles/celeste_and_forgiveness/index.html)，直行即将碰撞且没有排队输入时，给一次最长 82 ms、最多 0.6 个移动间隔的补转机会。它不抵消碰撞，也不增加步数。渲染卡顿时每帧最多推进一格，避免恢复时连走几步。关于失败成本，[Edmund McMillen 的访谈](https://www.gamedeveloper.com/game-platforms/-i-super-meat-boy-i-s-mcmillen-explains-why-so-hard-)支持缩短重试等待的方向。这里保留短碰撞反馈，随后 A 键直接重来。

### 关卡路线表

[选关图](../../assets/design/pixel-arcade/final/levels.png)按果园、河谷、山麓分为三排。每个缩略图由实际墙体、闸门和洞口生成。表中“实跑”是正式版使用固定随机输入、主动追星的一次浏览器全程通关记录，便于和关卡余量比较。

| 关卡 | 普通果 | 可走步数 | 实跑 | 核心选择 |
| --- | ---: | ---: | ---: | --- |
| 01 苹果初熟 | 3 | 66 | 23 | 绕路追第一颗星，还是直接结束 |
| 02 双拱花园 | 4 | 86 | 45 | 走拱门中缝，或从外围穿墙 |
| 03 回声隧道 | 4 | 86 | 45 | 预判出洞方向，借斜对角缩短距离 |
| 04 花开小径 | 4 | 84 | 41 | 吃果直穿刚开的门，练习穿越两片花篱 |
| 05 曲水浅滩 | 5 | 100 | 54 | 看清两岸错开的缺口，提前换到对侧 |
| [06 三级船闸](../../assets/design/pixel-arcade/final/lock-closed.png) | 5 | 76 | 39 | 连吃三颗打开下游。追星会打断最短路线 |
| 07 洄游湾 | 5 | 92 | 57 | 从两边反复借道，减少折返。试跑发现追星有死路后缩短了堤岸 |
| 08 峡谷回环 | 6 | 90 | 48 | 北门先开，第三颗才开南门。中间可用隧道换岸 |
| 09 松针坡 | 6 | 84 | 53 | 连续绕柱时，给变长的尾巴留出口 |
| 10 叠岩栈道 | 7 | 118 | 73 | 按顺序走山腹捷径，或从外圈绕回上一层 |
| 11 雪线隧道 | 7 | 110 | 70 | 横穿山脊前看出口和自己尾巴的位置 |
| [12 山顶果宴](../../assets/design/pixel-arcade/final/summit.png) | 8 | 112 | 70 | 组合三级门和对角洞口。两颗星都拿到时，结束时蛇长 13 格 |

本轮保留 12 关。第 3、6 关最值得单独复玩，前者能练出可预判的跨地图转弯，后者有连续开门的节奏，也有为了星果打断这条路线的理由。第 10 关在实墙模式下追满星果是较难的组合，部分模拟路线只剩两步。这里对趣味和难度的判断仍需要玩家试玩验证。

## 验收记录

| 检查 | 已观察结果 | 范围 |
| --- | --- | --- |
| TypeScript 与生产构建 | 类型检查通过，Vite 完成 541 个模块的生产构建 | 使用内存构建，未覆盖主项目输出目录 |
| Web 自动测试 | 19 个文件、285 项全部通过。其中街机 6 个文件、163 项 | 引擎、输入、节奏、像素图形、合成和关卡 |
| 关卡路线 | 12 关 × 两种边界 × 两种策略 × 100 个种子，共 4,800 次均过关。追星组吃到 4,000 颗星果 | 独立寻路器逐步通过输入队列游玩，普通果优先和星果优先分别测试。结果只覆盖这些路线和种子 |
| 连续闯关 | [第 1 关结算](../../assets/design/pixel-arcade/clear-01.png)至[第 12 关完成](../../assets/design/pixel-arcade/complete.png)，64 颗普通果、20 颗星果，共 1,140 分 | Chromium 用按键、受控时钟及固定随机数 0.34 复现，未直接设置分数或通关状态 |
| [正常速度录屏](../../assets/design/pixel-arcade/SnackSnake-touch.mp4) | 约 25.6 秒，390 × 844、30 fps，包含游戏原声音效。首关滑动及十字键过关、进洞、碰撞、重试、暂停、开闸、换夜航与连续转向 | Chromium 触屏模拟，自动发送触控事件，实时运行、正常随机落果。白色触点是录制标记。[分镜](../../assets/design/pixel-arcade/contact.png) |
| 速度及暂停 | 末关同样从 112 步开始，四档速度运行约 1.5 秒后分别剩 108、107、104、103 步。星果剩 16 步时暂停换速、换肤，恢复移动一格后剩 15 步 | 暂停和改速不扣步，切出页面自动暂停 |
| 声音及振动 | 静音下无振荡器启动，开启时有 Web Audio 输出。模拟振动接口收到开启、进食和转向调用。禁用存储、音频和振动并打开减少动态效果后[仍可玩并得分](../../assets/design/pixel-arcade/small-reduced.png) | 音效默认开，振动默认关。设备没有对应接口时隐藏振动选项。未测实体手机的触感、扬声器和系统静音行为 |
| 适配 | 320 × 568、360 × 800、375 × 667、390 × 844、430 × 932、568 × 320、667 × 375、844 × 390、1280 × 800 | 首页和选关均无页面横纵溢出，12 关与返回键同时可见。短屏设置页可在屏内滚动，设置按钮高度至少 44 px |
| 洞屋与独立页 | 从[洞屋原入口](../../assets/design/pixel-arcade/final/in-room.png)启动、暂停、调速、重试、切无尽、退出重进。测试前后非街机本地存储相同。离线 HTML 在禁网时启动、选关、吃果，外部请求为零 | 隔离浏览器环境，宿主接口和外部请求被拦截。未连接实际用户数据，未验证线上服务 |

### 交接与复现

- 代码只落在 [app/web/src/game](../../app/web/src/game/)。[引擎](../../app/web/src/game/engine.ts)处理移动、计分和果实，[关卡表](../../app/web/src/game/levels.ts)定义地图和落果区域，[输入](../../app/web/src/game/input.ts)与[运行控制](../../app/web/src/game/useArcade.ts)管理手势、暂停和节奏。[标题](../../app/web/src/game/title.ts)、[像素角色](../../app/web/src/game/sprites.ts)、[远景](../../app/web/src/game/scenery.ts)及[棋盘](../../app/web/src/game/board.ts)分层绘制。未改共享入口、全局样式、主世界、呼吸模块、正式角色或共享需求与状态文档。保留工作区已有改动，包括 palettes.ts 原有的果实配色。
- 沿用 NokiaSnakeCabinet、activeMoltPalette、moodWeights 和 onExit。独立页不传退出回调，蜕皮用固定样例 calm_dew，不读日记。洞屋版只在蜕皮主题使用宿主提供的权重。对局结果不写回主世界，不影响用户记录及其访问、删除或导出。
- 本地写入只涉及 snake6230- 前缀的 best、endless-best、speed、boundary、theme、sound、haptic。兼容读取旧的 molt-palette。存储被禁用仍可玩，离线文件与网站的最高分不保证互通。
- **留给统一集成**　App.tsx 与 WorldStage.tsx 的外层无障碍名称仍称 Nokia 6230，可统一成 SnackSnake。当前宿主未传全局静音，街机有独立开关。建议下次统一静音优先级，并评估将静态导入改为首次打开时加载。未在本轮修改这些共享文件。
- **尚待验证**　实体 iPhone 和 Android 的单手拇指覆盖、系统手势、振动和声画延迟，以及新玩家能否自行读懂隧道和追星代价。自动寻路与触屏模拟不能测出真人通关率、复玩意愿或长期吸引力。
- 截图、样片和录屏位于 [assets/design/pixel-arcade](../../assets/design/pixel-arcade/)。素材目录和离线构建目录受仓库忽略规则影响，当前交付保存在本地。未提交 Git，未部署。

从项目根目录运行下列命令可重建离线文件、检查类型、运行全套测试和扩展路线检查。构建脚本使用项目已安装的 esbuild。

```sh
node app/web/src/game/build-local.mjs
npm --prefix app/web run typecheck
npm --prefix app/web run test
ARCADE_ROUTE_AUDIT=1 npm --prefix app/web run test -- src/game/levels.test.ts
```

需要重新启动本地开发服务时运行下列命令，再访问本文开头的本机试玩链接。离线文件可直接在浏览器中打开。

```sh
npm --prefix app/web run dev -- --host 127.0.0.1 --port 5186 --strictPort
```
