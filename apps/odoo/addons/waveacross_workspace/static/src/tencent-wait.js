(() => {
    const link = document.getElementById("wa-tencent-connect");
    const form = link.closest("form");
    const query = new URLSearchParams({org: form.elements.org.value});
    let busy = false, submitted = false;
    async function refresh() {
        if (submitted || document.hidden || busy) return;
        busy = true;
        try {
            const result = await fetch("/my/waveacross/sources/tencent/status?" + query,
                {cache: "no-store", redirect: "error", signal: AbortSignal.timeout(6000)});
            if (result.ok && !(await result.json()).waiting && !submitted) {
                form.requestSubmit(form.querySelector('[value="finish"]'));
            }
        } catch { /* The user can still submit manually. */ }
        finally { busy = false; }
    }
    const timer = setInterval(refresh, 3000);
    form.addEventListener("submit", () => {
        submitted = true;
        clearInterval(timer);
    });
    document.addEventListener("visibilitychange", refresh);
})();
