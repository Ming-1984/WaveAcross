"""Two browser contexts, real Odoo Discuss/WebRTC and simulated cameras, mics and cities."""

import re
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from time import monotonic

CAMERA_ON = 'button[title="打开相机"],button[title="Turn camera on"]'
CAMERA_OFF = 'button[title="关闭摄像头"],button[title="Turn camera off"]'
INTERRUPTION = "摄像头中断，点相机重试"


def verify_calls(driver, base, prefix, password, org, other, screenshots):
    options = ["--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"]
    with TemporaryDirectory() as directory:
        if sys.platform == "win32":
            # Chrome on Windows can lose its default virtual camera. Use a moving
            # test bar through the native capture path. Keep permission checks intact.
            video = Path(directory) / "camera.y4m"
            with video.open("wb") as stream:
                stream.write(b"YUV4MPEG2 W640 H360 F20:1 Ip A1:1 C420jpeg\n")
                for offset in range(0, 600, 15):
                    line = bytes([64]) * offset + bytes([168]) * 55 + bytes([64]) * (585 - offset)
                    stream.write(b"FRAME\n" + line * 360 + bytes([128]) * (640 * 180))
            options.append(f"--use-file-for-fake-video-capture={video}")
        with (
            driver.chromium.launch(channel="chrome", args=options) as first,
            driver.chromium.launch(channel="chrome", args=options) as second,
        ):
            _exercise(first, second, base, prefix, password, org, other, screenshots)


