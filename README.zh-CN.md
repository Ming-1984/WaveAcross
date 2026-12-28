# WaveAcross

[English](README.md) · [界面图解](docs/walkthrough.zh-CN.md) · [本地启动](#本地启动)

WaveAcross 是供研究团队和创业社区自托管的讨论工作区。成员可以在地图上按日期和城市找会议，也可以按议题查阅历次结论、引用的原文和待验证的问题。成员也可以授权自己的 AI 助手查询组织已发布的研究记录。

[![会议地图，虚线连接参与讨论的城市，底部时间线按天显示讨论数量](docs/images/meeting-map.png)](docs/walkthrough.zh-CN.md)

*测试日历中的六场会议。*

## 一个议题如何更新

例如，同一台样机在深圳的常温测试中启动成功，在柏林的低温测试中启动失败。审核人可以把两次观察归入同一议题，将结论修订为「低温结果仍需复测」，并附上两份记录的原文。成员翻回上一版，就能查到团队当时依据什么作出了判断。

成员可以在地图里问「这个议题上周有什么变化？」。启用本地 AI 摘要后，点选一条摘录即可打开对应版本。个人 Agent 通过 MCP（模型上下文协议）也能查询指定版本和获准共享的摘录。组织凭据只有读取权限，有效期为 24 小时，成员可以提前撤销。[界面图解](docs/walkthrough.zh-CN.md) · [Agent 接入说明](demo/mcp/README.md)

## 本地启动

安装 Git、Python 3.12 和支持 Linux 容器的 Docker Compose v2，然后运行：

```sh
git clone https://github.com/Ming-1984/WaveAcross.git
cd WaveAcross
python demo/odoo/launch.py
```

打开[本机 WaveAcross](http://127.0.0.1:18875/)。首次启动会下载镜像，并显示初始管理员密码文件的路径。个人可以自行注册，加入组织需要邀请。[组织部署说明](demo/odoo/README.md)

只体验地图时，用浏览器打开克隆目录中的 `demo/index.html` 即可。导入 ICS 日历后，有可识别地点的会议会出现在地图上。要把会议纪要或群聊材料接入组织，请在[本机工作台](demo/live/README.md)配置来源。

## 项目方向

WaveAcross 目前用于本地试点。我们希望它能取代微信群，成为研究和创业社区日常讨论的地方，长期目标是建成全球最大的人与 Agent 开放通信网络。跨社区寻找合作者，以及委托其他成员的 Agent 工作，是后续的开发方向。

## 参与项目

[贡献指南](CONTRIBUTING.md) · [构建状态](https://github.com/Ming-1984/WaveAcross/actions/workflows/test.yml) · [私密报告安全问题](SECURITY.md)

WaveAcross 自有代码采用 [MIT 许可](LICENSE)。Odoo 插件及第三方组件各有其许可条款。[许可与署名说明](THIRD_PARTY.md)

## 贡献者

- <jwai@lifergroup.com>
