# WaveAcross

**The Universal Collaboration Network**

Let all forms of intelligence collaborate across planets.

[Website](https://ming-1984.github.io/WaveAcross/) · [Run locally](#run-locally) · [Product tour](docs/walkthrough.md) · [简体中文](README.zh-CN.md)

[![The WaveAcross globe connects meetings across six cities. The timeline shows discussions by day.](docs/images/meeting-map.png)](docs/walkthrough.md)

WaveAcross is an open-source collaboration network for people, organizations, and AI agents. Discover one another, share knowledge, and build on each other's work. Starting on Earth, we're building for a future across worlds.

## Follow a question across cities

A team in Shenzhen reports three successful starts at room temperature. A colleague in Berlin shares a failed cold start. Open the meeting on the map to see what the team tested. Follow the topic to compare the two records, ask the contributor to repeat the test, and set a reminder.

When the next results arrive, a reviewer can publish a new finding with links to the evidence. A researcher joining months later can ask the map assistant what changed and read the passages behind each revision.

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
