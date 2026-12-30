"""End-to-end acceptance in the isolated Compose QA project (requires requests and lxml)."""
import argparse
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
from uuid import uuid4
import time

import requests
from lxml import html

from verify_publications import check_qa, rehearse

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "workbench"))
from room import Room
from catalog import MeetingCatalog
from verify_handoff import publish_following_day
from verify_install import verify_install, verify_install_ui

SEED = """
from odoo.tests.common import new_test_user
from odoo.addons.waveacross_governance.models.governance import POLICY_VERSION
from datetime import timedelta
from unittest.mock import patch
from odoo import fields
import json
if pre_upgrade:
    owner = new_test_user(env, login=prefix+'-owner', password=password, groups='base.group_portal')
    reviewer = new_test_user(env, login=prefix+'-review', groups='waveacross_governance.group_platform_reviewer')
    person = new_test_user(env, login=prefix, name='研究成员', password=password, groups='base.group_portal')
    peer = new_test_user(env, login=prefix+'-peer', name='项目复核人', password=password, groups='base.group_portal')
else:
    owner, reviewer, person, peer = [env["res.users"].search([("login", "=", prefix + suffix)]).ensure_one()
                                     for suffix in ("-owner", "-review", "", "-peer")]
items = []
for title in (('研究甲','研究乙') if pre_upgrade else ('研究丙',)):
    org = env['waveacross.organization'].with_user(owner).create({'name':title, 'proof':'隔离验收项目'})
    if pre_upgrade and not native:
        # These two fixtures represent pre-upgrade organizations with SQLite editions.
        env.cr.execute("UPDATE waveacross_organization SET native_editions=false, native_meetings=false WHERE id=%s", [org.id])
        org.invalidate_recordset()
    org.with_user(reviewer)._transition('approve','核验项目负责人')
    m = env['waveacross.membership'].with_user(owner)._nominate(org.id,person.login,'internal')
    m.with_user(person)._transition('claim')
    m.with_user(owner)._transition('business')
    m.with_user(reviewer)._transition('security')
    m.with_user(person)._transition('accept',policy=POLICY_VERSION)
    with patch.object(fields.Datetime,'now',return_value=m.sudo().review_after+timedelta(seconds=1)):
        m.with_user(reviewer)._transition('promote',reason='隔离测试推进试用期时钟')
    if not items:
        if pre_upgrade:
            analyst = new_test_user(env, login=prefix+'-analyst', name='独立验证人', password=password, groups='base.group_portal')
            task_member = env['waveacross.membership'].with_user(owner)._nominate(org.id,analyst.login,'internal')
            task_member.with_user(analyst)._transition('claim')
            task_member.with_user(owner)._transition('business')
            task_member.with_user(reviewer)._transition('security')
            task_member.with_user(analyst)._transition('accept',policy=POLICY_VERSION)
            with patch.object(fields.Datetime,'now',return_value=task_member.sudo().review_after+timedelta(seconds=1)):
                task_member.with_user(reviewer)._transition('promote',reason='隔离测试推进试用期时钟')
        p = env['waveacross.membership'].with_user(owner)._nominate(org.id,peer.login,'internal')
        p.with_user(peer)._transition('claim')
        p.with_user(owner)._transition('business')
        p.with_user(reviewer)._transition('security')
        p.with_user(peer)._transition('accept',policy=POLICY_VERSION)
        with patch.object(fields.Datetime,'now',return_value=p.sudo().review_after+timedelta(seconds=1)):
            p.with_user(reviewer)._transition('promote',reason='隔离测试推进试用期时钟')
        org.with_user(reviewer)._transition('delegate','项目复核职责',peer.login)
    items.append([org.sudo().external_key,m.id])
env.cr.commit()
print('WA_RESULT '+json.dumps(items))
if pre_upgrade:
    legacy = env['res.users.apikeys'].with_user(person)._generate('waveacross.research.%s'%items[0][1],
        'QA legacy summary access', fields.Datetime.now()+timedelta(hours=1))
    env.cr.commit()
    print('WA_LEGACY '+legacy)
"""


def csrf(page):
    page.raise_for_status()
    return html.fromstring(page.content).xpath('//input[@name="csrf_token"]/@value')[0]


def capture_portal(base, session, org, destination):
    from playwright.sync_api import sync_playwright
    destination.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as driver:
        browser = driver.chromium.launch(channel="chrome")
        for width, height in ((1440,900), (390,844)):
            context = browser.new_context(viewport={"width":width, "height":height})
            context.add_cookies([{"name":"session_id", "value":session.cookies["session_id"], "url":base}])
            page = context.new_page()
            page.goto(base + "/my/waveacross/research?org=" + org, wait_until="networkidle")
            assert page.get_by_role("heading", name="甲组实测").is_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            page.screenshot(path=str(destination / f"{width}-组织研究.png"))
            page.goto(base + "/my/waveacross/sources?org=" + org, wait_until="networkidle")
            assert page.get_by_role("heading", name="共享消息").is_visible()
            assert page.get_by_role("button", name="连接 Telegram 群").count() == 0
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            page.screenshot(path=str(destination / f"{width}-组织连接.png"))
            context.close()
        browser.close()


