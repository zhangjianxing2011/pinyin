# 字记开发指南

[返回项目首页](../README.md) · [词库来源与许可](../public/lexicon/NOTICE.txt) · [第三方组件](../public/notices/THIRD_PARTY.txt)

适用于 Android 13 或更高版本的手机和平板。标准版包名 app.ziji.literacy，独立版包名 app.ziji.literacy.parallel。支持离线查 1 至 20 个汉字、逐字注音和读音选择、四线三格与田字格笔顺、单笔回看、错字集连续播放以及上次学习进度。

## 工程环境

- 本次使用 Windows、Node.js 22.20、npm 10、JDK 21、Android SDK 36、Android Gradle Plugin 8.13.2 与 Gradle 8.13。
- 配置 JAVA_HOME、ANDROID_HOME 和平台工具。建议放在简短的本地路径下，避免 Windows 路径过长。初次获取依赖需要联网。安装包运行无需网络。
- 在项目根目录（含 `package.json`）执行以下命令。使用 `npm ci` 还原锁定版本，避免无意改变笔画数据或授权。

~~~powershell
npm ci
npm test
node tools/check-practice.mjs
npm run android
npx playwright install chromium
npm run e2e
node tests/e2e/reference.mjs
node tests/e2e/print.mjs
node tests/e2e/writing.mjs
node tests/e2e/tablet.mjs
node tests/e2e/playback.mjs
node tests/e2e/backup.mjs
node tests/e2e/textbooks.mjs
node tests/e2e/workers.mjs
Set-Location android
.\gradlew.bat :app:assembleDebug :app:assembleRelease
~~~

npm run android 依次检查 9,574 个单字文件、分组复制离线字形、生成索引和许可、执行 TypeScript 检查及 Vite 构建，再同步到 Android。如果已经用 `SHELL_EXE` 指定本地 Chromium 可执行文件，可以跳过安装浏览器的步骤。npm run dev 启动网页预览，网页预览的本地存储与 Android 原生数据库分离。

## 安装与签名

- 从 0.5.4（版本号 13）起，GitHub 标签只构建和发布标准版，签名脚本默认只处理 release。若本地需要兼容旧独立版，可另行构建 `:app:assembleParallel`，并在下方签名命令末尾追加 `--include-parallel`。

- 从 0.5.2（版本号 11）起，release 和 parallel 构建均输出未签名 APK。发布流程使用专用证书签名。GitHub Actions 在单独的签名任务中读取仓库 Secrets `ZIJI_KEYSTORE_BASE64`（PKCS12 文件的单行 Base64）与 `ZIJI_STORE_PASSWORD`。缺失或证书不匹配时停止发布。密钥别名为 `ziji`，签名指纹固定在 `tools/sign-apk.py`。
- 本机执行上述构建后，回到项目根目录，设置环境变量 `ZIJI_STORE_FILE` 指向仓库外的密钥文件，并通过安全存储提供 `ZIJI_STORE_PASSWORD`。使用 Python 3.10 或以上执行 `python tools/sign-apk.py "$env:ANDROID_HOME\build-tools\36.0.0" android/app/build/outputs/apk dist-signed`。构建工具路径按本机实际版本调整。保留密钥和密码的独立安全备份，GitHub Secrets 无法读回。
- `android/app/ziji.lineage` 只含公开证书和签名轮换证明。Android 13 及以上通过 APK 签名方案 v3 识别旧本地证书，允许保留安装数据和应用自定义权限，不允许旧密钥回滚。旧 GitHub 临时签名不在这条证书链上，发生冲突时使用独立版共存。以后需要持续保留这份轮换证明，避免还在旧版的用户失去升级路径。
- app/build/outputs/apk/debug/app-debug.apk 为开发调试包。自动化测试通过调试包的 WebView 进行。
- app/build/outputs/bundle/release/app-release.aab 为未签名的上架候选包，不能直接安装。上线前需确定应用名称和最终包名，使用自己的长期密钥签名，增加版本号，并复核隐私、外部授权和目标渠道要求。源码不含任何私钥或签名口令。
- 备份为 UTF-8 JSON，格式标识为 `ziji.mistakes`，版本为 1，文件上限为 8 MiB。通过 Android 系统选择器读写，不申请额外存储权限。导入前校验全部条目，按字词去重，以一个事务合并到 SQLite。只导入错字集，不涉及进度与设置。恢复前保留原应用和原备份。

## 结构与维护

