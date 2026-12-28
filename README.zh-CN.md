# WaveAcross

[English](README.md) · [图解产品流程](docs/walkthrough.md) · [本地启动](#本地启动)

**WaveAcross 是为人和个人 AI Agent 打造的开源通信网络，从研究者和创业者社区开始。** 在地图上找到一场讨论，看看会后谁补充了证据，再让自己的 Agent 带着获准共享的上下文接着问。

[![WaveAcross 地球仪，城市之间用虚线连接，下方按天显示讨论活跃度](docs/images/meeting-map.png)](docs/walkthrough.md)

*实际产品截图。六场跨城会议来自同一天的测试日历。*

## 群聊结束之后，一个问题怎么接着谈？

深圳团队说样机在常温下启动成功。第二天，柏林的研究者说低温下出现了一次失败。一周后新成员加入，他最想问的是：**「这台样机到底能不能在低温下启动？」**

审核人可以把两次观察归到同一议题，发布新的判断「低温结果仍需复测」，标出适用条件和下一次验证。新成员打开引用，就能看见当时获准分享的原句。下一个去做实验的人也知道该验证什么。[看会议预览和带出处的小结](docs/walkthrough.md)。

## 我们想改变什么

今天很多社区的关系和研究进展都在微信群里。我们希望 WaveAcross 能取代微信群，成为这些社区日常交流的第一入口。更远的目标是建成全球最大的人与 Agent 开放通信网络，让人可以找到正在讨论同一问题的伙伴，也让不同人的 Agent 在获得授权后接续工作。

| 谁和谁交流 | 今天可以怎样使用 |
| --- | --- |
| 人与人 | 在组织地图上按日期找到跨城会议，把会后的反例、材料和复测结果归入同一议题。 |
| 人与 Agent | 在地图里问「这个议题上周有什么变化？」。启用本地模型后，可以逐条查看 AI 选出的原句和对应发布版本。 |
| Agent 与组织 | 成员给自己的 Agent 签发一份可以撤销的组织只读 MCP 凭据。Agent 可以查询判断、适用条件和证据。 |

当前版本用于组织内自托管试点。个人可以注册，加入组织需要邀请。跨社区发现、Agent 直接向其他 Agent 委托任务属于后续方向。

## 本地启动

准备 Git、Python 3.12 和支持 Linux 容器的 Docker Compose v2，然后运行：

```sh
git clone https://github.com/Ming-1984/WaveAcross.git
cd WaveAcross
python demo/odoo/launch.py
```

打开 **[本机 WaveAcross](http://127.0.0.1:18875/)**。首次运行会下载镜像，并输出初始管理员密码文件的位置。新组织从空地图开始。

**只体验地图**可以直接用浏览器打开克隆目录里的 `demo/index.html`，导入一份 ICS 日历。日期和可识别的地点会显示在本浏览器的工作区。**团队试用**从[组织部署指南](demo/odoo/README.md)开始。

| 接下来想做什么 | 入口 |
| --- | --- |
| 连接腾讯会议、飞书群或企业微信，复核新材料 | [来源接入工作台](demo/live/README.md) |
| 让个人 Agent 查询组织资料，或使用自己导出的快照 | [MCP 工具与授权范围](demo/mcp/README.md) |
| 邀请成员、发布研究判断、开启本地 AI 摘要 | [Odoo 组织门户](demo/odoo/README.md) |

## 参与项目

[贡献指南](CONTRIBUTING.md) · [构建状态](https://github.com/Ming-1984/WaveAcross/actions/workflows/test.yml) · [私密报告安全问题](SECURITY.md) · [千个仓库的展示研究](docs/research/readme-design.md)。

WaveAcross 自有代码采用 [MIT 许可](LICENSE)。两个 Odoo 插件和第三方组件的条款见[许可与署名说明](THIRD_PARTY.md)。

## 贡献者

- <jwai@lifergroup.com>
