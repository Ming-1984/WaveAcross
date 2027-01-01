# Testing WaveAcross

Run commands from the repository root. Use an isolated Python 3.12 environment. The npm suites use Node.js 24 and a locally installed Chrome. Set `CHROME_PATH` to override the executable for JavaScript tests.

## Workbench and offline bundle

```sh
python -m pip install -r apps/workbench/requirements.txt -r tests/browser/legacy/requirements.txt
python -m unittest discover -s apps/workbench -p "test_*.py"
python apps/web/build.py --check
```

The Python tests live beside the workbench modules. Odoo discovers its own tests under each addon's `tests/` directory. Cross-process checks live here.

The command above installs Werkzeug for legacy login tests only. The local workbench accepts a single operator. Its member routes go to Odoo. The retired password, invitation and second-browser approval handlers live in [the browser fixture](browser/legacy/handler.py). Only the fixture injects this handler. It requires a temporary database and an ephemeral port, and cannot serve governed rooms. Run `node tests/browser/browser-access.cjs` and `node tests/browser/member-organizations.cjs` from the repository root to exercise old clients separately.

## Chrome

```sh
npm ci --prefix tests/browser --ignore-scripts
npm test --prefix tests/browser
npm run test:calendar --prefix tests/browser
```

The same fixture loads the shipped Pi Agent Core bundle with mock chooser and read responses. It checks explicit single-organization selection, cancellation, retry and invalidation on an unchanged directory. Native Odoo tests cover a version change, revocation during model selection, a revoked tool request and edited or disconnected sources.

To run the real model path, add `--summary-model qwen2.5:0.5b` to the isolated Odoo launcher command below. The two-organization browser test then asks about a published finding after an independent review, checks the linked Discuss quote and opens its meeting preview. CI without a provisioned model exercises the fixture and native tests only.

The portal fixture builds the member map with `python apps/web/build.py --member`. Set `PYTHON` to a Python executable if needed. It checks that the local credential dialog, ICS importer and workbench clients are absent. The portal test also checks the authenticated response from Odoo.

The first suite covers a fresh workspace, map navigation, mock portal responses, the message composer and small screens. Activity tests check scheduled and live records, playback, clusters and reduced motion at 320, 390 and 1440 px. The calendar suite covers time zones, import revisions, cancellations, map positioning and timeline controls. Run `node tests/browser/atlas-stress.cjs` for up to 100,000 synthetic records or append `--baseline` for a short run. Measurements go to `test-results/atlas/`.

Run `node tests/browser/atlas-distributions.cjs` to compare a city-heavy workload with 100,000 distinct coordinates. The script reports cold draw, rotation, drill-down and 11 replay steps per viewport in `distributions.json`. Compare builds serially on the same host. Activity tests also move the cursor backward across the 1,800-place grouping threshold and check zoom, calendar updates, organization filters and missing locations.

## Pi, sources and MCP

```sh
npm ci --prefix apps/workbench/pi-harness --ignore-scripts
python tests/integration/pi-official-receipt.py
npm run test:connections --prefix tests/browser
npm run test:sources --prefix tests/browser
python -m pip install -r apps/mcp/requirements.txt
python tests/integration/snapshot-mcp.py
```

The Pi SDK communicates with a loopback model fixture. `test:connections` checks the browser request contract, connection lifecycle, personal CLI flows and model isolation. `test:sources` covers consent, journal recovery and automatic drafts. Both suites simulate provider responses. They do not exercise a live tenant. Files under `browser/legacy/` exercise old client contracts in disposable rooms and stay out of the application bundle. The snapshot test uses 1,000 generated meetings.

## Odoo 20

The portal check includes an edition migration rehearsal. It requires the QA container, port and mounted source database to match. The fixture includes a journal-linked organization, a withdrawn topic, a removed excerpt and two versions. Compare the current SQLite projection and Odoo detail for every version. A receipt without a matching live grant must have an empty name, location and excerpt. Its private reference survives the round trip. The Feishu tests cover a matching group and message, a changed group, a revised message and loss of access. A new transaction verifies the ledger count is unchanged after rollback. PostgreSQL sequences can advance. The test loads the selected QA records into memory and must not be used for a production cutover.

