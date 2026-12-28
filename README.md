# WaveAcross

[![Test](https://github.com/Ming-1984/WaveAcross/actions/workflows/test.yml/badge.svg)](https://github.com/Ming-1984/WaveAcross/actions/workflows/test.yml)

**A self-hosted meeting map and research workspace for communities and their agents.** Find a discussion on the map, follow a research topic across meetings, and open the approved source behind a change in judgment.

WaveAcross 帮助研究者和创业社区跟进同一个问题。一次会议提出判断，后来的群聊补充反例，审核人把变化和出处发布为新版本。成员和获准的个人 Agent 可以回到同一份证据。

<details>
  <summary>查看手机上的议题小结（隔离测试数据）</summary>
  <img src="docs/images/topic-brief.png" width="310" alt="手机地图中的议题小结，每条原文都链接到具体发布版本">
</details>

## 本地启动

需要 Python 3.12 和支持 Linux 容器的 Docker Compose v2。在仓库根目录运行：

```sh
python demo/odoo/launch.py
```

打开 [WaveAcross](http://127.0.0.1:18875/)。首次启动会下载镜像、创建数据库并输出初始管理员密码文件的路径。个人可以注册账号，组织资料按邀请、审核和成员权限开放。新部署的地图从空组织库开始。

**只体验地图**可以直接在浏览器打开仓库里的 `demo/index.html`。离线资料保存在当前浏览器。**配置会议和聊天来源**使用本机接入工作台，Windows 从 `demo/打开组织工作台.cmd` 启动。腾讯会议、飞书和企业微信的自动接入都需要对应账号、授权和配置。普通微信群可导入获准分享的摘录。

| 想做什么 | 从哪里开始 |
| --- | --- |
| 找会议、查看某个议题上周的变化 | [成员地图与 Odoo 部署](demo/odoo/README.md) |
| 配置来源、复核材料、发布带出处的判断 | [接入工作台](demo/live/README.md) |
| 让个人 Agent 查询组织已发布的版本 | [MCP 工具与授权](demo/mcp/README.md) |
| 修改地图、构建离线页面、运行测试 | [贡献指南](CONTRIBUTING.md) |
| 核查仓库设计依据 | [100 个上游项目的对照记录](docs/research/README.md) |

## 项目状态

本项目处于本地试点阶段。仓库提供离线地图、Odoo 组织门户、来源接入、版本化判断和 MCP 服务。持续集成检查离线产物与服务端测试。线上部署、外部账号授权和各租户可用的会议接口，需要在目标环境验证。

## 许可

WaveAcross 自有代码使用 [MIT](LICENSE)。两个 Odoo 插件及所包含的第三方组件有各自的许可证，见[第三方声明](THIRD_PARTY.md)。安全问题请使用[私密报告入口](SECURITY.md)。
