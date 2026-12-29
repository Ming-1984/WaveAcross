// Keep personal names and CSRF-protected forms in the portal, outside Pi and the atlas.
(() => {
    const mapRegion = document.getElementById("governed-atlas");
    const atlas = document.getElementById("atlas");
    const people = document.getElementById("atlas-contacts");
    if (!people?.showModal || !atlas) return;
    const body = people.querySelector(".wa-people");
    const status = people.querySelector("[role=status]");
    const back = people.querySelector(".btn-close");
    let current, pending;
    async function read(panel) {
        if (!panel || panel.saving) return;
        pending?.abort();
        const controller = pending = new AbortController();
        try {
            const url = new URL(panel.url);
            url.searchParams.set("people", "panel");
            const res = await fetch(url, {mode:"same-origin", redirect:"error", cache:"no-store",
                signal:AbortSignal.any([controller.signal, AbortSignal.timeout(12000)])});
            if (!res.ok) throw new Error();
            const contacts = new DOMParser().parseFromString(await res.text(), "text/html").getElementById("contacts");
            if (!contacts) throw new Error();
            if (controller.signal.aborted || panel !== current) return;
            // Use the portal token so an unchanged refresh preserves focus and open details.
            for (const field of contacts.querySelectorAll("[name=csrf_token]")) field.value = mapRegion.dataset.csrf;
            const markup = contacts.outerHTML;
            if (panel.markup !== markup) {
                panel.markup = markup;
                if (body.contains(document.activeElement)) back.focus({preventScroll:true});
                body.replaceChildren(contacts);
                body.scrollTop = 0;
            }
            status.textContent = panel.message || "";
        } catch {
            if (controller.signal.aborted || panel !== current) return;
            body.replaceChildren();
            delete panel.markup;
            status.textContent = "无法确认当前交流意愿，请返回地图后重试。";
        }
    }
    function dismiss() {
        pending?.abort();
        const panel = current;
        current = null;
        body.inert = false;
        body.replaceChildren();
        status.textContent = "";
        if (panel && !document.hidden && atlas.isConnected) {
            const links = atlas.contentDocument?.querySelectorAll("a[data-contacts]") || [];
            const link = [...links].filter(a => a.href === panel.origin).at(-1);
            (panel.link.isConnected ? panel.link : link)?.focus({preventScroll:true});
        }
    }
    people.addEventListener("close", dismiss);
    back.addEventListener("click", () => people.close());
    atlas.addEventListener("load", () => {
        people.close();
        atlas.contentDocument?.addEventListener("click", event => {
            const link = event.target.closest("a[data-contacts]");
            if (!link || !atlas.isConnected || event.defaultPrevented || event.button ||
                event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
            event.preventDefault();
            current = {link, origin:link.href, url:link.href};
            status.textContent = "正在查看交流意愿…";
            people.showModal();
            read(current);
        });
    });
    body.addEventListener("click", event => {
        const page = event.target.closest("nav a");
        if (!page || !current || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        current.url = page.href;
        read(current);
    });
    body.addEventListener("submit", async event => {
        // Starting an organization meeting still opens the actual Discuss room.
        const button = event.submitter;
        if (button?.value === "start") return;
        event.preventDefault();
        const panel = current;
        if (!panel || panel.saving || !button) return;
        pending?.abort();
        panel.saving = true;
        const data = new FormData(event.target, button);
        data.set("response", "json");
        body.inert = true;
        status.textContent = "正在保存…";
        let message = "未确认保存结果，请核对当前状态。";
        try {
            const res = await fetch(event.target.getAttribute("action"), {method:"POST", body:data,
                mode:"same-origin", redirect:"error", signal:AbortSignal.timeout(12000)});
            const result = await res.json();
            if (res.ok && result.saved) {
                message = button.value === "invite" ? "已发送站内邀请。" : "交流状态已更新。";
            } else if (result.message) message = result.message;
        } catch { /* Never replay an invitation after a lost response. */ }
        panel.saving = false;
        if (current === panel) {
            body.inert = false;
            body.replaceChildren();
            back.focus();
            delete panel.markup;
            panel.message = message;
            read(panel);
        }
        if (atlas.isConnected) mapRegion.dispatchEvent(new Event("waveacross:refresh"));
    });
    document.addEventListener("visibilitychange", () => { if (document.hidden) people.close(); });
    window.addEventListener("pagehide", () => people.close());
    mapRegion.addEventListener("waveacross:contacts", () => read(current));
})();
