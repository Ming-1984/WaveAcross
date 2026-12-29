import { Component, onWillStart, proxy, t, useProps } from "@odoo/owl";
import { registry } from "@web/core/registry";

class ReminderSwitch extends Component {
    static template = "waveacross_workspace.ReminderSwitch";
    props = useProps({ publicKey: t.string(), enabled: t.boolean() });

    setup() {
        const supported = window.isSecureContext && "serviceWorker" in navigator &&
            "PushManager" in window && "Notification" in window;
        this.state = proxy({ visible: supported || this.props.enabled, enabled: this.props.enabled,
            busy: false, notice: "" });
        onWillStart(async () => {
            if (!supported) return;
            try {
                await navigator.serviceWorker.register("/my/waveacross/push-worker.js");
                this.registration = await navigator.serviceWorker.ready;
                const sub = await this.registration.pushManager.getSubscription();
                if (this.state.enabled && (!sub || Notification.permission !== "granted")) {
                    await this.save(false);
                    this.state.notice = "设备授权已失效，可重新开启。";
                }
            } catch {
                this.state.notice = "暂时无法检查设备通知，站内提醒仍可用。";
            }
        });
    }

    async save(enabled, subscription) {
        const body = new URLSearchParams({
            csrf_token: odoo.csrf_token,
            action: enabled ? "on" : "off",
            public_key: this.props.publicKey,
        });
        if (enabled) body.set("subscription", JSON.stringify(subscription));
        const response = await fetch("/my/waveacross/push", { method: "POST", body, redirect: "error" });
        if (!response.ok || (await response.json()).enabled !== enabled) throw new Error();
        this.state.enabled = enabled;
    }

    async toggle() {
        if (this.state.busy) return;
        this.state.busy = true;
        this.state.notice = "";
        try {
            const manager = this.registration?.pushManager;
            if (this.state.enabled) {
                await this.save(false);
                this.state.notice = "已关闭，站内提醒仍可用。";
                try {
                    const sub = await manager?.getSubscription();
                    await sub?.unsubscribe();
                } catch {
                    // The server has already removed the device.
                }
            } else {
                if (!manager) throw new Error();
                const subscription = await manager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: this.props.publicKey,
                });
                await this.save(true, subscription);
                this.state.notice = "仅提示到期，退出登录后关闭。";
            }
        } catch {
            this.state.notice = window.Notification?.permission === "denied"
                ? "通知已被阻止，请在浏览器设置中允许。"
                : "设置未更新，请刷新后重试。";
        } finally {
            this.state.busy = false;
        }
    }
}

registry.category("public_components").add("waveacross_workspace.ReminderSwitch", ReminderSwitch);
