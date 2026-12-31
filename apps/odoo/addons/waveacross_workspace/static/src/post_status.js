import { registry } from "@web/core/registry";

// Only the enclosing meeting needs a receipt. Discuss owns the queue, message
// bodies and retries. Never pass a store or message across the frame boundary.
const frame = window.frameElement;
if (frame?.id === "wa-discuss") {
    registry.category("services").add("waveacross.call_receipt", {
        dependencies: ["mail.store"],
        start(env, { "mail.store": store }) {
            const channelId = Number(frame.dataset.channel);
            window.waPostsSaved = async () => {
                await store.messagePostMutex.getUnlockedDef();
                const channel = store["discuss.channel"].get(channelId);
                return !!channel && !channel.messages.some((message) => message.postFailRedo);
            };
        },
    });
}
