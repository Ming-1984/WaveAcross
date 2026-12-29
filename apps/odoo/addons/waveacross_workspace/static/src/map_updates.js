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

class MapUpdates extends Plugin {
    bus = usePlugin(BusPlugin);

    setup() {
        const map = document.getElementById("governed-atlas");
        const feed = document.getElementById("wa-review-feed");
        if (!map && !feed) return;
        // Cover commits between the first directory read and the lazy bundle starting.
        session.bus_info.last_id ??= Number((map || feed).dataset.busLast);
        const refresh = map ? () => map.dispatchEvent(new Event("waveacross:refresh")) : reviewFeed(feed);
        onWillDestroy(this.bus.subscribe("waveacross/map_changed", refresh));
        useListener(this.bus, "BUS:RECONNECT", refresh);
        this.bus.start();
    }
}

services.add(MapUpdates);
