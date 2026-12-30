// Discuss owns the media tracks. Release the frame on access loss, even in a background tab.
(() => {
  const root = document.querySelector('#wa-call');
  const path = root.dataset.path;
  const frame = root.querySelector('iframe');
  const status = root.querySelector('#wa-presence');
  const recorded = root.classList.contains('wa-record-page');
  const pending = root.querySelector('#recap[data-pending]');
  let busy = false, located = false, connected = false, failures = 0;
  root.querySelector('header form')?.addEventListener('submit', event => {
    if (!confirm('结束所有人的通话？')) event.preventDefault();
  });
  function shareArea() {
    if (located || !navigator.geolocation) return;
    located = true;
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (coords.accuracy > 50000 || !frame.isConnected) return;
      const body = new URLSearchParams({
        csrf_token: root.dataset.csrf, action:'area',
        x:Math.round(coords.longitude * 10) + 1800, y:Math.round(coords.latitude * 10) + 900
      });
      fetch(path + '/action', {method:'POST', body, redirect:'error'}).catch(() => {});
    }, () => {}, {enableHighAccuracy:false, maximumAge:300000, timeout:6000});
  }
  async function check() {
    if (busy) return;
    busy = true;
    try {
      const response = await fetch(path + '/status', {cache:'no-store', redirect:'manual', signal:AbortSignal.timeout(6500)});
      if (response.type === 'opaqueredirect' || [401,403,404].includes(response.status)) {
        frame?.remove();
        location.replace('/my/waveacross/meetings');
        return;
      }
      if (!response.ok) throw Error();
      const state = await response.json();
      failures = 0;
      if (recorded) {
        if (pending && !state.pending) location.reload();
        else if (pending && state.retrying) {
          const hint = pending.querySelector('[data-retry]');
          if (hint && hint.textContent !== hint.dataset.retry) hint.textContent = hint.dataset.retry;
        }
        return;
      }
      if (state.ended || (connected && !state.joined)) {
        frame?.remove();
        location.replace(path);
        return;
      }
      status.textContent = state.count ? state.count + ' 人在线' : '等待入会';
      if (frame && state.joined) {
        connected = true;
        shareArea();
      }
    } catch {
      if (recorded) return;
      status.textContent = '正在重连';
      if (++failures >= 3) {
        frame?.remove();
        location.replace(path);
      }
    } finally { busy = false; }
  }
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
  document.addEventListener('visibilitychange', () => {
    if (recorded && document.hidden) return;
    check();
  });
  if (!recorded || pending) setInterval(check, frame || pending ? 3500 : 10000);
})();
