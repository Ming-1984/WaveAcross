# 1,000 个开源项目如何展示自己

WaveAcross 面临两个介绍上的难题：地图很直观，但一张地图无法解释个人 Agent 能做什么；全球通信网络是目标，但今天能运行的是组织内的产品。我们用两张桌面实拍和一张手机实拍讲清目前的使用过程，把长期目标写进单独一节。

[逐仓库证据 CSV](readme-1000.csv) · [英文首页](../../README.md) · [中文首页](../../README.zh-CN.md) · [实际图解](../walkthrough.md)

## 样本和读法

在 GitHub 的 20 个相关 topic 各取至多 100 个按星数降序返回的公开项目。查询条件为至少 100 星、非 fork、未归档；再按 GitHub 已识别的常见开源许可证筛选，按名次轮流从各方向取样、去重。共得到 1,324 个候选，最终取前 1,000 个能在固定提交读取到至少 200 字符 README 的项目。跨方向项目列在第一次入选的分类。星数是取样时的关注度，无法衡量产品质量或界面效果。

每一行都有项目、星数、许可证标识、提交、原文链接和内容特征的首次命中行号。打开原文，在链接末尾加上 `#L` 和行号即可复核。0 表示规则未命中。README 使用不同语言、格式或图片命名，统计会漏检。全样本读取的是 README 源文件；代表案例另按原文观察内容顺序和用途。

| 检查什么 | 命中 | 在 WaveAcross 的决定 |
| --- | ---: | --- |
| 前 80 行出现图片标记，且该行未命中常见徽章地址或关键词 | 842 | 首屏给地图实拍。这一项也会包含标志、赞助图等。 |
| 图片或媒体标记包含 screenshot、screencast、walkthrough 等明确线索 | 156 | 图片可点开，每张写明展示的问题与数据来源。 |
| 有可识别的快速上手或安装入口 | 709 | 根目录提供从克隆到运行的三条命令。 |
| 有带语言标记的常用命令或代码块 | 624 | 首页仅保留启动命令；Agent 的工具、参数与授权在专属指南说明。 |
| 有符合规则的交互演示链接 | 130 | 提供可运行的离线地图和实拍导览；远程读者无需先访问作者电脑。 |
| 前 100 行能识别语言切换链接 | 207 | 英文和中文各有完整首页，顶部互链。 |
| 有可识别的路线图或项目状态标题 | 58 | 明确区分组织内可用能力与跨社区、Agent 间通信目标。 |

## 值得借鉴的实例

| 项目与行级出处 | 在原文看到的做法 | 采用后的具体变化 |
| --- | --- | --- |
| [zulip/zulip](https://github.com/zulip/zulip/blob/e23236c399c4e521c7db27f5ae588aa210159014/README.md#L4) | 开头用「按话题组织讨论」解释交流方式。 | 开头给出地图发现、追问变化、核对出处三个可执行动作。 |
| [immich-app/immich](https://github.com/immich-app/immich/blob/9fb8ce76f51f86d7d84e876dc7628e8fc3f00278/README.md#L23) | 开篇直接放主产品画面。 | 桌面地球仪在首页直接可见，图注交代六场会议均为测试日历。 |
| [keplergl/kepler.gl](https://github.com/keplergl/kepler.gl/blob/5667cb5fafe8d792e5c3cf44add03dde08e6f5da/README.md#L32) | 地图截图本身也是通往演示的入口。 | 点地图进入会议预览与研究小结的图解。 |
| [keplergl/kepler.gl](https://github.com/keplergl/kepler.gl/blob/5667cb5fafe8d792e5c3cf44add03dde08e6f5da/README.md#L53) | 专门说明 AI 助手和 MCP。 | 用组织只读凭据和三个具体工具交代 Agent 的能力。 |
| [jitsi/jitsi-meet](https://github.com/jitsi/jitsi-meet/blob/4e71bbc5ab578931ce6eac9ef471a9069b8b05af/README.md#L45) | 分别为会议参与者和自行部署的读者提供入口。 | 区分浏览器内体验与 Odoo 组织部署。 |
| [AppFlowy-IO/AppFlowy](https://github.com/AppFlowy-IO/AppFlowy/blob/8fcee27d9bd93aad4ee0191d5d8d915d6a9a4e93/README.md#L75) | 开发环境入口与普通用户安装分列。 | 使用者先看到启动方式；构建、测试和提 PR 移到贡献指南。 |
| [hedgedoc/hedgedoc](https://github.com/hedgedoc/hedgedoc/blob/7b938256239d3da4d26c54364c680c27ee85fe11/README.md#L33) | 在入门附近明确说明项目的实际状态。 | 写明本地试点、中文界面和组织邀请，面向全球的发现机制单列为目标。 |
| [ollama/ollama](https://github.com/ollama/ollama/blob/6f1fe30200629b1fe58bd3307e698ba2cfef65da/README.md#L52) | 用可执行命令带读者得到第一个结果。 | 启动命令后明确要打开的地址及初始管理员凭据的获取方式。 |
| [excalidraw/excalidraw](https://github.com/excalidraw/excalidraw/blob/65d0ecd9010eb5aaba3e504ca7c5bf851e36489e/README.md#L66) | 快速开始出现在产品能力介绍之后。 | 先让读者看懂讨论何以被后人接续，再给部署步骤。 |
| [qdrant/qdrant](https://github.com/qdrant/qdrant/blob/59dc45d1027ff33546093a6448b28a53d719544b/README.md#L33) | 通过少数几个任务入口导航到更详细的文档。 | 给成员、来源接入者和 Agent 使用者各自的下一步。 |

## 分方向覆盖

| GitHub topic | 样本 | 前部图片标记 | 安装或上手 | 标记明确的产品媒体 |
| --- | ---: | ---: | ---: | ---: |
| ai-agents | 35 | 30 | 29 | 4 |
| chat | 61 | 49 | 42 | 13 |
| chatbot | 63 | 57 | 53 | 8 |
| collaboration | 49 | 44 | 32 | 11 |
| data-visualization | 37 | 33 | 24 | 5 |
| developer-tools | 52 | 47 | 39 | 7 |
| documentation | 45 | 31 | 28 | 7 |
| geospatial | 57 | 46 | 35 | 3 |
| knowledge-management | 57 | 46 | 36 | 11 |
| llm | 22 | 20 | 18 | 1 |
| maps | 55 | 45 | 37 | 9 |
| mcp | 46 | 37 | 40 | 7 |
| note-taking | 52 | 45 | 30 | 10 |
| productivity | 58 | 55 | 41 | 16 |
| real-time | 55 | 41 | 36 | 2 |
| search | 68 | 53 | 49 | 8 |
| self-hosted | 43 | 42 | 32 | 14 |
| video-conferencing | 35 | 26 | 22 | 5 |
| visualization | 58 | 55 | 40 | 8 |
| workflow-automation | 52 | 40 | 46 | 7 |

## 展示效果如何验证

首次访问者读完首页后，应能回答三个问题：我能在地图上找到什么，个人 Agent 凭什么可以读取这些资料，以及今天在自己的电脑上怎样体验。截图中的记录来自隔离样例。使用者规模、系统吞吐量和跨组织互通程度需要各自的实测数据。
