"""Member install metadata and browser integration in the isolated Odoo portal."""
from tempfile import TemporaryDirectory
from urllib.parse import urljoin

import requests
from lxml import html


def verify_install(session, portal, org):
    start = "/my/waveacross/map"
    path = "/waveacross_workspace/static/app/manifest.webmanifest"
    url = urljoin(portal, path)
    manifest = requests.get(url, timeout=10)
    assert manifest.headers["Content-Type"].split(";")[0] == "application/manifest+json"
    app = manifest.json()
    assert app["id"] == app["start_url"] == start
    assert app["scope"] == "/my/waveacross" and app["display"] == "standalone"
    assert app["name"] == "WaveAcross" and org not in manifest.text
    assert {i["sizes"] for i in app["icons"]} == {"192x192", "512x512"}
    for icon in app["icons"] + [{"src": "app-180.png", "sizes": "180x180"}]:
        size = int(icon["sizes"].split("x")[0])
        image = requests.get(urljoin(url, icon["src"]), timeout=10)
        assert image.headers["Content-Type"] == "image/png"
        assert image.content[16:24] == size.to_bytes(4, "big") * 2
    routes = [start] + [s["url"] for s in app["shortcuts"]]
    for route in routes:
        assert route.startswith(app["scope"] + "/") and "?" not in route
        target = urljoin(portal, route)
        guest = requests.get(target, timeout=10, allow_redirects=False)
        assert guest.status_code == 303 and "/web/login?" in guest.headers["Location"]
        member = session.get(target, params={"org": org}, timeout=15)
        member.raise_for_status()
        page = html.fromstring(member.content)
        assert page.xpath('//head/link[@rel="manifest"]/@href') == [path], route
        assert page.xpath('//head/link[@rel="apple-touch-icon"]/@href') == [path.rsplit("/", 1)[0] + "/app-180.png"]
    assert path not in requests.get(urljoin(portal, "/web/login"), timeout=10).text
    assert path not in session.get(urljoin(portal, "/my/account"), timeout=10).text
    print("Member app: public static icons, stable start, scoped shortcuts and login checks passed.")


def verify_install_ui(browser, session, base, org, screenshots):
    check_early_offer(browser, session, base)
    # Isolate the simulated OS decision from the ordinary member browser.
    with TemporaryDirectory() as profile:
        with browser.browser_type.launch_persistent_context(
            profile, channel="chrome", viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True
        ) as context:
            check_menu(context, session, base, org, screenshots)


def check_early_offer(browser, session, base):
    # Deliver a single install event before the lazy account menu can subscribe.
    with browser.new_context(viewport={"width": 1280, "height": 844}) as context:
        context.add_cookies([{"name": "session_id", "value": session.cookies["session_id"], "url": base}])
        page = context.new_page()
        page.set_default_timeout(12000)
        page.add_init_script("""document.addEventListener('DOMContentLoaded', () => {
            if (window !== window.top) return;
            window.promptCount = 0;
            const event = new Event('beforeinstallprompt');
            event.prompt = async () => { window.promptCount++; return {outcome: 'dismissed'}; };
            window.dispatchEvent(event);
        }, {once: true})""")
        page.goto(base + "/my/waveacross/workspace")
        page.locator(".wa-account [data-bs-toggle=dropdown]").click()
        button = page.locator(".wa-account .wa-install")
        button.wait_for()
        assert page.evaluate("window.promptCount") == 0
        button.click()
        button.wait_for(state="detached")
        assert page.evaluate("window.promptCount") == 1
        print("Member app: early browser offer remained available until clicked.")


def check_menu(context, session, base, org, screenshots):
    context.add_cookies([{"name": "session_id", "value": session.cookies["session_id"], "url": base}])
    page = context.new_page()
    page.set_default_timeout(12000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    try:
        page.goto(base + "/my/waveacross/map?org=" + org)
        page.wait_for_selector("#atlas:not([aria-busy])")
        cdp = context.new_cdp_session(page)
        result = cdp.send("Page.getAppManifest")
        assert not result["errors"], result["errors"]
        assert result["url"].endswith("/static/app/manifest.webmanifest")
        issues = cdp.send("Page.getInstallabilityErrors")["installabilityErrors"]
        assert not issues, issues
        print("Chrome reported no installability errors.", flush=True)
        page.locator(".wa-account [data-bs-toggle=dropdown]").click()
        page.wait_for_selector(".wa-account .dropdown-menu.show")
        page.evaluate("""() => {
            window.promptCount = 0;
            const event = new Event('beforeinstallprompt');
            event.prompt = async () => { window.promptCount++; return {outcome: 'dismissed'}; };
            window.dispatchEvent(event);
        }""")
        button = page.locator(".wa-account .wa-install")
        button.wait_for()
        assert button.bounding_box()["height"] >= 44
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.evaluate("window.promptCount") == 0
        if screenshots:
            screenshots.mkdir(exist_ok=True, parents=True)
            page.screenshot(path=str(screenshots / "390-安装入口.png"))
        await_choice = "JSON.parse(localStorage.getItem('pwaService.installationState')||'{}')"
        button.click()
        page.wait_for_function("() => " + await_choice + "['/my/waveacross/map']==='dismissed'")
        assert page.evaluate("window.promptCount") == 1
        assert "/odoo" not in page.evaluate(await_choice)
        assert page.url == base + "/my/waveacross/map?org=" + org
        # Chrome headless cannot enter an installed window. Stub just that media query.
        page.add_init_script("""(() => {
            const original = window.matchMedia.bind(window);
            window.matchMedia = query => original(query === '(display-mode: standalone)' ? 'all' : query);
        })()""")
        page.goto(base + "/my/waveacross/map")
        page.wait_for_selector("#atlas:not([aria-busy])")
        assert page.evaluate("matchMedia('(display-mode: standalone)').matches")
        page.locator(".wa-account [data-bs-toggle=dropdown]").click()
        page.wait_for_selector(".wa-account .dropdown-menu.show")
        page.wait_for_selector(".wa-account owl-root", state="attached")
        page.evaluate("""async () => {
            window.dispatchEvent(new Event('beforeinstallprompt'));
            await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        }""")
        assert button.count() == 0
        assert not errors, errors
        print("Member app: Odoo install menu and simulated dismissal passed.", flush=True)
    finally:
        page.close()
