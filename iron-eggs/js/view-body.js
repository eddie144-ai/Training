// Bodyweight, waist, measurements, progress photos and the end-of-block review.
/* global Photos, Cut */
import { app, save } from './store.js';
import { makeBackup } from './backup.js';
import { $, S, ask, card, download, field, meter, on, onChange, onInput, onSubmit, render, sheet, toast } from './ui.js';
import { addDays, avg, daysBetween, esc, fmt, fmtDate, num, round1, shortDate, plural, signed, today } from './util.js';
import { garminWeek } from './view-garmin.js';
import { burnCard } from './view-burn.js';
import { STYLES, blockReview, sortBlocks } from './blocks.js';
import { bindTrend, trendCharts } from './charts.js';

const OTHER = ['chest', 'arms', 'thighs', 'hips', 'neck'];
export const average7 = (weights, end) => { const from = addDays(end, -6); const w = weights.filter((x) => x.date >= from && x.date <= end).map((x) => Number(x.kg)); return w.length ? round1(avg(w)) : null; };
const byDate = (a, b) => a.date.localeCompare(b.date);
const sorted = (list) => [...list].sort(byDate);

// ---- the morning box (on Today). Saves as you type, once the number is a possible bodyweight.
const okKg = (n) => n !== null && n >= 30 && n <= 300;
const okCm = (n) => n !== null && n >= 40 && n <= 200;
export function weightCard(d = today()) {
  const s = S(), own = s.weights.find((w) => w.date === d);
  const last = sorted(s.weights.filter((w) => w.date < d)).pop();
  return `<section class="card weight"><label for="kg"><h2>Morning weight</h2></label>
    <div class="weightrow"><span class="kgbox"><input id="kg" data-in="kg" data-ch="kg" inputmode="decimal" autocomplete="off" placeholder="${last ? fmt(last.kg) : 'kg'}" value="${own ? esc(own.kg) : ''}"><span>kg</span></span>
    <div id="kg-side">${weightSide(d)}</div></div></section>`;
}
function weightSide(d) {
  const s = S(), a = average7(s.weights, d), b = average7(s.weights, addDays(d, -7));
  return `<b class="big">${a === null ? '—' : fmt(a)}</b><span class="muted">7-day average${a !== null && b !== null ? `<br>${signed(round1(a - b))} kg on last week` : ''}</span>`;
}
function setDay(list, d, patch) { const row = list.find((x) => x.date === d); if (row) Object.assign(row, patch); else list.push({ date: d, ...patch }); }
onInput({
  kg: (el) => { const n = num(el.value); if (!okKg(n)) return; setDay(S().weights, today(), { kg: n }); save(); $('kg-side').innerHTML = weightSide(today()); },
  waist: (el) => { const n = num(el.value); if (!okCm(n)) return; setDay(S().measurements, today(), { waist: n }); save(); },
});
onChange({
  kg: (el) => {
    const s = S(), d = today(), n = num(el.value);
    if (!el.value.trim()) { s.weights = s.weights.filter((w) => w.date !== d); save(); } else if (!okKg(n)) {
      toast('Enter a weight between 30 and 300 kg'); el.value = s.weights.find((w) => w.date === d)?.kg ?? '';
    }
    $('kg-side').innerHTML = weightSide(d);
  },
  waist: (el) => { if (okCm(num(el.value))) { render(); toast('Waist saved'); } else if (el.value.trim()) toast('Enter a waist between 40 and 200 cm'); },
});

// ---- weekly prompt
export function weeklyDue(s, d = today()) {
  const from = addDays(d, -6);
  return { waist: !s.measurements.some((m) => m.waist != null && m.date >= from && m.date <= d), photos: !s.photos.some((p) => p.date >= from && p.date <= d) };
}
const photoButtons = () => `<div class="grid3">${['front', 'side', 'back'].map((p) => {
  const done = S().photos.some((x) => x.pose === p && x.date === today());
  return `<label class="btn ${done ? 'done' : ''}">${done ? '✓ ' : ''}${p[0].toUpperCase()}${p.slice(1)}<input class="sr" type="file" accept="image/*" data-ch="progress-photo" data-pose="${p}" aria-label="Add a ${p} photo"></label>`;
}).join('')}</div>`;
export function weeklyCard() {
  const s = S(), d = today(), due = weeklyDue(s, d);
  if (!due.waist && !due.photos) return '';
  if (s.settings.weeklySkip && daysBetween(s.settings.weeklySkip, d) < 2) return '';
  const last = sorted(s.measurements.filter((m) => m.waist != null)).pop();
  return card('This week\'s check', `
    ${due.waist ? `<label class="field">Waist at the navel (cm)<input data-in="waist" data-ch="waist" inputmode="decimal" autocomplete="off" placeholder="${last ? fmt(last.waist) : 'cm'}"></label>` : ''}
    ${due.photos ? `<div class="field">Progress photos${photoButtons()}</div>` : ''}
    <button class="quiet" data-act="weekly-skip">Remind me in 2 days</button>`);
}
on({ 'weekly-skip': () => { S().settings.weeklySkip = today(); save(); render(); } });

