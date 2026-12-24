// The New workout sheet: built one exercise and set at a time, or read from typed text or a photo.
/* global FoodAI, Library */
import { app, save, saveDrafts } from './store.js';
import { $, S, ask, closeSheet, on, onChange, onInput, onSubmit, render, seg, sheet, toast, ui } from './ui.js';
import { esc, plural, shortDate, today, uid } from './util.js';
import { shrink } from './backgrounds.js';
import { MINE, READ_JOB, addWorkouts, parseWorkout, removeWorkout } from './custom.js';
import { planText } from './plan.js';
import { historyKey, newExercise } from './training.js';
import { planCards } from './view-plan.js';
import { library } from './view-train.js';

const TITLE = 'New workout';
let now = { text: '', name: '' }, note = '', busy = false, way = 'build', q = '', lib = null; // kept while the app is open, so closing the sheet loses nothing
const preview = () => {
  const days = parseWorkout(now.text);
  return days.length ? `${days.map((d) => `<div class="wk"><b>${esc(d.name || now.name.trim() || 'My workout')}</b><ul class="rows">${d.exercises.map((e) => `<li><span class="grow">${esc(e.name)}${e.note ? `<br><span class="muted">${esc(e.note)}</span>` : ''}${e.ss ? '<br><span class="muted">Superset with the next one</span>' : ''}</span><b>${esc(planText(e))}</b></li>`).join('')}</ul></div>`).join('')}
    <button class="primary" data-act="wk-save">${days.length > 1 ? `Save ${plural(days.length, 'workout')}` : 'Save this workout'}</button>${days.length === 1 ? '<button data-act="wk-tune">Change sets, weights or reps first</button>' : ''}` : '<p class="muted">What you type shows here before you save it.</p>';
};
const ready = () => FoodAI.ready() && FoodAI.getProvider() !== 'free';

