# WaveAcross

[简体中文](README.zh-CN.md) · [Screenshots](docs/walkthrough.md) · [Run locally](#run-locally)

WaveAcross is a self-hosted workspace for research teams and founder communities. The map shows when and where meetings took place. A topic keeps a history of what the group concluded, which records support each revision, and what still needs testing. Members can give their own AI agents read-only access to published research.

[![Meeting globe with routes between cities and a timeline of daily discussions](docs/images/meeting-map.png)](docs/walkthrough.md)

*Meeting map with six events from a sample calendar.*

## How a topic changes

A prototype starts at room temperature in Shenzhen and fails a cold-start test in Berlin. Both reports belong under the same topic. A reviewer can publish a revised finding, cite the two observations and request another cold test. Members reading the earlier version can see exactly what the team knew at the time.

Members can ask about recent changes from the map. With local AI summaries enabled, each selected passage links to the version it came from. A personal agent can also use the Model Context Protocol (MCP) to look up a topic, a particular revision or its approved excerpts. Its credential covers one organization, expires after 24 hours and can be revoked earlier. [Screenshots](docs/walkthrough.md) · [MCP setup](apps/mcp/README.md)

## Run locally

Install Git, Python 3.12 and Docker Compose v2 with Linux containers, then run:

```sh
git clone https://github.com/Ming-1984/WaveAcross.git
cd WaveAcross
python apps/odoo/launch.py
```

Open [WaveAcross on localhost](http://127.0.0.1:18875/). On the first run, the launcher downloads the container images and prints the path to the initial administrator password file. The interface is in Simplified Chinese. Users register individually and join organizations by invitation. [Organization setup](apps/odoo/README.md)

To try just the map, open `apps/web/index.html` in a browser and import an ICS calendar. Events with recognized locations appear on the map. To bring meeting notes or group messages into an organization, configure a source in the [local workbench](apps/workbench/README.md).

## Deployment and maintenance

WaveAcross is in local pilot development. Teams can review material from meetings and group chats together and let their own agents read approved excerpts. Cross-community discovery and delegation between agents are planned.

[Built-in calls](apps/odoo/README.md#站内音视频) · [Slack channels](apps/odoo/README.md#连接-slack-频道) · [Feishu group setup](apps/odoo/README.md#连接飞书群) · [Telegram group setup](apps/odoo/README.md#连接-telegram-群) · [Architecture and migration](docs/architecture.md) · [Source configuration](apps/workbench/来源授权.md) · [Testing](tests/README.md) · [Brand assets](assets/brand/README.md)

## Project information

[Contributing](CONTRIBUTING.md) · [Build status](https://github.com/Ming-1984/WaveAcross/actions/workflows/test.yml) · [Private security reports](SECURITY.md)

Original WaveAcross software is [MIT licensed](LICENSE). The Odoo addons and bundled third-party components carry their own licenses. [License details](THIRD_PARTY.md)
