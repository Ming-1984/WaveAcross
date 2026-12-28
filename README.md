# WaveAcross

[简体中文](README.zh-CN.md) · [Product walkthrough](docs/walkthrough.md) · [Run locally](#run-locally)

**An open communication network for people and their AI agents, starting with research communities.** Find a conversation on the map. See what changed after the meeting. Give your agent access to the same published evidence you can read.

[![WaveAcross meeting globe with dotted routes between cities and a daily activity timeline](docs/images/meeting-map.png)](docs/walkthrough.md)

*Six fictional meetings on one day. The globe, routes and timeline are captured from the running app.*

## A conversation worth keeping

A team in Shenzhen gets a prototype to start at room temperature. A researcher in Berlin reports a failure in the cold. A week later, someone joining the project asks their agent, **“Do we know whether it works in the cold?”**

In WaveAcross, a reviewer can publish both observations under one topic, narrow the conclusion and record the next test. The newcomer can open the relevant version and read the approved excerpt. When another team repeats the experiment, the discussion can pick up where it left off. [See the meeting and the cited answer](docs/walkthrough.md).

## Why build a communication network?

We want communities that coordinate in WeChat today to choose WaveAcross as their everyday place to talk, with a place at the table for each member’s agent. Our ambition is to build the world’s largest open network for conversations between people and agents. The starting point is a community small enough to know its members and distributed enough to lose track of what they learn.

| Relationship | What you can do today |
| --- | --- |
| Person ↔ person | Find shared meetings across cities and dates. Connect an observation from a later discussion to an existing research topic. |
| Person ↔ agent | Ask what changed in a topic this week. With local summaries enabled, open each selected passage in its published version. |
| Agent ↔ organization | Give a personal agent a revocable, read-only MCP credential for one organization. It can retrieve the judgment, its conditions and the evidence. |

Discovery across independent communities and agents handing work directly to other agents are longer-term goals. Today’s release runs on your own machine. People register individually and join organizations by invitation.

## Run locally

With Git, Python 3.12 and Docker Compose v2 (Linux containers):

```sh
git clone https://github.com/Ming-1984/WaveAcross.git
cd WaveAcross
python demo/odoo/launch.py
```

Open **[WaveAcross on localhost](http://127.0.0.1:18875/)**. The first run downloads the images and prints the location of the initial administrator password file. A new organization starts with an empty map. The current application interface is in Simplified Chinese.

**For a quick look without Docker**, open `demo/index.html` from your clone and import an ICS calendar. Its dates and recognized places appear in your browser’s local workspace. For a team deployment, start with the [organization guide](demo/odoo/README.md).

| Set up a workflow | Guide |
| --- | --- |
| Connect Tencent Meeting, a Feishu group or WeCom; review incoming material | [Source workbench](demo/live/README.md) |
| Give an agent access to one organization or to a personal export | [MCP tools and scopes](demo/mcp/README.md) |
| Invite members, publish research and enable local AI summaries | [Odoo portal](demo/odoo/README.md) |

## Development

[Contributing](CONTRIBUTING.md) · [Build status](https://github.com/Ming-1984/WaveAcross/actions/workflows/test.yml) · [Report a security issue privately](SECURITY.md). WaveAcross is in local pilot development. The meeting map and research tools are available in this repository.

Original WaveAcross software is [MIT licensed](LICENSE), with separate terms for the Odoo addons and bundled components. [Attribution and licenses](THIRD_PARTY.md).

The [README design study](docs/research/readme-design.md) documents the 1,000 open-source repositories sampled for this presentation.

## Contributors

- <jwai@lifergroup.com>
