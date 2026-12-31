"""Two real portal sessions, one opt-in and one organization meeting."""
from playwright.sync_api import expect


def verify_contacts(driver, base, session, peer_session, org, other, screenshots):
    root = base + "/my/waveacross"
    topic = f"{root}/research/{org}/qa"

    with driver.chromium.launch(channel="chrome", args=["--use-fake-device-for-media-stream"]) as browser:
        def page_for(login, width):
            context = browser.new_context(viewport={"width": width, "height": 844}, locale="zh-CN")
            context.add_cookies([{"name": "session_id", "value": login.cookies["session_id"], "url": base}])
            page = context.new_page()
            page.set_default_timeout(12000)
            page.on("dialog", lambda dialog: dialog.accept())
            return page

        member, peer = page_for(session, 1280), page_for(peer_session, 390)

        def check_layout(page, section, name):
            area = page.locator(section)
            area.scroll_into_view_if_needed()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            if screenshots:
                page.screenshot(path=str(screenshots / f"{page.viewport_size['width']}-{name}.png"))

        member.goto(topic + "?version=1&invitation=1#invitation")
        expect(member.locator("#contacts")).to_have_count(0)
        member.locator("#invitation:target").get_by_role("link", name="查看新版交流意愿").click()
        expect(member).to_have_url(topic + "?version=2#contacts")
        token = member.locator('#contacts input[name=csrf_token]').first.input_value()
        stale = member.request.post(topic + "/contact", form={"csrf_token": token, "action": "open", "version": 1})
        assert stale.status == 409
        assert member.request.get(topic + "?version=1&people=panel").status == 409
        assert peer.request.get(f"{root}/research/{other}/qa?version=2&people=panel").status == 404
        member.locator("#contacts button[value=open]").click()
        expect(member.locator("#contacts")).to_contain_text("已开放交流")

        peer.goto(root + "/map?org=" + org)
        peer.wait_for_function("window.memberMapFindings?.some(f=>f.contact?.available===1)")
        assert "研究成员" not in peer.evaluate("JSON.stringify(window.memberMapFindings)")
        atlas = peer.frame_locator("#atlas")
        question = "谁愿意聊甲组实测？"
        denied = peer.request.post(f"{root}/map/{other}/match", form={
            "csrf_token": peer.locator("#governed-atlas").get_attribute("data-csrf"), "question": question})
        assert denied.status == 404
        if not peer.locator("#governed-atlas").get_attribute("data-match"):
            off = member.request.post(f"{root}/map/{org}/match", form={"csrf_token": token, "question": question})
            assert off.json()["state"] == "off"
        atlas.locator("#utterance").fill(question)
        atlas.locator("#send-chat").click()
        expect(atlas.locator("#messages")).to_contain_text("提到的议题")
        expect(atlas.locator("#messages")).to_contain_text("1 人愿意交流")
        expect(atlas.locator("#messages [data-match-turn]")).to_have_count(0)
        events = atlas.locator("#messages .topic-events").first
        events.locator("summary").click()
        target = events.get_by_role("button", name="甲组复测讨论")
        expect(target).to_contain_text("柏林")
        for width in (1280, 390):
            peer.set_viewport_size({"width": width, "height": 844})
            target.scroll_into_view_if_needed()
            assert events.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
            check_layout(peer, "#atlas", "议题活动")
            target.click()
            back_link = atlas.locator("#panel .event-topic")
            expect(back_link).to_contain_text("1 人愿意交流")
            assert "&meeting=" in back_link.get_attribute("href")
            check_layout(peer, "#atlas", "会议与交流")
            back_link.click()
            expect(peer.locator("#atlas-contacts #contacts")).to_contain_text("研究成员")
            assert peer.locator("#contacts input[name=meeting]").first.input_value()
            peer.keyboard.press("Escape")
            expect(back_link).to_be_focused()
            atlas.locator("#panel [data-act=back]").click()
            expect(target).to_be_visible()
        atlas.locator("#utterance").fill("谁愿意交流")
        atlas.locator("#send-chat").click()
        link = atlas.locator('#messages a[href*="#contacts"]').last
        expect(link).to_be_visible()
        check_layout(peer, "#atlas", "地图找人")
        map_url = peer.url
        link.click()
        expect(peer.locator("#atlas-contacts #contacts")).to_contain_text("研究成员")
        assert "研究成员" not in atlas.locator("#messages").inner_text()
        assert peer.url == map_url
        check_layout(peer, "#contacts", "议题交流")
        peer.locator("#contacts button[value=invite]").click()
        expect(peer.locator("#contacts")).to_contain_text("等对方回应")
        assert peer.url == map_url
        peer.locator("#atlas-contacts .btn-close").click()
        expect(peer.locator("#atlas-contacts #contacts")).to_have_count(0)
        expect(atlas.locator("#messages")).to_contain_text("1 个邀请已发出")
        member.goto(root + "/workspace?org=" + other)
        expect(member.locator("#contact-inbox")).to_have_count(0)
        member.goto(root + "/map")
        member.locator("#wa-updates-entry").click()
        member.locator('#atlas-updates a[href$="people=incoming#contacts"]').click()
        expect(member.locator("#contacts:target")).to_contain_text("待我回应的邀请")
        expect(member.locator("#contacts button[value=accept]")).to_have_count(1)
        expect(member.locator("#contacts button[value=invite]")).to_have_count(0)
        member.goto(root + "/workspace?org=" + org)
        expect(member.locator("#contact-inbox")).to_contain_text("项目复核人")
        check_layout(member, "#contact-inbox", "工作台邀请")
        member.locator("#contact-inbox a").first.click()
        invitation = member.url
        expect(member.locator("#invitation:target")).to_contain_text("邀请你讨论")
        check_layout(member, "#contacts", "接受邀请")
        member.set_viewport_size({"width": 320, "height": 700})
        check_layout(member, "#contacts", "接受邀请")
        member.locator("#invitation button[value=accept]").click()
        expect(member.locator("#invitation:target button[value=start]")).to_be_visible()
        peer.goto(root + "/workspace?org=" + org)
        peer.locator("#contact-inbox a").first.click()
        check_layout(peer, "#contacts", "发起会议")
        peer.locator("#contacts button[value=start]").click()
        peer.wait_for_url("**/calls/*?enter=1", wait_until="commit")
        call = peer.url.split("?")[0]
        member.goto(root + "/workspace?org=" + org)
        member.locator("#contact-inbox a").filter(has_text="查看会议").click()
        expect(member).to_have_url(call)
        expect(member.locator("button[value=join]")).to_be_visible()
        peer.frame_locator("#wa-discuss").locator(".o-mail-WelcomePage").wait_for()
        peer.get_by_role("button", name="结束会议", exact=True).click()
        expect(peer).to_have_url(call)
        member.goto(root + "/workspace?org=" + org)
        member.locator("#contact-inbox a").filter(has_text="会后记录").click()
        expect(member).to_have_url(call)
        expect(peer.get_by_role("link", name="返回交流议题")).to_be_visible()
        peer.get_by_role("link", name="返回交流议题").click()
        expect(peer.locator("#invitation:target")).to_contain_text("查看会后记录")
        check_layout(peer, "#contacts", "会后回访")
        peer.locator("#contacts button[value=close]").click()
        expect(peer.locator("#contacts")).not_to_contain_text("查看会后记录")
        member.goto(invitation)
        expect(member.locator("#invitation:target")).to_have_text("这条邀请已结束或不可见。")
        member.goto(topic + "?version=2#contacts")
        member.get_by_text("已开放交流").click()
        member.locator("#contacts button[value=withdraw]").click()
        expect(member.locator("#contacts button[value=open]")).to_be_visible()
        peer.goto(root + "/workspace?org=" + org)
        expect(peer.locator("#contact-inbox")).to_have_count(0)
    print("Topic contacts: opt-in, map, private invitation, acceptance, Discuss, record, withdrawal and isolation passed.")
