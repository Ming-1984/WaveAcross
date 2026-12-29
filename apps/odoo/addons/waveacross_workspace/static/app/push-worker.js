/* No fetch handler and no offline copies of member content. */
self.addEventListener("push", (event) => {
    if (event.data?.text() !== "followup") return;
    event.waitUntil(self.registration.showNotification("WaveAcross", {
        body: "你有到期的个人提醒",
        icon: "/waveacross_workspace/static/app/app-192.png",
        tag: "waveacross-followup",
    }));
});

self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    event.waitUntil(self.clients.openWindow("/my/waveacross/reminder"));
});
