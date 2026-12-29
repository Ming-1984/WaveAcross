"""Exercise the member workflow against an isolated, PostgreSQL-only QA portal."""
import argparse
import asyncio
import os
from pathlib import Path
import secrets
import sys
from uuid import uuid4

from lxml import html
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from playwright.sync_api import sync_playwright
import requests

from verify_portal import csrf, seed
from verify_publications import check_qa


async def verify_agent(port, member, token, topic, visible):
    adapter = Path(__file__).resolve().parents[1] / "mcp" / "odoo_server.py"
    env = dict(os.environ, OM_ODOO_MEMBERSHIP=str(member), OM_ODOO_PORT=str(port), OM_ODOO_AGENT_TOKEN=token)
    async with stdio_client(StdioServerParameters(command=sys.executable, args=[str(adapter)], env=env)) as pipes:
        async with ClientSession(*pipes) as agent:
            await agent.initialize()
            tools = (await agent.list_tools()).tools
            assert {t.name for t in tools} == {"list_published_research", "get_topic", "get_evidence"}
            assert all(t.annotations.read_only_hint for t in tools)
            result = await agent.call_tool("list_published_research", {})
            assert not result.is_error
            assert [r["topic"] for r in result.structured_content["items"]] == ([topic] if visible else [])
            detail = await agent.call_tool("get_topic", {"topic": topic})
            assert detail.is_error == (not visible)
            if visible:
                assert detail.structured_content["version"] == 1


def verify(port, container, screenshots):
    check_qa(port, None, container)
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
    values.update(title="上周低温续航复盘", finding="室温下连续运行八小时", conditions="轻负载",
                  next="核对低温样本", action="first", confirm_publish="yes")
    posted = peer.post(root + "/editions/" + org, data=values)
    assert posted.ok and values["title"] in posted.text
    topic = values["topic"]
    url = f"{root}/research/{org}/{topic}"
    token = csrf(host.get(url))
    issued = host.post(root + "/agent", data={"org": org, "action": "issue", "csrf_token": token})
    key = html.fromstring(issued.content).xpath('//code[@dir="ltr"]/text()')[0]
    asyncio.run(verify_agent(port, membership, key, topic, True))
    reminder = dict(csrf_token=token, version="1", action="hour", response="json")
    assert host.post(url + "/followup", data=reminder).json()["saved"]
    assert "followup" not in peer.get(api + "findings").json()["items"][0]
    assert host.post(url + "/followup", data=dict(reminder, action="clear")).json()["saved"]
    if screenshots:
        screenshots.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as driver:
        browser = driver.chromium.launch(channel="chrome")
        ctx = browser.new_context(viewport={"width": 390, "height": 844})
        ctx.add_cookies([{"name": "session_id", "value": host.cookies["session_id"], "url": base}])
        page = ctx.new_page()
        page.goto(url)
        page.locator("#topic-discussion button").click()
        page.locator("#wa-call").wait_for()
        room, = host.get(api + "meetings").json()["items"]
        assert not room["ended"] and not host.get(f"{root}/map/{other}/meetings").json()["items"]
        assert str(room["id"]) == page.url.split("?")[0].split("/")[-1]
        page.once("dialog", lambda dialog: dialog.accept())
        page.get_by_role("button", name="结束会议").click()
        page.locator(".wa-record-page").wait_for()
        assert "返回交流议题" in page.content()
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
        browser.close()
    removal = html.fromstring(peer.get(url).content).get_element_by_id("withdraw-topic")
    hidden = {i.get("name"): i.get("value") for i in removal.xpath('.//input[@type="hidden"]')}
    peer.post(root + "/editions/" + org, data=dict(hidden, action="withdraw_topic", confirm="yes")).raise_for_status()
    assert host.get(digest).status_code == 404 and not host.get(api + "findings").json()["items"]
    assert "返回交流议题" not in host.get(f"{root}/calls/{room['id']}").text
    asyncio.run(verify_agent(port, membership, key, topic, False))
    host.post(root + "/agent", data={"org": org, "action": "revoke", "csrf_token": token}).raise_for_status()
    print("Native portal: no legacy reader, two orgs, Discuss, directory, map at 320/390/1280, weekly, reminder, MCP and withdrawal passed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--container", required=True)
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--screenshots", type=Path)
    verify(**vars(parser.parse_args()))