def _exercise(first, second, base, prefix, password, org, other, screenshots):
    from playwright.sync_api import expect

    path = base + "/my/waveacross"

    def sign_in(suffix, width, lat, lon):
        ctx = (second if suffix == "-peer" else first).new_context(
            viewport={"width": width, "height": 844},
            locale="zh-CN",
            geolocation={"latitude": lat, "longitude": lon},
            permissions=["geolocation", "microphone", "camera"],
        )
        ctx.add_init_script("""window.qaPeers=[];window.RTCPeerConnection=class extends RTCPeerConnection {
            constructor(...args) {super(...args); window.qaPeers.push(this);}
        };
        window.qaMedia=async()=>{
            const totals={sent:0,received:0,samples:0};
            for(const peer of window.qaPeers){
                if(peer.connectionState!=="connected") continue;
                const stats=await peer.getStats();
                stats.forEach(s=>{
                    if(s.type==="outbound-rtp" && s.kind==="video") totals.sent+=s.framesEncoded||0;
                    if(s.type==="inbound-rtp" && s.kind==="video") totals.received+=s.framesDecoded||0;
                    if(s.type==="inbound-rtp" && s.kind==="audio") totals.samples+=s.totalSamplesReceived||0;
                });
            }
            totals.playing=Array.from(document.querySelectorAll("video")).filter(
                v=>v.readyState>=2 && v.videoWidth>0 && !v.paused
                    && v.srcObject?.getVideoTracks().some(t=>t.readyState==="live")
            ).length;
            return totals;
        }""")
        page = ctx.new_page()
        page.set_default_timeout(30000)
        page.goto(base + "/web/login")
        page.locator("input[name=login]").fill(prefix + suffix)
        page.locator("input[name=password]").fill(password)
        page.locator('form[action*="/web/login"] button[type=submit]').first.click()
        page.wait_for_url("**/my/waveacross/map*")
        return page

    outside = sign_in("-owner", 320, 0, 0)
    host = sign_in("", 1280, 52.52, 13.405)
    peer = sign_in("-peer", 390, 22.54, 114.06)
    host.goto(path + "/map?org=" + org)
    host.locator(".wa-create-call").click()
    host.locator(".wa-calls input[name=title]").wait_for()
    host.locator("input[name=title]").fill("跨城研究讨论")
    host.locator(".wa-calls form button").click()
    host.wait_for_url("**/calls/*?enter=1")
    url = host.url.split("?")[0]

    native = host.locator("#wa-discuss").get_attribute("src")

    assert outside.request.get(url).status == 404
    assert outside.request.get(base + native).status == 404
    outside.context.close()
    assert not host.request.get(f"{path}/map/{other}/findings").json()["calls"]
    assert peer.request.get(base + native).status == 404

    def join(page):
        page.bring_to_front()
        frame = page.frame_locator("#wa-discuss")
        welcome = frame.locator(".o-mail-WelcomePage")
        welcome.wait_for()
        native_frame = page.locator("#wa-discuss").element_handle().content_frame()
        native_frame.wait_for_function("()=>document.querySelector('video')?.videoWidth > 0", timeout=12000)
        if page is host:
            # A camera that disappears during preview leaves the user in the lobby.
            welcome.locator(CAMERA_OFF).first.click()
            lose_next_camera(native_frame)
            welcome.locator(CAMERA_ON).first.click()
            expect(frame.get_by_text(INTERRUPTION, exact=True)).to_be_visible()
            welcome.locator(CAMERA_ON).first.click()
            native_frame.wait_for_function("()=>document.querySelector('video')?.videoWidth > 0")
        frame.locator(
            'button[title="加入频道"],button[aria-label="加入频道"],button[title="Join Channel"],button[aria-label="Join Channel"]'
        ).first.click()
        native_frame.locator('button[name="disconnect"]').first.wait_for()
        expect(page.locator("#wa-presence")).to_contain_text(
            "2 人在线" if page is peer else "1 人在线", timeout=16000
        )
        return native_frame

    frame1 = join(host)
    peer.goto(path + "/map?org=" + org)
    atlas = peer.frame_locator("#atlas")
    peer.wait_for_function("()=>window.memberMapCalls?.some(c=>c.count===1)")
    atlas.locator("#map-query").fill("跨城研究讨论")
    atlas.locator('[data-item^="call-"]').first.click()
    expect(atlas.locator("#panel")).not_to_contain_text("你正在参会")
    atlas.get_by_role("button", name="打开入会预览").click()
    peer.wait_for_url("**/calls/*?enter=1")
    frame2 = join(peer)
    verify_media(host, frame1, peer, frame2, screenshots)

    frame1.locator('button[title="聊天"],button[title="Chat"]').last.click()

    editor = frame1.locator("textarea:visible, [contenteditable=true]:visible").last
    editor.fill("低温样机需要复测")
    editor.press("Enter")
    frame1.get_by_text("低温样机需要复测", exact=True).first.wait_for()
    room_id = url.rsplit("/", 1)[1]
    mobile_map = verify_live_map(peer, frame2, room_id, org, screenshots)
    mobile_map.close()
    observer = verify_live_map(host, frame1, room_id, org, screenshots)
    observer.frame_locator("#atlas").locator("#panel").press("Escape")
    foreign_map = host.context.new_page()
    foreign_map.goto(f"{path}/map?org={other}&call={room_id}")
    expect(foreign_map.locator("#atlas-status")).to_contain_text("不在当前地图范围内")
    expect(foreign_map.frame_locator("#atlas").locator("#panel")).not_to_contain_text("跨城研究讨论")
    foreign_map.close()
    observer.bring_to_front()

    if screenshots:
        observer.frame_locator("#atlas").locator("#globe").click()
        observer.wait_for_timeout(800)
        observer.screenshot(path=str(screenshots / "双城通话.png"))
    host.on("dialog", lambda d: d.accept())
    host.get_by_role("button", name="结束会议").click()
    for page in (host, peer):
        page.wait_for_url(url)
        page.get_by_role("heading", name="会议聊天").wait_for()
        page.get_by_text("低温样机需要复测", exact=True).first.wait_for()
        assert page.request.get(base + native).status == 404
    peer.get_by_role("link", name="在地图查看", exact=True).click()
    expect(peer.frame_locator("#atlas").locator("#panel")).to_contain_text("跨城研究讨论")
    peer.frame_locator("#atlas").locator(f'#panel .recording-controls a[href^="/my/waveacross/calls/{room_id}"]').last.click()
    peer.get_by_role("heading", name="会议聊天").wait_for()
    observer.evaluate("()=>refreshContext()")
    observer.wait_for_function("window.memberMapCalls?.some(c=>c.ended && !c.count)")
    host.locator("#recap:not([data-pending]) .wa-quote").first.click()
    expect(host.locator(".wa-chat-line:target")).to_contain_text("低温样机需要复测")
    host.locator('#followup button[value="day"]').click()
    expect(host.locator('#followup button[value="clear"]')).to_be_visible()
    assert not peer.request.get(f"{path}/map/{org}/findings").json()["meetingReminders"]
    assert not host.request.get(f"{path}/map/{other}/findings").json()["meetingReminders"]
    observer.evaluate("()=>refreshContext()")
    observer.wait_for_function("window.memberCallReminders?.length===1")
    assistant = observer.frame_locator("#atlas")
    assistant.locator("#utterance").fill("我的提醒")
    assistant.locator("#send-chat").click()
    assistant.locator(f'a[href*="/calls/{room_id}#followup"]').first.click()
    observer.locator('#followup button[value="clear"]').click()
    expect(observer.locator('#followup button[value="day"]')).to_be_visible()
    assert not host.request.get(f"{path}/map/{org}/findings").json()["meetingReminders"]
    print("Meeting quote, private reminder, assistant navigation and cancellation passed.")
    print(
        "Odoo Discuss passed with two simulated devices, two mapped cities, text, access checks and room closure."
    )

    # The host already has a handwritten report for v2. A citation is independent.
    observer.locator(".wa-chat-line a").first.click()
    expect(observer.locator("#cite blockquote")).to_contain_text("低温样机需要复测")
    form = observer.locator("#cite form").filter(has_text="甲组实测")
    form.locator("select").select_option("challenge")
    data = form.evaluate("el=>Object.fromEntries(new FormData(el))")
    data["action"] = "cite"
    target = f"{path}/research/{org}/qa"
    for scope, version in [(other, "1"), (org, "1")]:
        stale = observer.request.post(f"{path}/research/{scope}/qa/verify", form={**data, "version": version})
        assert stale.ok and "低温样机需要复测" not in stale.text()
        assert ("发言已变化" if scope == other else "判断已有新版") in stale.text()
    if screenshots:
        observer.screenshot(path=str(screenshots / "1280-关联议题.png"))
    form.get_by_role("button", name="提交复核").click()
    evidence = observer.locator("#verification article").filter(has_text="低温样机需要复测")
    expect(evidence).to_contain_text("待复核")
    expect(evidence).to_contain_text("反例")
    expect(evidence.locator('button[value="accept"]')).to_have_count(0)
    assert "低温样机需要复测" not in host.request.get(f"{path}/map/{org}/findings").text()
    analyst = sign_in("-analyst", 390, 0, 0)
    analyst.goto(target)
    analyst.locator("#verification input[name=independent]").check()
    analyst.locator("#verification button[value=claim]").click()
    expect(analyst.locator("#verification button[value=release]")).to_be_visible()
    assert "低温样机需要复测" not in analyst.locator("#verification").inner_text()
    analyst.goto(path + "/map?org=" + org)
    analyst.wait_for_function("window.memberMapFindings?.length")
    expect(analyst.locator("#wa-updates-entry")).to_be_hidden()
    peer.goto(f"{path}/workspace?org={org}")
    peer.locator("#review-inbox a").filter(has_text="会议发言").click()
    review = peer.locator("#verification article").filter(has_text="低温样机需要复测")
    review.locator("blockquote a").click()
    original = peer.locator("#original-message")
    expect(original.locator("blockquote")).to_contain_text("低温样机需要复测")
    expect(peer.locator(".wa-chat-line")).to_have_count(0)
    assert peer.evaluate("document.documentElement.scrollWidth <= innerWidth")
    original.get_by_role("link", name="查看会议上下文").click()
    expect(peer.locator(".wa-chat-line:target")).to_contain_text("低温样机需要复测")
    peer.goto(target)
    review.locator("textarea[name=note]").fill("已在会议中核对，需补充低温数据")
    assert peer.evaluate("document.documentElement.scrollWidth<=innerWidth")
    if screenshots:
        review.screenshot(path=str(screenshots / "390-复核会议发言.png"))
    review.locator('button[value="accept"]').click()
    expect(review).to_contain_text("已复核")
    draft = review.locator("details").filter(has_text="起草修订")
    expect(draft.locator("[name=change]")).to_be_visible()
    expect(review.locator("[name=change]")).to_have_value("反例复核：已在会议中核对，需补充低温数据")
    original = peer.locator("p.lead").first.inner_text()
    proposal = "待补充低温数据，暂不推广到低温场景"
    review.locator("[name=finding]").fill(proposal)
    review.locator("button[value=save_revision]").click()
    expect(review).to_contain_text("已保存")
    expect(review.locator("[name=finding]")).to_have_value(proposal)
    expect(peer.locator("p.lead").first).to_have_text(original)
    for width in (320, 1280, 390):
        peer.set_viewport_size({"width": width, "height": 844})
        assert peer.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if screenshots:
            review.screenshot(path=str(screenshots / f"{width}-议题修订.png"))
    peer.reload()
    expect(review.locator("summary").filter(has_text="继续修订")).to_be_visible()
    expect(review.locator("[name=finding]")).to_have_value(proposal)
    observer.reload()
    expect(observer.locator("#verification [name=finding]")).to_have_count(0)
    assert proposal not in observer.content()
    print("Revision draft: reviewer edited a proposal, reloaded it, checked published finding and member isolation.")
    expect(evidence).to_contain_text("已在会议中核对")
    expect(observer.locator("#verification")).to_contain_text("成员复测：低温四次成功")
    print("Meeting evidence, different organization, old version, independent review and source return passed.")
    check_challenge(analyst, host, peer, path, org, other, screenshots)
    analyst.context.close()

    host.context.grant_permissions([], origin=base)
    host.goto(path + "/map?org=" + other)
    atlas = host.frame_locator("#atlas")
    atlas.locator("#utterance").fill("发起会议")
    atlas.locator("#send-chat").click()
    atlas.get_by_role("link", name="发起站内会议").click()
    host.locator(".wa-calls form button").click()
    host.wait_for_url("**/calls/*?enter=1")
    access = host.evaluate("""async()=>Promise.all(['geolocation','camera','microphone'].map(
      async name=>(await navigator.permissions.query({name})).state))""")
    assert access == ["denied"] * 3
    lobby = host.frame_locator("#wa-discuss")
    lobby.locator(".o-mail-WelcomePage").wait_for()
    if screenshots:
        host.screenshot(path=str(screenshots / "拒绝授权.png"))
    lobby.locator('button[title="加入频道"],button[title="Join Channel"]').click()
    expect(host.locator("#wa-presence")).to_contain_text("1 人在线", timeout=16000)
    (room,) = host.request.get(f"{path}/map/{other}/findings").json()["calls"]
    assert room["areas"] == [] and room["count"] == 1
    host.get_by_role("button", name="结束会议").click()
    host.get_by_role("heading", name="会议聊天").wait_for()
    print("Joined without camera, microphone or location. No location was published.")


