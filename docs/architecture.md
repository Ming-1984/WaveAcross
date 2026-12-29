# Architecture

WaveAcross keeps the people, agents and sources behind each finding identifiable as it changes. One deployment can host several organizations. A member's credentials, group permissions and source permissions determine which records can travel with a conversation. See the [long-term roadmap](roadmap.md).

The current deployment runs on a single host. The [Compose project](../apps/odoo/compose.yaml) provides the member portal. The optional workbench runs on the host so it can use local meeting clients and the operator’s credentials.

| Entry point | Responsibility | Persistent state |
| --- | --- | --- |
| [apps/web](../apps/web/) | Offline map, time line, search and calendar import. The offline workspace and workbench use [index.html](../apps/web/index.html). The [same builder](../apps/web/build.py) emits a smaller map for Odoo. | Browser storage for the offline workspace |
| [apps/workbench](../apps/workbench/README.md) · 127.0.0.1:8842 | Source authorization, ingestion and legacy publication | Local SQLite database and provider credentials |
| [apps/odoo](../apps/odoo/README.md) · 127.0.0.1:18875 | Odoo 20 Community, membership, invitations, topic publication and verification reports | PostgreSQL 17 and Odoo filestore volumes |
| [apps/mcp](../apps/mcp/README.md) · stdio | Two read-only clients, one for live organization queries and one for a user-exported snapshot | The caller holds a scoped credential or a local file |

## Map conversations

The [map](../apps/web/chat-render.js) passes structured turns to Pi’s MessageList. Lit updates the changed parts of each Vaadin message. Questions and names are text. Markdown cannot add links, images or HTML. Only application code supplies citation and action controls. Closing a member conversation or changing organizations clears the rendered records. Test this with `node tests/browser/chat-components.cjs`.

Three projects have different responsibilities here.

