// Choosing an exercise without typing: what you've done, by muscle group, then the library. Used by New workout, and by
// swapping or adding in the middle of a workout.
/* global Library */
import { $, S, on, onInput, seg } from './ui.js';
import { esc, fmt } from './util.js';
import { MUSCLE_GROUPS, groupFor, groupOfMuscle } from './balance.js';
import { activeProgram, historyKey, lifted, topSet } from './training.js';

let at = { q: '', group: '', act: '', used: new Set(), lib: null };
// Your own exercises, latest first, then best lifts kept from before, then the programme's.
export function yours(s) {
  const seen = new Map(), put = (name, right) => { const k = historyKey(s, name); if (!seen.has(k)) seen.set(k, { name, right }); };
  for (const w of lifted(s).sort((a, b) => b.at.localeCompare(a.at))) for (const e of w.entries || []) { const t = topSet(e.sets); put(e.name, t ? `${fmt(t.kg)} kg${t.reps ? ` × ${fmt(t.reps)}` : ''}` : 'Done before'); }
  for (const d of activeProgram(s)?.days || []) for (const e of d.exercises) put(e.name, 'In your programme');
  return [...seen.values()];
}
const KIT = ['barbell', 'dumbbell', 'cable', 'machine'];
const fit = (x) => (x.source === 'custom' ? 9 : 0) + (x.source === 'pack' ? 4 : 0) + (KIT.includes(x.equipment) ? 3 : 0) + (x.level === 'beginner' ? 2 : x.level === 'expert' ? -4 : 0);
function hits() {
  const s = S(), words = at.q.toLowerCase().split(/\s+/).filter(Boolean), out = new Map(), key = (n) => Library.exKey(n);
  const put = (x, right) => { const k = key(x.name); if (!at.used.has(k) && !out.has(k)) out.set(k, { ...x, right }); };
  for (const x of yours(s)) if (words.every((w) => x.name.toLowerCase().includes(w)) && (words.length || !at.group || groupFor(s, x.name) === at.group)) put({ name: x.name }, x.right);
  if (words.length && at.lib) for (const x of Library.search(at.lib.items, at.q, {})) put(x, x.primary[0] || '');
  else if (at.group && at.lib) for (const x of at.lib.items.filter((i) => groupOfMuscle(i.primary[0]) === at.group && (i.source !== 'free' || i.category === 'strength')).sort((a, b) => fit(b) - fit(a) || a.name.localeCompare(b.name))) put(x, x.equipment || '');
  const list = [...out.values()].slice(0, words.length ? 15 : at.group ? 25 : 10), own = at.q.trim().slice(0, 80), k = key(own);
  return `${list.map((x) => `<button class="line" data-act="${at.act}" data-name="${esc(x.name)}" data-id="${esc(x.id || '')}"><span>${esc(x.name)}</span><span class="muted">${esc(x.right)}</span></button>`).join('')}${own && !out.has(k) && !at.used.has(k) ? `<button class="line" data-act="${at.act}" data-own="1" data-name="${esc(own)}"><span>Add “${esc(own)}”</span><span class="muted">Your own</span></button>` : ''}` || '<p class="muted">Nothing here yet. Pick a muscle group or search.</p>';
}
const chips = () => seg('pick-group', [['', 'Recent'], ...MUSCLE_GROUPS.map((g) => [g, g])], at.group, 'Muscle group');
const show = () => { const h = $('wk-hits'); if (h) { h.innerHTML = hits(); $('pick-groups').innerHTML = chips(); } };
// `used` are names to leave out. Give `group` when the sheet opens; leave it out to keep what's chosen.
export function pickBox(label, act, used, lib, group) {
  Object.assign(at, { act, used: new Set(used.map((n) => Library.exKey(n))), lib: lib || at.lib });
  if (group !== undefined) Object.assign(at, { group, q: '' });
  return `<label class="field">${esc(label)}<input type="search" data-in="wk-find" autocomplete="off" placeholder="Search, or pick a muscle below" value="${esc(at.q)}"></label><div id="pick-groups">${chips()}</div><div id="wk-hits">${hits()}</div>`;
}
export function pickLib(lib) { at.lib = lib; show(); }
export function pickDone() { at.q = ''; }
onInput({ 'wk-find': (el) => { at.q = el.value; show(); } });
on({ 'pick-group': (el) => { at.group = el.dataset.v; at.q = ''; const box = document.querySelector('[data-in="wk-find"]'); if (box) box.value = ''; show(); } });
