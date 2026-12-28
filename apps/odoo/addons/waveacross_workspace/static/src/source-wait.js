// Only the waiting page polls. No extra Telegram requests when a browser returns.
(() => {
    const waiting = document.getElementById('wa-choose-group');
    if (!waiting) return;
    const status = document.getElementById('wa-pairing-status');
    const form = waiting.closest('form').elements;
    const args = new URLSearchParams({org:form.org.value, source:form.source.value});
    let busy = false;
    async function check() {
        if (document.hidden || busy) return;
        busy = true;
        try {
            const reply = await fetch('/my/waveacross/sources/status?' + args, {cache:'no-store', signal:AbortSignal.timeout(8000)});
            if (!reply.ok || reply.redirected) { location.reload(); return; }
            const state = await reply.json();
            if (!state.waiting) location.reload();
            status.textContent = state.problem || '';
        } catch { /* Try again on the next visible interval. */ }
        finally { busy = false; }
    }
    document.addEventListener('visibilitychange', check);
    setInterval(check, 10000);
})();