// ---- photos: the pictures stay in the same on-phone store the current app uses
async function addPhoto(pose, file) {
  try {
    const rec = await Photos.add(today(), pose, file);
    S().photos.push(...Cut.cleanPhotos([rec]));
    save(); render(); toast(`${pose[0].toUpperCase()}${pose.slice(1)} photo saved`);
  } catch { toast('That photo couldn\'t be saved. Storage may be full.'); }
}
onChange({ 'progress-photo': (el) => { if (el.files[0]) addPhoto(el.dataset.pose, el.files[0]); } });
let urls = [];
export async function fillPhotos() {
  const box = $('photos');
  if (!box) return;
  let all;
  try { all = (await Photos.all()).filter((p) => ['front', 'side', 'back'].includes(p.pose)).sort((a, b) => byDate(a, b) || String(a.at).localeCompare(String(b.at))); } catch { box.innerHTML = '<p class="muted">Photos aren\'t available in this browser.</p>'; return; }
  if (!box.isConnected) return;
  urls.forEach((u) => URL.revokeObjectURL(u)); urls = [];
  const fig = (p) => { const u = URL.createObjectURL(p.blob); urls.push(u); const kg = Cut.weightOn(S().weights, p.date); return `<figure><button class="photo" data-act="photo-open" data-id="${esc(p.id)}" aria-label="${p.pose} photo, ${fmtDate(p.date)}"><img src="${u}" alt=""></button><figcaption>${shortDate(p.date)}${kg != null ? ` · ${fmt(kg)} kg` : ''}</figcaption></figure>`; };
  box.innerHTML = ['front', 'side', 'back'].map((pose) => {
    const ps = all.filter((p) => p.pose === pose);
    if (!ps.length) return '';
    return `<div><h3>${pose[0].toUpperCase()}${pose.slice(1)}</h3><div class="grid2">${(ps.length > 1 ? [ps[0], ps[ps.length - 1]] : ps).map(fig).join('')}</div>
      ${ps.length > 2 ? `<details><summary>All ${ps.length}</summary><div class="grid3">${ps.map(fig).join('')}</div></details>` : ''}</div>`;
  }).join('') || '<p class="muted">No progress photos yet.</p>';
}
on({
  'photo-open': async (el) => {
    const p = await Photos.get(el.dataset.id).catch(() => null);
    if (!p) return;
    const u = URL.createObjectURL(p.blob);
    sheet(`${p.pose[0].toUpperCase()}${p.pose.slice(1)}, ${fmtDate(p.date)}`, `<img class="full" src="${u}" alt="${p.pose} photo"><button class="danger" data-act="photo-del" data-id="${esc(p.id)}">Delete photo</button>`, () => URL.revokeObjectURL(u));
  },
  'photo-del': (el) => ask('Delete this photo from this phone? The current app shows the same photos, so it goes from there too.', 'Delete', async () => {
    await Photos.remove(el.dataset.id).catch(() => {});
    S().photos = S().photos.filter((p) => p.id !== el.dataset.id); save(); render();
  }, true),
});

// ---- the block review
export function reviewBody(b) {
  const r = blockReview(b, S(), today());
  const change = (x, unit) => (x ? `<b class="big">${signed(x.change)} ${unit}</b><span class="muted">${fmt(x.from)} to ${fmt(x.to)} ${unit}</span>` : '');
  const total = r.onPlan + r.offPlan;
  return `<p class="muted">${STYLES[b.style].name}, ${shortDate(b.start)} to ${shortDate(b.end)}${r.done ? '' : ` · day ${r.days} of ${daysBetween(b.start, b.end) + 1}`}</p>
    <dl class="review">
      <div><dt>Weight</dt><dd>${change(r.weight, 'kg') || '<span class="muted">Needs weigh-ins a week apart</span>'}</dd></div>
      <div><dt>Waist</dt><dd>${change(r.waist, 'cm') || '<span class="muted">Needs two waist measurements</span>'}</dd></div>
      <div><dt>Gym sessions</dt><dd><b class="big">${r.sessions}</b><span class="muted">${fmt(r.days ? (r.sessions / r.days) * 7 : 0)} a week</span></dd></div>
      <div><dt>Days on plan</dt><dd><b class="big">${r.onPlan} of ${r.days}</b><span class="muted">${r.offPlan} off plan, ${r.days - total} not answered</span></dd></div>
      <div><dt>Energy</dt><dd><b class="big">${r.energy ? `${fmt(r.energy)} / 5` : '—'}</b><span class="muted">average</span></dd></div>
      <div><dt>Digestion</dt><dd><b class="big">${r.digestion ? `${fmt(r.digestion)} / 5` : '—'}</b><span class="muted">average</span></dd></div>
    </dl>${r.done ? '' : meter(r.days, 28)}<p class="muted">Weight compares the average of the first and last 7 days of weigh-ins.</p>`;
}
on({ review: (el) => { const b = S().blocks.find((x) => x.id === el.dataset.id); if (b) sheet('Block review', reviewBody(b)); } });

