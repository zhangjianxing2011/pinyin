<p align="center">
  <img src="public/mark.png" width="88" alt="字记应用图标">
</p>

<h1 align="center">字记</h1>

<p align="center">
  离线查字词、学笔顺、练写汉字、打印练习纸。<br>
  <strong>Android 13 及以上</strong> · v0.5.5 · 无需注册
</p>

<p align="center">
  <a href="https://github.com/zhangjianxing2011/pinyin/releases/latest">下载 APK</a> ·
  <a href="https://github.com/zhangjianxing2011/pinyin/actions/workflows/android-apk.yml">查看构建</a>
</p>

从 v0.5.4 起，发布页只提供标准版 `pinying-v版本号.apk`。标准版沿用 v0.5.2 起的固定签名，可直接覆盖更新同签名的标准版。

已安装「字记（独立版）」的用户请先在「错字集 → 备份」中导出记录，再安装标准版并导入。两版可共存，练字进度不会随错字集迁移。

GitHub 早期版本使用临时签名，无法直接覆盖升级，也没有 JSON 导出功能。请保留原应用查看记录，或从原错字集打印 PDF 留存。卸载会清除原数据。

## 查字与练习

| 字词练习 | 多音字 | 成语释义 |
| :---: | :---: | :---: |
| [![首页展示四字成语第 3 组和学写永字的入口](docs/screenshots/practice.png)](docs/screenshots/practice.png) | [![选中行的 háng 读音，显示银行、行业、行列](docs/screenshots/readings.png)](docs/screenshots/readings.png) | [![纸上谈兵的逐字注音、释义和纸字笔顺](docs/screenshots/idiom.png)](docs/screenshots/idiom.png) |

- **查单字**　搜「行」，点 *xíng* 看「行走」，点 *háng* 看「银行」。组词跟着读音变化。
- **查词语**　一次可查 1 至 20 个汉字。搜「纸上谈兵」看带拼音的释义，点词中的任意字就能看它的写法。也可以输入「不入虎穴，焉得虎子」这样的分句成语。
- **换一组**　每组最多 6 个词。点「换一组」在当前分类里继续练，点组号可直接跳转。四个分类分别记住上次练到的组次。

| 练习分类 | 条目数 | 组数 |
| --- | ---: | ---: |
| 多音字 | 156 | 26 |
| 轻声与声调 | 156 | 26 |
| 常用单词 | 404 | 68 |
| 四字成语 | 44,583 | 7,431 |
| **合计** | **45,299** | **7,551** |

练习中的每个词都配有拼音和释义。离线搜索还可查询非四字成语等词条，部分生僻字暂无笔顺。

## 按教材练字

一年级上至三年级下六册默认隐藏。在「查字词 → 设置与关于 → 错字集显示的教材」中开启需要的册别，再到「错字集」选择教材，即可按课次查字、练字和打印。「播放本册」从第一个字开始播放整册。

每课先列识字表，再补写字表，语文园地按书中位置穿插。同册重复字保留第一次出现的位置和读音。点开字卡可加入个人错字集，也可以在「查字词」中收录含这个字的词组。「全部、单字、词组」和备份只包含个人收录，删除个人记录不会改动教材。

## 平板和错字播放

手机和平板共用同一安装包。平板竖屏会放大书写区域，错字集分两列显示。宽屏横放时，查字页可同时查看拼音和汉字笔顺，练字页左侧显示示范和提示，右侧保留大田字格。打印设置与 A4 预览也能并排查看。

在「错字集」点「播放全部」，按收录时间从新到旧播放整本错字集，包含未加载的记录，不受搜索和分类筛选影响。词组从左到右逐字演示，四线三格显示保存的读音，田字格按笔顺书写。没有笔顺数据时会短暂显示汉字再继续。播放全程离线，不含语音朗读。

教材和个人错字播放均可选择 0.75×、1×、1.25×、1.5× 四档速度，默认 1×。可以暂停、跳到上一字或下一字，也可以在播放列表中选词。切到后台会暂停，回来点「继续」即可。退出播放页再进入会从头开始。

[![平板横屏播放错字集，左侧为播放列表，右侧为「答」的拼音和第四笔演示](docs/screenshots/playback-tablet.png)](docs/screenshots/playback-tablet.png)

## 智能练字

在「汉字笔顺」旁点「练一练」，或在错字集筛选字词后点「练字」。手指和触控笔都可以写。描红模式会标出起笔点，也可以切到「自主书写」隐藏轮廓。

[![把横写低时的红色提示、保留橙色笔迹和写完后的评分](docs/screenshots/writing.png)](docs/screenshots/writing.png)

- 抬笔后检查笔顺、方向、位置、长度、笔形，以及和前面笔画的衔接。比如写「狗」时，左边的钩没钩出、右边的撇偏得太高，或把「口」的底横写成陡斜线，都会提示重写当前笔。
- 轻微偏差用橙色提示，可以继续。红色提示需要重写，连续出错会出现轮廓和动画示范。升级后继续练字时会重新检查旧笔迹，保留开头连续写对的部分。
- 写完后自动评分，点「叠加范字」可以对照原笔迹。分数根据每笔与字库轨迹的接近程度和重试次数计算，仅供练习参考。
- 默认在本机保存最近一次练习的字位和笔迹，可从首页继续。关闭「记录上次学习位置」或清除最近学习记录会同时清除练字进度。