def lose_next_camera(frame):
    frame.evaluate("""()=>{
        const devices=navigator.mediaDevices;
        const capture=devices.getUserMedia.bind(devices);
        devices.getUserMedia=async constraints=>{
            if(!constraints.video) return capture(constraints);
            delete devices.getUserMedia;
            throw new DOMException('Requested device not found', 'NotFoundError');
        }
    }""")


def verify_live_map(page, frame, room_id, org, screenshots):
    from playwright.sync_api import expect

    page.bring_to_front()
    with page.expect_popup() as opened:
        page.get_by_role("link", name="本场地图（新标签页）").click()
    view = opened.value
    view.wait_for_url("**/my/waveacross/map?**")
    view.bring_to_front()
    assert f"org={org}&call={room_id}" in view.url
    panel = view.frame_locator("#atlas").locator("#panel")
    expect(panel).to_contain_text("跨城研究讨论")
    expect(panel).to_contain_text("你正在参会")
    view.wait_for_function("id=>window.memberMapCalls?.some(c=>c.id===id&&c.areas.length===2&&c.count===2)",
                           arg=int(room_id), timeout=35000)
    before = frame.evaluate("()=>window.qaMedia()")
    deadline = monotonic() + 15
    while True:
        after = frame.evaluate("()=>window.qaMedia()")
        if (after["samples"] - before["samples"] >= 96000
                and all(after[k] - before[k] >= 4 for k in ("received", "sent"))):
            break
        if monotonic() >= deadline:
            raise AssertionError("Call media stopped while viewing the meeting map")
        view.wait_for_timeout(200)
    width = page.viewport_size["width"]
    assert view.evaluate("document.documentElement.scrollWidth <= innerWidth")
    print(f"Live call map at {width}px; media delta:", {k: after[k]-before[k] for k in ("sent", "received", "samples")})
    if screenshots:
        view.screenshot(path=str(screenshots / f"{width}-本场地图.png"))
    return view


