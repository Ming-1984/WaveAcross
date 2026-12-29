import {html, nothing} from 'lit';
import {unsafeHTML} from 'lit/directives/unsafe-html.js';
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
function markdownText(text) {
  return '<div data-ai-markdown>' + markdown.render(String(text ?? '')) + '</div>';
}

// Questions, labels and pending states are text. The map supplies escaped cards
// and controls. Model prose goes through markdownText before it enters a card.
registerMessageRenderer('waveacross-turn', {
  render: turn => html`<vaadin-message data-chat-role=${turn.kind} .userName=${turn.label} .time=${turn.time}>
    <vaadin-avatar slot="avatar" hidden></vaadin-avatar>
    <div class="wa-message-body">${turn.kind === 'user' ? turn.body : unsafeHTML(turn.body)}</div>
    ${turn.actions ? html`<div class="wa-message-actions">${unsafeHTML(turn.actions)}</div>` : nothing}
  </vaadin-message>`
});
registerMessageRenderer('waveacross-status', {
  render: message => html`<p role="status" class="chat-empty">${message.text}</p>`
});
registerMessageRenderer('waveacross-start', {
  render: message => html`<div class="chat-start-state"><p class="chat-empty">${message.text}</p>
    ${message.sources ? html`<button type="button" data-chat-connection="sources">查看来源 <span aria-hidden="true">›</span></button>` : nothing}
  </div>`
});

// Pi owns the displayed messages. Lit preserves unchanged parts on append.
// Don't scroll another conversation if the organization changed mid-update.
function render(container, messages) {
  let list = container.firstElementChild;
  if (list?.localName !== 'message-list') {
    if (!messages.length) return;
    list = document.createElement('message-list');
    container.replaceChildren(list);
  }
  const current = list.messages;
  if (messages.length === current.length && messages.every((row, i) =>
    Object.keys(row).every(key => row[key] === current[i][key]))) return;
  list.messages = messages;
  return list.updateComplete.then(() => list.messages === messages && list.parentNode === container);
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

window.WaveChat = Object.freeze({render, bindComposer, markdownText});
