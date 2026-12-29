import { session } from "@web/session";
import { onWillDestroy, Plugin, useListener, usePlugin } from "@odoo/owl";
import { BusPlugin } from "@bus/services/bus_plugin";
import { services } from "@web/core/services";

class MapUpdates extends Plugin {
    bus = usePlugin(BusPlugin);

    setup() {
        const map = document.getElementById("governed-atlas");
        if (!map) return;
        // Cover commits between the first directory read and the lazy bundle starting.
        session.bus_info.last_id ??= Number(map.dataset.busLast);
        const refresh = () => map.dispatchEvent(new Event("waveacross:refresh"));
        onWillDestroy(this.bus.subscribe("waveacross/map_changed", refresh));
        useListener(this.bus, "BUS:RECONNECT", refresh);
        this.bus.start();
    }
}

services.add(MapUpdates);