## 从笔顺到练习纸

| 分笔学写 | 错字集 | 打印预览 |
| :---: | :---: | :---: |
| [![永字的四线三格拼音和暂停在第三笔的田字格演示](docs/screenshots/strokes.png)](docs/screenshots/strokes.png) | [![错字集按单字和词组筛选，保留收录时的读音](docs/screenshots/book.png)](docs/screenshots/book.png) | [![多组字词紧凑排列的拼音和汉字练习纸](docs/screenshots/print.png)](docs/screenshots/print.png) |

1. **看写法**　在四线三格里看拼音，在田字格里看汉字。可以暂停、继续，或点选某一笔反复看。只想练汉字时，在「设置与关于」关闭「显示拼音拼读与书写」，组词和释义仍保留注音。
2. **收错字**　点「加入错字集」或「收录整词」，保存字词和当前读音。相同字词只收录一次，之后可以更新读音。
3. **印练习纸**　在错字集筛选后点「打印」，再点「已选」勾选字词。选好版式后，交给 Android 系统打印或保存为 PDF。

三种版式都保留四线三格和田字格。每行 9 格，词间空 1 格。比如「还钱」「快乐」可以排在同一行，剩下的位置放不下「画龙点睛」，就把它整词移到下一行。

| 版式 | 四线三格 | 田字格 |
| --- | --- | --- |
| 只印汉字 | 留空，练注音 | 印汉字 |
| 只印拼音 | 印拼音 | 留空，看拼音写字 |
| 拼音和汉字 | 印拼音 | 印对应汉字 |

**备份与恢复**　在「错字集 → 备份」中选择「导出全部」，把 JSON 文件保存到可信位置。文件包含全部字词、读音、来源和收录时间，不受当前筛选影响。换手机后选择「导入备份」，核对条数再确认。重复字词保留本机读音。文件未加密，最大 8 MiB，不含学习进度、设置或练字笔迹。练习纸 PDF 无法导入。

## 本地运行

应用使用 Vue 3、TypeScript 和 Capacitor 8。两个 Web Worker 分别处理拼音和字形，Android 端使用 SQLite 保存错字集。当前提供 Android 工程。

### 网页预览

在项目根目录使用 Node.js 22.20 和 npm 10 运行以下命令。首次安装依赖需要联网。

```sh
npm ci
npm run dev
```

打开终端显示的本地地址。网页预览与手机上的学习记录相互独立。

### 构建 Android 调试包

安装 JDK 21 和 Android SDK 36，设置 `JAVA_HOME` 和 `ANDROID_HOME`。在项目根目录完成 `npm ci` 后，用 PowerShell 执行以下命令。

```powershell
npm run android
Set-Location android
.\gradlew.bat :app:assembleDebug
```

调试包生成在 `android/app/build/outputs/apk/debug/app-debug.apk`。请在测试设备上使用，调试包不能覆盖已安装的正式签名版。

### 通过标签自动打包

推送版本标签后，[GitHub Actions](.github/workflows/android-apk.yml) 会核对版本、运行测试及全量注音检查、构建标准版，并在独立任务中签名及校验证书。成功后，[Releases](https://github.com/zhangjianxing2011/pinyin/releases) 会提供一个标准版 APK，SHA-256 校验值列在发布说明中。普通分支提交不会触发发布。

下一版发布前，同步更新 `package.json`、`package-lock.json` 和 `android/app/build.gradle` 中的版本号，递增 `versionCode`，再提交变更。以准备发布 0.5.2 版为例，执行以下命令。

```sh
git push origin main
git tag -a v0.5.2 -m "字记 0.5.2"
git push origin v0.5.2
```

[开发指南](docs/development.md) 收录了测试命令、模拟器验证、签名与打包、词库维护和版本记录。

## 数据来源与许可

- [教材字表](src/content/textbooks.json)按人民教育出版社统编《义务教育教科书·语文》（国家教材委员会 2024 年审核）一至三年级上下册整理。[六册电子教材目录及国家平台原页链接](https://github.com/NBrangerF/China-Textbook-New/tree/942fb77d90b5b5cff5f450f2b3a50eec3f16d072/小学/语文)。识字表含蓝色多音字，写字表未注音的字参考前册读音和本课语境补音。
- 拼音由 [pinyin-pro](https://github.com/zh-lx/pinyin-pro) 辅助标注。组词和释义来自项目自编内容、维基词典、码谱等来源。自动注音和释义尚未逐条人工审校。
- 汉字笔顺使用 [Hanzi Writer](https://github.com/chanind/hanzi-writer) 和 [Hanzi Writer Data](https://github.com/chanind/hanzi-writer-data)，字形数据遵循文鼎公众授权书（Arphic Public License）。
- 维基词典改编释义遵循 CC BY-SA 4.0。码谱汇总数据标注为 MIT，部分上游来源尚未确认，商用前请复核相关权利。

详见[词库来源与许可](public/lexicon/NOTICE.txt)和[第三方组件声明](public/notices/THIRD_PARTY.txt)。这些许可分别适用于对应的资源和组件，项目自身代码暂未声明开源许可。
