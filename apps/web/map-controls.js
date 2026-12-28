// Presentation-only controls reuse the map's existing camera and permission-scoped search.
{
  const query = byId('map-query');
  const clear = byId('clear-map-query');
  const camera = byId('camera-settings');
  const summary = camera.querySelector('summary');
  const scale = byId('camera-scale');
  new ResizeObserver(([entry]) => {
    const height = Math.ceil(entry.target.getBoundingClientRect().height);
    if (height > 0) byId('app').style.setProperty('--composer-height', height + 'px');
  }).observe(byId('composer'));

  function syncQueryAction() {
    clear.hidden = query.value.length === 0;
  }
  function syncCamera() {
    scale.value = Math.round(state.zoom * 100) + '%';
    camera.querySelector('[data-camera="out"]').disabled = state.zoom <= .75;
    camera.querySelector('[data-camera="in"]').disabled = state.zoom >= 3.8;
  }

  query.addEventListener('input', syncQueryAction);
  query.addEventListener('focus', syncQueryAction);
  clear.addEventListener('click', () => {
    query.value = '';
    query.focus({preventScroll: true});
    query.dispatchEvent(new Event('input', {bubbles: true}));
  });
  camera.addEventListener('toggle', () => { if (camera.open) syncCamera(); });
  camera.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !camera.open) return;
    e.preventDefault();
    e.stopPropagation();
    camera.open = false;
    summary.focus();
  });
  byId('atlas').addEventListener('wheel', () => { if (camera.open) syncCamera(); }, {passive: true});
  camera.addEventListener('click', e => {
    const op = e.target.closest('[data-camera]')?.dataset.camera;
    if (!op) return;
    if (op === 'reset') resetView();
    else zoomBy(op === 'in' ? 1.25 : .8);
    syncCamera();
  });
  document.addEventListener('pointerdown', e => {
    if (camera.open && !camera.contains(e.target)) camera.open = false;
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && camera.open) camera.open = false;
    if (e.key !== '/' || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.defaultPrevented) return;
    if (page() || e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    e.preventDefault();
    focusAtlasSearch();
  });
  syncQueryAction();
}