With browser checks enabled, a second step commits a handoff for one synthetic organization created during this run. It first verifies refusal while a receipt is still linked. The fixture author explicitly retracts the remaining synthetic excerpt, then freezes SQLite edits. Chrome saves and publishes v3 in Odoo and opens v2. The test checks the map, weekly brief, Agent, MCP when enabled and membership revocation. The next run skips frozen organizations. Keep the QA database and SQLite volume together.

[Native publication checks](../apps/odoo/verify_editions.py) use a third organization without a SQLite library. At 320, 390 and 1280 CSS pixels, check the reviewer form and confirm ordinary members cannot manage editions. Publish a first edition, load its card and digest, withdraw it and retry the old links and cached list. Withhold the first excerpt in the migrated organization separately and verify its source link disappears. The browser uses synthetic accounts on real Odoo and PostgreSQL.

[The native portal replay](../apps/odoo/verify_native.py) keeps the submitter’s map open while another member saves and publishes a revision from a Discuss message. It checks the workspace link, the source excerpt and explicit acknowledgement on a second tab. [Source tests](../apps/odoo/addons/waveacross_workspace/tests/test_sources.py) exercise supersession, stale actions, independent review, source edits, feed loss and membership withdrawal.

### Public example

Run `node docs/site/build.mjs` and `node tests/browser/site.cjs` after installing the browser dependencies. Set `WA_SITE_URL=https://ming-1984.github.io/WaveAcross/` for Pages and `WA_SITE_SHOTS` for screenshots. The checks cover both languages, short screens, source links, keyboard focus, history, delayed imagery and navigation without JavaScript. Language continuity and the current step announcement use `story.js`. The globe also supports drag, wheel, keyboard and touch. The optional screenshots include a 1200 × 630 share card rendered from the same page.

[The isolated replay](integration/website-story.py) checks the eight-hour plan, the observing offer, the invitation and personal reminder, the supplemental log, and the two citations returned to Pi. It uses synthetic vendor records and a fixed recap response. CI checks the tool output without running inference. Refresh the two public Pi captures only from these test records. In the signed-in map ask the question in each fixture, expand the citations and capture just the assistant message body for each language. Check the finding and both quotes. Exclude account details, links to private workspaces and unrelated messages.

[The Discuss check](../apps/odoo/verify_calls.py) takes a meeting quote through independent review, edits a proposed revision and checks the saved draft at 320, 390 and 1280 CSS pixels. It reloads the reviewer and submitter pages and verifies that the public finding is unchanged. [Source tests](../apps/odoo/addons/waveacross_workspace/tests/test_sources.py) cover concurrent edits, new topic versions, withdrawn evidence, stopped feeds and changes to the original message.

[Database recovery](../apps/odoo/verify_restore.py) follows the browser check on a disposable QA project. Keep the test data small and stop concurrent edits. The test restores a PostgreSQL archive into a network-isolated container using the same image and compares organizations, memberships, editions, drafts, meetings and follow-ups. The SQLite copy stays in memory. Every frozen organization must reject writes and have a corresponding PostgreSQL ledger. The test compares the file-backed attachment index with the restored database. It restores referenced files into a temporary directory and checks every attachment's size and content identifier. Shared files are written once. This covers a single recovery point in the standard Odoo filestore. External storage and changes to access rights or withdrawals after the backup require separate checks.

The [native portal test](../apps/odoo/verify_native.py) runs before the mixed-version fixture. It checks that the deployment has no publication service or source mount, then starts a Discuss room on a published edition. It checks the citation form at 320, 390 and 1280 CSS pixels and submits a Discuss comment as a test result at 390 px. A second account reviews it. The test verifies the original finding, map reference, weekly brief, private reminder and stdio MCP access. Withdrawing the topic removes it from the map, brief and MCP. The workflow then bumps the workspace patch version in a disposable checkout, verifies the installed database version, and checks that the next launch keeps both container IDs. Use a separate empty QA project with the default launcher and no legacy flags. Omit `--source-db` when restoring this project.

The [Discuss tests](../apps/odoo/addons/waveacross_workspace/tests/test_calls.py) cover stale proposals, duplicate publication and withholding. The [recording tests](../apps/odoo/addons/waveacross_workspace/tests/test_recordings.py) follow a first edition and two corrections through the ledger, map origins and digest. They replace inference and external providers with fixed responses. For a live model check, enable `--summary-model qwen2.5:0.5b --call-recaps` on the isolated portal. Start a new room, post one observation and a follow-up in Discuss, then end the call. Sign in as a separate reviewer. Check the four suggested fields, publish, follow the citation and edit the original message. Check that the old observation disappears from the topic, directory and weekly digest.

