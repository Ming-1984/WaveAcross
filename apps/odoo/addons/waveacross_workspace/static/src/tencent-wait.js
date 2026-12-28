(() => {
    const link = document.getElementById("wa-tencent-connect");
    const form = link.closest("form");
    const query = new URLSearchParams({org: form.elements.org.value});
    let busy = false;
    async function refresh() {
        if (document.hidden || busy) return;
        busy = true;
        try {
            const result = await fetch("/my/waveacross/sources/tencent/status?" + query,
                {cache: "no-store", redirect: "error", signal: AbortSignal.timeout(6000)});
            if (result.ok && !(await result.json()).waiting) {
                clearInterval(timer);
                form.requestSubmit(form.querySelector('[value="finish"]'));
            }
        } catch { /* The user can still submit manually. */ }
        finally { busy = false; }
    }
    const timer = setInterval(refresh, 3000);
    document.addEventListener("visibilitychange", refresh);
})();
