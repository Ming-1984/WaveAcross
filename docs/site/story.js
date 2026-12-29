// The links and :target work offline without this enhancement.
function showStage() {
  const id = location.hash.slice(1);
  const target = document.getElementById(id);
  const story = target?.closest('#product');
  const article = target?.closest('article');
  const stage = article?.id || 'product';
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
  if (section.contains(document.activeElement) && document.activeElement.matches('a')) return;
  const heading = section.querySelector('h2');
  (target.classList.contains('source') ? target : heading).focus({preventScroll: true});
}
window.addEventListener('hashchange', showStage);
window.addEventListener('pageshow', showStage);
showStage();