def verify_media(host, frame1, peer, frame2, screenshots):
    from playwright.sync_api import expect

    devices = [(host, frame1, 1280), (peer, frame2, 390)]

    def check_media(*, joining=False):
        # wait_for_function treats a Promise as truthy in some Playwright releases.
        # evaluate resolves it before returning, so compare actual samples in Python.
        baseline = [frame.evaluate("()=>window.qaMedia()") for _, frame, _ in devices]
        deadline = monotonic() + 25
        retried = set()
        while True:
            current = [frame.evaluate("()=>window.qaMedia()") for _, frame, _ in devices]
            if all(
                now["sent"] >= start["sent"] + 10
                and now["received"] >= start["received"] + 10
                and now["samples"] > start["samples"]
                and now["playing"] >= 2
                for start, now in zip(baseline, current)
            ):
                print(f"Confirmed media {baseline} -> {current}", flush=True)
                return
            if monotonic() >= deadline:
                raise AssertionError(f"Media stopped: {baseline} -> {current}")
            if joining:
                for page, frame, width in devices:
                    if (
                        width not in retried
                        and frame.get_by_text(INTERRUPTION, exact=True).is_visible()
                        and frame.locator(CAMERA_ON).first.is_visible()
                    ):
                        print(
                            f"Camera unavailable at join on {width}px, using the visible retry control", flush=True
                        )
                        page.bring_to_front()
                        frame.locator(CAMERA_ON).first.click()
                        retried.add(width)
            host.wait_for_timeout(200)

    check_media(joining=True)
    if screenshots:
        for page, frame, width in devices:
            page.screenshot(path=str(screenshots / f"{width}-通话.png"))

    # A lost camera must not hang up the call, prompt for permissions again
    # or restart capture without an explicit click. Exercise the native controls.
    peer.bring_to_front()
    warning = frame2.get_by_text(INTERRUPTION, exact=True)
    camera = frame2.locator(CAMERA_ON).first
    frame2.evaluate("""()=>{
        const devices=navigator.mediaDevices;
        const enumerate=devices.enumerateDevices.bind(devices);
        devices.enumerateDevices=async()=>(await enumerate()).filter(d=>d.kind!=="videoinput");
        const track=window.qaPeers.flatMap(pc=>pc.getSenders()).find(s=>s.track?.kind==="video").track;
        track.stop();
        track.dispatchEvent(new Event("ended"));
    }""")
    missing = frame2.get_by_text("未检测到摄像头，请检查设备", exact=True)
    expect(missing).to_be_visible()
    before = frame1.evaluate("()=>window.qaMedia()")
    deadline = monotonic() + 8
    while frame1.evaluate("()=>window.qaMedia()")["samples"] <= before["samples"] + 24000:
        if monotonic() >= deadline:
            raise AssertionError("Audio did not continue after camera loss")
        host.wait_for_timeout(200)
    assert not frame2.evaluate("""()=>window.qaPeers.some(pc=>pc.getSenders().some(
        s=>s.track?.kind==="video" && s.track.readyState==="live"))""")
    expect(camera).to_be_visible()
    frame2.wait_for_function(
        """()=>{
            const remote=window.qaPeers.flatMap(pc=>pc.getReceivers()).map(r=>r.track);
            return Array.from(document.querySelectorAll('video')).some(v=>v.videoWidth>0
                && v.srcObject?.getVideoTracks().some(t=>remote.includes(t) && t.readyState==='live'))
        }"""
    )
    if screenshots:
        peer.screenshot(path=str(screenshots / "摄像头中断.png"))
    frame2.evaluate("""()=>{
        delete navigator.mediaDevices.enumerateDevices;
        navigator.mediaDevices.dispatchEvent(new Event("devicechange"));
    }""")
    expect(missing).to_have_count(0)
    expect(warning).to_be_visible()
    expect(camera).to_be_visible()
    camera.click()
    expect(warning).to_have_count(0)
    check_media()

    # A manual camera stop is quiet. Simulate a missing device on the next
    # attempt without changing the user's browser permissions.
    frame2.locator(CAMERA_OFF).first.click()
    expect(camera).to_be_visible()
    expect(warning).to_have_count(0)
    lose_next_camera(frame2)
    camera.click()
    expect(warning).to_be_visible()
    expect(frame2.locator(".o-discuss-CallPermissionDeniedDialog")).to_have_count(0)
    camera.click()
    expect(warning).to_have_count(0)
    check_media()
    print("Camera disconnected, audio continued and two-way media recovered after explicit restart.")


