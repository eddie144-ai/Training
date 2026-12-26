// Garmin: add a screenshot, check the numbers, and see what last night means for today.
/* global FoodAI */
import { app, save } from './store.js';
import { $, S, card, closeSheet, field, on, onChange, onSubmit, render, sheet, toast } from './ui.js';
import { addDays, clone, esc, fmtDate, num, plural, signed, today } from './util.js';
import { shrink } from './backgrounds.js';
import { GARMIN_JOB, KEYS, average, dayRow, fromAi, joinDays, okValue, readScreen, recovery, saveDay, sleepText } from './garmin.js';
import { wordsIn } from './ocr.js';

const TITLE = 'Garmin', big = (n) => Math.round(n).toLocaleString('en-GB');
const pick = (label, cls = '') => `<label class="btn ${cls}">${label}<input class="sr" type="file" accept="image/*" multiple data-ch="gm-file"></label>`;
const nums = (g) => `<dl class="gm"><div><dt>Sleep</dt><dd>${sleepText(g?.sleepMin)}</dd></div><div><dt>Resting heart rate</dt><dd>${g?.rhr ?? '—'}</dd></div><div><dt>Steps</dt><dd>${g?.steps == null ? '—' : big(g.steps)}</dd></div></dl>`;

export function garminCard(d) {
  const g = dayRow(S(), d), has = g && KEYS.some((k) => g[k] != null), r = recovery(S(), d);
  return card(TITLE, `${has ? nums(g) : ''}${r ? `<p class="${r.easy ? 'note' : 'muted'}"><b>${esc(r.say)}</b> ${esc(r.fix)}</p>` : ''}<div class="grid2">${pick(has ? 'Add another' : 'Add screenshot')}<button data-act="gm-type">${has ? 'Change' : 'Type it in'}</button></div>`, has ? 'today' : '');
}
export function garminWeek(d) {
  const s = S(), rows = s.garmin.filter((g) => KEYS.some((k) => g[k] != null)).sort((a, b) => b.date.localeCompare(a.date));
  if (!rows.length) return '';
  const line = (k, name, show, diff) => { const a = average(s, k, d), b = average(s, k, addDays(d, -7)); return `<li><span class="grow">${name}</span><span><b>${a ? show(a.v) : '—'}</b>${a && b ? ` <span class="muted">${diff(a.v - b.v)}</span>` : ''}</span></li>`; };
  return card(TITLE, `<ul class="rows">${line('sleepMin', 'Sleep a night', sleepText, (x) => `${signed(Math.round(x))} min`)}${line('rhr', 'Resting heart rate', (x) => String(Math.round(x)), (x) => signed(Math.round(x)))}${line('steps', 'Steps a day', big, (x) => `${x < 0 ? '−' : '+'}${big(Math.abs(x))}`)}</ul><p class="muted">Averages for the last 7 days, and the change on the 7 before.</p>
    <details><summary>Every day (${rows.length})</summary><ul class="rows">${rows.slice(0, 90).map((g) => `<li><button class="line" data-act="gm-edit" data-v="${g.date}"><span>${fmtDate(g.date)}</span><span class="muted">${sleepText(g.sleepMin)} · ${g.rhr ?? '—'} bpm · ${g.steps == null ? '—' : big(g.steps)}</span></button><button class="icon" data-act="gm-del" data-v="${g.date}" aria-label="Delete Garmin, ${fmtDate(g.date)}">✕</button></li>`).join('')}</ul></details>${pick('Add screenshots')}`, 'last 7 days');
}