Run the [Odoo workflow](../.github/workflows/odoo.yml) for native addon tests and the browser, HTTP and stdio checks. Its GitHub-hosted runner starts with empty volumes. To reproduce the portal check locally, use an unused project name, directory, network and port. The following commands use Bash and Docker Compose v2.

```sh
python -m pip install -r apps/mcp/requirements.txt -r tests/integration/requirements.txt
export WA_SUBNET_PREFIX=10.239.201
state=$(mktemp -d)
project=waveacross-governance-qa-$(date +%s)
python apps/odoo/launch.py --project "$project" --state-dir "$state" --port 18979 --legacy-publications
python apps/odoo/verify_portal.py --container "$project-odoo-1" --port 18979 \
  --source-db "$state/source/rooms.sqlite3" --browser-check --mcp-python "$(command -v python)"
python apps/odoo/verify_restore.py --container "$project-odoo-1" --port 18979 --source-db "$state/source/rooms.sqlite3"
# Optional SDK test. The Feishu configuration must be empty.
export WA_STATE_DIR="$state" WA_SOURCE_DIR="$state/source" WA_ODOO_PORT=18979
docker compose -p "$project" -f apps/odoo/compose.yaml --profile feishu-events run \
  --rm --no-deps --build -T --entrypoint python3 \
  -v "$PWD/apps/odoo/feishu_events/verify.py:/opt/events/verify.py:ro" feishu-events -B /opt/events/verify.py
# Slack Web API and Socket Mode. The loopback server is test-only.
docker compose -p "$project" -f apps/odoo/compose.yaml --profile slack-events run \
  --rm --no-deps --build -T --entrypoint sh \
  -v "$PWD/apps/odoo/slack_events/verify.py:/opt/events/verify.py:ro" slack-events -ec \
  'python3 -m pip install -q --target /tmp/qa websockets==15.0.1 && PYTHONPATH=/tmp/qa:$PYTHONPATH python3 -B /opt/events/verify.py'
# Optional Tencent Meeting test. Two command-line fixtures without a Tencent account.
docker compose -p "$project" -f apps/odoo/compose.yaml --profile tencent-events run \
  --rm --no-deps -T --entrypoint python3 \
  -v "$PWD/apps/odoo/verify_tencent_events.py:/opt/events/verify.py:ro" tencent-events -B /opt/events/verify.py
python apps/odoo/launch.py --project "$project" --state-dir "$state" --port 18979 --stop
```

The [call check](../apps/odoo/verify_calls.py) starts two Chrome processes with virtual cameras, microphones and locations. Windows feeds a temporary moving test pattern to Chrome’s native virtual camera. It joins through the member map, verifies chat in the meeting record and checks that both native channel URLs stop working after closure. It follows a quote back to the original comment, sets a reminder, verifies isolation from a peer and another organization, then cancels it through the map assistant.

The [call tests](../apps/odoo/addons/waveacross_workspace/tests/test_calls.py) use fixed model replies to check source selection, edits, deletion and invalid responses. To exercise Ollama, run the isolated stack with `--summary-model qwen2.5:0.5b --call-recaps` and use synthetic messages only. End a new call and follow the source links after the background job finishes. CI does not download the model.

The portal test submits a meeting comment alongside a manual report. A second member follows the review inbox back to Discuss and confirms the citation. It checks rejection of a different organization and an obsolete version. For an optional local retrieval test, add `--topic-matching` to the isolated start command above. Publish unrelated topics, select a related meeting comment and request matching. Verify that no classification or submission occurs without a member choice.