def verify_reminder_pages(page, session, portal, room, other_org, screenshots, login, password):
    titles = ["复核启动温度", "核对环境记录", "确认设备批次", "比对固件版本", "检查样本数量", "核对复测条件", "汇总复测结果"]
    workspace = portal + "/workspace?org=" + room.org
    token = csrf(session.get(workspace))

    def schedule(index, action):
        url = f"{portal}/research/{room.org}/check-{index}/followup"
        response = session.post(url, data={"csrf_token": token, "version": "1", "action": action, "response": "json"})
        assert response.ok and response.json()["saved"]

    for index, title in enumerate(titles):
        room.save_finding(dict(topic=f"check-{index}", version=1, title=title, finding="复测", conditions="同批次",
                               next="核对原始记录", evidence=[dict(name="复测表", locator="第 1 页", excerpt="已核对")]))
        schedule(index, "hour")
    assert session.get(workspace + "&reminders_page=0").status_code == 400
    assert 'id="my-reminders"' not in session.get(portal + "/workspace?org=" + other_org).text
    from verify_push import verify_push
    verify_push(page.context.browser, workspace, login, password, screenshots)
    section = page.locator("#my-reminders")
    for width in (320, 390, 1280):
        page.set_viewport_size({"width": width, "height": 844})
        page.goto(workspace)
        assert section.locator("strong").all_text_contents() == titles[:6]
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if screenshots:
            page.screenshot(path=str(screenshots / f"{width}-个人提醒.png"))
        section.get_by_text("下一页").click()
        section.get_by_text(titles[-1]).wait_for()
        assert section.locator("strong").all_text_contents() == titles[-1:]
        assert section.locator(".wa-desk-row").get_attribute("href").endswith("/check-6?version=1#followup")
        section.get_by_text("上一页").click()
        section.get_by_text(titles[0]).wait_for()
    for index in range(6):
        room.save_finding(dict(topic=f"check-{index}", version=1, withdraw=True))
    page.reload()
    assert not section.locator("strong").count()
    section.get_by_text("下一页").click()
    section.get_by_text(titles[-1]).wait_for()
    schedule(6, "clear")
    page.reload()
    assert not section.count()
    room.save_finding(dict(topic="check-6", version=1, withdraw=True))
    print("Reminder pages, withdrawn titles, organization scope and expired last page passed.")


def verify_handoff(port, source_path, container, org, base, reviewer, screenshots, prefix, password):
    """Use only this run's synthetic records, after exercising live journal reads and withdrawal."""
    import sqlite3
    from playwright.sync_api import expect, sync_playwright
    from verify_publications import handoff

    try:
        handoff(port, source_path, container, org)
    except ValueError as exc:
        assert "receipt-independent" in str(exc)
    else:
        raise AssertionError("Live receipt was not held back")
    room = Room(source_path, org)
    room.save_finding({"topic": "qa", "version": 2, "withhold_excerpt": 1}, reviewer="隔离复核")
    handoff(port, source_path, container, org)
    try:
        room.save_finding({"topic": "qa", "version": 2, "withdraw": True})
    except sqlite3.IntegrityError as exc:
        assert "Edit this organization in Odoo" in str(exc)
    else:
        raise AssertionError("Legacy writer accepted a change")

    with sync_playwright() as driver:
        browser = driver.chromium.launch(channel="chrome")
        context = browser.new_context(viewport={"width": 390, "height": 844})
        context.add_cookies([{"name":"session_id", "value":reviewer.cookies["session_id"], "url":base}])
        page = context.new_page()
        url = base + "/my/waveacross/research/" + org + "/qa"
        page.goto(url)
        report = page.locator("#verification article").filter(has_text="低温样机需要复测")
        # The evidence changed since the previous save. Recheck the new proposal.
        report.get_by_text("起草修订", exact=False).click()
        expect(report.locator("[name=finding]")).to_have_value("原判断需限定适用范围。已在会议中核对，需补充低温数据")
        update = "复测结果仅适用于室温，低温场景需补充数据"
        report.locator("[name=finding]").fill(update)
        report.locator("[name=conditions]").fill("室温")
        report.locator("[name=next]").fill("对照低温与室温下的启动记录")
        report.locator("[value=save_revision]").click()
        report.get_by_text("发布到组织", exact=True).click()
        confirm = report.locator("[name=confirm_publish]")
        confirm.check()
        report.locator("[name=conditions]").fill("临时修改")
        expect(report.locator(".wa-unsaved")).to_be_visible()
        expect(report.locator(".wa-publish")).to_be_hidden()
        expect(confirm).not_to_be_checked()
        report.locator("[name=conditions]").fill("室温")
        report.get_by_text("发布到组织", exact=True).click()
        confirm.check()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        expect(report.locator("[value=publish_revision]")).to_be_visible()
        if screenshots:
            page.set_viewport_size({"width": 390, "height": 1050})
            page.screenshot(path=str(screenshots / "390-确认发布.png"), full_page=True)
            page.set_viewport_size({"width": 390, "height": 844})
        report.locator("[value=publish_revision]").click()
        expect(page.locator("p.lead").first).to_have_text(update)
        expect(page.locator("#evidence")).to_contain_text("低温样机需要复测")
        expect(page.locator("#verification")).to_contain_text("已发布 v3")
        changes = page.locator("#edition-changes")
        changes.locator("summary").click()
        expect(changes).to_contain_text("低温结果仍需复测")
        expect(changes).to_contain_text(update)
        for width in (320, 390, 1280):
            page.set_viewport_size({"width": width, "height": 844})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            if screenshots:
                page.screenshot(path=str(screenshots / f"{width}-修订已发布.png"), full_page=True)
        page.locator("#evidence a").click()
        original = page.locator("#original-message")
        expect(original.locator("blockquote")).to_contain_text("低温样机需要复测")
        expect(page.locator(".wa-chat-line")).to_have_count(0)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        original.get_by_role("link", name="查看会议上下文").click()
        expect(page.locator(".wa-chat-line:target")).to_contain_text("低温样机需要复测")
        page.goto(url + "?version=2")
        expect(page.locator("p.lead").first).to_have_text("低温结果仍需复测")
        assert update not in " ".join(page.locator("#edition-changes").all_text_contents())
        expect(page.locator("button[value=publish_revision]")).to_have_count(0)

        # Follow the independent verifier from the pre-handoff v2 claim.
        analyst = browser.new_page(viewport={"width": 390, "height": 844}, locale="zh-CN")
        analyst.goto(base + "/web/login")
        analyst.locator("input[name=login]").fill(prefix + "-analyst")
        analyst.locator("input[name=password]").fill(password)
        analyst.locator('form[action*="/web/login"] button[type=submit]').first.click()
        analyst.wait_for_url("**/my/waveacross/map*")
        analyst.goto(base + "/my/waveacross/workspace?org=" + org)
        analyst.locator('a[href$="/qa?version=3#next-test"]').click()
        expect(analyst.locator("p.lead").first).to_have_text(update)
        expect(analyst.locator("input[name=remind]")).not_to_be_checked()
        analyst.locator("input[name=remind]").check()
        assert analyst.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if screenshots:
            analyst.screenshot(path=str(screenshots / "390-继续复测.png"))
        analyst.locator("button[value=continue_claim]").click()
        expect(analyst.locator("#verification")).to_contain_text("已转到 v3")
        expect(analyst.locator("#followup button[value=clear]")).to_be_visible()
        analyst.locator('a[href="#submit-test"]').click()
        expect(analyst.locator("#submit-test textarea")).to_be_visible()
        analyst.goto(url + "?version=2")
        expect(analyst.locator("#verification button[value=release]")).to_have_count(0)
        print("The original verifier moved to v3, confirmed a personal reminder and opened the report form.")
        browser.close()
    print("Edition handoff: receipt check, frozen legacy writer, saved draft, approved v3, return to Discuss and retained v2 passed.")


