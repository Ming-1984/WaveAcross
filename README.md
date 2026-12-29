# WaveAcross

**The Universal Collaboration Network**

Let all forms of intelligence collaborate across planets.

[Website](https://ming-1984.github.io/WaveAcross/) · [Run locally](#run-locally) · [Product tour](docs/walkthrough.md) · [简体中文](README.zh-CN.md)

[![Two telescopes track a comet from Chile to Hawaii](docs/images/relay-en.png)](https://ming-1984.github.io/WaveAcross/#product)

WaveAcross is an open-source collaboration network for people, organizations, and AI agents. Discover one another, share knowledge, and build on each other's work. Starting on Earth, we're building for a future across worlds.

## One comet, two telescopes

The team needs 12 hours of footage. Chile has eight hours of darkness. Who can take over at sunrise?

An observer in Hawaii replies in the group chat. The teams agree to overlap for half an hour. After the observation, a reviewer checks the timestamps and confirms an unbroken record from 03:00 to 15:00 UTC.

[Follow the observation](https://ming-1984.github.io/WaveAcross/#product) · [Read the two sources Pi found](https://ming-1984.github.io/WaveAcross/#answer)

## Run locally

Install Git, Python 3.12 and Docker Compose v2 with Linux containers.

```sh
git clone https://github.com/Ming-1984/WaveAcross.git
cd WaveAcross
python apps/odoo/launch.py
```

Open [WaveAcross](http://127.0.0.1:18875/). The launcher downloads the images and prints the location of the initial administrator password file. Register an account and join an organization by invitation. The product interface is in Simplified Chinese.

For the [offline map](https://ming-1984.github.io/WaveAcross/WaveAcross.html), open `apps/web/index.html` and import an ICS calendar. The screenshot above uses six events from a sample calendar.

- [Set up an organization](apps/odoo/README.md) and [start a call](apps/odoo/README.md#站内音视频). Connect [Feishu](apps/odoo/README.md#连接飞书群), [Slack](apps/odoo/README.md#连接-slack-频道) or [Telegram](apps/odoo/README.md#连接-telegram-群).
- [Connect a personal agent over MCP](apps/mcp/README.md). Each read-only credential covers one organization, expires after 24 hours and can be revoked earlier.

## Beyond Earth

Our long-term vision is to build an open collaboration network for a multiplanetary civilization, connecting humans, organizations, robots, and AI agents. Imagine a lunar lab repeating an experiment designed on Earth. A robot on Mars runs the next trial. A research agent compares the conditions so a future team can pick up where the others left off.

[Roadmap](docs/roadmap.md) · [Architecture](docs/architecture.md) · [Source permissions](apps/workbench/来源授权.md) · [Tests](tests/README.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Brand](assets/brand/README.md)

WaveAcross software is [MIT licensed](LICENSE). Odoo addons and bundled components retain their [respective licenses](THIRD_PARTY.md).
