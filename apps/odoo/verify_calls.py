"""Two browser contexts, real Odoo Discuss/WebRTC and simulated cameras, mics and cities."""


def verify_calls(driver, base, prefix, password, org, other, screenshots):
    options = ["--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"]
    first = driver.chromium.launch(channel="chrome", args=options)
    try:
        second = driver.chromium.launch(channel="chrome", args=options)
        try:
            _exercise(first, second, base, prefix, password, org, other, screenshots)
        finally:
            second.close()
    finally:
        first.close()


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
        # Exercise the device picker and release Chrome's preview stream before
        # switching to the in-call stream, as on a single-camera phone.
        native_frame.wait_for_function("()=>document.querySelector('video')?.videoWidth > 0", timeout=12000)
        welcome.locator('button[title="关闭摄像头"],button[title="Turn camera off"]').first.click()
        native_frame.wait_for_function("()=>!document.querySelector('video')?.srcObject")
        frame.locator(
            'button[title="加入频道"],button[aria-label="加入频道"],button[title="Join Channel"],button[aria-label="Join Channel"]'
        ).first.click()
        native_frame.locator('button[name="disconnect"]').first.wait_for()
        # Wait until Discuss has finished joining. During negotiation the controls
        # are already visible but the session can still reset the outgoing video.
        if page is peer:
            native_frame.wait_for_function(
                """()=>window.qaPeers.some(pc=>pc.connectionState==='connected')
                    && Array.from(document.querySelectorAll('video')).some(v=>v.videoWidth>0)"""
            )
        else:
            expect(page.locator("#wa-presence")).to_contain_text("1 人在线")
        unmute = native_frame.locator('button[title="打开麦克风"],button[title="Unmute"]').first
        if unmute.is_visible():
            unmute.click()
        native_frame.locator('button[title="打开相机"],button[title="Turn camera on"]').first.click()
        native_frame.wait_for_function(
            """()=>Array.from(document.querySelectorAll('video')).some(v=>v.readyState>=2 && v.videoWidth>0
                 && v.srcObject?.getVideoTracks().some(t=>t.getSettings().deviceId && t.readyState==='live'))""",
            timeout=12000,
        )
        return native_frame

    frame1 = join(host)
    peer.goto(path + "/map?org=" + org)
    atlas = peer.frame_locator("#atlas")
    peer.wait_for_function("()=>window.memberMapCalls?.some(c=>c.count===1)")
    atlas.locator("#map-query").fill("跨城研究讨论")
    atlas.locator('[data-item^="call-"]').first.click()
    atlas.get_by_role("button", name="打开入会预览").click()
    peer.wait_for_url("**/calls/*?enter=1")
    frame2 = join(peer)
    for page, frame, width in [(host, frame1, 1280), (peer, frame2, 390)]:
        page.bring_to_front()
        expect(page.locator("#wa-presence")).to_contain_text("2 人在线", timeout=16000)
        frame.wait_for_function(
            """async()=>{
          const tracks=new Set();
          for(const peer of window.qaPeers){
            const stats=await peer.getStats();
            stats.forEach(s=>{if(s.type==='inbound-rtp'&&s.bytesReceived>0&&(s.framesDecoded||s.totalSamplesReceived))tracks.add(s.kind)});
          }
          return tracks.has('video') && tracks.has('audio')
        }""",
            timeout=30000,
        )
        frame.wait_for_function(
            """()=>Array.from(document.querySelectorAll("video")).filter(v=>v.readyState>=2&&v.videoWidth>0).length>=2""",
            timeout=16000,
        )
        if screenshots:
            page.screenshot(path=str(screenshots / f"{width}-通话.png"))

    frame1.locator('button[title="聊天"],button[title="Chat"]').last.click()

    editor = frame1.locator("textarea:visible, [contenteditable=true]:visible").last
    editor.fill("低温样机需要复测")
    editor.press("Enter")
    frame1.get_by_text("低温样机需要复测", exact=True).first.wait_for()
    observer = host.context.new_page()
    observer.goto(path + "/map?org=" + org)
    observer.wait_for_function("window.memberMapCalls?.some(c=>c.areas.length===2&&c.count===2)", timeout=35000)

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
    observer.evaluate("()=>refreshContext()")
    observer.wait_for_function("window.memberMapCalls?.some(c=>c.ended && !c.count)")
    print(
        "Odoo Discuss passed with two simulated devices, two mapped cities, text, access checks and room closure."
    )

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