- `src/content/textbooks.json` 按册保存，每行依次为同一课或语文园地的识字表、写字表和两表拼接后的逐字拼音。拼音按空格分隔，保留重复字对应的音节。更新时按书中课次核对双栏排版和跨页续行。教材标注的识字总数不含蓝色多音字，界面合并两表后按册去重。
- src/application/study.ts 管理查询编号、字位版本、播放互斥、旧响应丢弃和快照，src/workers 内的两个独立 Worker 分别解析读音和字形。动画在界面线程执行。
- src/domain/reading.ts 使用整词注音，src/content/readings.json 是经过确认的整词纠音表。调整读音后补测试并更新数据版本。拼音路径表位于 src/content/pinyinPaths.json。
- src/components/PinyinPlayer.vue、HanziPlayer.vue 分别定义两种笔顺组件。汉字使用 Hanzi Writer 坐标变换和字形轮廓，按中线裁剪逐笔绘制。重新进入时按最后已完成笔序恢复。轨迹变更时同时修改 study.ts 中 VERSION 的对应部分。
- src/platform/db.ts 管理原生单例与串行队列，sqlite.ts 定义参数化操作，migrations.ts 负责结构升级。当前 schemaVersion 为 3。新版本应追加迁移步骤，保留已有读音、来源、插入时间和唯一键。
- tools/prepare-content.mjs 校验并打包字形原始 JSON，tools/notices.mjs 生成开源说明。更新依赖时同时维护校验值及声明。原始 ARPHICPL.TXT 连同资源一并发布，应用内“设置与关于”可查阅。数据文件中的分组仅用于存放原始字节。
- 若调整源码，先执行 npm run android 再打包。压缩包排除 node_modules、Gradle 缓存、已复制的资源、签名材料和临时构建目录。

## 设备回归

使用独立的 Android 模拟器，勿在含个人数据的设备上执行。测试会主动结束本应用进程、产生测试字词并修改本应用的最近学习记录。专用 AVD 命名为 Literacy 加 API 编号，如 Literacy35。先将其开启飞行模式并保持解锁，安装调试 APK。用 adb devices 查看专用模拟器的序列号。下例仅在序列号匹配时使用。

~~~powershell
adb -s emulator-5584 install -r android/app/build/outputs/apk/debug/app-debug.apk
node tests/native/emulator.mjs emulator-5584
~~~

该用例要求空错字集或仅有“银行”和“行”两条基准数据。它调用本机 adb 检查指定 AVD，在执行后保留基准数据用于覆盖安装。tests/native/measure.mjs 用于专用 Literacy36 的性能记录。浏览器测试与模拟器均不能替代真实手机、厂商输入法、无障碍和教学内容验收。

### Android 13 系统自带的 WebView 101

在专用的 Literacy33 模拟器中安装调试包并打开飞行模式后，可运行以下两条命令，序列号需对应这台测试模拟器。旧内核缺少新版 Playwright 可见性检测依赖的方法，第一项通过 DOM 事件驱动相同功能，画面和触摸另行检查。第二项通过原生插件在未提交的事务中写入“试验词条”，强制停止后复查回滚，再发起 20 次并发重试、核验完整性并清理测试词。运行前确认模拟器上无个人数据。

~~~powershell
node tests/native/webview101.mjs emulator-5578
node tests/native/interrupt-db.cjs emulator-5578
~~~

## 版本记录

### 0.2.0 查词与练习

- 版本号 2。沿用包名 app.ziji.literacy 和 SQLite v2。保留旧错字集、已选读音与最近学习位置，沿用原来的整笔顺序编号。体验版只适合测试。
- 修改首页练习请编辑 src/content/practice.ts。练习按四类组织。组次、词库及跨次启动行为见 0.4.0 说明。
- 在 src/content/lessons.json 和 extra.json 中维护精选词的拼音、释义。格式为词语对应一个二元数组，第一项是按字以空格分开的带调拼音，第二项是中文释义。释义中的局部语境纠音放在 glossReadings.json，仅应用于精选释义。组词优先级见 src/domain/reference.ts。
- 附带的 public/lexicon/ 目录是运行时离线数据，源码包含全部 128 个 JSON 分组。首字 Unicode 码点除以 128 的余数作为文件编号。examples 按单字及读音分组，条目为词语及按空格分隔的拼音。glosses 按整词匹配，条目为释义及原词头。释义文本由读音线程逐字注音。维基词典改编释义按 CC BY-SA 4.0 许可提供，保留来源及改动说明，具体见 public/lexicon/NOTICE.txt。另有 phrase-pinyin-data 及 jieba 的 MIT 许可。选词频率和自动标注无法替代人工教学审校。
- src/components/ReferencePanel.vue 与 AnnotatedText.vue 负责展示。设置中的 showPinyin 只控制四线三格和拼音播放卡片，保留选音、组词、释义及汉字笔顺。可使用 tests/e2e/reference.mjs 在构建完成后复测。

