# WaveAcross 的开源仓库设计依据

[地图上的交流与跟进](activity.md)记录了地图交互、来源接入与个人提醒的实现依据和验证范围。

[目录与自动化入口，1,000 个项目](structure.md) · [README 与产品展示：1,000 个仓库](readme-design.md) · [项目首页](../../README.zh-CN.md)

## 仓库维护与贡献流程

本次针对自托管协作软件选取 100 个上游项目，每个方向 10 个。覆盖会议通信、知识协作、地图、身份、接入、Agent、前端、服务端、测试和交付。样本按与 WaveAcross 的关联度和维护实践选择，不构成全球排名。

[逐项目对照表（CSV）](open-source-100.csv)记录每个项目的提交 SHA、README、贡献指南、安全报告、自动化入口、PR 模板和许可文件。最后两列把观察对应到上游原文行号。本轮读取了 273 份 README、贡献指南或工作流。各项目按查询时自己的默认分支记录。

| 观察 | 样本结果 |
| --- | ---: |
| 根目录有 README | 100 / 100 |
| 发现贡献指南 | 84 / 100 |
| 发现安全政策 | 61 / 100 |
| 发现自动化入口 | 94 / 100 |
| 发现 PR 模板 | 71 / 100 |

路径查找覆盖根目录、.github、docs 及 .github/workflows。空格表示在该范围未命中，部分项目使用组织级文件、其他代码托管平台或单独文档站。GitHub 许可证标识和工作流文件数仅用于定位原件。

## 具体取舍

| 上游实物 | 观察 | 本仓库采用的做法 |
| --- | --- | --- |
| [zulip/zulip](https://github.com/zulip/zulip/blob/6027bd1d088874dcc3b21ebdaf40ecb6a12dc502/CONTRIBUTING.md#L50) | 新贡献者按提交前、提交时和提交后的顺序阅读。 | 贡献指南按复现、改动、验证排列；登录和组织范围问题要求报告入口和身份。 |
| [modelcontextprotocol/python-sdk](https://github.com/modelcontextprotocol/python-sdk/blob/528341bdd3b0a60b68823050865b18243e6c49ac/CONTRIBUTING.md#L14) | 问题报告优先收集目标、最小复现和实际结果。 | Issue 表单要求重现步骤、期望与实际结果；可直接用模拟账号填报。 |
| [cli/cli](https://github.com/cli/cli/blob/0c8853fe5d5b5ec65e967daaf026b1f8ea130771/.github/CONTRIBUTING.md#L15) | 评审围绕清楚的验收条件展开。 | PR 模板要求用户可见变化和实际验证；小改动也能直接提交。 |
| [maplibre/maplibre-gl-js](https://github.com/maplibre/maplibre-gl-js/blob/1be755767f1de19a58e63267d0bca5efed5cb088/.github/workflows/test-all.yml#L42) | 单元测试与其他测试任务分别定义。 | CI 把离线 HTML 一致性与服务测试拆成两个步骤。地图界面变更另附截图。 |
| [pallets/flask](https://github.com/pallets/flask/blob/49943b5a94413a530761350f04e896f76e8d620e/.github/workflows/tests.yaml#L18) | 测试矩阵显式列出支持环境。 | Linux 和 Windows 分别运行相同验证，首版固定 Python 3.12。 |
| [docker/compose](https://github.com/docker/compose/blob/051fa5e1c71ba3e3e97d99b890c2620ef40b4f0c/CONTRIBUTING.md#L26) | 为安全问题提供独立报告路径。 | 已启用 GitHub 私密漏洞报告，SECURITY.md 提供直达入口。 |
| [OCA/maintainer-tools](https://github.com/OCA/maintainer-tools/blob/b8311a95009805a6e5593f0390f52c0fa350117f/.github/workflows/ci.yml#L20) | 使用矩阵运行 Python 工具测试。 | Odoo 插件保留原有模块结构与声明。轻量回归进入每个 PR，租户权限通过隔离 Odoo 验收。 |
| [pre-commit/pre-commit](https://github.com/pre-commit/pre-commit/blob/e2d26b6868e6eeb7cced42d72e49efb5530876d4/CONTRIBUTING.md#L33) | 给贡献者可在本机执行的定向测试命令。 | 贡献指南列出和 CI 相同的命令，开发者可以先运行单个测试模块。 |
| [zulip/zulip](https://github.com/zulip/zulip/blob/6027bd1d088874dcc3b21ebdaf40ecb6a12dc502/.github/workflows/zizmor.yml#L9) | 自动化任务从最小权限开始，再按需授权。 | 普通 PR 作业只有 contents: read，checkout 关闭凭据持久化。 |

## 首版维护范围

公开树包含可构建的源码、锁文件、离线产物、隔离测试和部署说明。本机运行资料、历次内部调研和截图留在本地。Odoo 登录与来源接入涉及真实租户权限，暂不把第三方登录成功率或生产部署写入 CI 承诺。当前以 main 上的验证结果为准，尚未发布带版本号的发行包。