// ---- built by hand. Kept with the other half-done workouts, so closing the app loses nothing.
const making = () => (app.drafts._new ||= { name: '', exercises: [] });
function past() { // names you've logged, newest first
  const s = S(), seen = new Map();
  for (const w of [...s.workouts].sort((a, b) => b.at.localeCompare(a.at))) for (const e of w.entries || []) { const k = historyKey(s, e.name); if (!seen.has(k)) seen.set(k, e.name); }
  return [...seen.values()];
}
function hits() {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean), used = new Set(making().exercises.map((e) => Library.exKey(e.name))), out = new Map();
  const put = (x, right) => { const k = Library.exKey(x.name); if (!used.has(k) && !out.has(k)) out.set(k, { ...x, right }); };
  for (const name of past()) if (words.every((w) => name.toLowerCase().includes(w))) put({ name }, 'Done before');
  if (words.length && lib) for (const x of Library.search(lib.items, q, {})) put(x, x.primary[0] || '');
  const list = [...out.values()].slice(0, words.length ? 12 : 6), own = q.trim().slice(0, 80);
  return `${list.length && !words.length ? '<p class="muted">Done lately</p>' : ''}${list.map((x) => `<button class="line" data-act="wk-add" data-name="${esc(x.name)}" data-id="${esc(x.id || '')}"><span>${esc(x.name)}</span><span class="muted">${esc(x.right)}</span></button>`).join('')}${own && !out.has(Library.exKey(own)) && !used.has(Library.exKey(own)) ? `<button class="line" data-act="wk-add" data-name="${esc(own)}"><span>Add “${esc(own)}”</span><span class="muted">Your own</span></button>` : ''}`;
}
const showHits = () => { const h = $('wk-hits'); if (h) h.innerHTML = hits(); };
function build() {
  const m = making(), n = m.exercises.length;
  if (!lib) library().then((l) => { lib = l; showHits(); }, () => { /* offline the first time: your own names still work */ });
  return `<label class="field">Name<input data-in="wk-title" maxlength="60" autocomplete="off" placeholder="Workout ${shortDate(today())}" value="${esc(m.name)}"></label>
    ${planCards(m.exercises, (redraw) => { saveDrafts(); if (redraw) draw(); })}
    <label class="field">${n ? 'Add another exercise' : 'Add an exercise'}<input type="search" data-in="wk-find" autocomplete="off" placeholder="Bench press, lat pulldown" value="${esc(q)}"></label><div id="wk-hits">${hits()}</div>
    ${n ? `<button class="primary" data-act="wk-made">Save this workout</button><button class="quiet" data-act="wk-clear">Clear it</button>` : ''}`;
}
function draw() {
  const top = seg('wk-way', [['build', 'Build it'], ['text', 'Type or photo']], way, 'How to add it');
  if (!busy && way === 'build') { sheet(TITLE, `${top}${build()}`); return; }
  if (busy) { sheet(TITLE, '<p role="status">Reading the workout…</p>'); return; }
  sheet(TITLE, `${top}${ready() ? `<label class="btn">Read photos or screenshots<input class="sr" type="file" accept="image/*" multiple data-ch="wk-photo"></label><p class="muted">Handwriting works too. The picture goes only to ${esc(FoodAI.providerName())}, and isn't kept.</p>`
    : `<details><summary>Read a photo or screenshot</summary><form data-form="wk-key" class="form"><p>This needs a free Gemini key from <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a>. It's saved on this phone only, and does food photos too.</p><label class="field">Gemini API key<input name="key" type="password" autocomplete="off" required></label><button>Save the key</button></form><p class="muted">No key? Copy the text out of the picture with your phone's camera or gallery app, and paste it below.</p></details>`}
    ${note ? `<p class="note" role="status">${esc(note)}</p>` : ''}
    <label class="field">Type or paste it, one exercise a line<textarea data-in="wk-text" rows="7" autocapitalize="sentences" placeholder="Bench press 4x8 60kg&#10;Incline dumbbell press 3x10&#10;Lat pulldown 12, 10, 8 @ 50, 55, 60kg">${esc(now.text)}</textarea></label>
    <label class="field">Name<input data-in="wk-name" maxlength="60" autocomplete="off" placeholder="Hotel gym" value="${esc(now.name)}"></label>
    <div id="wk-preview" class="form">${preview()}</div>`);
}
const repaint = () => { $('wk-preview').innerHTML = preview(); };
function finish(day) { now = { text: '', name: '' }; note = ''; ui.dayId = day.id; ui.train = 'log'; ui.tab = 'train'; save(); closeSheet(); render(); window.scrollTo(0, 0); }

// Opens the sheet with text already in it, such as the exercises listed under a video.
export function openWith(text, name) { now = { text, name }; way = 'text'; note = 'Check this before saving. Where no sets or reps were given, 3 × 8–12 is filled in.'; draw(); }

onInput({ 'wk-title': (el) => { making().name = el.value; saveDrafts(); }, 'wk-find': (el) => { q = el.value; showHits(); }, 'wk-text': (el) => { now.text = el.value; repaint(); }, 'wk-name': (el) => { now.name = el.value; repaint(); } });
onChange({ 'wk-photo': async (el) => {
  const files = [...el.files].slice(0, 6), got = [];
  if (!files.length) return;
  busy = true; note = ''; draw();
  for (const f of files) {
    let r;
    try { r = await FoodAI.read(await shrink(f, 1800), READ_JOB); } catch { r = { ok: false, error: 'That picture couldn\'t be opened. Try a screenshot of it.' }; }
    if (!r.ok) { note = r.error; break; }
    if (r.result.found && r.result.text.trim()) got.push(r.result.text.trim());
  }
  busy = false;
  if (got.length) { now.text = [now.text.trim(), ...got].filter(Boolean).join('\n'); note = `${note ? `${note} ` : ''}Check it against the picture, and fix anything it misread.`; } else note ||= 'No workout found in that picture. Try a closer, brighter photo, or type it in.';
  if ($('sheet-wrap')?.dataset.title === TITLE) draw(); else toast(got.length ? 'Workout read. Open New workout to check it.' : note);
} });
onSubmit({ 'wk-key': (f) => { const k = String(f.get('key')).trim(); if (!k) return; FoodAI.setGeminiKey(k); FoodAI.setProvider('gemini'); draw(); toast('Key saved on this phone'); } });
on({
  'wk-new': () => draw(),
  'wk-save': () => {
    const days = parseWorkout(now.text), day = addWorkouts(S(), days, now.name || `Workout ${shortDate(today())}`);
    if (!day) return;
    finish(day); toast(days.length > 1 ? `${plural(days.length, 'workout')} saved` : 'Workout saved');
  },
'wk-way': (el) => { way = el.dataset.v; draw(); },
  'wk-add': (el) => {
    const e = newExercise(S(), { name: el.dataset.name, id: el.dataset.id || '' }, true);
    making().exercises.push(e); q = ''; saveDrafts(); draw();
    const box = document.querySelector(`#sheet-wrap [data-in="plan"][data-id="${CSS.escape(e.id)}"]`);
    box?.closest('.plan.shot')?.scrollIntoView({ block: 'center' }); box?.focus({ preventScroll: true });
  },
  'wk-made': () => {
    const m = making(), day = addWorkouts(S(), [{ name: m.name.trim(), exercises: m.exercises }], `Workout ${shortDate(today())}`);
    delete app.drafts._new; saveDrafts(); finish(day); toast('Workout saved');
  },
  'wk-clear': () => { const was = app.drafts._new; delete app.drafts._new; saveDrafts(); draw(); toast('Cleared', () => { app.drafts._new = was; saveDrafts(); draw(); }); },
  // The typed workout moves into the builder, after anything already there.
  'wk-tune': () => {
    const d = parseWorkout(now.text)[0], m = making(); if (!d) return;
    m.exercises.push(...d.exercises.map((e) => ({ id: uid(), libId: '', tech: '', ...e }))); m.name ||= d.name || now.name.trim();
    now = { text: '', name: '' }; note = ''; way = 'build'; saveDrafts(); draw();
  },
  'wk-del': () => ask('Delete this workout? Sessions you\'ve logged with it stay in your history.', 'Delete', () => { removeWorkout(S(), ui.dayId); ui.dayId = null; save(); closeSheet(); render(); }, true),
});
onChange({ 'wk-rename': (el) => { const d = S().programs[MINE]?.days.find((x) => x.id === ui.dayId), n = el.value.trim(); if (d && n) { d.name = n; save(); render(); } } });
