// The links and :target work offline without this enhancement.
const product = document.querySelector('#product');
// Match the browser's native fragment alignment to the actual height of the
// localized navigation. The sticky city strip can move without changing it.
function alignStage() {
  const visible = [...product.querySelectorAll('article')].find(el => el.offsetHeight);
  if (visible) product.style.setProperty('--stage-inset', (visible.offsetTop - product.offsetTop) + 'px');
}
if (window.ResizeObserver) {
  const observer = new ResizeObserver(alignStage);
  for (const el of product.querySelectorAll('.story-head,.steps,.track')) observer.observe(el);
}
alignStage();

function showStage() {
  const id = location.hash.slice(1);
  const target = document.getElementById(id);
  const story = target?.closest('#product');
  const article = target?.closest('article');
  const stage = id === 'start' ? 'edition' : article?.id || 'product';
  for (const link of document.querySelectorAll('a[lang]')) {
    link.hash = story || ['vision', 'start'].includes(id) ? id : '';
  }
  for (const link of document.querySelectorAll('.steps a')) {
    if (link.hash === '#' + stage) link.setAttribute('aria-current', 'step');
    else link.removeAttribute('aria-current');
  }
  if (!story) return;
  const section = article || story.querySelector('.records');
  // A keyboard user can already have moved on before hashchange fires.
  if (section.contains(document.activeElement) && document.activeElement.matches('a,summary,button')) return;
  const heading = section.querySelector('h2');
  (target.matches('.source,.answer') ? target : heading).focus({preventScroll: true});
}
window.addEventListener('hashchange', showStage);
window.addEventListener('pageshow', showStage);
showStage();

// Leave page scrolling alone until a visitor clicks or tabs to the
// globe for stationary rotation. Tab or Escape releases it, as does leaving it.
const globe = document.querySelector('.route');
const atlas = document.querySelector('.atlas');
const reset = atlas.querySelector('.reset');
let longitude=0, latitude=0, drag, loading, frame;
function draw() {
  frame=0;
  if (!window.drawEarth) return;
  const moved=Boolean(longitude || latitude);
  window.drawEarth(longitude,latitude);
  globe.classList.toggle('turned',moved);
  reset.hidden=!moved;
}
function loadEarth() {
  if (loading) return;
  loading=true;
  const script=document.createElement('script');
  script.src='globe.js';
  script.onload=draw;
  script.onerror=()=>{loading=false;};
  document.head.append(script);
}
function rotate(x,y) {
  loadEarth();
  longitude=(longitude+x+540)%360-180;
  latitude=Math.max(-84,Math.min(84,latitude+y));
  if (!frame) frame=requestAnimationFrame(draw);
}
function restore() {
  longitude=latitude=0;
  globe.blur();
  draw();
}
globe.tabIndex=0;
globe.addEventListener('pointerenter',loadEarth);
globe.addEventListener('focus',loadEarth);
globe.addEventListener('pointerdown',e=>{
  if (!e.isPrimary || e.button!==0) return;
  drag=e;
  globe.setPointerCapture(e.pointerId);
});
globe.addEventListener('pointermove',e=>{
  if (drag?.pointerId!==e.pointerId) return;
  const scale=150/globe.clientWidth;
  rotate((e.clientX-drag.clientX)*scale,(drag.clientY-e.clientY)*scale);
  drag=e;
});
globe.addEventListener('lostpointercapture',()=>{drag=null;});
const sphere = globe.parentElement;
sphere.addEventListener('pointerleave',()=>{if(!drag)globe.blur();});
sphere.addEventListener('wheel',e=>{
  if(e.ctrlKey || e.metaKey || document.activeElement!==globe) return;
  const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
  if(e.cancelable) e.preventDefault();
  rotate(Math.max(-35,Math.min(35,delta*(e.deltaMode?4:.18))),0);
},{passive:false});
globe.addEventListener('keydown',e=>{
  const steps={ArrowRight:[12,0],ArrowLeft:[-12,0],ArrowUp:[0,10],ArrowDown:[0,-10]};
  if(e.key==='Escape') return restore();
  if(!Object.hasOwn(steps,e.key)) return;
  e.preventDefault();
  rotate(...steps[e.key]);
});
reset.addEventListener('click',()=>{restore();globe.focus({preventScroll:true});});
window.addEventListener('hashchange',restore);
atlas.classList.add('interactive');

// The two observing windows share one UTC clock. Hold each handoff
// milestone long enough to read, irrespective of the length of its slot.
const timeline = document.querySelector('.timeline');
const scrub = timeline.querySelector('input');
const control = timeline.querySelector('button');
const phase = timeline.querySelector('.phase');
const clock = timeline.querySelector('.clock');
const main = document.querySelector('main');
const stops = [Number(scrub.min),630,660,Number(scrub.max)];
let timer;
function showTime() {
  const minute = scrub.valueAsNumber;
  const station = minute < stops[1] ? 'chile' : minute < stops[2] ? 'both'
    : minute < stops[3] ? 'hawaii' : 'done';
  main.dataset.station = station;
  clock.textContent = new Date(minute*60000).toISOString().slice(11,16);
  phase.textContent = phase.dataset[station];
  scrub.setAttribute('aria-valuetext',clock.textContent+' UTC · '+phase.textContent);
}
function pause(resume=true) {
  clearInterval(timer);
  timer = null;
  control.classList.remove('playing');
  control.dataset.action = resume ? 'resume' : 'play';
  control.textContent = control.dataset[control.dataset.action];
}
control.addEventListener('click',()=>{
  if (timer) return pause();
  if (control.dataset.action!=='resume') scrub.value = scrub.min;
  showTime();
  control.classList.add('playing');
  control.textContent = control.dataset.pause;
  timer = setInterval(()=>{
    scrub.value = stops.find(t=>t>scrub.valueAsNumber) ?? scrub.max;
    showTime();
    if (scrub.value===scrub.max) pause(false);
  },1800);
});
scrub.addEventListener('input',()=>{
  pause(scrub.value!==scrub.max);
  showTime();
});
function stopPlayback() { if (timer) pause(); }
window.addEventListener('hashchange',()=>{
  if (location.hash==='#edition') {
    scrub.value = scrub.defaultValue;
    showTime();
    pause(false);
  } else stopPlayback();
});
window.addEventListener('pagehide',stopPlayback);
document.addEventListener('visibilitychange',stopPlayback);
showTime();
scrub.hidden=false;
timeline.querySelector('.playback').hidden=false;
