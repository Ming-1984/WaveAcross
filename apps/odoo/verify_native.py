"""Exercise the member workflow against an isolated, PostgreSQL-only QA portal."""
import argparse
import asyncio
from concurrent.futures import ThreadPoolExecutor
import os
from pathlib import Path
import secrets
import subprocess
import sys
from uuid import uuid4

from lxml import html
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from playwright.sync_api import expect, sync_playwright
import requests

from verify_members import csrf, seed
from verify_publications import check_qa


async def verify_agent(port, member, token, topic, version):
    adapter = Path(__file__).resolve().parents[1] / "mcp" / "odoo_server.py"
    env = dict(os.environ, OM_ODOO_MEMBERSHIP=str(member), OM_ODOO_PORT=str(port), OM_ODOO_AGENT_TOKEN=token)
    async with stdio_client(StdioServerParameters(command=sys.executable, args=[str(adapter)], env=env)) as pipes:
        async with ClientSession(*pipes) as agent:
            await agent.initialize()
            tools = (await agent.list_tools()).tools
            assert {t.name for t in tools} == {"list_published_research", "get_topic", "get_evidence", "search_topics", "list_my_updates"}
            assert all(t.annotations.read_only_hint for t in tools)
            restricted = await agent.call_tool("list_my_updates", {})
            assert restricted.is_error and "403" in restricted.content[0].text
            visible = bool(version)
            result = await agent.call_tool("list_published_research", {})
            assert not result.is_error
            assert [r["topic"] for r in result.structured_content["items"]] == ([topic] if visible else [])
            found = await agent.call_tool("search_topics", {"query": "样机 复盘"})
            assert not found.is_error
            hits = found.structured_content["items"]
            assert [r["topic"] for r in hits] == ([topic] if visible else [])
            assert all(set(r) == {"topic", "version", "title", "href"} for r in hits)
            detail = await agent.call_tool("get_topic", {"topic": topic, "compare": True})
            assert detail.is_error == (not visible)
            if visible:
                assert detail.structured_content["version"] == version
                diff = detail.structured_content["comparison"]
                if version == 1:
                    assert diff is None
                else:
                    assert diff["version"] == version - 1 and diff["href"].endswith("?version=1")
                    assert diff["fields"] and all(row["before"] != row["after"] for row in diff["fields"])
                since = await agent.call_tool("get_topic", {"topic": topic, "compare_from": 1})
                assert not since.is_error and since.structured_content["comparison"] == diff
                same = await agent.call_tool("get_topic", {"topic": topic, "compare_from": version})
                assert not same.is_error and same.structured_content["comparison"] is None
                future = await agent.call_tool("get_topic", {"topic": topic, "compare_from": version + 1})
                assert future.is_error and not future.structured_content
                sources = await agent.call_tool("get_evidence", {"topic": topic})
                assert not sources.is_error
                assert sources.structured_content["needs_review"] is detail.structured_content["needs_review"]
                assert "finding" not in sources.structured_content