def check_challenge(analyst, author, reviewer, path, org, other, screenshots):
    from playwright.sync_api import expect

    endpoint = f"{path}/map/{org}/findings"
    for actor in (author, reviewer):
        assert not any(i.get("challenges") for i in actor.request.get(endpoint).json()["items"])
    assert analyst.request.get(f"{path}/map/{other}/findings").status == 404
    target = f"{path}/research/{org}/qa"
    before = analyst.request.get(endpoint)
    refs = [ref for i in before.json()["items"] for ref in i.get("challenges", [])]
    assert len(refs) == 1 and set(refs[0]) == {"report", "call"}
    reviewer.goto(target)
    reviewer.locator("#contacts button[value=open]").click()
    expect(reviewer.locator("#contacts")).to_contain_text("已开放交流")
    changed = analyst.request.get(endpoint, headers={"If-None-Match": before.headers["etag"]})
    assert changed.status == 200
    suggestion, = [ref for i in changed.json()["items"] for ref in i.get("challenges", [])]
    assert suggestion == {**refs[0], "reviewerAvailable": True}
    analyst.evaluate("() => refreshContext()")
    analyst.wait_for_function("window.memberMapFindings.some(f => f.challenges?.some(c => c.reviewerAvailable))")
    candidate = analyst.context.new_page()
    candidate.goto(f"{path}/workspace?org={org}")
    link = candidate.locator("#challenge-inbox .wa-challenge")
    expect(link).to_contain_text("复核人愿意交流")
    link.click()
    article = candidate.locator("#verification article:target")
    expect(article).to_contain_text("复核了这条反例")
    expect(candidate.locator("#contacts button[value=invite]")).to_have_count(0)
    for width in (1280, 320, 390):
        candidate.set_viewport_size({"width": width, "height": 844})
        assert candidate.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if screenshots:
            article.screenshot(path=str(screenshots / f"{width}-推荐复核人.png"))
    author.goto(target)
    author.locator("#contacts button[value=open]").click()
    expect(author.locator("#contacts")).to_contain_text("已开放交流")
    # A more relevant offer must not silently redirect a previously confirmed invitation.
    article.locator("button[value=invite_reviewer]").click()
    expect(candidate.locator("#verification [role=status]")).to_contain_text("已变化")
    expect(candidate.locator("#contacts button[value=cancel]")).to_have_count(0)
    candidate.close()
    reviewer.locator("#contacts summary").filter(has_text="已开放交流").click()
    reviewer.locator("#contacts button[value=withdraw]").click()
    expect(reviewer.locator("#contacts button[value=open]")).to_be_visible()
    analyst.bring_to_front()
    analyst.evaluate("() => refreshContext()")
    analyst.wait_for_function("window.memberMapFindings.some(f => f.challenges?.some(c => c.canDiscuss))")
    entry = analyst.locator("#wa-updates-entry")
    expect(entry).to_have_attribute("aria-label", "组织动态，1 条新反例")
    response = analyst.request.get(endpoint)
    assert "低温样机需要复测" not in response.text()
    item, = [i for i in response.json()["items"] if i.get("challenges")]
    ref, = item["challenges"]
    assert ref["canDiscuss"] and set(ref) == {"report", "call", "canDiscuss"}
    anchor = "#report-" + str(ref["report"])
    atlas = analyst.frame_locator("#atlas")
    expect(atlas.locator("[data-activity=challenge]").first).to_be_visible()
    atlas.locator("#utterance").click()
    if analyst.locator('#governed-atlas[data-pi="1"]').count():
        method = atlas.locator("#chat-answer-method")
        expect(method).to_be_hidden()
        atlas.locator("#utterance").fill("甲组实测的低温测试结果如何？")
        with analyst.expect_response("**/pi/read", timeout=65000) as first_tool, analyst.expect_response("**/pi/stream", timeout=65000) as selected:
            atlas.locator("#send-chat").click()
        assert selected.value.ok and "text/event-stream" in selected.value.headers["content-type"]
        assert first_tool.value.ok and "tool=read_finding" in first_tool.value.request.post_data, "Expected native finding tool call"
        answer = atlas.locator("#messages")
        expect(answer).to_contain_text("低温样机需要复测", timeout=12000)
        expect(answer).to_contain_text(item["finding"])
        review_link = answer.get_by_role("link", name="核对反例 · 提交人愿意交流", exact=False)
        expect(review_link).to_be_visible()
        assert review_link.get_attribute("href").endswith(anchor)
        expect(answer.locator(".reply-quote a")).to_have_attribute("href", re.compile("/calls/"))
        for width in (1280, 320, 390):
            analyst.set_viewport_size({"width": width, "height": 844})
            assert answer.evaluate("node => node.scrollWidth <= node.clientWidth + 1")
            if screenshots:
                analyst.screenshot(path=str(screenshots / f"{width}-Pi取证.png"))
        atlas.locator("#utterance").fill("请核对出处和原文")
        # Refreshes can independently re-read the previous finding during inference.
        def evidence_response(response):
            return (response.url.endswith("/pi/read")
                    and "tool=read_evidence" in (response.request.post_data or ""))

        with analyst.expect_response(evidence_response, timeout=65000) as second_tool, analyst.expect_response("**/pi/stream", timeout=65000) as followup:
            atlas.locator("#send-chat").click()
        assert followup.value.ok and second_tool.value.ok
        expect(answer.locator('vaadin-message[data-chat-role="assistant"]').last).to_have_js_property(
            "userName", "Pi · 已核对出处", timeout=12000)
        expect(answer).to_contain_text("请核对出处和原文")
        expect(answer).to_contain_text(item["finding"])
        review_link = answer.get_by_role("link", name="核对反例 · 提交人愿意交流", exact=False)
        expect(review_link).to_be_visible()
        assert review_link.get_attribute("href").endswith(anchor)
        expect(answer.locator(".reply-quote a")).to_have_attribute("href", re.compile("/calls/"))
        for width in (1280, 320, 390):
            analyst.set_viewport_size({"width": width, "height": 844})
            assert answer.evaluate("node => node.scrollWidth <= node.clientWidth + 1")
            if screenshots:
                analyst.screenshot(path=str(screenshots / f"{width}-Pi追问.png"))
        print("Pi follow-up: two native streams, read_finding then read_evidence, refreshed citation passed.")
        # Only a member click may schedule or cancel a reminder. The model cannot write.
        reminder = answer.locator('button[data-followup="qa"]')
        expect(reminder).to_have_count(3)
        answer.locator('button[data-followup="qa"][data-remind="day"]').click()
        expect(reminder).to_have_attribute("data-remind", "clear")
        if screenshots:
            analyst.screenshot(path=str(screenshots / "390-Pi确认提醒.png"))
        reminder.click()
        expect(reminder).to_have_count(3)
        links = answer.locator(".topic-events summary")
        if links.count():
            links.click()
        answer.locator("[data-topic-event]").filter(has_text="跨城研究讨论").click()
        expect(atlas.locator("#panel")).to_contain_text("跨城研究讨论")
        print("Pi Agent Core: local model selected a finding, read tool resolved a reviewed quote. Member scheduled and cleared a reminder, then opened Discuss.")
    # Force the findings to arrive before the meeting catalogue. Shortcuts
    # must become actionable at the same point as a typed question.
    pending = []
    catalog = f"{path}/map/{org}/meetings*"
    analyst.route(catalog, lambda route: pending.append(route), times=1)
    analyst.goto(path + "/map?org=" + org)
    analyst.wait_for_function("window.memberMapFindings?.some(f => f.challenges?.length)")
    atlas.locator("#utterance").click()
    expect(atlas.locator("#messages")).to_contain_text("正在读取共享会议")
    expect(atlas.locator("#quick-actions [data-question]")).to_have_count(0)
    pending.pop().continue_()
    expect(atlas.locator("[data-activity=challenge]").first).to_be_visible()
    atlas.get_by_role("button", name="1 条新反例").click()
    answer = atlas.locator("#messages")
    expect(answer).to_contain_text("查看反例")
    expect(answer).to_contain_text("提交人愿意交流")
    expect(answer).to_contain_text("跨城研究讨论")
    if screenshots:
        analyst.screenshot(path=str(screenshots / "390-反例助手.png"))
    answer.locator("[data-topic-event]").click()
    preview = atlas.locator("#panel").get_by_role("link", name="新反例", exact=False)
    expect(preview).to_be_visible()
    assert preview.get_attribute("href").endswith(anchor)
    if screenshots:
        analyst.screenshot(path=str(screenshots / "390-反例预览.png"))
    entry.click()
    analyst.locator('#atlas-updates a[href$="#challenge-inbox"]').click()
    link = analyst.locator("#challenge-inbox .wa-challenge")
    expect(link).to_contain_text("低温样机需要复测")
    expect(analyst.get_by_text("甲组实测", exact=False)).to_have_count(1)
    expect(link).to_contain_text("甲组实测")
    assert link.get_attribute("href").endswith(anchor)
    expect(link).to_contain_text("一起核对")
    for width in (320, 1280, 390):
        analyst.set_viewport_size({"width": width, "height": 844})
        assert analyst.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if screenshots:
            analyst.screenshot(path=str(screenshots / f"{width}-验证动态.png"))
    link.click()
    article = analyst.locator("#verification article:target")
    expect(article).to_contain_text("低温样机需要复测")
    expect(article).to_contain_text("核对")
    if screenshots:
        analyst.screenshot(path=str(screenshots / "390-反例原文.png"))
    expect(article.get_by_role("button", name="标为已读")).to_be_visible()
    expect(article).to_contain_text("愿意讨论本版议题")
    expect(analyst.locator("#contacts button[value=invite]")).to_have_count(0)
    invite = article.get_by_role("button", name="邀请一起核对")
    expect(author.locator("#contacts button[value=accept]")).to_have_count(0)
    author.locator("#contacts summary").filter(has_text="已开放交流").click()
    author.locator("#contacts button[value=withdraw]").click()
    expect(author.locator("#contacts button[value=open]")).to_be_visible()
    changed = analyst.request.get(endpoint, headers={"If-None-Match": response.headers["etag"]})
    assert changed.status == 200 and "canDiscuss" not in changed.text()
    invite.click()
    expect(analyst.locator("#verification [role=status]")).to_contain_text("已变化")
    expect(analyst.locator("#contacts button[value=cancel]")).to_have_count(0)
    expect(analyst.locator("button[value=invite_contributor]")).to_have_count(0)
    author.locator("#contacts button[value=open]").click()
    expect(author.locator("#contacts")).to_contain_text("已开放交流")
    analyst.goto(target + anchor)
    invite.click()
    expect(analyst.locator("#contacts button[value=cancel]")).to_have_count(1)
    expect(analyst.locator("button[value=read_challenge]")).to_have_count(0)
    analyst.locator("button[value=mute_challenges]").click()
    # Wait for the form redirect before reloading to check persistence.
    expect(analyst.locator("button[value=resume_challenges]")).to_be_visible()
    analyst.reload()
    analyst.locator("button[value=resume_challenges]").click()
    expect(analyst.locator("button[value=mute_challenges]")).to_be_visible()
    expect(analyst.locator("button[value=read_challenge]")).to_have_count(0)
    print("Recommendation: reviewer opted in, contributor took priority, stale recommendation refused, mute and resume passed.")
    author.reload()
    expect(author.locator("#contacts button[value=accept]")).to_have_count(1)
    author.locator("#contacts button[value=accept]").click()
    expect(author.locator("#contacts button[value=start]")).to_be_visible()
    author.locator("#contacts summary").filter(has_text="已开放交流").click()
    author.locator("#contacts button[value=withdraw]").click()
    expect(author.locator("#contacts button[value=open]")).to_be_visible()
    after = analyst.request.get(endpoint, headers={"If-None-Match": response.headers["etag"]})
    assert after.status == 200 and not any(i.get("challenges") for i in after.json()["items"])
    analyst.goto(f"{path}/workspace?org={org}")
    expect(analyst.locator("#challenge-inbox")).to_have_count(0)
    expect(analyst.locator("a").filter(has_text="继续验证")).to_be_visible()
    print("Challenge: opt-in, map hint, live quote, stale offer rejected, invitation accepted. Private receipt cleared, verification retained.")