Both participants enter with video enabled. On each side check that [encoded frames](https://developer.mozilla.org/en-US/docs/Web/API/RTCOutboundRtpStreamStats/framesEncoded), [decoded frames and audio samples](https://developer.mozilla.org/en-US/docs/Web/API/RTCInboundRtpStreamStats) advance and that two live videos render. Inject a missing device in the lobby and during a call. End one camera track and remove the video input from the simulated device list while audio continues. Restore it through a device change event and verify that the camera stays off. Verify recovery through the camera button and repeat the media checks after each interruption. A deliberate camera stop should show no warning. This is a loopback test. Run a separate deployment check with real phones, networks and devices before rollout.

The [WebSocket check](../apps/odoo/feishu_events/verify.py) runs the official SDK against a loopback server and rolls back the ORM transaction. It forces a reconnect and checks private chats, unrelated apps and groups, replay, recall and disconnection. Append `--messages 1000` for sequential deliveries. The reported acknowledgment times include the ORM flush and exclude commit, WAN latency and browser rendering.

The [listener check](../apps/odoo/verify_tencent_events.py) runs a temporary executable with two isolated profile directories using the optional receiver image. It checks CLI arguments, private directories, filtering and process shutdown. The native tests separately cover paged recovery, read markers, duplicate events, membership loss and private access. A 1,000-record fixture advances the clock through nine scheduling intervals, injects a new recording during an unfinished sweep and checks that the older pages do not remove it. Other cases cover resuming a pre-upgrade token, backoff, coalescing repeated events and ignoring a superseded query. This tests scheduling decisions without measuring vendor latency. For a live check use an approved account, enable [personal notifications](../apps/odoo/README.md#新纪要提醒), and record a new test meeting. Verify that the badge leads to the correct organization, that a peer sees nothing before sharing, and that stopping the listener still allows a later recording to arrive by scheduled sync.

The [Tencent Meeting tests](../apps/odoo/addons/waveacross_workspace/tests/test_recordings.py) use the Odoo database and HTTP stack with substitute provider responses. They cover private fields, missing timestamps, stale previews and disconnect forms, duplicate shares, revalidation and revocation. The [map test](browser/governed-map.cjs) checks both projections at 390 px and removes the preview and reminder after withdrawal. To verify the [optional installation](../apps/odoo/README.md#连接腾讯会议), repeat the same launch command with `--tencent-meeting` and run `/opt/waveacross/tools/tmeet -V` in the Odoo container. This checks installation only. Use a separate approved account to verify the vendor sign-in, actual recording fields and revocation.

The [Feishu tests](../apps/odoo/addons/waveacross_workspace/tests/test_feishu.py) replace the upstream HTTP responses. They exercise the joined-group picker, duplicate names, tenant binding changes, independent group failures, paginated retries, edits, recalls and the older-message sweep. Run the portal check with an empty Feishu configuration. For a separate live check, use the [Feishu setup](../apps/odoo/README.md#连接飞书群) in an approved test group. Verify that the owner can manage the connection without reading messages, another organization sees no message, a member can cite a new message and a recall removes the quote after synchronization.

The [Telegram tests](../apps/odoo/addons/waveacross_workspace/tests/test_sources.py) replace the remote Bot API with fixtures and exercise the Odoo form, cron cursor, edits, channel loss and suspension. Leave the QA bot unconfigured. The portal check verifies that organization ownership alone grants no message access. The [map test](browser/governed-map.cjs) checks incremental reads, search, chat, the citation link and its removal against local HTTP responses.

The native tests cover consent per group, a source older than the latest 30 messages, independent review, edits within the same second, administrator removal in a quiet group and withdrawal on disconnection. To check an authorized live group, post a unique test sentence after approval. Open the message from map search, submit it against a published topic, and review from a second member’s inbox. Follow the citation to the source. Edit the original, wait for synchronization and reload the topic in both sessions. Verify that neither the old text nor the reviewer note is visible. For a deletion, also remove the local copy in the portal. Ordinary group deletions do not arrive as Bot API updates.

The verifier writes test accounts, invitations and research material. It checks the project prefix, published port and source mount. It exercises real Odoo sessions and MCP reads with two organizations. Tencent Meeting, Google Meet and Feishu replies are fixtures. Stopping the stack retains the test volumes and state directory. Keep them together if you want to restart it.

The portal browser check sets seven reminders in one organization and follows both page links at 320, 390 and 1280 CSS pixels. It checks that the other organization has no reminders, withdraws all six topics on the first page and cancels the final reminder before reopening the old page. The publication reader tests cover titles beyond the first research page, current versions, withdrawals and cross-organization filtering.

### Member app

[Installation checks](../apps/odoo/verify_install.py) verify that the public manifest, icons and launch paths contain no organization selection. Every shortcut requires login. The browser suite uses a temporary regular Chrome profile to check installability. It injects a dismissal event and a standalone display-mode query to test Odoo’s menu without installing an OS shortcut. These two interactions are simulated.

For device acceptance, serve the portal over HTTPS. Install from an organization-specific view, quit, reopen from the home screen and check that the unfiltered map opens. Sign out and repeat with an application shortcut. Verify that login precedes access and that revoked organizations stay absent. Repeat in iPhone Safari and Android Chrome.

### Topic invitations

With `--browser-check`, [two Chrome sessions](../apps/odoo/verify_contacts.py) open a topic, find a volunteer from the map, exchange an invitation, start and close a Discuss room and return from the record. The test also checks an older publication, a second organization and 320/390 px layouts. [Model tests](../apps/odoo/addons/waveacross_workspace/tests/test_contacts.py) cover third-party visibility, reciprocal invites, withdrawal, revocation and reuse of the same room.

The [map fixture](browser/governed-map.cjs) puts the same topic in two organizations and opens the sixth meeting at 320 CSS pixels. It checks keyboard focus on return, missing locations, the replay cutoff, and an edit arriving before the updated list of approved citations. The Odoo browser check follows the same navigation from a topic brief and a volunteer search at 390 and 1280 CSS pixels. Native tests check deletion of a Discuss message, disconnection of a source and third-party visibility of a meeting linked to an invitation.

The browser fixture exercises a selected organization, a withdrawn offer, a changed publication and a revoked membership. To check the optional embedding service, start an isolated portal with `--topic-matching` alone. Publish two topics about battery life and cold starts. Offer to discuss battery life only. Ask who can help test cold starts and select the organization. Verify the answer stays with cold starts and shows no volunteers. Repeat with the correct topic on the second page. Withdraw an offer or publish a new version while the model runs. Check that stale counts and recommendations disappear. The CI fixture simulates inference responses and requires no model download.

### Slack

The [SDK check](../apps/odoo/slack_events/verify.py) uses loopback HTTP and WebSocket servers. It checks two pages of joined channels, workspace and bot filters, acknowledgment only after the handler returns, history and reply requests, and HTTP 429 retry timing. [Odoo tests](../apps/odoo/addons/waveacross_workspace/tests/test_slack.py) cover owner consent, same-second edits, stale permissions, cursor recovery, partial pages, delayed responses after opt-out, replay after deletion, binding removal and disconnect.

To check a real installation, use a [dedicated internal app](../apps/odoo/README.md#连接-slack-频道) and two consenting test channels. Connect one channel to organization A. Send distinct text to each. A member should find only the selected message in A and neither message in B. Edit it, submit the updated quote for review, then delete the original. Verify that the map and review both stop showing the text. With recovery enabled, stop only the Slack worker. Post a new message and reply, edit another and delete a previously quoted message. Restart the worker. Check the new text and edit against Slack. Record any reply restrictions. A missing quote must stay hidden without being marked deleted solely on the basis of a missing history row. Verify that nothing predating consent appears. Disable recovery and confirm live events still arrive. Remove the bot and check the next directory refresh.

### Shared meeting cards

[Discuss tests](../apps/odoo/addons/waveacross_workspace/tests/test_calls.py) check edits, deletion, disabled recaps, a full page of expired references, repeat submissions, wrong-organization forms and manual reminders. The governed map fixture combines one Discuss action and one external summary, then changes the quote before the member confirms it. It checks the link to the original comment and removes both the action and supporting point after a conflict.

The change feed tests cover repeated edits, an append alongside an edit, generated cards, withdrawals, unavailable sources, an expired change window and oversized updates. The browser fixture checks replacement by ID and interrupts a full read with another edit. For a local transfer measurement, start with the 10,000 records below, edit one excerpt, refresh the map and count the response body bytes for both messages and changes. Edit again between the directory and changes requests. Check that all 10,000 rows remain visible with the latest text and an unchanged poll transfers no message bodies.

The map pagination tests cover invalid limits, an empty page and a large Chinese transcript between two short records. To compare request counts, use an isolated Odoo database with 10,000 short, approved excerpts in one organization and none in another. Run the map at 390 and 1440 CSS pixels with the same records, alternating the messages query limit between 100 and 1,000. Count successful messages responses until all records arrive, ask for 会后跟进 and check that only the first six suggestions appear. Longer excerpts can require additional requests.

The [recording tests](../apps/odoo/addons/waveacross_workspace/tests/test_recordings.py) cover consent, queued withdrawal, invalid model replies, reprocessing, changed excerpts, reminder scope and membership loss. The [governed map test](browser/governed-map.cjs) uses the bundled map and simulated HTTP. It cancels a reminder from the assistant, recreates it on the meeting preview and checks the old suggestion after withdrawal. The Odoo tests separately exercise the HTTP responses for a stale edit, another organization and a valid reminder.

### Microsoft Teams

Append `--teams` to the disposable portal launch command. The [addon tests](../apps/odoo/addons/waveacross_workspace/tests/test_teams.py) run the official MSAL client with local discovery and token responses. They cover scope selection, the account cache, calendar filtering, a recurring join link, pagination boundaries, throttling, private alerts, quote changes and consent expiry. CI checks the optional imports before the tests.

For a [tenant check](../apps/odoo/README.md#连接-microsoft-teams), use an approved work or school test account and two occurrences of a scheduled meeting. Verify the default calendar returns the join link under basic read access. Check both speaker policies, transcript timestamps, a late transcript, an inaccessible meeting, a reschedule and a cancelled meeting. Verify automatic renewal, a rejected renewal and delayed provider revocation. Confirm that only the selected excerpts reach another member, then disconnect and reopen the old map link. Keep the callback query, meeting links and transcript body out of test artifacts.

### Zoom

[Zoom tests](../apps/odoo/addons/waveacross_workspace/tests/test_zoom.py) use synthetic user grants and API replies. They cover callback state, public and confidential clients, token renewal and refusal, a late summary, repeated page tokens, meeting instance encoding, private excerpts and source changes.

For a live check, [configure a user-level app](../apps/odoo/README.md#连接-zoom). Use two organizations and a consenting host with AI Companion enabled. Connect from A, enable reminders, then host a meeting. Compare the meeting start and summary creation times. Only the host should see the new inbox item. Choose one line and check the shared preview as another member. Open the map from the recording. It should select the original date and label the excerpt as an AI summary. Link B without copying the share. Disconnect A and check the old map link, the reminder and B's independent connection. Disconnect B and verify that the local grant is gone.

### Google Meet

[Odoo tests](../apps/odoo/addons/waveacross_workspace/tests/test_meet.py) use synthetic consent and Meet data. They check a cancelled or repeated callback, private previews, transcript segments and pagination, a changed preview, explicit selection, rechecks and removal. Model suggestions use a test response.

For a live check, [configure a dedicated Google test client](../apps/odoo/README.md#连接-google-meet). Use a consented meeting with two transcript segments and a second meeting without transcription. Compare the timestamps with Google Meet. Keep one quote private and share another. Check the map and topic citation as a peer, then switch organizations and verify the entry is absent. Revoke access in Google, wait for a scheduled recheck and verify that the quote disappears. Disconnect in the workspace and verify that the reminder and the connection are gone.

The private inbox tests cover metadata-only polling, a delayed transcript segment, a single inaccessible conference, rate limits, two providers on one membership, pagination and a stale mark-read form. A 1,000-conference test advances the clock and verifies that the next recent conference gets checked before the historical backlog drains. For an authorized live test, enable alerts before starting a transcribed meeting. Verify that an earlier meeting does not notify, that the map shows a private count after processing, and that opening the transcript clears just its alert. Disable Meet alerts and check that Tencent notices remain.

### Evaluate meeting and chat recommendations

Set `ODOO_CONTAINER` to a local test container with the BGE-M3 service enabled. From the repository root, run the 32 labeled Chinese and English messages through the installed evidence ranker.

```sh
docker exec -i "$ODOO_CONTAINER" env PYTHONPATH=/mnt/extra-addons/waveacross_workspace:/opt/waveacross/python python3 - < tests/integration/evidence-ranking.py
```

Each JSON line records the expected topic, the actual suggestion and elapsed seconds. A null topic means abstain. Compare direct observations and indirect descriptions separately. The runner uses an isolated vector cache and does not open a database connection.