def review_result(browser, page, url, base, peer, observation, screenshots):
    """Use the original Discuss message. The reviewer signs in separately."""
    page.locator(".wa-chat-line").filter(has_text=observation).get_by_text("关联议题").click()
    form = page.locator("#cite form").filter(has_text="上周样机续航复盘")
    expect(form).to_contain_text("本次会议议题")
    expect(form.locator("[name=discussion]")).to_have_value("1")
    expect(form.locator("[name=kind]")).to_have_value("")
    expect(form).to_contain_text("同一台样机在室温轻负载下再测一次")
    expect(form.locator("[name=claim]")).not_to_be_checked()
    form.locator("[name=claim]").check()
    form.locator("select").select_option("challenge")
    for width in (320, 1280, 390):
        page.set_viewport_size({"width": width, "height": 844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if screenshots:
            page.screenshot(path=str(screenshots / f"{width}-原文复测.png"), full_page=True)
    form.locator("[value=cite]").click()
    expect(page.locator("#verification")).to_contain_text("已提交复测结果")
    expect(page.locator("#verification article")).to_have_count(1)
    expect(page.locator("#submit-test")).to_have_count(0)
    ctx = browser.new_context(viewport={"width": 1280, "height": 900})
    ctx.add_cookies([{"name": "session_id", "value": peer.cookies["session_id"], "url": base}])
    reviewer = ctx.new_page()
    reviewer.goto(url + "#verification")
    evidence = reviewer.locator("#verification article")
    expect(evidence).to_contain_text(observation)
    expect(evidence).to_contain_text("复测结果")
    evidence.locator("[name=note]").fill("同为室温、轻负载，第二次记录不足八小时。")
    if screenshots:
        reviewer.screenshot(path=str(screenshots / "1280-独立复核.png"), full_page=True)
    evidence.locator("[value=accept]").click()
    expect(evidence).to_contain_text("起草修订")
    expect(reviewer.locator("p.lead").first).to_have_text("室温下连续运行八小时")
    page.reload()
    expect(page.locator("#verification")).to_contain_text("已复核")
    expect(page.locator("[value=claim]")).to_have_count(0)
    print("One Discuss message submitted as the claimed test result, independently reviewed, edition unchanged.")
    return reviewer


def verify_conditions(browser, author, reviewer, analyst, url, root, org, call, text, screenshots):
    """Only the active third participant gets the new comparison."""
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    ctx.add_cookies([{"name": "session_id", "value": analyst.cookies["session_id"], "url": root.split("/my/")[0]}])
    viewer = ctx.new_page()
    viewer.goto(url)
    viewer.locator("button[value=claim]").click()
    expect(viewer.locator("button[value=release]")).to_be_visible()
    author.locator("#contacts button[value=open]").click()
    expect(author.locator("#contacts summary").filter(has_text="已开放交流")).to_be_visible()
    author.goto(f"{root}/calls/{call}")
    author.locator(".wa-chat-line").filter(has_text=text).get_by_text("关联议题").click()
    form = author.locator("#cite form").filter(has_text="上周样机续航复盘")
    form.locator("select").select_option("conditions")
    form.locator("[value=cite]").click()
    expect(author.locator("#verification")).to_contain_text(text)
    reviewer.goto(url)
    report = reviewer.locator("#verification article").filter(has_text=text)
    report.locator("[name=note]").fill("低温与室温不同，需在相同条件下复测。")
    report.locator("[value=accept]").click()
    expect(report).to_contain_text("补充测试条件")
    viewer.goto(f"{root}/map?org={org}")
    viewer.wait_for_function("window.memberMapFindings?.some(f => f.comparisons?.[0]?.canDiscuss)")
    assert viewer.evaluate("memberMapFindings.every(f => !f.challenges?.length)")
    entry = viewer.locator("#wa-updates-entry")
    expect(entry).to_have_attribute("aria-label", "组织动态，1 条条件差异")
    atlas = viewer.frame_locator("#atlas")
    expect(atlas.locator("[data-activity=comparison]").first).to_be_visible()
    if screenshots:
        viewer.screenshot(path=str(screenshots / "390-地图标记.png"))
    pin = atlas.locator("[data-map-caption]")
    expect(pin).to_contain_text("柏林")
    expect(pin).to_contain_text("核对条件")
    expect(pin).to_contain_text("上周样机续航复盘")
    pin.click()
    expect(atlas.locator("#panel .event-topic")).to_contain_text("提交人愿意交流")
    expect(atlas.locator("#panel h1")).to_have_text("上周样机续航复盘")
    if screenshots:
        viewer.screenshot(path=str(screenshots / "390-单点预览.png"))
    atlas.locator("#panel [data-act=close]").click()
    atlas.locator("#utterance").click()
    atlas.get_by_role("button", name="1 条条件差异").click()
    answer = atlas.locator("#messages")
    expect(answer).to_contain_text("原判断仍保留")
    expect(pin).to_be_hidden()
    expect(answer).to_contain_text("提交人愿意交流")
    expect(atlas.locator('#quick-actions [data-question="谁愿意交流"]')).to_have_count(0)
    if screenshots:
        viewer.screenshot(path=str(screenshots / "390-条件差异.png"))
    entry.click()
    viewer.locator('#atlas-updates a[href$="#challenge-inbox"]').click()
    link = viewer.locator("#challenge-inbox .wa-challenge")
    expect(link).to_contain_text("1 条条件差异")
    expect(link).not_to_contain_text("新反例")
    expect(link.locator(".wa-comparison")).to_have_css("color", "rgb(49, 93, 151)")
    for width in (320, 1280, 390):
        viewer.set_viewport_size({"width": width, "height": 844})
        assert viewer.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if screenshots:
            viewer.screenshot(path=str(screenshots / f"{width}-核对条件.png"))
    link.click()
    article = viewer.locator("#verification article:target")
    expect(article).to_contain_text(text)
    expect(article).to_contain_text("核对条件")
    expect(article).to_contain_text("提交了这条记录，愿意讨论本版议题")
    # A contact already suggested beside a live source must also be
    # reachable when the visitor enters through Pi's general people link.
    report = article.get_attribute("id")
    viewer.goto(viewer.url.partition("#")[0] + "#contacts")
    viewer.locator(f'#contacts a[href="#{report}"]').click()
    expect(article).to_contain_text(text)
    author.goto(url)
    expect(author.locator("#contacts button[value=accept]")).to_have_count(0)
    if screenshots:
        viewer.screenshot(path=str(screenshots / "390-核对原文.png"))
    article.get_by_role("button", name="邀请一起核对").click()
    expect(viewer.locator("#contacts button[value=cancel]")).to_be_visible()
    author.reload()
    expect(author.locator("#contacts button[value=accept]")).to_be_visible()
    viewer.locator("#followup button[value=day]").click()
    expect(viewer.locator("#followup button[value=clear]")).to_be_visible()
    viewer.goto(f"{root}/workspace?org={org}")
    expect(viewer.locator("#challenge-inbox")).to_have_count(0)
    print("Condition change surfaced separately, opt-in invitation confirmed, reminder set.")


def verify_adoption(author, reviewer, url, root, org, screenshots):
    """Publish from a live Discuss record while the submitter keeps the map open."""
    author.goto(url)
    author.locator("#followup button[value=revision]").click()
    expect(author.locator("#followup")).to_contain_text("等待新版发布")
    author.goto(f"{root}/map?org={org}")
    author.wait_for_function("window.memberMapFindingsReady && window.memberMapFindings.length === 1")
    assert author.evaluate("memberMapFindings[0].followup.after_version === 1 && !memberMapFindings[0].followup.ready")
    assert author.evaluate("!memberMapFindings[0].contribution")
    reviewer.goto(url)
    draft = reviewer.locator("details.wa-draft").filter(has_text="补充测试条件")
    draft.locator("summary").first.click()
    draft.locator("button[value=save_revision]").click()
    expect(reviewer.locator("#followup button[value=revision]")).to_be_visible()
    publish = reviewer.locator("details.wa-draft[open] .wa-publish")
    publish.locator("summary").click()
    publish.locator("input[name=confirm_publish]").check()
    publish.locator("button[value=publish_revision]").click()
    expect(reviewer.locator("#edition-changes")).to_be_visible()
    expect(reviewer.locator("#contribution")).to_have_count(0)
    entry = author.locator("#wa-updates-entry")
    expect(entry).to_have_attribute("aria-label", "组织动态，1 项提交已被新版采用", timeout=20000)
    entry.click()
    contribution = author.locator('#atlas-updates a[href$="#contribution-inbox"]')
    expect(contribution).to_have_attribute("href", f"/my/waveacross/workspace?org={org}#contribution-inbox")
    desk = author.context.new_page()
    desk.goto(contribution.evaluate("link => link.href"))
    author.locator("#atlas-updates .btn-close").click()
    author.wait_for_function("memberMapFindings[0]?.version === 2 && memberMapFindings[0]?.followup?.ready")
    expect(desk.locator("#my-reminders")).to_contain_text("新版已发布")
    atlas = author.frame_locator("#atlas")
    atlas.locator("#utterance").click()
    atlas.locator('#quick-actions [data-question="我的提醒"]').click()
    change = atlas.locator('#messages [data-pi-revision="1"]')
    expect(change).to_have_text("查看变化 · v1 → v2")
    change.press("Enter")
    expect(atlas.locator("#messages .pi-change").first).to_be_visible()
    assert atlas.locator("#messages").evaluate("""el => {
        const answer = el.querySelector('vaadin-message:last-child');
        return answer.getBoundingClientRect().top >= el.getBoundingClientRect().top;
    }""")
    expect(atlas.locator('#messages a[href$="?version=1"]')).to_have_text("查看 v1 全文 ↗")
    expect(atlas.locator("#messages .reply-quote").first).to_contain_text("5°C")
    if screenshots:
        author.screenshot(path=str(screenshots / "地图-新版依据.png"))
    link = desk.locator("#contribution-inbox a")
    expect(link).to_have_count(1)
    expect(link).to_contain_text("v2 已采用你提交的资料")
    for width in (320, 390, 1280):
        desk.set_viewport_size({"width": width, "height": 844})
        assert desk.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if screenshots:
            desk.screenshot(path=str(screenshots / f"{width}-采纳提醒.png"))
    link.click()
    receipt = desk.locator("#contribution")
    expect(receipt).to_be_visible()
    desk.reload()
    expect(receipt).to_be_visible()
    desk.set_viewport_size({"width": 390, "height": 844})
    assert desk.evaluate("document.documentElement.scrollWidth <= innerWidth")
    if screenshots:
        desk.screenshot(path=str(screenshots / "390-采用原文.png"))
    receipt.locator('a[href="#evidence"]').click()
    expect(desk.locator("#evidence:target")).to_contain_text("5°C")
    desk.locator("button[value=read_contribution]").click()
    expect(desk.locator("#contribution")).to_have_count(0)
    expect(author.locator("#wa-updates-entry")).to_be_hidden(timeout=20000)
    author.wait_for_function("memberMapFindings.length === 1 && !memberMapFindings[0].contribution")
    desk.goto(root + "/workspace?org=" + org)
    expect(desk.locator("#contribution-inbox")).to_have_count(0)
    desk.locator('#my-reminders a[href$="#followup"]').first.click()
    expect(desk.locator("#followup")).to_contain_text("新版已发布")
    desk.locator('#followup a[href="#edition-changes"]').click()
    expect(desk.locator("#edition-changes:target[open] .wa-delta").first).to_be_visible()
    if screenshots:
        desk.screenshot(path=str(screenshots / "390-新版差异.png"))
    print("Private reminder released at v2, separate from the contribution receipt.")
    # The author can now contact the independent reviewer, but only after a new opt-in.
    reviewer.goto(url)
    reviewer.locator('#contacts button[value="open"]').click()
    expect(reviewer.locator("#contacts")).to_contain_text("已开放交流")
    link = atlas.locator("#messages [data-contacts]")
    expect(link).to_have_text("找人核对这次变化 ›", timeout=20000)
    link.click()
    panel = author.locator("#atlas-contacts")
    expect(panel).to_contain_text("复核了本版采用的资料")
    expect(panel.locator('a[href*="/cite/"]')).to_have_count(1)
    expect(panel.locator('[value="cancel"]')).to_have_count(0)
    if screenshots:
        author.screenshot(path=str(screenshots / "地图-复核人.png"))
    panel.locator('button[value="invite"]').click()
    expect(panel).to_contain_text("等对方回应")
    reviewer.reload()
    reviewer.locator('#contacts button[value="accept"]').click()
    expect(panel.locator('button[value="start"]')).to_be_visible(timeout=20000)
    expect(panel).to_contain_text("本组织正式成员都可加入会议")
    panel.locator(".btn-close").click()
    expect(link).to_contain_text("个邀请已接受", timeout=20000)
    expect(atlas.locator("#messages .pi-change").first).to_be_visible()
    print("Fresh opt-in, reviewer recommendation, confirmed invitation and acceptance on the open map.")
    print("Adopted Discuss source reached only the submitter, live map refreshed after publication and acknowledgement.")


def verify(port, container, screenshots):
    check_qa(port, None, container)
    # A deferred reader import previously loaded the local journal only on first use.
    subprocess.run(["docker", "exec", "-i", container, "python3", "-B", "-"], check=True, input=b"""
from importlib.util import find_spec
from pathlib import Path
from waveacross_runtime import inference, source_readers, vendor_cli
for module in (inference, source_readers, vendor_cli):
    assert Path(module.__file__).parent == Path("/opt/waveacross/python/waveacross_runtime")
assert not hasattr(inference, "answer_room")
assert find_spec("model_connection") is None and find_spec("source_journal") is None
try:
    source_readers.tencent({})
except source_readers.SourceError:
    pass
else:
    raise AssertionError("an unscoped reader cannot fetch meetings")
""")
    name, password = "wa-qa-" + uuid4().hex[:12], secrets.token_urlsafe(26)
    ((org, membership), (other, _)), _ = seed(container, name, password, True, native=True)
    base = f"http://127.0.0.1:{port}"
    root = base + "/my/waveacross"
    api = f"{root}/map/{org}/"

    def login(suffix):
        session = requests.Session()
        url = base + "/web/login"
        session.post(url, data={"csrf_token": csrf(session.get(url)), "login": name + suffix,
                                "password": password}, timeout=20).raise_for_status()
        return session

    peer, host = login("-peer"), login("")
    assert peer.get(f"{root}/map/{other}/meetings").status_code == 404
    assert host.get(api + "meetings?limit=0").status_code == 400
    form = html.fromstring(peer.get(root + "/research?org=" + org).content).get_element_by_id("new-topic")
    values = {el.get("name"): el.get("value") for el in form.xpath('.//input[@type="hidden"]')}
    values.update(title="上周样机续航复盘", finding="室温下连续运行八小时", conditions="轻负载",
                  next="同一台样机在室温轻负载下再测一次", action="first", confirm_publish="yes")
    posted = peer.post(root + "/editions/" + org, data=values)
    assert posted.ok and values["title"] in posted.text
    topic = values["topic"]
    url = f"{root}/research/{org}/{topic}"
    token = csrf(host.get(url))
    issued = host.post(root + "/agent", data={"org": org, "action": "issue", "csrf_token": token})
    key = html.fromstring(issued.content).xpath('//code[@dir="ltr"]/text()')[0]
    setup = html.fromstring(issued.content).get_element_by_id("pi-setup").xpath(".//pre/text()")[0]
    assert key not in setup and f"OM_ODOO_PORT={port}" in setup
    assert f"OM_ODOO_AGENT_TOKEN=${{WA_AGENT_{port}_{membership}}}" in setup
    asyncio.run(verify_agent(port, membership, key, topic, 1))
    reminder = dict(csrf_token=token, version="1", action="hour", response="json")
    assert host.post(url + "/followup", data=reminder).json()["saved"]
    assert "followup" not in peer.get(api + "findings").json()["items"][0]
    assert host.post(url + "/followup", data=dict(reminder, action="clear")).json()["saved"]
    if screenshots:
        screenshots.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as driver:
        browser = driver.chromium.launch(channel="chrome", args=["--use-fake-device-for-media-stream"])
        ctx = browser.new_context(viewport={"width": 1280, "height": 844}, geolocation={"latitude": 52.52, "longitude": 13.405},
                                  permissions=["microphone", "camera", "geolocation"])
        ctx.add_cookies([{"name": "session_id", "value": host.cookies["session_id"], "url": base}])
        page = ctx.new_page()
        page.goto(url)
        page.locator("button[value=claim]").click()
        expect(page.locator('a[href="#submit-test"]')).to_be_visible()
        page.locator("#topic-discussion button").click()
        page.locator("#wa-call").wait_for()
        room, = host.get(api + "meetings").json()["items"]
        assert not room["ended"] and not host.get(f"{root}/map/{other}/meetings").json()["items"]
        assert str(room["id"]) == page.url.split("?")[0].split("/")[-1]
        frame = page.frame_locator("#wa-discuss")
        with page.expect_response(lambda r: r.url == f"{root}/calls/{room['id']}/action"
                                  and r.request.method == "POST" and "action=area" in (r.request.post_data or "")) as area:
            frame.locator('button[title="加入频道"],button[aria-label="加入频道"],button[title="Join Channel"],button[aria-label="Join Channel"]').first.click()
            frame.locator('button[name="disconnect"]').first.wait_for()
        assert area.value.ok and host.get(api + "meetings").json()["items"][0]["areas"] == [[1934, 1425]]
        frame.locator('button[title="聊天"],button[title="Chat"]').last.click()
        editor = frame.locator("textarea:visible, [contenteditable=true]:visible").last
        observation = "室温轻负载复测，连续运行七小时后断电。"
        condition = "柏林 5°C 下轻负载复测，四小时后断电。"
        # The bubble is optimistic. Hold the last request across a close, fail
        # it, then exercise Discuss's own retry before the final close.
        with page.expect_response("**/mail/message/post") as initial:
            editor.fill(observation)
            editor.press("Enter")
        assert initial.value.json()["result"]["message_id"]
        held = []
        page.route("**/mail/message/post", lambda route: held.append(route), times=2)
        notice = page.locator("#wa-post-status")

        def close_while_pending():
            page.once("dialog", lambda dialog: dialog.accept())
            page.get_by_role("button", name="结束会议", exact=True).click()
            expect(notice).to_contain_text("正在等待消息")
            expect(page.locator("#wa-discuss")).to_have_attribute("inert", "")
            assert not host.get(api + "meetings").json()["items"][0]["ended"]

        with page.expect_request("**/mail/message/post"):
            editor.fill(condition)
            editor.press("Enter")
        frame.get_by_text(condition, exact=True).first.wait_for()
        close_while_pending()
        notice.get_by_text("取消结束").click()
        expect(notice).to_be_hidden()
        close_while_pending()
        held.pop().abort("failed")
        expect(notice).to_contain_text("未确认消息送达")
        expect(notice.get_by_text("仍然结束")).to_be_visible()
        page.set_viewport_size({"width": 390, "height": 844})
        expect(frame.locator(".o-mail-MeetingReadyBanner")).to_have_count(0)
        expect(notice.get_by_text("取消结束")).to_be_in_viewport()
        if screenshots:
            page.screenshot(path=str(screenshots / "message-retry.png"))
        with page.expect_request("**/mail/message/post"):
            frame.locator(".o-overlay-container .o-mail-ActionPanel button:has([data-icon=warning])").click()
        close_while_pending()
        held.pop().continue_()
        record = page.locator(".wa-record-page[data-evidence-stamp]")
        # Odoo keeps network requests open. Wait for this record's own listener.
        page.locator(".wa-record-page[data-watching]").wait_for()
        for text in (observation, condition):
            expect(record.locator(".wa-chat-line").filter(has_text=text)).to_have_count(1)
        print("Discuss final post: cancel, failure, native retry, both lines recorded once.")
        page.set_viewport_size({"width": 1280, "height": 844})
        page.context.set_offline(True)
        try:
            expect(page.locator("#wa-evidence-notice")).to_contain_text("连接已断开")
            expect(record).to_be_hidden()
        finally:
            page.context.set_offline(False)
        expect(record).to_be_visible()
        assert "返回交流议题" in page.content()
        cite_url = page.locator(".wa-chat-line").filter(has_text=observation).get_by_text("关联议题").evaluate("a=>a.href")
        reviewer = review_result(browser, page, url, base, peer, observation, screenshots)
        verify_conditions(browser, page, reviewer, login("-analyst"), url, root, org, room["id"], condition, screenshots)
        assert host.get(api + "findings").json()["items"][0]["origins"] == [{"call": room["id"]}]
        assert host.get(api + "meetings").json()["items"][0]["ended"]
        assert values["title"] in host.get(root + "/meetings?org=" + org).text
        digest = api + "digest/" + topic
        result = peer.get(digest).json()
        assert result["meetings"] == [{"call": room["id"], "title": room["title"]}]
        assert result["records"][0]["title"] == values["title"]
        assert not peer.get(digest + "?period=last-week").json()["meetings"]
        for width in (320, 390, 1280):
            page.set_viewport_size({"width": width, "height": 844})
            page.goto(root + "/map?org=" + org)
            page.wait_for_function("""() => window.memberMapFindingsReady && window.memberMapCalls?.length === 1
                && document.querySelector('#atlas')?.contentWindow.getMeeting?.('call-'+window.memberMapCalls[0].id)""")
            frame = page.locator("#atlas").element_handle().content_frame()
            assert frame.evaluate("""() => {
                const topic=memberFindings()[0], events=topicEvents(topic);
                if (events.length !== 1 || events[0].callId !== topic.discussions[0]) return false;
                return document.documentElement.scrollWidth <= innerWidth;
            }""")
            assert frame.evaluate("""title => !memberShortcut(title + '的会议原文和出处是什么？')
                && memberShortcut(title + '本周有什么变化？').period === 'this-week'""", values["title"])
            frame.locator("#utterance").fill(values["title"] + "最近有什么变化？")
            frame.locator("#send-chat").click()
            event = frame.locator(f"""#messages [data-topic-event="call-{room['id']}"]""")
            event.wait_for()
            event.scroll_into_view_if_needed()
            if screenshots:
                page.screenshot(path=str(screenshots / f"{width}-周报关联.png"))
            event.click()
            frame.get_by_text("查看会后记录", exact=True).first.wait_for()
            if screenshots:
                page.screenshot(path=str(screenshots / f"{width}-原生会议.png"))
        verify_adoption(page, reviewer, url, root, org, screenshots)
        assert host.post(url + "/followup", data=dict(reminder, action="revision")).status_code == 409
        assert "followup" not in peer.get(api + "findings").json()["items"][0]
        comparison = dict(target=topic, version=2, event="revision/1")
        delta = host.get(api + "evidence", params=comparison).json()["record"]["comparison"]
        assert delta["version"] == 1 and delta["fields"] and delta["href"].endswith("?version=1")
        assert peer.get(api + "evidence", params=comparison).status_code == 409
        assert host.get(api + "evidence", params=dict(comparison, event="revision/2")).status_code == 409
        page.goto(cite_url)
        expect(page.locator("#cite")).to_contain_text("当前是 v2")
        expect(page.locator("#cite [name=discussion], #cite details[open]")).to_have_count(0)
        reviewer.goto(url)
        expect(reviewer.locator("article[data-evidence-stamp]")).to_be_visible()
        with ThreadPoolExecutor(max_workers=1) as worker:
            worker.submit(asyncio.run, verify_agent(port, membership, key, topic, 2)).result()
        monitor = ctx.new_page()
        monitor.goto(f"{root}/map?org={org}")
        marker = monitor.frame_locator("#atlas").locator("[data-map-caption] .caption-title")
        expect(marker).to_have_text("上周样机续航复盘")
        removal = html.fromstring(peer.get(url).content).get_element_by_id("withdraw-topic")
        hidden = {i.get("name"): i.get("value") for i in removal.xpath('.//input[@type="hidden"]')}
        peer.post(root + "/editions/" + org, data=dict(hidden, action="withdraw_topic", confirm="yes")).raise_for_status()
        assert host.get(api + "evidence", params=comparison).status_code == 409
        # The call remains readable, but the withdrawn agenda must disappear in place.
        expect(marker).to_have_text("议题讨论", timeout=20000)
        expect(monitor.frame_locator("#atlas").locator("#atlas [aria-label*=上周样机续航复盘]")).to_have_count(0)
        monitor.close()
        # A transaction in a separate client invalidates both already-open pages.
        for tab in (page, reviewer):
            expect(tab.locator("#wa-evidence-notice")).to_be_visible(timeout=20000)
            expect(tab.locator("article[data-evidence-stamp]")).to_have_count(0)
            expect(tab.locator("body")).not_to_contain_text(observation)
        expect(page.locator("#wa-evidence-notice")).to_contain_text("资料已更新")
        expect(reviewer.locator("#wa-evidence-notice")).to_contain_text("已无法查看")
        page.locator("#wa-evidence-notice a").first.click()
        expect(page.locator("#cite")).to_contain_text("暂无已发布的议题")
        print("Live Discuss citation and topic invalidated on withdrawal. The old forms were removed.")
        browser.close()
    assert host.get(digest).status_code == 404 and not host.get(api + "findings").json()["items"]
    assert "当前是 v2" not in host.get(cite_url).text
    assert "返回交流议题" not in host.get(f"{root}/calls/{room['id']}").text
    asyncio.run(verify_agent(port, membership, key, topic, 0))
    host.post(root + "/agent", data={"org": org, "action": "revoke", "csrf_token": token}).raise_for_status()
    print("Native portal: no legacy reader, two orgs, Discuss, directory, map at 320/390/1280, weekly, reminder, MCP and withdrawal passed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--container", required=True)
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--screenshots", type=Path)
    verify(**vars(parser.parse_args()))
