import {html} from 'lit';
import MarkdownIt from 'markdown-it';
import '@vaadin/message-list/vaadin-message.js';
import '@vaadin/message-input/vaadin-message-input.js';
import '@vaadin/password-field';
import {autoGrowTextarea} from './pi-web/composer-textarea.ts';
import {getMarkdownListContinuation} from './pi-web/markdown-list-continuation.ts';
import './pi/MessageList.js';
import {registerMessageRenderer} from './pi/message-renderer-registry.js';

// Text from a person, model or source can format prose. Navigation is supplied
// separately by the application, after it has checked access to that source.
const markdown = new MarkdownIt({html: false, linkify: false, typographer: false})
  .disable(['link', 'image', 'autolink']);
const mounted = new WeakMap();

registerMessageRenderer('waveacross-turn', {
  render: turn => html`<vaadin-message data-chat-role=${turn.kind} .userName=${turn.label} .time=${turn.time}>
    <vaadin-avatar slot="avatar" hidden></vaadin-avatar>${turn.body}${turn.actions}
  </vaadin-message>`
});
registerMessageRenderer('waveacross-status', {render: status => html`${status.node}`});

function content(turn, slot, className) {
  const node = turn.querySelector('[slot="' + slot + '"]');
  if (!node) return null;
  node.removeAttribute('slot');
  node.classList.add(className);
  for (const block of node.querySelectorAll('[data-ai-markdown]')) {
    block.innerHTML = markdown.render(block.textContent);
  }
  return node;
}

function toMessage(node) {
  if (node.localName !== 'wa-chat-turn') return {role: 'waveacross-status', node};
  const label = node.querySelector('[slot="label"]');
  const time = label?.querySelector('time');
  time?.remove();
  return {
    role: 'waveacross-turn',
    kind: node.dataset.role,
    label: label?.textContent.trim() || '',
    time: time?.textContent.trim() || '',
    body: content(node, 'body', 'wa-message-body'),
    actions: content(node, 'actions', 'wa-message-actions')
  };
}

// Both surfaces provide escaped template markup. Reuse unchanged DOM so polling
// does not take focus from a citation button or disturb a text selection.
function render(container, markup) {
  let view = mounted.get(container);
  if (!view || view.list.parentNode !== container) {
    const list = document.createElement('message-list');
    container.replaceChildren(list);
    view = {list, markup: null, previous: []};
    mounted.set(container, view);
  }
  if (view.markup === markup) return view.list.updateComplete;
  const template = document.createElement('template');
  template.innerHTML = markup;
  const previous = Array.from(template.content.childNodes)
    .filter(node => node.nodeType === 1 || node.textContent.trim())
    .map((node, index) => {
      const key = node.outerHTML ?? node.textContent;
      const old = view.previous[index];
      return old?.key === key ? old : {key, message: toMessage(node)};
    });
  view.previous = previous;
  view.markup = markup;
  view.list.messages = previous.map(item => item.message);
  return view.list.updateComplete;
}

// A native textarea slot preserves form submission, text selection and OS keyboard behavior.
function bindComposer(form, restoreDraft) {
  const host = form.querySelector('vaadin-message-input');
  const field = host.querySelector('textarea');
  const send = host.querySelector('[slot="button"]');
  const coarse = matchMedia('(pointer: coarse)');
  let composing = false, lastCompositionEnd = -Infinity;
  let previousText, previousWidth;
  function fit() {
    const width=field.clientWidth;
    if (!width || (previousWidth===width && previousText===field.value)) return;
    previousWidth=width; previousText=field.value;
    autoGrowTextarea(field);
  }
  new ResizeObserver(fit).observe(field);
  host.i18n = {message: field.placeholder, send: send.getAttribute('aria-label')};
  function sync() {
    const disabled=send.disabled||!field.value.trim();
    host.value = field.value;
    host.submitDisabled = disabled;
    field.setAttribute('enterkeyhint', coarse.matches ? 'enter' : 'send');
    fit();
  }
  field.addEventListener('input', () => {
    host.value = field.value;
  });
  field.addEventListener('compositionstart', () => { composing = true; });
  field.addEventListener('beforeinput', event => {
    if (event.inputType !== 'insertLineBreak' || !event.cancelable || event.defaultPrevented || event.isComposing || composing) return;
    const {selectionStart, selectionEnd} = field;
    const edit = getMarkdownListContinuation(field.value, selectionStart, selectionEnd);
    if (!edit) return;
    field.setSelectionRange(edit.start, edit.end);
    if (document.execCommand(edit.text ? 'insertText' : 'delete', false, edit.text)) {
      event.preventDefault();
      field.setSelectionRange(edit.caret, edit.caret);
    } else {
      field.setSelectionRange(selectionStart, selectionEnd);
    }
  });
  field.addEventListener('compositionend', () => {
    composing = false;
    lastCompositionEnd = performance.now();
  });
  field.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey) return;
    if (event.isComposing || event.keyCode === 229 || composing) {
      event.stopImmediatePropagation();
      return;
    }
    if (performance.now() - lastCompositionEnd < 100) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (coarse.matches && !event.ctrlKey && !event.metaKey) event.stopImmediatePropagation();
  }, true);
  // Vaadin emits one custom submit and clears its value. A map request can fail
  // asynchronously, so restore only the unsent draft from the current audience.
  host.addEventListener('submit', event => {
    if (event.target !== host || !event.detail?.value.trim()) return;
    form.requestSubmit();
    queueMicrotask(() => {
      if (!form.isConnected) return;
      if (restoreDraft && !field.value) host.value = restoreDraft();
      sync();
    });
  });
  send.addEventListener('click', event => event.preventDefault());
  return sync;
}

window.WaveChat = Object.freeze({render, bindComposer});
