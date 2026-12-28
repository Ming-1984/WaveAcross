# WaveAcross

[简体中文](README.zh-CN.md) · [Screenshots](docs/walkthrough.md) · [Run locally](#run-locally)

WaveAcross is a self-hosted workspace for research teams and founder communities. The map shows when and where meetings took place. A topic keeps a history of what the group concluded, which records support each revision, and what still needs testing. Members can give their own AI agents read-only access to published research.

[![Meeting globe with routes between cities and a timeline of daily discussions](docs/images/meeting-map.png)](docs/walkthrough.md)

*Meeting map with six events from a sample calendar.*

## How a topic changes

A prototype starts at room temperature in Shenzhen and fails a cold-start test in Berlin. Both reports belong under the same topic. A reviewer can publish a revised finding, cite the two observations and request another cold test. Members reading the earlier version can see exactly what the team knew at the time.

Members can ask about recent changes from the map. With local AI summaries enabled, each selected passage links to the version it came from. A personal agent can also use the Model Context Protocol (MCP) to look up a topic, a particular revision or its approved excerpts. Its credential covers one organization, expires after 24 hours and can be revoked earlier. [Screenshots](docs/walkthrough.md) · [MCP setup](demo/mcp/README.md)

## Run locally

Install Git, Python 3.12 and Docker Compose v2 with Linux containers, then run:

```sh
git clone https://github.com/Ming-1984/WaveAcross.git
cd WaveAcross
python demo/odoo/launch.py
```

Open [WaveAcross on localhost](http://127.0.0.1:18875/). On the first run, the launcher downloads the container images and prints the path to the initial administrator password file. The interface is in Simplified Chinese. Users register individually and join organizations by invitation. [Organization setup](demo/odoo/README.md)

To try just the map, open `demo/index.html` in a browser and import an ICS calendar. Events with recognized locations appear on the map. To bring meeting notes or group messages into an organization, configure a source in the [local workbench](demo/live/README.md).

## Project direction

WaveAcross is in local pilot development. We are building it for communities that currently rely on WeChat groups for daily discussion. Our long-term goal is for WaveAcross to take on that role and grow into the world’s largest open communication network for people and their agents. Finding collaborators across independent communities and delegating work between agents are future work.

## Project information

[Contributing](CONTRIBUTING.md) · [Build status](https://github.com/Ming-1984/WaveAcross/actions/workflows/test.yml) · [Private security reports](SECURITY.md)

Original WaveAcross software is [MIT licensed](LICENSE). The Odoo addons and bundled third-party components carry their own licenses. [License details](THIRD_PARTY.md)

## Contributors

- <jwai@lifergroup.com>