### 0.2.1 声调与播放

版本号 3，最低 Android 13。调整 y 的宽度及带调 i 的标记，使 yín 的调号、竖笔和四线格居中。字母笔数、动画编号与 SQLite 版本不变。拼音与汉字各保留一个播放按钮，能暂停、继续，播放结束后再次点击从首笔开始。单笔点选保留。

### 0.2.2 学习页布局

版本号 4，沿用同一包名、存储和进度格式。释义缩减上下留白，组词使用更小的汉字和拼音。词组学习页仅保留顶部整词收录。单独搜某个字可选择读音后收录。历史单字来源保留。词组中由选中态显示当前汉字，移除数字计数。首页继续学习保留实际字位、读音和笔数，隐藏第几个字的提示。

### 0.2.3 释义字号与标调

版本号 5。释义正文 16px、拼音 11px、标题 13px。分笔与数据库不变。

按[《汉语拼音方案》第四节](https://www.moe.gov.cn/ewebeditor/uploadfile/2015/03/02/20150302165814246.pdf#page=5)和 [GB/T 16159—2012](https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=5645BD8DB9D8D73053AD3A2397E15E74) 第 6.5.1 条，声调标在主要元音上。iu、ui 标后一个字母，i 标调去点，轻声不标。按该条例词统一“清楚”的读音为 qīng chu，保留单字“楚”的 chǔ。

四线格参照[人教版小学语文一年级上册](https://jc.pep.com.cn/)第 23 页的 ī、í、ǐ、ì。将 í、ì 的斜线收窄，让调号中点对齐竖笔，保留竖笔上方的空隙。具体宽度与对齐方式属于本应用的排版选择。

### 0.3.1 错字打印

版本号 7，Android 13 起可用，数据库和存档结构不变。进入错字集，按需搜索或筛选，点右上角的“打印”。默认包含当前结果的全部字词，包括列表尚未加载的记录。点“已选”可全选、全不选或逐条勾选。取消勾选只影响本次练习纸。

- 三种模式都印上方四线三格和下方田字格。只印汉字时上方留空供注音，只印拼音时下方留空供写字，拼音和汉字模式则上下逐字对齐。
- 每页 7 行，每行 9 格。相邻两行之间留约 7 毫米。所选字词按错字集顺序紧凑排列，行首从第一格开始。同一行的相邻字词之间空一格，行末放不下时整词移到下一行。只有超过 9 字的条目才分行，整条保留在同一页。拼音和汉字使用相同的格位和分页，余格与余行留空供临写。使用收录时保存的读音。缺少读音时保留对应的空位，并在预览中提示。学习页的拼音开关不影响打印。
- 点“打印或保存为 PDF”后由 Android 系统接管。可选择打印机、页码或另存为 PDF。实际纸张和边距以打印服务为准，默认 A4 纵向。打印机可能需要厂商提供的服务。应用不自动把文件交给外部打印机，也不请求存储或联网权限。
- src/domain/worksheet.ts 生成毫米坐标的页面，预览使用 SVG，Android 通过 WorksheetPrinter 将同一份绘制命令交给系统打印框架，后台生成矢量 PDF。浏览器预览使用浏览器的打印对话框。后续 iOS 端可复用页面排版及选择界面，仍需接入系统打印。
- 验证方式为 npm test、npm run build 和 node tests/e2e/print.mjs。最后一项用浏览器检查选中的字词、分页、三种模式以及提交的页面内容。Android 真机或模拟器还需检查系统打印预览及 PDF 输出。

### 0.4.0 扩展练习和成语词库

版本号 8。多音字 156 词、轻声与声调 156 词、常用单词 404 词、四字成语 44,583 条，共 45,299 个不重复的练习条目。每组 6 个，末组保留实际余数。首页默认打开多音字。切换分类会回到各自的组次，点击组号可直接跳转。组号单独保存在本机 localStorage 中，不含查询内容。关闭“记录上次学习位置”控制学习页的上次阅读位置和笔数。

- public/lexicon/*.json 中的 idioms 字段收录 49,350 条码谱词条，包含非四字条目，与本地精选条目有重叠。该数字与练习条数不可相加。根据首字码点加载相应分组，优先采用自编课程，再查成语和维基词典。含分句的成语支持在汉字之间输入中文或英文逗号，查询和收录时统一去掉逗号。输入示例为“不入虎穴，焉得虎子”。
- src/content/idiomIndex.json 只包含新增四字练习词的连续文本，每四个汉字为一个词。练习词需有整词解释、拼音和对应的笔顺资源。词库里部分罕用字没有笔顺，仍可通过搜索查释义。extendedPractice.json 增加三个非成语分类各 120 个词。已有常用双字词也加入练习。
- 码谱在原项目 README 中说明汇总数据采用 MIT 许可，同时提示部分上游来源无法确认。详细来源、版本及许可见 public/lexicon/NOTICE.txt，商用前需评估上游权利。筛选与多来源校音不能代替逐条人工审校。
- 安装依赖后执行 npm test 和 node tools/check-practice.mjs 可核验练习词的释义、拼音及对应关系。node tests/e2e/reference.mjs 检查换组、跳转、重启恢复和释义界面。常规构建直接使用已生成的离线数据，无需下载词源。
- 如需重新生成成语数据，在 npm test 生成字形索引后，运行 `node tools/import-idioms.mjs <码谱idiom.json> <phrase-pinyin-data的large_pinyin.txt> <jieba的dict.txt>`。源版本见 NOTICE.txt，导入程序检查码谱文件的 SHA-256 值。校订记录在 tools/idiom-fixes.json。重新导入会更新项目的词典分组和练习索引。

### 智能练字

从 0.5.0（版本号 9）起，学习页从当前汉字开始练，错字集按筛选结果逐词、逐字练习。没有字形时可跳过。

- `WritingBoard.vue` 使用 Pointer Events 收集手指或触控笔的轨迹，按田字格宽度归一到 1000 个单位。每笔最多保留 512 个点，触摸取消时丢弃未写完的笔。
- `src/domain/handwriting.ts` 按弧长采样，在格内比较起收笔和整体偏移，再比较方向、长度和形状。评分为通过笔画的平均分，每次重写错误笔画扣 3 分，累计最多扣 20 分。当前没有单独的偏旁比例或整字间架结构评分。
- 0.5.3（版本号 12）增加短笔倾角、钩的方向和幅度、局部偏差检查。每次抬笔还会比较当前笔与已写笔画的间距和相对方向，以字库中线间的实际距离为准。明显脱节、越界或过度挤压时停在当前笔。恢复进度时按同一规则逐笔重放，从首个未通过的笔画继续，不追加重试扣分。
- `npm run check:writing` 回放 9,574 个字的标准中线及固定随机种子产生的轻微缩放、平移、抖动版本。错误笔迹和自然手写的测试样例在 `tests/unit/writingShape.spec.ts`，其中「狗」按用户截图近似还原。模拟结果仅用于回归检查，不能代表真实用户的通过率。
- SQLite 第 3 版保留原有表，新增 `writing_resume` 存一条练字记录。每次抬笔后按顺序更新。只保存当前字的有效笔迹、所选读音、字位、模式、重试次数及错字集筛选条件。网页预览用独立的本地存储。
- 浏览器测试见 `tests/e2e/writing.mjs`。在专用 Android 模拟器上可断网练习「十」，先将横画写低，按提示重写。保存第一笔后强制结束应用，重启后点「继续练字」，确认能接着写竖、查看评分和完成练习。

### 0.5.1 拼音与声调

版本号 10。教学显示采用「答应 dā yìng」，保留「清楚 qīng chu」「妈妈 mā ma」等轻声。单字、整词和连续输入的语境可能不同。例如「穿着」单独查询可读 chuān zhuó，而「穿着衣服」里的「着」读轻声。

- `src/content/readings.json` 的 `phrases` 用于连续输入，容易跨词误匹配的读音只放在 `exact`。单查时的优先读音放在 `standalone`，生僻字补音放在 `characters`。课程和成语自带读音，改动时也要核对组词分组、释义和成语导入表。
- 运行 `npm run check:tones` 可离线检查 128 个分片、课程、拼音引擎的单字和词组、释义及四线三格。运行 `npm run check:tones -- report.tsv` 可导出无调音节和所在原文。发布工作流也执行检查。
- `tools/unmarked.txt` 记录当前词条及单字候选中的无调位置，例如 `ma 妈·妈`。新增或消失的无调位置会使检查失败。请结合词义核对后再更新，避免把单个漏标音节当作轻声。释义全文的无调位置在导出的表中另行核查。自动检查不能判断所有多音字的语义。部件「龶」缺少可靠的独立读音，允许留空。
- 对旧错字集、学习进度、练字记录，读取时按 `legacyReadings.json` 比对旧版自动读音，问号代表当时缺音。不同于旧默认值的手选读音予以保留。改音时仅重置相应字位的拼音笔数。新保存的记录使用读音版本 2。
