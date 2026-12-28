# WaveAcross

[English](README.md) · [界面图解](docs/walkthrough.zh-CN.md) · [本地启动](#本地启动)

WaveAcross 是供研究团队和创业社区自托管的讨论工作区。成员可以在地图上按日期和城市找会议，也可以按议题查阅历次结论、引用的原文和待验证的问题。个人还可以授权自己的 AI 助手查询组织已发布的研究记录。

[![会议地图，虚线连接参与讨论的城市，底部时间线按天显示讨论数量](docs/images/meeting-map.png)](docs/walkthrough.zh-CN.md)

*测试日历中的六场会议。*

在组织地图上打开关联议题的会议，可以查看当前判断和下一步验证。点「明天在站内提醒我」，或在议题页选择其他时间。到期后可从地图和工作台继续跟进。在地图助手里输入「我的提醒」能查看各组织的个人提醒。[活动状态与接入范围](docs/research/activity.md)

## 一个议题如何更新

例如，同一台样机在深圳的常温测试中启动成功，在柏林的低温测试中启动失败。审核人可以把两次观察归入同一议题，将结论修订为「低温结果仍需复测」，并附上两份记录的原文。成员翻回上一版，就能查到团队当时依据什么作出了判断。

成员可以在地图里问「这个议题上周有什么变化？」启用本地 AI 摘要后，点选一条摘录即可打开对应版本。个人 Agent 通过 MCP（模型上下文协议）也能查询指定版本和获准共享的摘录。组织凭据只有读取权限，有效期为 24 小时，成员可以提前撤销。[界面图解](docs/walkthrough.zh-CN.md) · [Agent 接入说明](apps/mcp/README.md)

## 本地启动

安装 Git、Python 3.12 和支持 Linux 容器的 Docker Compose v2，然后运行：

```sh
git clone https://github.com/Ming-1984/WaveAcross.git
cd WaveAcross
python apps/odoo/launch.py
```

打开[本机 WaveAcross](http://127.0.0.1:18875/)。首次启动会下载镜像，并显示初始管理员密码文件的路径。个人可以自行注册，加入组织需要邀请。[组织部署说明](apps/odoo/README.md)

只体验地图时，用浏览器打开克隆目录中的 `apps/web/index.html` 即可。导入 ICS 日历后，有可识别地点的会议会出现在地图上。要把会议纪要或群聊材料接入组织，请在[本机工作台](apps/workbench/README.md)配置来源。

## 部署与维护

当前版本用于本地试点。团队可以把分散在群聊和会议里的研究记录带到同一处讨论，并让自己的 Agent 查阅获准共享的材料。跨社区发现合作者和 Agent 之间的任务委托仍在规划中。

[站内音视频](apps/odoo/README.md#站内音视频) · [Slack 频道](apps/odoo/README.md#连接-slack-频道) · [飞书群连接](apps/odoo/README.md#连接飞书群) · [Telegram 群连接](apps/odoo/README.md#连接-telegram-群) · [架构与目录迁移](docs/architecture.md) · [数据来源](apps/workbench/来源授权.md) · [测试](tests/README.md) · [品牌素材](assets/brand/README.md)

## 参与项目

[贡献指南](CONTRIBUTING.md) · [构建状态](https://github.com/Ming-1984/WaveAcross/actions/workflows/test.yml) · [私密报告安全问题](SECURITY.md)

WaveAcross 自有代码采用 [MIT 许可](LICENSE)。Odoo 插件及第三方组件各有其许可条款。[许可与署名说明](THIRD_PARTY.md)
