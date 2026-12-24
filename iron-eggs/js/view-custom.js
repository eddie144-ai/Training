// The New workout sheet: a photo or screenshot, typed or pasted text, or picked from the exercise list.
/* global FoodAI */
import { save } from './store.js';
import { $, S, ask, closeSheet, on, onChange, onInput, onSubmit, render, sheet, toast, ui } from './ui.js';
import { esc, plural, shortDate, today } from './util.js';
import { shrink } from './backgrounds.js';
import { MINE, READ_JOB, addWorkouts, parseWorkout, removeWorkout } from './custom.js';
import { openPicker } from './view-train.js';

const TITLE = 'New workout';
let now = { text: '', name: '' }, note = '', busy = false; // kept while the app is open, so closing the sheet loses nothing
const preview = () => {
  const days = parseWorkout(now.text);
  return days.length ? `${days.map((d) => `<div class="wk"><b>${esc(d.name || now.name.trim() || 'My workout')}</b><ul class="rows">${d.exercises.map((e) => `<li><span class="grow">${esc(e.name)}${e.note ? `<br><span class="muted">${esc(e.note)}</span>` : ''}${e.ss ? '<br><span class="muted">Superset with the next one</span>' : ''}</span><b>${esc(e.sets)} × ${esc(e.reps)}</b></li>`).join('')}</ul></div>`).join('')}
    <button class="primary" data-act="wk-save">${days.length > 1 ? `Save ${plural(days.length, 'workout')}` : 'Save this workout'}</button>` : '<p class="muted">What you type shows here before you save it.</p>';
};
const ready = () => FoodAI.ready() && FoodAI.getProvider() !== 'free';
function draw() {
  if (busy) { sheet(TITLE, '<p role="status">Reading the workout…</p>'); return; }
  sheet(TITLE, `${ready() ? `<label class="btn">Read photos or screenshots<input class="sr" type="file" accept="image/*" multiple data-ch="wk-photo"></label><p class="muted">Handwriting works too. The picture goes only to ${esc(FoodAI.providerName())}, and isn't kept.</p>`
    : `<details><summary>Read a photo or screenshot</summary><form data-form="wk-key" class="form"><p>This needs a free Gemini key from <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a>. It's saved on this phone only, and does food photos too.</p><label class="field">Gemini API key<input name="key" type="password" autocomplete="off" required></label><button>Save the key</button></form><p class="muted">No key? Copy the text out of the picture with your phone's camera or gallery app, and paste it below.</p></details>`}
    ${note ? `<p class="note" role="status">${esc(note)}</p>` : ''}
    <label class="field">Or type or paste it, one exercise a line<textarea data-in="wk-text" rows="7" autocapitalize="sentences" placeholder="Bench press 4x8 60kg&#10;Incline dumbbell press 3x10&#10;Lateral raise 3x12-15">${esc(now.text)}</textarea></label>
    <label class="field">Name<input data-in="wk-name" maxlength="60" autocomplete="off" placeholder="Hotel gym" value="${esc(now.name)}"></label>
    <div id="wk-preview" class="form">${preview()}</div>
    <button class="quiet" data-act="wk-pick">Pick from the exercise list instead</button>`);
}
const repaint = () => { $('wk-preview').innerHTML = preview(); };
function finish(day) { now = { text: '', name: '' }; note = ''; ui.dayId = day.id; ui.train = 'log'; ui.tab = 'train'; save(); closeSheet(); render(); window.scrollTo(0, 0); }

// Opens the sheet with text already in it, such as the exercises listed under a video.
export function openWith(text, name) { now = { text, name }; note = 'Check this before saving. Where no sets or reps were given, 3 × 8–12 is filled in.'; draw(); }

onInput({ 'wk-text': (el) => { now.text = el.value; repaint(); }, 'wk-name': (el) => { now.name = el.value; repaint(); } });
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
  'wk-pick': () => { finish(addWorkouts(S(), [{ name: '', exercises: [] }], now.name || `Workout ${shortDate(today())}`)); openPicker({ program: true }); },
  'wk-del': () => ask('Delete this workout? Sessions you\'ve logged with it stay in your history.', 'Delete', () => { removeWorkout(S(), ui.dayId); ui.dayId = null; save(); closeSheet(); render(); }, true),
});
onChange({ 'wk-rename': (el) => { const d = S().programs[MINE]?.days.find((x) => x.id === ui.dayId), n = el.value.trim(); if (d && n) { d.name = n; save(); render(); } } });
