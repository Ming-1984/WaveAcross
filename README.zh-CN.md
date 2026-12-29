# WaveAcross

**全宇宙协作网络**

让每一种智能跨越星球协作。

[官网](https://ming-1984.github.io/WaveAcross/zh.html) · [本地启动](#本地启动) · [产品图解](docs/walkthrough.zh-CN.md) · [English](README.md)

[![WaveAcross 会议地图，城市间的虚线连接讨论，时间线展示每天的交流](docs/images/meeting-map.png)](docs/walkthrough.zh-CN.md)

WaveAcross 是一个连接人类、组织与 AI 智能体的开源协作网络。人们在这里发现彼此、发起交流、共享知识，并与智能体一起持续探索和解决问题。我们从地球出发，为未来的多星球文明构建共同协作的网络。

## 从深圳到柏林，跟进一次实验

深圳团队在室温下连续三次启动样机，都成功了。柏林的同事发来一条群消息，样机在低温下启动失败。打开地图上的会议，查看深圳团队当时的测试条件。沿着议题找到两地的记录，邀请提交人一起复测，给自己设个提醒。

新结果到来后，复核人可以引用原文，发布新版判断。几个月后加入的研究者在地图上问一句“这期间有什么变化？”，就能沿着引文查到每次修订的依据。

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