export function viewBody() {
  const s = S(), d = today();
  const weights = sorted(s.weights), meas = sorted(s.measurements), waists = meas.filter((m) => m.waist != null);
  const lastW = waists[waists.length - 1];
  const reviews = sortBlocks(s.blocks).filter((b) => b.start <= d).reverse();
  return `${weightCard()}
  ${card('Weight and waist', trendCharts(s, d), 'last 12 weeks')}
  ${burnCard()}
  ${garminWeek(d)}
  ${card('Measurements', `<form data-form="measure" class="form">
      ${field('Waist at the navel (cm)', 'name="waist" inputmode="decimal" autocomplete="off"' + (lastW ? ` placeholder="${fmt(lastW.waist)}"` : ''))}
      <details><summary>Chest, arms, thighs, hips, neck</summary><div class="grid3">${OTHER.map((m) => field(m[0].toUpperCase() + m.slice(1), `name="${m}" inputmode="decimal" autocomplete="off"`)).join('')}</div></details>
      ${field('Date', `name="date" type="date" required max="${d}"`, d)}
      <button class="primary">Save measurements</button></form>`)}
  ${card('Progress photos', `${photoButtons()}<div id="photos"><p class="muted">Loading…</p></div>`)}
  ${reviews.length ? card('Block reviews', reviews.map((b) => `<button class="line" data-act="review" data-id="${esc(b.id)}"><span>${STYLES[b.style].name}</span><span class="muted">${shortDate(b.start)} to ${shortDate(b.end)}</span></button>`).join('')) : ''}
  ${card('Every entry', `<details><summary>Weigh-ins (${weights.length})</summary>
      <form data-form="weigh" class="row">${field('Date', `name="date" type="date" required max="${d}"`, d)}${field('kg', 'name="kg" inputmode="decimal" required')}<button>Save</button></form>
      <ul class="rows">${[...weights].reverse().map((w) => `<li><span>${fmtDate(w.date)} ${w.date.slice(0, 4)}</span><b>${fmt(w.kg)} kg</b><button class="icon" data-act="weigh-del" data-v="${w.date}" aria-label="Delete weigh-in, ${fmtDate(w.date)}">✕</button></li>`).join('')}</ul>${weights.length ? '<button class="danger" data-act="weigh-clear">Clear all weigh-ins</button>' : ''}</details>
    <details><summary>Measurements (${meas.length})</summary><ul class="rows">${[...meas].reverse().map((m) => `<li><span>${fmtDate(m.date)} ${m.date.slice(0, 4)}</span><span class="grow">${['waist', ...OTHER].filter((k) => m[k] != null).map((k) => `${k} ${fmt(m[k])}`).join(', ')}</span><button class="icon" data-act="meas-del" data-v="${m.date}" aria-label="Delete measurements, ${fmtDate(m.date)}">✕</button></li>`).join('')}</ul></details>`)}`;
}
export function afterBody() { fillPhotos(); bindTrend(); }
const drop = (key, el) => { const s = S(), old = s[key]; s[key] = old.filter((x) => x.date !== el.dataset.v); save(); render(); toast('Deleted', () => { app.S[key] = old; save(); render(); }); };
// Your weight only: a backup is saved first, and training, food, waist and photos aren't touched.
const clearWeights = () => ask(`Clear ${plural(S().weights.length, 'weigh-in')}? A backup is saved to this phone first. Your training, food, waist and photos stay.`, 'Save a backup and clear', async () => {
  const s = S(), old = s.weights, start = s.settings.startWeight;
  try { download(`iron-and-eggs-2027-before-weight-reset-${today()}.json`, await makeBackup(s, await Photos.all())); } catch { toast('The backup couldn\'t be saved, so nothing was cleared'); return; }
  s.weights = []; delete s.settings.startWeight; save(); render();
  toast('Weigh-ins cleared', () => { app.S.weights = old; if (start !== undefined) app.S.settings.startWeight = start; save(); render(); });
}, true);
on({ 'weigh-clear': clearWeights, 'weigh-del': (el) => drop('weights', el), 'meas-del': (el) => drop('measurements', el), 'gm-del': (el) => drop('garmin', el) });
onSubmit({
  weigh: (f) => { const n = num(f.get('kg')); if (!okKg(n)) { toast('Enter a weight between 30 and 300 kg'); return; } setDay(S().weights, f.get('date'), { kg: n }); save(); render(); toast('Weigh-in saved'); },
  measure: (f) => {
    const patch = {};
    for (const k of ['waist', ...OTHER]) { const n = num(f.get(k)); if (n !== null && n > 10 && n < 250) patch[k] = n; }
    if (!Object.keys(patch).length) { toast('Enter at least one measurement'); return; }
    setDay(S().measurements, f.get('date'), patch); save(); render(); toast('Measurements saved');
  },
});
