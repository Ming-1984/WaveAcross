# Architecture

WaveAcross runs on a single host. The [Compose project](../apps/odoo/compose.yaml) provides the member portal. The optional workbench runs on the host so it can use local meeting clients and the operator’s credentials.

| Entry point | Responsibility | Persistent state |
| --- | --- | --- |
| [apps/web](../apps/web/) | Offline map, time line, search and calendar import. The portal and workbench serve the same [HTML bundle](../apps/web/index.html) with different adapters. | Browser storage for the offline workspace |
| [apps/workbench](../apps/workbench/README.md) · 127.0.0.1:8842 | Source authorization, ingestion, draft review and publication | Local SQLite database and provider credentials |
| [apps/odoo](../apps/odoo/README.md) · 127.0.0.1:18875 | Odoo 20 Community, membership, invitations, publication access and verification reports | PostgreSQL 17 and Odoo filestore volumes |
| [apps/mcp](../apps/mcp/README.md) · stdio | Two read-only clients, one for live organization queries and one for a user-exported snapshot | The caller holds a scoped credential or a local file |

## From meeting to finding

1. A source sends the workbench a meeting record or message. The [source journal](../apps/workbench/source_journal.py) tracks revisions and withdrawals. An optional Pi process can propose a draft.
2. The operator reviews the evidence and publishes a finding. The [publication service](../apps/odoo/publications.py) reads the source directory through a read-only mount on an internal Compose network.
3. The [governance addon](../apps/odoo/addons/waveacross_governance/) checks organization membership. The [workspace addon](../apps/odoo/addons/waveacross_workspace/) presents approved material and records verification work. Each live MCP request goes through the portal.
4. Withdrawing a finding or revoking access affects subsequent live reads. An exported file remains readable by its holder. Treat exports as disclosures.

An operator can manage intake on the host. Registering a portal account grants neither operator access nor organization membership. Keep both HTTP ports bound to loopback. See [deployment](../apps/odoo/README.md) before configuring identity providers or email.

## Dependency boundaries

| Change | Source of versions | Verification |
| --- | --- | --- |
| Portal or database | [Compose image digests](../apps/odoo/compose.yaml) and addon manifests | Fresh install, native addon tests and two-organization acceptance. Test upgrades on a restored copy before using an existing volume. |
| Workbench | [Python requirements](../apps/workbench/requirements.txt) and optional [Pi lock](../apps/workbench/pi-harness/package-lock.json) | Python tests and a loopback Pi response |
| Offline UI | [npm lock](../apps/web/components/package-lock.json), [component notices](../apps/web/vendor/component-notices.txt) and [brand masters](../assets/brand/source/) | Rebuild components, verify the HTML bundle and run Chrome |
| Personal agents | [MCP SDK](../apps/mcp/requirements.txt) | Paginate a local snapshot and verify live access after revocation |

Ollama runs only when the summary profile is enabled. The [launcher](../apps/odoo/launch.py) remembers that choice in the state directory. The two Python services in the Odoo deployment share the same pinned Odoo image. The workbench shares specific source modules through read-only mounts. No Odoo checkout, model weights or local databases belong in Git.

## Upgrading an existing checkout

| Previous location | Current location |
| --- | --- |
| `demo/index.html` and `demo/web/` | `apps/web/index.html` and `apps/web/` |
| `demo/live/` | `apps/workbench/` |
| `demo/odoo/` and `demo/mcp/` | `apps/odoo/` and `apps/mcp/` |
| `demo/qa/` | `tests/browser/` and `tests/integration/` |
| `demo/*.cmd` | `scripts/` |
| `WaveAcross-Logos/` | `assets/brand/` |

Update saved MCP command paths and launcher shortcuts. For the old tour and portal shortcut, bookmark [the portal](http://127.0.0.1:18875/). Browsers may isolate storage by file URL. Export local records from the old map before changing paths and keep a copy of the original until you have verified the data.

Run `python apps/odoo/launch.py` again to refresh bind mounts. Reuse the original project name, state directory, port and source directory. Compose retains the named data volumes. The existing `.openminutes` source directory, `.waveacross` configuration, `OM_*` settings and snapshot format stay in use. Never run `down -v` on an installation you intend to keep.