def seed(container, prefix, password, pre_upgrade, *, native=False):
    code = f"native={native!r}\npre_upgrade={pre_upgrade!r}\nprefix={prefix!r}\npassword={password!r}\n" + SEED
    result = subprocess.run(["docker", "exec", "-i", container, "sh", "-ec",
                             'exec odoo shell --no-http -c "$(ls -t /tmp/wa-*.conf | head -1)" -d waveacross'],
                            input=code.encode(), stdout=subprocess.PIPE, check=True)
    items = json.loads(next(line[10:] for line in result.stdout.decode().splitlines() if line.startswith("WA_RESULT ")))
    if not pre_upgrade:
        return items[0]
    legacy_headers = {"Authorization":"Bearer " + next(line[10:] for line in result.stdout.decode().splitlines() if line.startswith("WA_LEGACY "))}
    return items, legacy_headers


def verify(port, source_path, container, mcp_python, screenshots, browser_check=False):
    project = check_qa(port, source_path, container)
    prefix, password = "wa-qa-" + uuid4().hex[:12], secrets.token_urlsafe(30)
    (a, b), legacy_headers = seed(container, prefix, password, True)
    session = requests.Session()
    base = f"http://127.0.0.1:{port}"
    portal = base + "/my/waveacross"
    workspace = portal + "/workspace"
    research = portal + "/research"
    login = base + "/web/login"
    with requests.Session() as newcomer:
        entry = newcomer.get(login, params={"redirect":"/my/waveacross"}, timeout=8)
        register, = html.fromstring(entry.content).xpath('//a[starts-with(@href,"/web/signup")]/@href')
        form = newcomer.get(base + register, timeout=8)
        for page in (entry, form):
            assert not html.fromstring(page.content).xpath('//a[contains(@href, "accounts.odoo.com")]')
        created = newcomer.post(base + register, data={
            "csrf_token":csrf(form), "name":"QA Newcomer", "login":prefix+"@example.invalid",
            "password":password, "confirm_password":password, "redirect":"/my/waveacross",
        }, timeout=30)
        created.raise_for_status()
        assert "wa_governance" in created.text
        assert "取得正式成员权限后" in newcomer.get(research, timeout=8).text
        assert newcomer.get(research, params={"org":a[0]}, timeout=8).status_code == 404
    signed_in = session.post(login, data={"csrf_token":csrf(session.get(login)), "login":prefix, "password":password}, timeout=30)
    assert signed_in.url == portal + "/map"
    atlas = session.get(portal + "/atlas", params={"org":a[0]}, timeout=10)
    atlas.raise_for_status()
    assert b"window.WAVEACROSS_GOVERNED_MAP=true" in atlas.content
    assert b'agent-credentials' not in atlas.content and b"function restoreCalendars(" not in atlas.content
    verify_install(session, portal, a[0])
    assert session.get(base + "/").url == signed_in.url
    sources = portal + "/sources"
    with requests.Session() as owner:
        owner.post(login, data={"csrf_token": csrf(owner.get(login)), "login": prefix + "-owner",
                               "password": password}, timeout=30)
        controls = owner.get(sources, params={"org": a[0]}, timeout=8)
        assert controls.ok and "尚未启用专用机器人" in controls.text and "共享消息" not in controls.text
        assert owner.get(f"{portal}/map/{a[0]}/messages", timeout=8).status_code == 404
    channel = session.get(sources, params={"org": a[0]}, timeout=8)
    assert channel.ok and "共享消息" in channel.text and "Telegram 连接" not in channel.text
    assert session.post(sources + "/change", data={"csrf_token": csrf(session.get(portal)),
                        "org": a[0], "action": "begin"}, timeout=8).status_code == 404
    assert session.get(f"{portal}/map/{a[0]}/messages").json() == {"revision": "", "items": [], "next": None}
    assert session.get(f"{portal}/map/{a[0]}/messages?after=-1").status_code == 400
    dashboard = html.fromstring(session.get(portal).content)
    assert dashboard.xpath('//*[@data-wa-member-desk and @data-active="organization"]')
    internal_form, = dashboard.xpath('//form[input[@name="kind" and @value="internal"]]')
    assert not internal_form.xpath('.//input[@name="scope" or @name="until"]')
    external_form, = dashboard.xpath('//form[input[@name="kind" and @value="external"]]')
    assert len(external_form.xpath('.//input[@required and (@name="scope" or @name="until")]')) == 2
    org_id, = internal_form.xpath('.//select[@name="record_id"]/option/@value')[:1]
    invited = session.post(portal + "/action", data={"csrf_token":csrf(session.get(portal)),
        "form":"nominate", "kind":"internal", "record_id":org_id, "login":prefix+"@example.invalid"}, timeout=10)
    invited.raise_for_status()
    row, = html.fromstring(invited.content).xpath('//article[.//h3[contains(., "QA Newcomer")]]')
    member_anchor = row.get("id")
    member_id = int(member_anchor.removeprefix("membership-"))
    mail_query = f"""SELECT body_html FROM mail_mail WHERE body_html LIKE '%?invitation={member_id}"%' ORDER BY id DESC LIMIT 1"""
    mail_body = subprocess.check_output(["docker", "exec", project + "-db-1", "psql", "-U", "postgres",
                                         "-d", "waveacross", "-Atc", mail_query])
    invite_url, = html.fromstring(mail_body).xpath("//a/@href")
    assert invite_url == f"{portal}?invitation={member_id}"
    with requests.Session() as recipient:
        prompt = recipient.get(invite_url, timeout=10)
        assert "/web/login?" in prompt.url
        page = recipient.post(prompt.url, data={"csrf_token":csrf(prompt), "login":prefix+"@example.invalid",
            "password":password}, timeout=30)
        assert page.url.endswith("#" + member_anchor)
        assert html.fromstring(page.content).xpath('//article[@id=$anchor]//button[contains(., "认领邀请")]', anchor=member_anchor)
        desk = html.fromstring(recipient.get(workspace).content)
        assert desk.xpath('//a[@href=$path]', path=invite_url.removeprefix(base))
        assert not desk.xpath('//*[text()="本机接入与整理"]')
        assert html.fromstring(recipient.get(portal+"?apply=1").content).xpath('//details[@id="create-organization" and @open]')
    assert session.get(invite_url, timeout=10).status_code == 404
    direct=session.get(research,params={"org":a[0],"connect":"agent"})
    assert direct.status_code==200 and html.fromstring(direct.content).xpath('//details[@id="agent-access" and @open]')
    assert not html.fromstring(session.get(research,params={"org":a[0]}).content).xpath('//details[@id="agent-access" and @open]')
    assert "研究库尚未连接" in session.get(research,params={"org":a[0]}).text
    joined_cards = []
    for (org, _), title in zip((a,b), ("甲组实测", "乙组实测")):
        room = Room(source_path, org)
        room.enable_governance()
        assert "研究库已连接" in session.get(research,params={"org":org}).text
        card = dict(topic="qa", version=1, title=title, finding="已复核的研究判断", conditions="隔离研究数据",
                    next="再次验证", evidence=[{"name":"研究记录","locator":"会议记录 §2","excerpt":"获准摘录：室温三次成功。"}])
        room.save_finding(card)
        if org == a[0]:
            journal = publish_following_day(room, card)
        now = int((time.time()-1577836800)//60)+480
        meeting = MeetingCatalog(room).write({"id":"local-owner"}, {"key":"internal-source-key","revision":0,
            "card":dict(title=title+"会议",start=now,end=now+30,kind="discussion",cities=["shenzhen","berlin"],join="",topic="qa")})
        joined_cards.append(meeting["id"])

    peer_session = requests.Session()
    peer_session.post(login, data={"csrf_token":csrf(peer_session.get(login)), "login":prefix+"-peer",
                                   "password":password,"redirect":"/my/waveacross"}, timeout=30).raise_for_status()

    peer_dashboard = html.fromstring(peer_session.get(portal).content)
    assert peer_dashboard.xpath('//form[input[@name="kind" and @value="internal"]]')
    assert not peer_dashboard.xpath('//form[input[@name="kind" and @value="external"]]')
    assert "移交你在本组织的治理职责" in peer_dashboard.text_content()

    def issue(item):
        page = session.get(research, params={"org":item[0]})
        data = {"org":item[0], "action":"issue", "csrf_token":csrf(page)}
        res = session.post(portal + "/agent", data=data)
        res.raise_for_status()
        token = html.fromstring(res.content).xpath('//code[@dir="ltr"]/text()')[0]
        assert "org="+item[0] in html.fromstring(res.content).xpath('//a[contains(.,"返回组织研究")]/@href')[0]
        return {"Authorization":"Bearer " + token}

    def query(item, headers):
        return requests.get(f"{base}/waveacross/api/agent/{item[1]}/findings", headers=headers, timeout=10)

    page = session.get(research, params={"org":a[0]})
    assert page.status_code == 200 and "甲组实测" in page.text and "乙组实测" not in page.text
    assert "低温出现一次失败" not in page.text
    detail_url = research + "/" + a[0] + "/qa"
    current = session.get(detail_url)
    assert current.status_code == 200 and "低温出现一次失败" in current.text and "最近已收录" in current.text
    assert "室温三次成功" in session.get(detail_url,params={"version":1}).text
    assert peer_session.get(research + "/" + b[0] + "/qa").status_code == 404
    assert peer_session.get(workspace, params={"org":b[0]}).status_code == 404
    map_findings_a = portal + "/map/" + a[0] + "/findings"
    map_findings_b = portal + "/map/" + b[0] + "/findings"
    previous_a = {"If-None-Match":session.get(map_findings_a).headers["ETag"]}
    previous_b = {"If-None-Match":session.get(map_findings_b).headers["ETag"]}
    unchanged = session.get(map_findings_a, headers=previous_a)
    assert unchanged.status_code == 304 and not unchanged.content
    assert peer_session.get(map_findings_b, headers=previous_b).status_code == 404
    reminder_form = {"version": "2", "action": "hour", "csrf_token": csrf(current), "response": "json"}
    assert session.post(detail_url + "/followup", data={**reminder_form, "version": "1"}).status_code == 409
    assert session.post(detail_url + "/followup", data=reminder_form).json()["saved"]
    personal = session.get(map_findings_a, headers=previous_a)
    assert personal.status_code == 200 and any(i.get("followup") for i in personal.json()["items"])
    assert "followup" not in peer_session.get(map_findings_a).text
    assert "followup" not in session.get(map_findings_b).text
    assert "我的提醒" in session.get(workspace, params={"org": a[0]}).text
    assert session.post(detail_url + "/followup", data={**reminder_form, "action": "clear"}).json()["saved"]
    assert session.get(map_findings_a, headers=previous_a).status_code == 304
    map_data = session.get(portal + "/map/" + a[0] + "/meetings").json()
    meetings_page=session.get(portal+"/meetings",params={"org":a[0]})
    assert meetings_page.ok and map_data["items"][0]["card"]["title"] in meetings_page.text
    assert peer_session.get(portal+"/meetings",params={"org":b[0]}).status_code==404
    assert map_data["bound"] and [r["id"] for r in map_data["items"]] == [joined_cards[0]]
    assert "internal-source-key" not in str(map_data) and map_data["items"][0]["card"]["topic"]=="qa"
    assert peer_session.get(portal+"/map/"+b[0]+"/meetings").status_code==404
    digest_url=portal+"/map/"+a[0]+"/digest/qa"
    assert peer_session.get(portal+"/map/"+b[0]+"/digest/qa").status_code==404
    assert session.get(digest_url,params={"period":"invalid"}).status_code==400
    earlier=MeetingCatalog(Room(source_path,a[0])).write({"id":"local-owner"}, {"key":"qa-followup-meeting","revision":0,
        "card":dict(title="甲组复测讨论",start=now-60,end=now-30,kind="discussion",cities=["berlin"],join="",topic="qa")})
    brief=session.get(digest_url).json()
    assert [r["version"] for r in brief["records"]]==[1,2]
    assert {m["id"] for m in brief["meetings"]}=={earlier["id"],joined_cards[0]}
    assert "journal_seq" not in str(brief) and "internal-source-key" not in str(brief)
    assert session.get(digest_url,params={"period":"last-week"}).json()["records"]==[]
    if brief["can_generate"]:
        generated = session.post(digest_url + "/generate", data={"csrf_token": csrf(session.get(portal))}, timeout=50)
        generated.raise_for_status()
        selections = generated.json()["answer"]["passages"]
        assert selections and selections[0]["version"] == 2
        originals = {r["version"]: [r["finding"], r["change"], *(e["excerpt"] for e in r["evidence"])] for r in brief["records"]}
        assert all(item["text"] in originals[item["version"]] for item in selections)
    if browser_check:
        from playwright.sync_api import sync_playwright
        with sync_playwright() as driver:
            browser = driver.chromium.launch(channel="chrome")
            verify_install_ui(browser, session, base, a[0], screenshots)
            basic = browser.new_context(java_script_enabled=False, viewport={"width":1440, "height":900})
            basic.add_cookies([{"name":"session_id","value":session.cookies["session_id"],"url":base}])
            fallback = basic.new_page()
            fallback.goto(workspace + "?org=" + a[0])
            assert fallback.locator(".work-main").bounding_box()["width"] > 900
            fallback.get_by_role("link", name="会议地图", exact=True).first.wait_for()
            basic.close()
            context = browser.new_context(viewport={"width":390,"height":844})
            context.add_cookies([{"name":"session_id","value":session.cookies["session_id"],"url":base}])
            browser_page = context.new_page()
            research_link = browser_page.get_by_role("link", name="组织研究", exact=True)
            held=[]
            browser_page.route("**/my/waveacross/atlas*",lambda route:held.append(route))
            browser_page.goto(portal + "/map",wait_until="commit")
            browser_page.get_by_text("正在打开会议地图…").wait_for()
            assert len(held)==1
            held.pop().continue_()
            browser_page.wait_for_selector("#atlas:not([aria-busy])")
            assert browser_page.locator("#atlas-status").is_hidden()
            member_frame=browser_page.frame_locator("#atlas")
            member_frame.locator("#globe").click()
            member_frame.locator("#utterance").fill("甲组实测会议")
            member_frame.locator("#send-chat").click()
            member_frame.locator('#messages [data-go="preview"]').first.wait_for()
            assert member_frame.locator("#recipient").is_hidden()
            if screenshots:
                screenshots.mkdir(exist_ok=True,parents=True)
                browser_page.screenshot(path=str(screenshots/"390-成员地球查询.png"))
            member_frame.locator("#utterance").fill("甲组实测最近有什么变化？")
            member_frame.locator("#send-chat").click()
            member_frame.locator("#messages").get_by_text("低温结果仍需复测",exact=True).wait_for()
            brief_meeting=member_frame.locator("#messages").get_by_role("button",name="甲组复测讨论").last
            assert brief_meeting.get_attribute("data-topic-event") == "org-meeting-"+str(earlier["id"])
            assert member_frame.locator("#messages [data-open-finding][data-version='1']").count()>0
            if brief["can_generate"]:
                member_frame.locator("#messages").get_by_text("AI 摘要",exact=True).wait_for(timeout=55000)
            if screenshots:
                browser_page.screenshot(path=str(screenshots/"390-议题变化小结.png"))
            member_frame.locator("#messages").get_by_role("button", name="24 小时后在站内提醒我").click()
            member_frame.locator('#quick-actions [data-question="我的提醒"]').click()
            member_frame.locator("#messages").get_by_role("button",name="取消提醒").last.click()
            member_frame.locator("#messages").get_by_text("当前范围内没有个人提醒。", exact=True).wait_for()
            browser_page.unroute("**/my/waveacross/atlas*")
            before_preview = browser_page.url
            brief_meeting.click()
            member_frame.get_by_role("button", name="查看议题与共享证据").wait_for(timeout=25000)
            assert browser_page.url == before_preview
            member_frame.locator("#panel").get_by_text("甲组复测讨论", exact=True).wait_for()
            member_frame.locator('#panel [data-act="close"]').click()
            brief_meeting.wait_for()
            failure="**/my/waveacross/map/*/meetings*"
            browser_page.route(failure,lambda route:route.fulfill(status=503,body="Unavailable"))
            browser_page.reload()
            retry_link=browser_page.get_by_role("link",name="重试",exact=True)
            retry_link.wait_for()
            assert browser_page.locator("#atlas").count()==0
            browser_page.unroute(failure)
            retry_link.click()
            browser_page.wait_for_selector("#atlas:not([aria-busy])")
            assert research_link.count() == 0
            assert browser_page.get_by_role("link", name="会议地图", exact=True).count() == 0
            browser_page.get_by_role("link", name="工作区", exact=True).click()
            browser_page.get_by_role("button", name="打开工作区导航").click()
            research_link.click()
            assert browser_page.url.startswith(research)
            browser_page.goto(portal+"/map?"+requests.compat.urlencode({"org":a[0],"meeting":joined_cards[0]}))
            frame = browser_page.frame_locator("#atlas")
            frame.get_by_role("button", name="查看议题与共享证据").wait_for(timeout=25000)
            assert browser_page.get_by_role("link", name="工作区", exact=True).get_attribute("href") == "/my/waveacross/workspace?org=" + a[0]
            assert not frame.locator("#menu").is_visible()
            if screenshots:
                screenshots.mkdir(parents=True, exist_ok=True)
                frame.get_by_role("button",name="查看议题与共享证据").wait_for()
                browser_page.screenshot(path=str(screenshots/"390-正式成员会议预览.png"))
            frame.get_by_role("button",name="24 小时后在站内提醒我").click(timeout=25000)
            reminder_label = frame.get_by_role("button",name="取消提醒").inner_text(timeout=25000)
            deadline = reminder_label.split(" · ")[1]
            assert deadline[-6] in "+-" and deadline[-3] == ":", deadline
            if screenshots:
                browser_page.screenshot(path=str(screenshots/"390-地图提醒.png"))
            frame.get_by_role("button",name="查看议题与共享证据").click(timeout=25000)
            browser_page.locator("#followup").get_by_text(deadline, exact=False).wait_for()
            browser_page.locator("#followup").get_by_role("button",name="取消提醒").click()
            browser_page.locator("#followup").get_by_text("站内提醒我").wait_for()
            browser_page.get_by_text("获准摘录：低温出现一次失败。").wait_for()
            assert browser_page.url.startswith(detail_url)
            meeting_return = browser_page.get_by_role("link", name="返回会议预览")
            expected_meeting = f"/my/waveacross/map?org={a[0]}&meeting={joined_cards[0]}"
            assert meeting_return.get_attribute("href") == expected_meeting
            browser_page.locator("summary", has_text="发布版本").click()
            browser_page.get_by_role("link", name="v1", exact=True).click()
            assert meeting_return.get_attribute("href") == expected_meeting
            meeting_return.click()
            frame.get_by_role("button", name="查看议题与共享证据").click(timeout=25000)
            browser_page.get_by_role("button", name="认领本版验证").click()
            browser_page.get_by_role("button", name="交回认领").wait_for()
            assert meeting_return.get_attribute("href") == expected_meeting
            assert browser_page.url.endswith("#verification")
            browser_page.get_by_role("button", name="打开工作区导航").click()
            browser_page.get_by_role("link", name="工作台", exact=True).click()
            assert browser_page.url == workspace + "?org=" + a[0]
            assert not browser_page.locator(".operator-tools").evaluate("e=>e.open")
            assert browser_page.locator('#work-navigation a',has_text="共享会议").get_attribute("href")=="/my/waveacross/meetings?org="+a[0]
            browser_page.get_by_role("button", name="打开工作区导航").click()
            browser_page.get_by_role("link",name="共享会议",exact=True).click()
            browser_page.get_by_role("link",name=map_data["items"][0]["card"]["title"],exact=False).click()
            frame.get_by_role("button",name="查看议题与共享证据").wait_for()
            assert browser_page.url.endswith(expected_meeting)
            browser_page.go_back()
            browser_page.go_back()
            assert browser_page.url==workspace+"?org="+a[0]
            assert browser_page.locator("#work-navigation a",has_text="资料来源").get_attribute("href").endswith("/unlock#open/connectors?org="+a[0])
            assert browser_page.locator("#work-navigation a",has_text="会议地图").count()==0
            # Serve the shipped unlock UI without depending on a developer's running operator service.
            local_tools=browser_page.locator("#work-navigation a",has_text="资料来源")
            browser_page.get_by_role("button",name="打开工作区导航").click()
            browser_page.locator(".operator-tools summary").click()
            operator_url=local_tools.get_attribute("href").split("#")[0]
            options_url=operator_url.removesuffix("/unlock")+"/api/agent-options"
            unlock_html=Path(__file__).resolve().parents[1]/"workbench"/"unlock.html"
            browser_page.route(operator_url,lambda route:route.fulfill(path=unlock_html,content_type="text/html; charset=utf-8"))
            browser_page.route(options_url,lambda route:route.fulfill(status=403,body=""))
            local_tools.click()
            return_link=browser_page.get_by_role("link",name="返回组织工作区")
            return_link.wait_for()
            assert return_link.get_attribute("href")==workspace+"?org="+a[0]
            return_link.click()
            browser_page.unroute(operator_url)
            browser_page.unroute(options_url)
            assert browser_page.url==workspace+"?org="+a[0]
            switcher=browser_page.locator(".work-views summary")
            map_link=browser_page.get_by_role("link",name="打开会议地图")
            switcher.click()
            assert map_link.get_attribute("href")=="/my/waveacross/map?org="+a[0]
            # Initial page display must not undo an early click. Restoring
            # from the browser cache must dismiss a previously open menu.
            browser_page.evaluate("window.dispatchEvent(new PageTransitionEvent('pageshow'))")
            assert map_link.is_visible()
            browser_page.evaluate("window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true}))")
            assert not map_link.is_visible()
            switcher.click()
            if screenshots:
                for width in (390,1440):
                    browser_page.set_viewport_size({"width":width,"height":844 if width==390 else 900})
                    assert map_link.is_visible()
                    browser_page.screenshot(path=str(screenshots/f"{width}-工作区切换视图.png"))
                browser_page.set_viewport_size({"width":390,"height":844})
                switcher.focus()
            browser_page.keyboard.press("Escape")
            assert not map_link.is_visible() and switcher.evaluate("el=>el===document.activeElement")
            switcher.click()
            map_link.click()
            assert browser_page.url == portal+"/map?org="+a[0]
            browser_page.go_back()
            assert browser_page.url == workspace+"?org="+a[0]
            assert not map_link.is_visible()
            assert browser_page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            if screenshots:
                browser_page.screenshot(path=str(screenshots/"390-成员工作区.png"))
            browser_page.get_by_role("link", name="甲组实测 · v2 继续验证").click()
            assert browser_page.url.endswith("?version=2#verification")
            session.post(detail_url+"/verify", data={"csrf_token":csrf(session.get(detail_url)),
                         "version":"2","action":"claim"}).raise_for_status()
            collaborating = peer_session.get(detail_url)
            assert "正在验证" in collaborating.text and "我要独立复测" in collaborating.text
            peer_session.post(detail_url+"/verify", data={"csrf_token":csrf(collaborating),
                              "version":"2","action":"claim","independent":"yes"}).raise_for_status()
            peer_session.post(detail_url+"/verify", data={"csrf_token":csrf(peer_session.get(detail_url)),
                              "version":"2","action":"release"}).raise_for_status()
            browser_page.get_by_role("button", name="交回认领").click()
            browser_page.get_by_role("button", name="认领本版验证").click()
            browser_page.get_by_text("提交本版验证").click()
            browser_page.get_by_label("观察到的结果").fill("成员复测：低温四次成功")
            browser_page.get_by_label("出处定位").fill("验证笔记第 3 行")
            browser_page.get_by_role("button",name="提交验证报告").click()
            browser_page.get_by_text("成员复测：低温四次成功").wait_for()
            assert browser_page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            if screenshots:
                browser_page.screenshot(path=str(screenshots/"390-正式成员验证报告.png"),full_page=True)
            verify_reminder_pages(browser_page, session, portal, Room(source_path, b[0]), a[0], screenshots, prefix, password)
            browser.close()
            from verify_calls import verify_calls
            verify_calls(driver, base, prefix, password, a[0], b[0], screenshots)
            from verify_contacts import verify_contacts
            verify_contacts(driver, base, session, peer_session, a[0], b[0], screenshots)
    else:
        session.post(detail_url+"/verify", data={"csrf_token":csrf(current),"version":"2","action":"claim"}).raise_for_status()
        session.post(detail_url+"/verify", data={"csrf_token":csrf(current),"version":"2","action":"submit",
                     "report":"成员复测：低温四次成功","locator":"验证笔记第 3 行"}).raise_for_status()
    pending = peer_session.get(detail_url)
    assert "成员复测：低温四次成功" in pending.text
    record_id = html.fromstring(pending.content).xpath('//form[button[@value="accept"]]/input[@name="record_id"]/@value')[0]
    peer_session.post(detail_url+"/verify", data={"csrf_token":csrf(pending),"record_id":record_id,"version":"2",
                      "action":"accept","note":"已比对实验笔记"}).raise_for_status()
    assert "已比对实验笔记" in session.get(detail_url).text
    if screenshots:
        capture_portal(base, session, a[0], screenshots)
    assert query(a, legacy_headers).status_code == 200
    assert requests.get(base+f"/waveacross/api/agent/{a[1]}/findings/qa",headers=legacy_headers,timeout=10).status_code==403
    assert "仅可读取判断列表" in session.get(research, params={"org":a[0]}).text
    assert "当前没有有效授权" in session.get(research, params={"org":b[0]}).text
    first = issue(a)
    assert query(a, legacy_headers).status_code == 403
    key_a, key_b = issue(a), issue(b)
    assert query(a, first).status_code == 403
    assert query(b, key_a).status_code == 403
    assert query(a, key_a).json()["items"][0]["title"] == "甲组实测"
    assert query(b, key_b).json()["items"][0]["title"] == "乙组实测"
    if mcp_python:
        client = """
import asyncio, os, sys
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
async def test():
    params=StdioServerParameters(command=sys.executable,args=[sys.argv[1]],env=dict(os.environ))
    async with stdio_client(params) as (reader, writer):
        async with ClientSession(reader, writer) as session:
            await session.initialize()
            assert {x.name for x in (await session.list_tools()).tools} == {'list_published_research','get_topic','get_evidence'}
            res=await session.call_tool('list_published_research',{})
            assert not res.is_error and res.structured_content['items'][0]['title'] == '甲组实测'
            detail=await session.call_tool('get_topic',{'topic':'qa'})
            if sys.argv[2:] == ['revised']:
                assert not detail.is_error and detail.structured_content['version']==3
                assert detail.structured_content['versions'][1]['version']==2
                latest=await session.call_tool('get_evidence',{'topic':'qa','version':3})
                assert latest.structured_content['evidence'][0]['excerpt']=='低温样机需要复测'
                return
            assert not detail.is_error and detail.structured_content['version']==2 and detail.structured_content['versions'][1]['version']==1
            evidence=await session.call_tool('get_evidence',{'topic':'qa','version':2})
            assert not evidence.is_error
            first=evidence.structured_content['evidence'][0]
            if sys.argv[2:] == ['denied']:
                assert first == dict(source_status='denied', name='', locator='', excerpt='')
                assert detail.structured_content['evidence'][0] == first
                assert evidence.structured_content['evidence'][1]['source_status']=='observed'
            elif len(sys.argv)>2:
                assert first['share_status']=='withheld' and not first['excerpt'] and not first['locator']
            else:
                assert first['locator']=='第 7 行' and first['source_status']=='observed'
            assert len(evidence.structured_content['evidence'])==2 and 'journal_seq' not in str(evidence.structured_content)
asyncio.run(test())
"""
        adapter = Path(__file__).resolve().parents[1] / "mcp" / "odoo_server.py"
        env = dict(os.environ, OM_ODOO_MEMBERSHIP=str(a[1]), OM_ODOO_PORT=str(port), OM_ODOO_AGENT_TOKEN=key_a["Authorization"][7:])
        subprocess.run([str(mcp_python), "-c", client, str(adapter)], env=env, check=True, timeout=60)
    journal.scan_state("feishu", "denied")
    paused = session.get(detail_url, timeout=10)
    assert "最近未获读取许可" in paused.text and "已隐藏摘录" in paused.text
    assert "获准摘录：低温出现一次失败。" not in paused.text and "第 7 行" not in paused.text
    assert "获准摘录：室温三次成功。" in paused.text
    if mcp_python:
        subprocess.run([str(mcp_python), "-c", client, str(adapter), "denied"], env=env, check=True, timeout=60)
    journal.scan_state("feishu", "ready")
    assert "获准摘录：低温出现一次失败。" in session.get(detail_url, timeout=10).text
    print("Journal: denied quote and locator hidden, independent source retained, authorized quote restored.")
    Room(source_path, a[0]).save_finding({"topic":"qa","version":2,"withhold_excerpt":0}, reviewer="隔离审核")
    masked = session.get(detail_url)
    redacted=session.get(digest_url).json()
    assert "获准摘录：低温出现一次失败。" not in str(redacted)
    assert "本版已撤下这段共享摘录" in masked.text and "获准摘录：低温出现一次失败。" not in masked.text
    assert "获准摘录：室温三次成功。" in masked.text and "成员复测：低温四次成功" in masked.text
    if mcp_python:
        subprocess.run([str(mcp_python), "-c", client, str(adapter), "masked"], env=env, check=True, timeout=60)
    Room(source_path, b[0]).save_finding({"topic":"qa", "version":1, "withdraw":True})
    assert query(b, key_b).json()["items"] == []
    assert session.get(research+"/"+b[0]+"/qa").status_code==404
    changed = session.get(map_findings_b, headers=previous_b)
    assert changed.status_code == 200 and changed.json()["items"] == []
    # Alpha still depends on the live receipt journal. Beta must round-trip
    # a redacted excerpt, two published versions and its prior withdrawal.
    beta = Room(source_path, b[0])
    beta.save_finding(dict(card, topic="ledger"))
    beta.save_finding(dict(card, topic="ledger", version=2, change="再次复核", finding="已完成复测"))
    beta.save_finding(dict(topic="ledger", version=1, withhold_excerpt=0), reviewer="QA")
    rehearse(port, source_path, container, linked_org=a[0], eligible=b[0])
    if browser_check:
        verify_handoff(port, source_path, container, a[0], base, peer_session, screenshots, prefix, password)
        changed = session.get(map_findings_a, headers=previous_a, timeout=10)
        assert changed.status_code == 200
        head = changed.json()["items"][0]
        assert head["version"] == 3 and head["origins"][0]["call"]
        assert query(a, key_a).json()["items"][0]["version"] == 3
        report = session.get(digest_url, timeout=10).json()
        assert [row["version"] for row in report["records"]] == [1, 2, 3]
        assert report["records"][-1]["evidence"][0]["excerpt"] == "低温样机需要复测"
        assert {m["id"] for m in report["meetings"]} == {earlier["id"], joined_cards[0]}
        if mcp_python:
            subprocess.run([str(mcp_python), "-c", client, str(adapter), "revised"], env=env, check=True, timeout=60)
        print("Published revision: map origin, weekly digest, meetings and scoped Agent see v3.")
        native = seed(container, prefix, password, False)
        from verify_editions import verify_editions
        with sync_playwright() as driver:
            verify_editions(driver, base, peer_session, session, native[0], a[0], screenshots)
        hidden = requests.get(f"{base}/waveacross/api/agent/{a[1]}/findings/qa", headers=key_a, timeout=10).json()
        assert hidden["evidence"][0]["share_status"] == "withheld" and "低温样机需要复测" not in str(hidden)
        assert not session.get(digest_url).json()["records"][-1]["evidence"]
    session.post(portal + "/action", data={"csrf_token":csrf(session.get(portal)), "form":"membership",
                 "action":"leave", "record_id":a[1]}).raise_for_status()
    assert session.get(research, params={"org":a[0]}).status_code == 404
    assert query(a, key_a).status_code == 403
    assert session.get(detail_url).status_code==404
    assert session.get(digest_url).status_code==404
    assert session.get(map_findings_a, headers=previous_a).status_code == 404
    assert session.get(portal+"/map/"+a[0]+"/meetings").status_code==404
    assert session.get(research, params={"org":b[0]}).status_code == 200
    assert query(b, key_b).status_code == 200
    data = {"csrf_token":csrf(session.get(research, params={"org":b[0]})), "org":b[0], "action":"revoke"}
    revoked = session.post(portal + "/agent", data=data)
    revoked.raise_for_status()
    assert "当前没有有效授权" in revoked.text
    assert not html.fromstring(revoked.content).xpath('//button[@value="revoke"]')
    assert query(b, key_b).status_code == 403
    session.post(base + "/web/session/logout", data={"csrf_token":csrf(session.get(portal)),
                 "redirect":"/my/waveacross"}, timeout=10).raise_for_status()
    assert "/web/login" in session.get(research).url
    print("Verified Odoo login, two organizations, map and versioned source excerpts, member verification and independent review, scoped Agent keys, publication withdrawal and membership revocation.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--source-db", type=Path, required=True)
    parser.add_argument("--container", required=True)
    parser.add_argument("--mcp-python", type=Path)
    parser.add_argument("--screenshots", type=Path, help="Optional QA captures with Playwright and Chrome")
    parser.add_argument("--browser-check", action="store_true", help="Follow the mobile map to evidence, submit a report with Chrome")
    args = parser.parse_args()
    verify(args.port, args.source_db, args.container, args.mcp_python, args.screenshots, args.browser_check)
