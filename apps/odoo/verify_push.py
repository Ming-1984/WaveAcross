"""Test the portal and real service worker with a simulated browser push provider."""
from urllib.parse import urlsplit

from playwright.sync_api import expect


def verify_push(browser, workspace, login, password, screenshots):
    base = urlsplit(workspace)
    origin = f"{base.scheme}://{base.netloc}"
    with browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True) as context:
        page = context.new_page()
        page.set_default_timeout(10000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(origin + "/web/login")
        page.locator("input[name=login]").fill(login)
        page.locator("input[name=password]").fill(password)
        page.locator("form.oe_login_form button[type=submit]").first.click()
        page.wait_for_url("**/my/waveacross/workspace")
        # No real browser consent, OS notification or remote endpoint is involved.
        page.add_init_script("""
            Object.defineProperty(Notification, "permission", {get: () => sessionStorage.permission || "default"});
            PushManager.prototype.getSubscription = async function () {
                if (!sessionStorage.fake) return null;
                return {...JSON.parse(sessionStorage.fake), unsubscribe() { sessionStorage.removeItem("fake"); }};
            };
            PushManager.prototype.subscribe = async function (options) {
                if (!navigator.userActivation.isActive || !options.userVisibleOnly ||
                    !options.applicationServerKey || sessionStorage.permission === "denied") {
                    throw new Error();
                }
                const key = await crypto.subtle.generateKey({name: "ECDH", namedCurve: "P-256"}, true, ["deriveBits"]);
                const bytes = await crypto.subtle.exportKey("raw", key.publicKey);
                const encode = b => btoa(String.fromCharCode(...new Uint8Array(b)))
                    .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
                const sub = {
                    endpoint: "https://fcm.googleapis.com/fcm/send/" + crypto.randomUUID(),
                    keys: {p256dh: encode(bytes), auth: encode(crypto.getRandomValues(new Uint8Array(16)))},
                };
                sessionStorage.permission = "granted";
                sessionStorage.fake = JSON.stringify(sub);
                return sub;
            };
        """)
        page.goto(workspace)
        button = page.locator("#my-reminders [role=switch]")
        expect(button).to_have_attribute("aria-checked", "false")
        expect(button).not_to_be_checked()
        assert page.evaluate("Notification.permission") == "default"
        page.evaluate("sessionStorage.permission='denied'")
        button.click()
        page.get_by_text("通知已被阻止", exact=False).wait_for()
        page.evaluate("sessionStorage.permission='default'")
        button.click()
        expect(button).to_have_attribute("aria-checked", "true")
        page.reload()
        expect(button).to_have_attribute("aria-checked", "true")
        expect(button).to_be_checked()
        assert not page.evaluate("document.body.innerHTML.includes('fcm.googleapis.com')")
        for width in (320, 390, 1280):
            page.set_viewport_size({"width": width, "height": 844})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            if screenshots:
                page.screenshot(path=str(screenshots / f"{width}-本机通知.png"))
        worker, = [w for w in context.service_workers if w.url.endswith("/my/waveacross/push-worker.js")]
        result = worker.evaluate("""async () => {
            const output = {};
            self.registration.showNotification = async (title, options) => {
                output.title = title;
                output.body = options.body;
            };
            self.clients.openWindow = async url => { output.url = url; };
            const push = new PushEvent("push", {data: "followup"});
            push.waitUntil = promise => { output.sent = true; };
            self.dispatchEvent(push);
            const click = new Event("notificationclick");
            click.notification = {close() { output.closed = true; }};
            click.waitUntil = promise => {};
            self.dispatchEvent(click);
            return output;
        }""")
        assert result == {"title": "WaveAcross", "body": "你有到期的个人提醒", "sent": True,
                          "url": "/my/waveacross/reminder", "closed": True}
        assert context.request.get(origin + result["url"]).url == origin + "/my/waveacross/workspace"
        button.click()
        expect(button).to_have_attribute("aria-checked", "false")
        page.reload()
        expect(button).to_have_attribute("aria-checked", "false")
        button.click()
        expect(button).to_have_attribute("aria-checked", "true")
        page.locator(".wa-account [data-bs-toggle=dropdown]").click()
        page.locator(".wa-account #o_logout").click()
        page.wait_for_url("**/web/login**")
        page.goto(workspace)
        assert "/web/login" in page.url
        assert not errors, errors
        print("Device reminders: simulated denial, enable, refresh, service worker dispatch, disable and logout passed.")
