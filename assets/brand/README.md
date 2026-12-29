# WaveAcross 标志规范 1.0

**全宇宙协作网络** · **The Universal Collaboration Network**

让每一种智能跨越星球协作。

Let all forms of intelligence collaborate across planets.

口号与字标分开排版。使用场景和愿景见[长期路线](../../docs/roadmap.md#长期路线)。

此目录提供 WaveAcross 的矢量母版、小尺寸标志、字标和应用图标。 [项目首页](../../README.zh-CN.md)

[查看规范](Guide.html) · [编辑矢量母版](source/WaveAcross.svg) · [小尺寸母版](source/WaveAcross-small.svg) · [印刷矢量图稿](WaveAcross.pdf)

![WaveAcross 标志规范预览](Preview.png)

## 识别特征

W 的两笔从左向右接续。两笔之间的斜缝代表距离，右侧再次上扬的笔画代表回应。对外统一拼写 **WaveAcross**，W 和 A 大写。标志用纯黑或反白。

| 场景 | 标准图稿 | 使用方式 |
| --- | --- | --- |
| 网站、地图和产品导航 | [字标](svg/wordmark-black.svg) · [反白](svg/wordmark-white.svg) | 优先单独展示完整名称。地图桌面 124 px，常规手机 103 px，窄屏 81 px。 |
| 应用图标、头像 | [图形](svg/symbol-black.svg) · [反白](svg/symbol-white.svg) | 独立图形建议 32 px 起。系统应用图标交付 [1024 px 方形底图](icons/app-1024.png)。 |
| 标签页和紧凑按钮 | [小尺寸](svg/micro-black.svg) · [反白](svg/micro-white.svg) | 16 至 24 px，斜缝经过放宽。浏览器使用 [自适应 SVG](icons/favicon.svg) 或 [ICO](icons/favicon.ico)。 |
| 宽幅品牌署名 | [横排](svg/horizontal-black.svg) · [反白](svg/horizontal-white.svg) | 建议宽 160 px 起。保留图标与名称之间的固定距离。 |
| 封面与启动画面 | [上下组合](svg/stacked-black.svg) · [反白](svg/stacked-white.svg) | 建议宽 160 px 起。上下组合保持原有比例。 |

**颜色**　数字文件使用 sRGB 纯黑 #000000 与白色 #FFFFFF。印刷用 PDF 的黑色为 C0 M0 Y0 K100。四页依次为独立图形、字标、横排、上下组合，均为矢量路径。需要反白时用白色 SVG。深色界面切换反白，产品按钮、数据色和地图标记保持各自语义。

**留白**　独立图形常规场合四边至少留出画布边长的 1/5。字标和组合四边至少留出大写 A 字高的 1/2。紧凑导航与标签按实测尺寸使用。黑底应用图标按文件内置留白，图形宽度占方形的 73.3%。

**限制**　不要填上 W 的斜缝、单独改变笔画角度、拉伸、描边、添加阴影、加入口号或手工重排字距。不要用系统字体重新打出首字母。

## 源文件与导出

- `source/WaveAcross.svg` 为可编辑矢量母版。图层 `W-left` 和 `W-right` 各自独立，字标里的 W 引用同一组曲线。其余九个字母已转轮廓并单独命名。保留 `W`、`wordmark` 分组及其坐标系。
- `source/WaveAcross-small.svg` 为小尺寸专版。改动母版时同步核对斜缝，不要机械缩放替代。
- `svg` 中的成品已展开引用和变换，适合导入 Figma、Illustrator、Inkscape 或嵌入应用。所有标志均无外部图片与字体依赖。
- `png` 为同名透明底导出。独立图形 1024 px、字标 2600 px、横排 3168 px、上下组合 2160 px、小尺寸 24 px。白色 PNG 应在深底查看。
- `icons` 含 16、24、32、48、64 px 浏览器图标，多尺寸 ICO，180、192、512、1024 px 方形应用图标，以及 60、512 px 圆角预览。
- 字标以 [Hanken Grotesk](https://github.com/marcologous/hanken-grotesk) 的 680 字重为基础，首字母为定制轮廓，已调整 e 与 A 之间的间距。[SIL Open Font License 1.1](source/OFL-Hanken-Grotesk.txt) 适用于字体。包内未分发字体文件。

## 维护方法

日常使用直接取用 SVG 或 PNG。修改标志后，在本目录的独立 Python 环境执行以下命令，生成矢量、透明图、应用图标和 PDF。

```sh
python -m pip install -r requirements.txt
python build.py
```

在完整项目中，回到项目根目录同步网页。网页构建仅使用 Python 标准库和已经生成的标志文件。

```sh
python apps/web/build.py --sync-brand
python apps/web/build.py --check
```

先检查 16、24、32 px 图形两笔是否分开，再检查导航、深色卡片及 PDF 字母内孔。Guide.html 直接读取素材。Preview.png 是规范页截图，更新母版后需重新截取。