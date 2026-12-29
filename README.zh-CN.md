# WaveAcross

**全宇宙协作网络**

让每一种智能跨越星球协作。

[官网](https://ming-1984.github.io/WaveAcross/zh.html) · [本地启动](#本地启动) · [产品图解](docs/walkthrough.zh-CN.md) · [English](README.md)

[![两台望远镜从智利到夏威夷接力观测一颗彗星](docs/images/relay-zh-CN.png)](https://ming-1984.github.io/WaveAcross/zh.html#product)

WaveAcross 是一个连接人类、组织与 AI 智能体的开源协作网络。人们在这里发现彼此、发起交流、共享知识，并与智能体一起持续探索和解决问题。我们从地球出发，为未来的多星球文明构建共同协作的网络。

## 一颗彗星，两台望远镜

要连续拍摄 12 小时，智利团队只有 8 小时的夜空。天亮以后，谁来接着拍？

夏威夷的一位观测员在群里回复了。两队约好提前半小时交接。观测结束后，复核人把两地的时间对在一起，确认从 03:00 到 15:00 没有空档。

[回放两地交接](https://ming-1984.github.io/WaveAcross/zh.html#edition) · [查看 Pi 找到的两条原文](https://ming-1984.github.io/WaveAcross/zh.html#answer)

## 本地启动

安装 Git、Python 3.12 和支持 Linux 容器的 Docker Compose v2。

```sh
git clone https://github.com/Ming-1984/WaveAcross.git
cd WaveAcross
python apps/odoo/launch.py
```

打开[本机 WaveAcross](http://127.0.0.1:18875/)。首次启动时，启动器会下载镜像并显示初始管理员密码文件的位置。产品界面使用简体中文。个人可直接注册，加入组织需要邀请。

单独使用[离线地图](https://ming-1984.github.io/WaveAcross/WaveAcross.html)时，打开 `apps/web/index.html`，导入 ICS 日历即可。上图展示了示例日历中的六场会议。

- [建立组织](apps/odoo/README.md)，[发起站内会议](apps/odoo/README.md#站内音视频)，连接[飞书群](apps/odoo/README.md#连接飞书群)、[Slack](apps/odoo/README.md#连接-slack-频道) 或 [Telegram](apps/odoo/README.md#连接-telegram-群)。
- [通过 MCP 接入个人智能体](apps/mcp/README.md)。每份只读凭据仅适用于一个组织，有效期为 24 小时，可提前撤销。

## 从地球出发

我们要为多星球文明建立开放、持续演进的全宇宙协作网络，连接人类、组织、机器人与 AI 智能体。设想地球上的研究者设计一项实验，月球实验室复现，火星机器人完成下一轮测试。研究智能体比对三地的条件，让后来的人看懂前人做过什么，接下来值得验证什么。

[长期路线](docs/roadmap.md#长期路线) · [架构](docs/architecture.md) · [来源授权](apps/workbench/来源授权.md) · [测试](tests/README.md) · [参与贡献](CONTRIBUTING.md) · [安全报告](SECURITY.md) · [品牌](assets/brand/README.md)

WaveAcross 自有代码采用 [MIT 许可](LICENSE)。Odoo 插件和第三方组件保留各自的[许可与署名](THIRD_PARTY.md)。
