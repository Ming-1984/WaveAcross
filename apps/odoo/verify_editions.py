"""Browser acceptance for a native first publication and withdrawal."""
from playwright.sync_api import expect


def verify_editions(driver, base, reviewer, member, native, migrated, screens):
    portal = base + "/my/waveacross"
    browser = driver.chromium.launch(channel="chrome")
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    ctx.add_cookies([{"name": "session_id", "value": reviewer.cookies["session_id"], "url": base}])
    page = ctx.new_page()
    page.goto(f"{portal}/research/{migrated}/qa")
    panel = page.locator("#evidence")
    panel.get_by_text("撤下摘录", exact=True).click()
    expect(panel.locator("[name=slot]")).to_have_value("0")
    panel.locator("[name=confirm]").check()
    panel.get_by_role("button", name="确认撤下摘录").click()
    expect(panel).to_contain_text("本版已撤下这段共享摘录")
    expect(panel.locator("a")).to_have_count(0)
    assert "低温样机需要复测" not in member.get(f"{portal}/research/{migrated}/qa?version=2").text
    assert not member.get(f"{portal}/map/{migrated}/findings").json()["items"][0].get("origins")
    initial = member.get(f"{portal}/research?org={native}")
    assert initial.ok and 'id="new-topic"' not in initial.text
    page.goto(initial.url)
    form = page.locator("#new-topic")
    form.locator("summary").click()
    title = "电池续航与温度"
    for key, text in [("title", title), ("finding", "室温下连续运行达到八小时"),
                      ("conditions", "室温，轻负载"), ("next", "对比低温下的放电曲线")]:
        form.locator(f"[name={key}]").fill(text)
    form.locator("[name=confirm_publish]").check()
    for width in (320, 1280, 390):
        page.set_viewport_size({"width": width, "height": 844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if screens:
            page.screenshot(path=str(screens / f"{width}-新建议题.png"), full_page=True)
    form.get_by_role("button", name="发布首版").click()
    expect(page.locator("h1")).to_contain_text(title)
    url = page.url.split("?")[0]
    card = member.get(f"{portal}/map/{native}/findings")
    row, = card.json()["items"]
    assert row["title"] == title and row["version"] == 1
    assert member.get(url).ok and "确认撤回议题" not in member.get(url).text
    digest = f"{portal}/map/{native}/digest/{row['topic']}"
    assert member.get(digest).json()["records"][0]["title"] == title
    expect(page.locator("#evidence summary")).to_have_count(0)
    removal = page.locator("#withdraw-topic")
    removal.locator("summary").click()
    removal.locator("[name=confirm]").check()
    removal.get_by_role("button", name="确认撤回议题").click()
    expect(page.get_by_role("status").filter(has_text="议题已撤回")).to_be_visible()
    for link in (url, url + "?version=1", digest):
        assert member.get(link).status_code == 404
    changed = member.get(f"{portal}/map/{native}/findings", headers={"If-None-Match":card.headers["etag"]})
    assert changed.status_code == 200 and changed.json()["items"] == []
    assert member.get(f"{portal}/research/{migrated}/qa").ok
    browser.close()
    print("Native editions: original unlinked, first published without SQLite, withdrawal hid URLs, digest and map.")
