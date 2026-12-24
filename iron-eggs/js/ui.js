// Shared interface parts: actions, sheets, toasts and small renderers.
import { app } from './store.js';
import { esc } from './util.js';

export const ui = { tab: 'today', date: null, dayId: null, train: 'log', food: 'log', edit: false, lift: '' };
export const $ = (id) => document.getElementById(id);

// data-act="name" on a button calls the function registered under that name.
const actions = {}, inputs = {}, changes = {}, submits = {};
export const on = (map) => Object.assign(actions, map);
export const onInput = (map) => Object.assign(inputs, map);   // data-in, on every keystroke
export const onChange = (map) => Object.assign(changes, map); // data-ch, when the field is left or a file is picked
export const onSubmit = (map) => Object.assign(submits, map); // form data-form
let painter = () => {};
export const setPainter = (fn) => { painter = fn; };
export const render = () => painter();

export function listen() {
  const run = (map, attr) => (e) => {
    const el = e.target.closest?.(`[data-${attr}]`);
    const fn = el && map[el.dataset[attr]];
    if (fn) fn(el, e);
  };
  document.addEventListener('click', run(actions, 'act'));
  document.addEventListener('input', run(inputs, 'in'));
  document.addEventListener('change', run(changes, 'ch'));
  document.addEventListener('submit', (e) => { const fn = submits[e.target.dataset.form]; if (fn) { e.preventDefault(); fn(new FormData(e.target), e.target); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });
}

let onClose = null, opener = null;
export function closeSheet() {
  const w = $('sheet-wrap');
  if (!w) return;
  w.remove();
  const fn = onClose; onClose = null;
  if (fn) fn();
  if (opener?.isConnected) opener.focus({ preventScroll: true });
}
export function sheet(title, html, closed = null) {
  const old = $('sheet-wrap');
  if (old && old.dataset.title === title) { old.querySelector('.sheet-body').innerHTML = html; return; }
  closeSheet();
  opener = document.activeElement;
  onClose = closed;
  const w = document.createElement('div');
  w.id = 'sheet-wrap'; w.dataset.title = title;
  w.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="row between"><h2>${esc(title)}</h2><button class="icon" data-act="close" aria-label="Close">✕</button></div><div class="sheet-body">${html}</div></div>`;
  w.addEventListener('click', (e) => { if (e.target === w) closeSheet(); });
  document.body.append(w);
  w.querySelector('[data-act="close"]').focus({ preventScroll: true });
}
let yes = null;
export function ask(text, label, fn, danger = false) {
  sheet('Are you sure?', `<p>${esc(text)}</p><div class="grid2"><button data-act="close">Cancel</button><button class="${danger ? 'danger' : 'primary'}" data-act="ask-yes">${esc(label)}</button></div>`);
  yes = fn;
}
on({ close: closeSheet, 'ask-yes': () => { const fn = yes; yes = null; closeSheet(); fn?.(); } });

let timer = null, undoFn = null;
export function toast(text, undo = null) {
  clearTimeout(timer);
  $('toast')?.remove();
  undoFn = undo;
  const t = document.createElement('div');
  t.id = 'toast'; t.setAttribute('role', 'status');
  t.innerHTML = `<span>${esc(text)}</span>${undo ? '<button data-act="undo">Undo</button>' : ''}`;
  document.body.append(t);
  timer = setTimeout(() => t.remove(), undo ? 6000 : 3200);
}
on({ undo: () => { $('toast')?.remove(); undoFn?.(); undoFn = null; } });

export const card = (title, body, right = '', cls = '') => `<section class="card ${cls}"><div class="row between"><h2>${esc(title)}</h2>${right ? `<span class="muted">${right}</span>` : ''}</div>${body}</section>`;
export const seg = (act, items, now, label) => `<div class="seg" role="group" aria-label="${esc(label)}">${items.map(([v, t]) => `<button data-act="${act}" data-v="${esc(v)}" aria-pressed="${String(v) === String(now)}">${esc(t)}</button>`).join('')}</div>`;
export const meter = (v, goal, over = '') => `<div class="meter"><i class="${over}" style="width:${Math.max(0, Math.min(100, goal ? (v / goal) * 100 : 0))}%"></i></div>`;
export const field = (label, attrs, value = '') => `<label class="field">${esc(label)}<input ${attrs} value="${esc(value ?? '')}"></label>`;
export function download(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export const S = () => app.S;
