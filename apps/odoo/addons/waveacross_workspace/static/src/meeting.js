import { status } from "@odoo/owl";
import { CallPreview } from "@mail/discuss/call/common/call_preview";
import { Meeting } from "@mail/discuss/call/common/meeting";
import { registry } from "@web/core/registry";
import { Rtc } from "@mail/discuss/call/common/rtc_service";
import { patch } from "@web/core/utils/patch";

const notice = {
    id: "waveacross-camera",
    text: "摄像头中断，点相机重试",
    delay: 12000,
    position: "top",
};

// Keep the device controls, permission dialog and media ownership in Discuss.
// The public asset bundle also serves standalone Odoo channels.
if (window.frameElement?.id === "wa-discuss") {
    // Joining requires the portal membership check. The standalone channel
    // link is not an invitation and its banner covers the chat on phones.
    patch(Meeting.prototype, {
        get showInviteBanner() {
            return false;
        },
    });

    // Only report delivery state. Discuss owns the queue, bodies and retries.
    registry.category("services").add("waveacross.call_receipt", {
        dependencies: ["mail.store"],
        start(env, { "mail.store": store }) {
            const channelId = Number(window.frameElement.dataset.channel);
            window.waPostsSaved = async () => {
                await store.messagePostMutex.getUnlockedDef();
                const channel = store["discuss.channel"].get(channelId);
                return !!channel && !channel.messages.some((message) => message.postFailRedo);
            };
        },
    });

    patch(CallPreview.prototype, {
        async enableCamera() {
            try {
                await super.enableCamera(...arguments);
            } catch (error) {
                if (!["NotFoundError", "NotReadableError", "OverconstrainedError"].includes(error.name)) {
                    throw error;
                }
                if (status(this) !== "destroyed" && !this.state.videoStream?.active) {
                    this.disableCamera();
                    this.notification.add(notice.text, { type: "warning" });
                }
            }
        },
    });

    // Observe availability only while a device is missing. Never request a
    // new stream on devicechange, including after the user revokes access.
    let watching;
    function notifyLoss(rtc) {
        watching?.abort();
        watching = new AbortController();
        const { signal } = watching;
        const devices = navigator.mediaDevices;
        let revision = 0;
        async function refresh() {
            const current = ++revision;
            const list = await devices.enumerateDevices().catch(() => null);
            if (signal.aborted || current !== revision || !rtc.localSession) return;
            const missing = list && !list.some(device => device.kind === "videoinput");
            rtc.removeCallNotification("minimize_hint");
            rtc.removeCallNotification(notice.id);
            rtc.addCallNotification(missing ? { ...notice, text: "未检测到摄像头，请检查设备" } : notice);
            if (!missing) watching.abort();
        }
        devices.addEventListener("devicechange", refresh, { signal });
        refresh();
    }

    patch(Rtc.prototype, {
        clear() {
            watching?.abort();
            return super.clear(...arguments);
        },

        showMediaUnavailableWarning(media, options) {
            if (media.camera && !media.microphone && this.localSession && this.cameraPermission === "granted") {
                notifyLoss(this);
                options?.onClose?.();
                return;
            }
            return super.showMediaUnavailableWarning(...arguments);
        },

        async toggleVideo(type, options) {
            // On hardware loss Discuss switches off an already ended track.
            // A manual stop still has a live track when this method is called.
            const lost = type === "camera" && this.cameraTrack?.readyState === "ended";
            const result = await super.toggleVideo(...arguments);
            if (type === "camera" && this.localSession) {
                if (this.cameraTrack?.readyState === "live") {
                    watching?.abort();
                    this.removeCallNotification(notice.id);
                } else if (lost) {
                    notifyLoss(this);
                }
            }
            return result;
        },
    });
}
