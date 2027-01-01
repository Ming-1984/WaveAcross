import { session } from "@web/session";
import { onWillDestroy, Plugin, useListener, usePlugin } from "@odoo/owl";
import { BusPlugin } from "@bus/services/bus_plugin";
import { services } from "@web/core/services";
import { debounce } from "@web/core/utils/timing";

// The workspace and this fragment share the same server-side membership,
// source and version checks. Avoid replacing focused controls on unrelated edits.
function reviewFeed(feed) {
    const url = "/my/waveacross/suggestions?org=" + encodeURIComponent(feed.dataset.org);
    let generation = 0;
    const read = debounce(async () => {
        const current = generation;
        let section;
        try {
            const response = await fetch(url, {cache:"no-store", redirect:"error", signal:AbortSignal.timeout(10000)});
            if (response.ok) {
                const doc = new DOMParser().parseFromString(await response.text(), "text/html");
                section = doc.getElementById("suggested-evidence");
            }
        } catch {
            // Remove the excerpts when current access cannot be verified.
        }
        if (current !== generation) return;
        const before = feed.querySelector("#suggested-evidence");
        if (!section) feed.replaceChildren();
        else if (!before?.isEqualNode(section)) feed.replaceChildren(section);
    }, 180);
    const refresh = () => {
        generation++;
        if (!document.hidden) read();
    };
    useListener(document, "visibilitychange", refresh);
    useListener(window, "pageshow", event => { if (event.persisted) refresh(); });
    onWillDestroy(() => { generation++; read.cancel(); });
    return refresh;
}

// Revalidate the rendered quote and decision, never replay an AI match POST.
// Preserve open controls on unrelated events. An uncertain connection masks
// the form until the server confirms the same version and membership.
function watchEvidence(article) {
    const notice = document.getElementById("wa-evidence-notice");
    const heading = notice.querySelector("h2");
    const reopen = notice.querySelector("a");
    const receiptsLink = document.getElementById("wa-receipts-link");
    const headers = {"X-WaveAcross-Evidence": article.dataset.evidenceStamp};
    if (article.dataset.extraTopics) headers["X-WaveAcross-Extra-Topics"] = article.dataset.extraTopics;
    let stopped = false, running = false, pending = false, generation = 0;
    let waiting = article.querySelector("[data-recap-stamp][data-pending]");
    // The correction choices can arrive with a completed recap.
    useListener(article, "submit", event => {
        const choices = event.target.querySelector(".wa-correction");
        if (!choices || choices.querySelector(":checked")) return;
        event.preventDefault();
        const first = choices.querySelector("input");
        first.setCustomValidity("请至少选择一条仍然有效的记录。");
        first.reportValidity();
        first.setCustomValidity("");
    });
    let timer;
    const mask = message => {
        article.hidden = true;
        article.inert = true;
        heading.textContent = message;
        notice.hidden = false;
    };
    const check = async () => {
        if (stopped || document.hidden) return;
        if (running) {
            pending = true;
            return;
        }
        const current = generation;
        running = true;
        let status, replacement, records;
        try {
            const response = await fetch(article.dataset.evidenceUrl || location.href, {
                headers, mode: "same-origin", cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(8000),
            });
            status = response.status;
            if (status === 200 && article.id === "shared-records") {
                const page = new DOMParser().parseFromString(await response.text(), "text/html");
                records = page.querySelector("#shared-records[data-evidence-stamp][data-evidence-url]");
            } else if (status === 200 && waiting) {
                const page = new DOMParser().parseFromString(await response.text(), "text/html");
                replacement = page.querySelector("[data-recap-stamp]");
            }
        } catch {
            // A connection error is not proof of revocation.
        } finally {
            running = false;
        }
        if (stopped || document.hidden) return;
        if (current !== generation || (pending && (status === 204 || replacement || records))) {
            pending = false;
            return check();
        }
        pending = false;
        if (records) {
            article.replaceChildren(...records.childNodes);
            if (receiptsLink) receiptsLink.textContent = "已收到资料，查看原文";
            article.dataset.evidenceUrl = records.dataset.evidenceUrl;
            article.dataset.evidenceStamp = headers["X-WaveAcross-Evidence"] = records.dataset.evidenceStamp;
            status = 204;
        }
        if (replacement) {
            waiting.replaceWith(replacement);
            article.dataset.evidenceStamp = headers["X-WaveAcross-Evidence"] = replacement.dataset.recapStamp;
            waiting = replacement.hasAttribute("data-pending") ? replacement : null;
            poll();
            status = 204;
        }
        if (status === 204) {
            notice.hidden = true;
            article.inert = false;
            article.hidden = false;
            article.style.visibility = "";
        } else if (status === 409 || status === 0 || [401, 403, 404].includes(status)) {
            stopped = true;
            window.clearInterval(timer);
            const moveFocus = !receiptsLink || article.contains(document.activeElement);
            article.remove();
            if (receiptsLink) receiptsLink.textContent = "查看共享资料";
            if (waiting && status === 409) {
                // The source changed during extraction. Never mix the old chat and new recap.
                location.reload();
                return;
            }
            mask(status === 409 ? "资料已更新，请重新核对" : "这份资料已无法查看");
            reopen.hidden = status !== 409;
            if (moveFocus) (reopen.hidden ? notice.querySelector("a:last-child") : reopen).focus();
        } else {
            mask("暂时无法核对资料，连接恢复后会自动重试");
            reopen.hidden = false;
        }
    };
    const refresh = debounce(check, 180);
    const cover = () => {
        if (stopped) return;
        generation++;
        // Keep the article's dimensions while backgrounded to avoid losing the scroll position.
        article.inert = true;
        article.style.visibility = "hidden";
    };
    useListener(window, "pagehide", cover);
    useListener(window, "pageshow", event => { if (event.persisted) check(); });
    useListener(document, "visibilitychange", () => document.hidden ? cover() : check());
    useListener(window, "online", check);
    useListener(window, "offline", () => {
        cover();
        if (!stopped) {
            mask("连接已断开，恢复后会重新核对");
            reopen.hidden = true;
        }
    });
    // Only pending cards need frequent checks. Keep the slower permission
    // check for changes made without a bus notification, e.g. expired grants.
    function poll() {
        window.clearInterval(timer);
        timer = window.setInterval(check, waiting ? 3500 : 45000);
    }
    poll();
    article.dataset.watching = "";
    onWillDestroy(() => {
        delete article.dataset.watching;
        stopped = true;
        refresh.cancel();
        window.clearInterval(timer);
    });
    return refresh;
}

class MapUpdates extends Plugin {
    bus = usePlugin(BusPlugin);

    setup() {
        const map = document.getElementById("governed-atlas");
        const feed = document.getElementById("wa-review-feed");
        const article = document.querySelector("[data-evidence-stamp]");
        if (!map && !feed && !article) return;
        // Cover commits between the first directory read and the lazy bundle starting.
        session.bus_info.last_id ??= Number((map || feed || article).dataset.busLast);
        const refresh = article ? watchEvidence(article)
            : map ? () => map.dispatchEvent(new Event("waveacross:refresh")) : reviewFeed(feed);
        onWillDestroy(this.bus.subscribe("waveacross/map_changed", refresh));
        useListener(this.bus, "BUS:RECONNECT", refresh);
        this.bus.start();
    }
}

services.add(MapUpdates);