// ---- the check before saving
let queue = [], total = 0, files = [], said = '', urls = [];
const forget = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; };
const pictures = () => { forget(); urls = files.map((f) => URL.createObjectURL(f)); return urls.map((u) => `<img class="full" src="${u}" alt="Your Garmin screenshot">`).join(''); };
const found = (r) => KEYS.filter((k) => r[k] != null).length;
const aiReady = () => FoodAI.ready() && FoodAI.getProvider() !== 'free';
function form(r) {
  const was = dayRow(S(), r.date), v = (k) => r[k] ?? was?.[k] ?? null, m = v('sleepMin');
  const late = r.steps != null && r.date === today() && !r.typed;
  sheet(TITLE, `${total > 1 ? `<p class="muted">Day ${total - queue.length + 1} of ${total}</p>` : ''}${said ? `<p class="note" role="status">${esc(said)}</p>` : ''}
    <form data-form="gm" class="form" data-was="${r.date}">
      ${field('Day', `name="date" type="date" required max="${today()}"`, r.date)}
      ${!r.typed && !r.dated ? '<p class="muted">No date was found in the picture, so check the day.</p>' : ''}
      <div class="grid2">${field('Sleep, hours', 'name="h" inputmode="numeric" autocomplete="off"', m == null ? '' : Math.floor(m / 60))}${field('Sleep, minutes', 'name="m" inputmode="numeric" autocomplete="off"', m == null ? '' : m % 60)}
      ${field('Resting heart rate', 'name="rhr" inputmode="numeric" autocomplete="off"', v('rhr') ?? '')}${field('Steps', 'name="steps" inputmode="numeric" autocomplete="off"', v('steps') ?? '')}</div>
      ${late ? '<p class="muted">Steps so far today. Add tonight\'s total later, or yesterday\'s screen in the morning.</p>' : ''}
      <button class="primary">${queue.length > 1 ? 'Save, and check the next' : 'Save'}</button></form>
    ${files.length ? `<details><summary>See the picture${files.length > 1 ? 's' : ''}</summary>${pictures()}</details>` : ''}
    ${files.length && aiReady() ? `<button data-act="gm-ai">Read it with ${esc(FoodAI.providerName())} instead</button><p class="muted">That sends the picture to ${esc(FoodAI.providerName())}. So far it hasn't left your phone.</p>` : ''}
    ${r.typed ? '' : '<details><summary>Which screen works best?</summary><p>In Garmin Connect, the home screen with Steps, Sleep and Resting heart rate showing. If they don\'t fit on one, take two screenshots and pick both. The Sleep, Steps and Heart rate pages work too.</p></details>'}`, () => { queue = []; files = []; forget(); });
}
function show(list, note = '') { queue = list; total = list.length; said = note; form(queue[0]); }
const say = (list) => {
  const n = list.reduce((a, r) => a + found(r), 0);
  return !n ? 'None of the three numbers could be read. Type them in below.' : list.length === 1 && n < 3 ? `Found ${n} of 3. Check them, and fill in the rest if you have it.` : 'Check these against the picture.';
};
async function readAll(read) {
  const mine = files, got = []; let bad = 0;
  closeSheet(); files = mine; // a fresh sheet, so closing it always clears up
  sheet(TITLE, '<p role="status">Reading the screenshot… The first time also downloads the reader, about 15 MB.</p>');
  let why = null;
  for (const f of mine) { try { got.push(await read(f)); } catch (e) { bad += 1; why = e; } }
  if (files !== mine || $('sheet-wrap')?.dataset.title !== TITLE) return; // closed, or another picture picked
  closeSheet(); files = mine;
  const list = joinDays(got, today());
  if (!list.length) { show([{ date: today(), dated: true, steps: null, sleepMin: null, rhr: null }], why?.message === 'offline' || !navigator.onLine ? 'The reader needs internet the first time. Type the numbers in for now.' : why?.say || 'That picture couldn\'t be read. Type the numbers in.'); return; }
  show(list, `${say(list)}${bad ? ` ${plural(bad, 'picture')} couldn't be read.` : ''}`);
}
onChange({ 'gm-file': (el) => { files = [...el.files].slice(0, 10); if (files.length) readAll(async (f) => readScreen(await wordsIn(f), today())); } });
const type = (d) => { files = []; show([{ date: d, dated: true, typed: true, steps: null, sleepMin: null, rhr: null }]); };
on({
  'gm-type': () => type(today()),
  'gm-edit': (el) => type(el.dataset.v),
  'gm-ai': () => readAll(async (f) => { const r = await FoodAI.read(await shrink(f, 1800), GARMIN_JOB); if (!r.ok) throw Object.assign(new Error('ai'), { say: r.error }); return fromAi(r.result, today()); }),
});
onSubmit({ gm: (f, el) => {
  const date = f.get('date'), h = num(f.get('h')), m = num(f.get('m')), n = (k) => { const x = num(String(f.get(k)).replace(/[,\s](?=\d{3}$)/, '')); return x === null ? null : Math.round(x); };
  const v = { steps: n('steps'), rhr: n('rhr'), sleepMin: h === null && m === null ? null : Math.round((h || 0) * 60 + (m || 0)) };
  const wrong = { steps: 'Steps should be a whole number up to 100,000', rhr: 'Resting heart rate should be between 30 and 120', sleepMin: 'Sleep should be between 30 minutes and 16 hours' };
  for (const k of KEYS) if (v[k] !== null && !okValue(k, v[k])) { toast(wrong[k]); return; }
  if (date > today()) { toast('That day hasn\'t happened yet'); return; }
  const same = date === el.dataset.was;
  if (KEYS.every((k) => v[k] === null) && !(same && dayRow(S(), date))) { toast('Enter at least one number'); return; }
  const was = clone(S().garmin);
  saveDay(S(), date, v, same); save(); // on a day you've moved it to, a blank leaves what's there
  queue.shift(); said = '';
  if (queue.length) { form(queue[0]); render(); } else { closeSheet(); render(); }
  toast(`Garmin saved, ${fmtDate(date)}`, () => { app.S.garmin = was; save(); render(); });
} });