* The [two pinned Pi UI modules](../apps/web/components/README.md) implement list rendering and role registration. [Upstream removed the Web UI package](https://github.com/earendil-works/pi/commit/b141e1fa2460868686ffd19c5d4ced743eee6c24). We maintain these copies under MIT and test them in the shipped page.
* [Pi Web](https://github.com/agegr/pi-web#remote-access) is a separate coding client with access to its host. The map uses its text area and Markdown list helpers. Running its server would give a member a different set of tools from those authorized by Odoo.
* The [Pi SDK bridge](../apps/workbench/pi-harness/session.mjs) runs in the optional local workbench. The signed-in map keeps [private search](../apps/web/assistant-search.js) for shortcuts, unmatched queries and spaces without a model.

### Asking Pi about a published finding

One composer serves both search and the organization’s local model. When a question resolves to a published topic, the map loads [Pi Agent Core and its OpenAI Completions provider](../apps/web/components/pi-session.js) on demand. The provider talks to [Ollama’s compatible endpoint](https://docs.ollama.com/api/openai-compatibility) through the signed-in portal. It cannot run commands, open files, set reminders or publish records.

1. The [Odoo controller](../apps/odoo/addons/waveacross_workspace/map_agent.py) resolves one exact title or a unique semantic match with BGE-M3 when enabled. It rechecks membership and directory contents before returning a version reference. A missing match falls back to search.
2. One Agent holds at most six completed exchanges in memory. A prompt sends up to six recent questions and the title to the configured local model. Odoo fixes the destination, tool declarations and limits. It relays the provider’s SSE stream unchanged. The SDK parses tool calls, validates parameters and executes the selected tool. Client credentials, raw tool results and generated prose stay out of subsequent prompts.
3. Each read checks the member and current version again. `read_finding` returns the judgment, conditions, next step and up to three reviewed quotations. `read_evidence` expands the source review to six quotations and up to six approved excerpts from this edition. Pi finishes the entire batch before rendering one answer. Identical reads share a request within that turn. A follow-up rechecks any citations still on screen. If a call fails or is truncated, the map discards the batch and revalidates the previous answer before offering a retry. The member confirms reminders separately.
4. The [member map](../apps/web/member-pi.js) resolves displayed history from the latest checked record. Refresh checks the sources even if the directory is unchanged. New conversation, close, page hide or switching organizations clears the session. Stop aborts the browser request. Inference may still finish on the server.

### Conditions for removing the remaining adapters

Use a single agent session for streaming, stop, retry, history, model choice and tool results. Keep local search for quick lookup and offline fallback. Before offering provider keys or a personal harness to portal members, verify each tool request against current organization membership and source access. Require confirmation for external delivery. On desktop and mobile, exercise a cited answer, the meeting link, a confirmed reminder, a change of organization and loss of access while a request is pending.

## Organization meetings

A fresh deployment runs Odoo and PostgreSQL. The [legacy Compose override](../apps/odoo/compose.legacy.yaml) adds a read-only catalog for an existing SQLite source. The base deployment has no publication service, catalog credential or source mount.

The launcher fingerprints the read-only code mounts for Odoo and the optional catalog independently. Compose recreates a service when its revision label changes. Odoo installs or upgrades the two addons and checks their exact versions before serving requests. The launcher publishes the built member map after the health check. A map-only update leaves Odoo running. Changes to database-backed views, access rules or schema still require an addon version bump.

For organizations created after this upgrade, [Discuss](../apps/odoo/addons/waveacross_workspace/calls.py) supplies the room ID, host, channel and timestamps. The map reads live rooms with the current topic list and pages through closed rooms by descending ID. Shared recordings stay on the permission-checked message feed. The browser skips the workbench poll for these organizations, including in a mixed map.

Starting a discussion on a current edition pins the original version. The association is distinct from reviewed evidence. A title match never links a meeting. A weekly brief includes up to eight meetings in the reader’s time zone, including live, reviewed recording references. Personal invitation links are visible only to their participants. Withdrawing the topic removes the link and the brief. The underlying organization meeting keeps its own retention and access rules.

## Edition migration

The [Odoo edition ledger](../apps/odoo/addons/waveacross_workspace/publication.py) owns all topics for new organizations from creation. Upgrades preserve the existing store. An older organization can start in Odoo if the bound catalog has no publication history, or switch as a unit after a verified handoff. A withdrawal marker counts as an edition. The [portal reader](../apps/odoo/addons/waveacross_workspace/edition_reader.py) never falls back to SQLite for a missing topic or version in that organization. Map cards, member links, reminders, Pi, MCP and weekly briefs read the same ledger. The meeting store has an independent cutover flag. Existing organizations retain their private catalog even after an edition handoff. The workbench can publish for an existing governed library only while it has history and has not been frozen. The offline workspace remains separate.

[Reviewer actions](../apps/odoo/addons/waveacross_workspace/edition_actions.py) lock the organization and recheck membership before writing. A manual first edition records the reviewer's statement. For a meeting with an approved recap, the [meeting proposal](../apps/odoo/addons/waveacross_workspace/meeting_proposal.py) reads the selected Discuss comments or shared minutes. Only an independent reviewer can use that proposal. Submitting it rechecks the selection and binds one topic to the source. The form supplies a unique topic ID so repeating a submission cannot create a second edition. Withholding an excerpt preserves its position in that edition. Withdrawing the entire topic adds a marker, makes earlier versions private and invalidates member links. Neither action recalls an exported file.

Later editions point back to the first meeting and retain each correction on the edition that introduced it. An empty field inherits a live meeting reference. A JSON null resolves to the approved review on that version. Resolution requires an unchanged, visible source. An expired correction cannot fall back to the old claim. A reviewer’s own edits remain in the ledger even if the original excerpt is withdrawn.

[Portal acceptance](../apps/odoo/verify_publications.py) first checks each version and its visible detail in a transaction that rolls back. A separate, QA-only handoff freezes the two SQLite edition tables for one synthetic organization before taking the final snapshot. A failed import leaves that organization frozen. The private HTTP service returns 503 for its edition lists, reminder titles, details and digests even if PostgreSQL is restored to a point before handoff. The meeting catalog remains available. Inspect both stores before allowing further writes. The handoff rejects journal-linked editions, performs a second comparison, then commits with an audit entry. Withdrawals keep a version marker without a body. Removed excerpts keep their positions. Review history and draft tasks stay private. No production activation command is provided.

A reviewed observation under different conditions can become an addendum. The reviewer edits the change note and the next test. The approved finding and conditions stay on their original edition. Odoo resolves them through a single `scope_base_id` relation even after several addenda. An unchanged suggestion is read from its live review. Editing or withdrawing that source hides the derived fields. The original finding remains subject to its own source checks. Only a separately reviewed counterexample can trigger an alert. See [revision drafts](../apps/odoo/addons/waveacross_workspace/revision_draft.py) and [the portal regression](../apps/odoo/addons/waveacross_workspace/tests/test_sources.py).

The rehearsal keeps a private reference for each linked excerpt. An active Feishu connection must match the organization, app, group, original message and revision. Store offsets into the approved message and recheck its visibility on every read. A changed message or disconnected group hides the reference. The old Tencent Open ID does not identify an Odoo member's CLI profile. Unverified receipts keep their ordinal with no excerpt, title or locator. Organizations with unresolved references still require review before switching readers. Before retiring SQLite, freeze legacy writes, reconcile the last changes and verify meetings, reminders, Agent reads and restoration against the same organizations. A restored backup must not make later withdrawals visible again. Acknowledging a counterexample leaves the published version intact until a reviewer approves a new draft.

## Member map build

The [launcher](../apps/odoo/launch.py) builds the member page before starting Compose. It atomically replaces `web/member.html` under the deployment state directory. Odoo mounts that directory read-only. The authenticated atlas route checks membership and serves those bytes. Running the build alone grants no access to organization data.

Both maps use the same projections, timeline, search, meeting previews and message list. The member build excludes the ICS reader, local archive, workbench forms, personal credential dialog, local source clients and draft agent. The Odoo workspace manages its own connections. The shell still supplies the shared icon set. To update an existing deployment, rerun the launcher with the original project, state directory, port and network prefix.

## Installed member app

The [web app manifest](../apps/odoo/addons/waveacross_workspace/static/app/manifest.webmanifest) launches the authenticated map without a tenant, meeting ID or invite. Odoo serves the public manifest and icons as static assets. The [account menu](../apps/odoo/addons/waveacross_workspace/static/src/install.js) uses Odoo’s PWA service and keeps the installation preference under the map launch path. The backend keeps its own manifest. No service worker caches member responses.

Run `python apps/web/build.py --sync-brand` after changing the master PNG files in `assets/brand/icons`. The build check verifies the packaged 180, 192 and 512 px copies.

## From meeting to finding

1. A member starts a Discuss call or shares an approved excerpt through an organization source. The portal checks the current grant and source revision when resolving a citation.
2. A reviewer publishes an edition. On older installations the [publication service](../apps/odoo/publications.py) can also serve historical material from the workbench [source journal](../apps/workbench/source_journal.py) over an internal Compose network.
3. The [governance addon](../apps/odoo/addons/waveacross_governance/) checks organization membership. The [workspace addon](../apps/odoo/addons/waveacross_workspace/) presents approved material and records verification work. Each live MCP request goes through the portal.
4. Withdrawing a finding or revoking access affects subsequent live reads. An exported file remains readable by its holder. Treat exports as disclosures.

An operator can manage intake on the host. Registering a portal account grants neither operator access nor organization membership. Keep both HTTP ports bound to loopback. See [deployment](../apps/odoo/README.md) before configuring identity providers or email.

## Organization calls

Each [meeting](../apps/odoo/addons/waveacross_workspace/calls.py) is linked to a private Odoo Discuss group. Discuss handles device selection, media, presence, chat and call history. The [portal](../apps/odoo/addons/waveacross_workspace/call_portal.py) checks the organization's formal membership before creating a room, admitting a participant or reading its record. A channel owner cannot add an arbitrary guest. Revoking membership removes the corresponding Discuss member and RTC session. Suspending an organization or removing the host closes the room.

[Discuss cards](../apps/web/call-cards.js) are resolved separately from the cached list of closed rooms. While the private assistant or a closed-room preview is open, the map rechecks the relevant organizations every 15 seconds. The [reader](../apps/odoo/addons/waveacross_workspace/recap.py) checks eight candidate rooms per page against current shareable comments. It advances past edited cards even when a page has no valid suggestions. Only the preview includes the selected points. Confirming a suggestion checks its revision again. Private reminders belong to the meeting and can still be cancelled after an edit.

The map uses RTC presence for current status and receives city-scale regions after consent. Closed calls are paged separately. The meeting record reads text from Discuss on demand. It does not produce an audio transcript or publish chat to MCP.

## Topic invitations

[Availability and invitations](../apps/odoo/addons/waveacross_workspace/contacts.py) belong to a membership and a published topic version. An invitation points to the exact offer the sender saw. PostgreSQL enforces one offer per member and one invitation per unordered pair in that version. Withdrawing an offer deletes its incoming invitations. Leaving or losing membership removes both directions.

The portal checks the current publication and the actor on every response. The map gets counts per topic. Only the topic page lists volunteers, and only the two parties see their invitation. Accepting does not create a meeting. Starting one binds a new **organization-wide** Discuss room to the invitation. Closing the exchange leaves the room and its records intact. Publications and agent reads contain no contact directory.

[Contact search](../apps/web/contact-search.js) starts in the browser. A member can submit a single question to one organization for [local matching](../apps/odoo/addons/waveacross_workspace/topic_search.py). The portal reads the entire visible directory. Ollama embeds the question with batches of 30 titles, findings and conditions. An incomplete read, an ambiguous score or a duplicate title yields no single recommendation. The portal opens a fresh cursor after inference, checks membership, settings and published versions again, and only then resolves availability. An invitation still requires an explicit action on the topic page.

[Topic events](../apps/web/topic-map.js) join a publication to the scoped atlas by organization, topic and record ID. Meeting cards declare their topic. For the current version the portal also batches accepted citations by source family, checks the live revision and returns only the call ID or the source ID and edit number. The browser checks that edit number against the message feed, which may have advanced during pagination. A room started from an accepted invitation is linked for the two parties only. Contact and citation links stay out of the public projection, model input and MCP. Replay uses publication times on meeting cards and omits live-only associations. Closing a preview resolves the selected activity against the current index before restoring focus.

## Linking messages to a finding

The [review model](../apps/odoo/addons/waveacross_workspace/verification.py) stores a reference and revision for each cited Discuss comment or shared group message. A citation belongs to a member and a published topic version. A reviewer must be a different person. The topic page resolves the original on each read. Changed or unavailable originals suppress the text, classification and reviewer note. Accepting a citation does not change the published finding or expose the group message to MCP.

A reviewed counterexample creates one private link from each open verification task for that version to the citation. The submitter and reviewer are excluded. The workspace and map check the current publication and original revision before showing an unread item. Acknowledgement removes the reader’s link without changing either report. Closing or muting a task clears its links. Resuming only enables future notifications for that member and version. These updates are independent of scheduled reminders, device subscriptions and MCP.

For a live unread citation, the [contact model](../apps/odoo/addons/waveacross_workspace/contacts.py) checks the same version’s available offers. It prefers the submitter and falls back to the member who reviewed that citation. Map hints carry a role flag without a name or user ID. The member confirms an invitation on the source card. Under the organization lock, Odoo checks the citation, offer ID and role again. A change requires a fresh decision.

On a current topic, a reviewer other than the submitter can [draft a revision](../apps/odoo/addons/waveacross_workspace/revision_draft.py) under each accepted counterexample. Opening the editor uses the published fields and the review note. It creates no record until a reviewer saves. Odoo stores one shared draft per citation. Each save checks the live quote, topic version, visible evidence, reviewer role and previous draft generation. Neither the map nor MCP reads drafts. Saving leaves the published finding and verification timestamps intact. On a migrated organization the reviewer confirms the saved text in a second step. Odoo archives the old head, inserts the next version, records the reviewer and links to the approved revision in one transaction. The new evidence section resolves that source again when read. Readers can still open the previous version and its original evidence. A later edit or withdrawal hides the live quotation. Reviewers must keep sensitive raw material out of the public judgment fields, which remain independent of the quotation.

The [map reader](../apps/odoo/addons/waveacross_workspace/static/src/map.js) requests up to 1,000 shared messages at a time. The endpoint defaults to 100. Each read checks membership and source visibility, respects the initial high-water mark and returns the last delivered ID if more rows remain. Odoo reads batches of 100 and targets 512 KiB of UTF-8 JSON items per response. A single larger document travels intact on its own page. [Visible sources](../apps/odoo/addons/waveacross_workspace/sources.py) retain the previous revision and row ID for up to 64 recent edits each. For a continuous chain the map requests only replacements and new rows. No old text is stored. Visibility changes, withdrawals, changes to the recap setting, unknown versions or a partial response require a fresh list. A full read interrupted by another edit restarts once, then drops the inconsistent rows until the next poll.

[Group intake](../apps/odoo/addons/waveacross_workspace/sources.py) keeps the latest authorized text in PostgreSQL. The organization owner can allow local topic matching per connection. A member selects a message to compare with the current page of topics. The portal checks consent, membership, the message revision and the candidate list again after model inference. No embeddings are stored.

## Where to change a connector

The [Odoo follow-up model](../apps/odoo/addons/waveacross_workspace/followup.py) stores a private deadline against exactly one topic, ended call or shared recording per membership and target. The member map checks that the source is still visible before returning a reminder. The portal adds the deadline to the member's response before computing its ETag. MCP reads the publication service through a separate route and does not receive personal deadlines.

| Task | Implementation | Ownership |
| --- | --- | --- |
| Read a member's recordings or group messages | [Personal adapters](../apps/workbench/official_sources.py) call [tmeet](https://github.com/TencentCloud/tencentmeeting-cli) and [lark-cli](https://github.com/larksuite/cli). | The vendor tools handle sign-in. WaveAcross selects a profile per organization, member and provider, limits the commands and checks the selected group before import. |
| Extract follow-ups from shared recordings | [Odoo's recording worker](../apps/odoo/addons/waveacross_workspace/recordings.py) rechecks the source and passes only approved lines to the existing local selector. The result stores line indices and a revision digest. The map resolves those references against the current body. A member confirms a private reminder through the recording route using the current organization and edit number. |
| Share a Tencent Meeting summary | The [Odoo portal](../apps/odoo/addons/waveacross_workspace/tencent_portal.py) and the workbench reuse [the CLI runner and recording parser](../apps/workbench/vendor_cli.py). The [source](../apps/odoo/addons/waveacross_workspace/tencent.py) owns the CLI profile. Both providers use the [shared recording lifecycle](../apps/odoo/addons/waveacross_workspace/recordings.py) for rechecks, withdrawal and reminders. | Each connection has a separate CLI profile. A member previews a recording and explicitly shares the title, start time and summary. Optional tasks and chapters stay in the private preview. Changed text requires a new confirmation. |
| Share Teams transcripts | [MSAL and Microsoft Graph](../apps/odoo/addons/waveacross_workspace/teams.py) use delegated access per membership. A scheduled scan checks calendar occurrences and transcript metadata. Preview resolves the join URL in Graph and reads timed cues. Only confirmed excerpts enter the shared timeline. Verification withdraws edits and pauses unreadable records. |
| Share a Zoom summary | [Zoom](../apps/odoo/addons/waveacross_workspace/zoom.py) keeps one rotating user grant per app. Each membership gets its own source, inbox and shares. | The [meeting preview](../apps/odoo/addons/waveacross_workspace/meet_portal.py) rechecks content before sharing. Alerts use summary creation time. The map uses meeting start time. See [configuration and retention](../apps/odoo/README.md#连接-zoom). |
| Share excerpts from Google Meet | Odoo's `google_account` handles OAuth. The [Meet reader](../apps/odoo/addons/waveacross_workspace/meet.py) uses the v2 conference, transcript and entry resources. | A member consents separately in each organization. The private preview combines transcript segments. Only selected, revalidated quotes enter the organization. Periodic checks read the selected entries by name. [Configuration and retention](../apps/odoo/README.md#连接-google-meet). |
| Discover private Meet transcripts | The [Meet adapter](../apps/odoo/addons/waveacross_workspace/meet.py) lists conferences with fixed time bounds and checks transcript states with a field mask. | Before preview the discovery job reads metadata only. Unfinished segments stay pending. The [private inbox](../apps/odoo/addons/waveacross_workspace/recording_alerts.py) sums both providers per organization. The workspace requests five rows and acknowledges the exact IDs displayed. The map receives counts. |
| Notify a member about a new Tencent Meeting summary | A [scheduled Odoo reader](../apps/odoo/addons/waveacross_workspace/recording_alerts.py) checks recording metadata. The [optional listener](../apps/odoo/tencent_events.py) uses the official CLI to wake the reader early. | One opt-in per membership and connection. Each CLI profile has a separate Linux event socket. The listener receives a boolean, and titles stay in the personal inbox. Recent and historical queries keep separate pagination tokens, bounds and page sizes. The scheduler commits after each page and checks membership again. Only a complete historical scan can remove missing titles. Opening a preview clears its unread title. Only the sharing action creates an organization source message. |
| Share a Feishu group with one organization | The [Odoo job](../apps/odoo/addons/waveacross_workspace/feishu.py) uses the same [Feishu reader](../apps/workbench/source_readers.py) as the workbench. A source stores its own window, page token and position in the older-message sweep. | Each organization needs a dedicated custom app. The owner confirms a group from the bot’s joined list. Only formal members can read the text. API errors suspend visibility until the next successful check. |
| Connect an internal public Slack channel | The [Socket Mode worker](../apps/odoo/slack_events/worker.py) owns the tokens. The organization owner chooses a channel from a recent bot membership snapshot. | [Odoo](../apps/odoo/addons/waveacross_workspace/slack.py) checks scope and consent time, applies edits in timestamp order and keeps tombstones for deletions. With owner approval, Odoo leases one history or reply page at a time. The worker releases the database connection before calling Slack. Page writes and cursor updates commit together. A new socket resets the scan to the latest consent boundary and hides covered quotes until verified. |
| Share a Telegram group with one organization | The [Bot API reader](../apps/odoo/addons/waveacross_workspace/telegram.py) runs under Odoo cron. The [source models](../apps/odoo/addons/waveacross_workspace/sources.py) update the bot offset and message rows in one PostgreSQL transaction. | Group selection requires a Telegram administrator. The organization owner confirms sharing. Only current formal members can read the text. The map appends new rows by ID and discards cached text after edits, withdrawal or a change of source. |
| Collect organization records in the background | [Connections](../apps/workbench/source_connections.py) manage consent. [Readers](../apps/workbench/source_readers.py) translate provider responses. [Feed](../apps/workbench/source_feed.py) coordinates local state. | A personal login cannot stand in for [tenant authorization](https://open.feishu.cn/document/server-docs/api-call-guide/calling-process/get-access-token). Keep cursors, revisions and withdrawals in the journal. |
| Change a source request in the browser | [Source API](../apps/web/source-api.js) handles same-origin fetch, scope, deadlines and JSON errors. [Source sync](../apps/web/source-sync.js) shares one pending poll across callers. | A scope conflict reloads the page. Never automatically replay a consent, submission or review after a timeout. |
| Connect a model | [Model connection](../apps/workbench/model_connection.py) shares provider request handling with the catalog. [Pi](../apps/workbench/pi-harness/) runs the optional draft workflow. | Keep provider credentials on the host. Check citations against the visible records and send drafts through review. |

The offline map opens from a local file. [The build](../apps/web/build.py) orders classic scripts and embeds them in one HTML document. [Index queries](../apps/web/atlas-index.js) use the bundled [D3 array operations](https://d3js.org/d3-array/bisect). Search, chat rendering and workspace forms have separate entry points. Edit those sources and rebuild the document.

[Spatial grouping](../apps/web/density.js) reuses city and organization lookups within the current time window. Each visible event retains its source slot as the cursor moves. A change of calendar revision or venue invalidates the slot. Counts, representative labels and the switch from individual cities to geographic cells use only places visible at the cursor. A change of member, organization or catalog invalidates the window.

### Library choices

- The browser needs cancellation, deadlines and explicit handling of writes. [AbortSignal](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal/any_static) and Fetch cover these operations. Adding [Ky](https://github.com/sindresorhus/ky) would require configuring its retry policy and shipping another dependency in every offline copy.
- The model catalog and completions use bounded synchronous reads through [http.client](https://docs.python.org/3/library/http.client.html). Revisit [HTTPX](https://www.python-httpx.org/) if connection pooling or async streaming becomes a requirement.
- The [optional Feishu worker](../apps/odoo/feishu_events/worker.py) uses the [official Python SDK](https://github.com/larksuite/oapi-sdk-python) for outbound WebSockets. One process per app writes through the Odoo ORM. The worker receives database and Feishu credentials and exposes no HTTP route. The portal image has no SDK dependency. Both delivery paths validate the current app binding and owner. A pushed message never advances the history cursor. A withdrawal arriving first leaves a bodyless marker scoped to that connection. Only the history reader can revise text or resume sharing after a failed check.

## Dependency boundaries

| Change | Source of versions | Verification |
| --- | --- | --- |
| Portal or database | [Compose image digests](../apps/odoo/compose.yaml) and addon manifests | Fresh install, native addon tests and two-organization acceptance. Test upgrades on a restored copy before using an existing volume. |
| Workbench | [Python requirements](../apps/workbench/requirements.txt) and optional [Pi lock](../apps/workbench/pi-harness/package-lock.json) | Python tests and a loopback Pi response |
| Personal connectors | [CLI lock](../apps/workbench/official-cli/package-lock.json) | Run the [Windows installer](../apps/workbench/install_official_tools.py) to check both executable versions. Browser tests use fixtures and require no vendor account. |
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
