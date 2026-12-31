// Discuss owns the media tracks. Release the frame on access loss, even in a background tab.
(() => {
  const root = document.querySelector('#wa-call');
  const path = root.dataset.path;
  const frame = root.querySelector('iframe');
  const status = root.querySelector('#wa-presence');
  let busy = false, located = false, connected = false, failures = 0;
  const form = root.querySelector('header form');
  const notice = root.querySelector('#wa-post-status');
  if (notice) {
    const end = form.querySelector('button');
    const label = notice.querySelector('span');
    const [cancel, discard] = notice.querySelectorAll('button');
    let attempt = 0;
    cancel.onclick = () => {
      ++attempt;
      frame.inert = end.disabled = false;
      notice.hidden = true;
      end.focus();
    };
    discard.onclick = () => {
      if (confirm('未发出的消息不会进入会议记录。仍然结束会议？')) form.submit();
    };
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (end.disabled || !confirm('结束所有人的通话？')) return;
      const current = ++attempt;
      const chat = frame.contentDocument;
      frame.inert = end.disabled = true;
      notice.hidden = false;
      discard.hidden = true;
      label.textContent = '正在等待消息发送完成…';
      let saved = false;
      try {
        saved = await frame.contentWindow.waPostsSaved?.();
      } catch {
        // A reload or unavailable Discuss service cannot confirm delivery.
      }
      if (current !== attempt || !frame.isConnected) return;
      if (saved && chat === frame.contentDocument) {
        form.submit();
        return;
      }
      frame.inert = end.disabled = false;
      label.textContent = '未确认消息送达，请检查聊天中的发送状态并重试。';
      discard.hidden = false;
    });
  } else {
    form?.addEventListener('submit', event => {
      if (!confirm('结束所有人的通话？')) event.preventDefault();
    });
  }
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
      status.textContent = '正在重连';
      if (++failures >= 3) {
        frame?.remove();
        location.replace(path);
      }
    } finally { busy = false; }
  }
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
  document.addEventListener('visibilitychange', () => {
    check();
  });
  setInterval(check, frame ? 3500 : 10000);
})();
