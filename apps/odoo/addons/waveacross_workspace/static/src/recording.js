// Replace the pending extract only. Keep the member's open reminder controls in place.
(() => {
    const card = document.querySelector('#recording-card[data-pending]');
    if (!card) return;
    const query = new URLSearchParams({section: 'card', edit: card.dataset.edit});
    let attempts = 0;
    async function check() {
        if (!card.isConnected) return;
        if (document.hidden) {
            document.addEventListener('visibilitychange', check, {once: true});
            return;
        }
        try {
            const response = await fetch('?' + query, {
                cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(8000),
            });
            if (response.type === 'opaqueredirect' || [401, 403, 404, 409].includes(response.status)) {
                location.reload();
                return;
            }
            if (response.status === 200) {
                const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
                const current = doc.querySelector('#recording-card');
                if (current && current.dataset.edit === card.dataset.edit) {
                    card.replaceWith(current);
                    return;
                }
            }
        } catch { /* Keep the approved text while the worker is unavailable. */ }
        if (++attempts < 20) setTimeout(check, 3000);
        else card.querySelector('[role=status]').textContent = '要点尚未就绪，稍后刷新查看。';
    }
    setTimeout(check, 1800);
})();
