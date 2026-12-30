// Food: one-tap meals, repeats, saved meals, photo and barcode, the daily scores and the eating blocks.
/* global Meals, Photos, FoodAI, Scan, STAPLES */
import { app, save } from './store.js';
import { $, S, ask, card, closeSheet, field, meter, on, onChange, onInput, onSubmit, render, sheet, toast, ui } from './ui.js';
import { addDays, esc, fmt, fmtDate, nowOn, num, plural, round1, shortDate, today, uid } from './util.js';
import { FAT, MEATS, STYLES, blockDay, blockOn, dayTotals, isCarbDay, mealKcal, nextBlock, nextStart, plate, plateName, queueBlock, repeatDay, sortBlocks } from './blocks.js';
import { recipes } from './recipes.js';
import { dairyParts, dairyWord, noDairyOn } from './dairy.js';
import { inTheDay, lookUp } from './packet.js';

const day = () => (ui.tab === 'food' && ui.date) || today();
const slot = () => { const h = new Date().getHours(); return h < 11 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 21 ? 'Dinner' : 'Snack'; };
// Before the first block starts, its meals are already there to use.
const currentBlock = (d) => blockOn(S().blocks, d) || nextBlock(S().blocks, d) || sortBlocks(S().blocks).pop() || null;
const mealOf = (m) => (m.plate ? { ...m, name: plateName(m.plate), ...plate(m.plate) } : m);
// Meals that come with the app and have dairy in them. Your own are only marked.
const DAIRY_MEALS = () => new Set(['b-yogurt', ...Meals.DOLCE.filter((x) => dairyParts(x.lines.map((l) => [l.id]))).map((x) => x.id)]);
const line = (m) => `${Math.round(mealKcal(m))} kcal · P ${fmt(m.p)} · C ${fmt(m.c)} · F ${fmt(m.f)}`;

export function logMeal(m, extra = {}) {
  const d = day(), x = mealOf(m);
  const rec = { id: uid(), date: d, at: nowOn(d), name: x.name, kcal: Math.round(mealKcal(x)), p: x.p || 0, c: x.c || 0, f: x.f || 0, servings: 1, ref: x.ref || x.id || '', kind: x.plate ? 'gironda' : x.kind || 'saved', slot: slot(), ...extra };
  if (x.plate) rec.plate = { ...x.plate };
  S().meals.push(rec);
  save(); closeSheet(); render();
  toast(`Added ${rec.name}`, () => { app.S.meals = app.S.meals.filter((q) => q.id !== rec.id); save(); render(); });
}

// ---- parts shared by Today and Food
export function foodSummary(d) {
  const s = S(), t = dayTotals(s.meals, d), b = blockOn(s.blocks, d), carb = isCarbDay(b, d);
  const g = b?.targets || { kcal: s.settings.kcalGoal, p: s.settings.proteinGoal, c: s.settings.carbGoal, f: s.settings.fatGoal };
  const row = (name, v, goal, unit) => `<div class="macro"><span>${name}</span><b>${Math.round(v)}<small> / ${Math.round(goal || 0)}${unit}</small></b>${meter(v, goal)}</div>`;
  return `${carb ? '<p class="note"><b>Carb meal today.</b> It counts as on plan.</p>' : ''}
    <div class="macros">${row('Calories', t.kcal, g.kcal, '')}${row('Protein', t.p, g.p, ' g')}${carb ? `<div class="macro"><span>Carbs</span><b>${Math.round(t.c)}<small> g, carb day</small></b>${meter(0, 1)}</div>` : row('Carbs', t.c, g.c, ' g')}${row('Fat', t.f, g.f, ' g')}</div>`;
}
export function quickMeals(d) {
  const b = currentBlock(d);
  if (!b) return '';
  const skip = noDairyOn(S(), d) ? DAIRY_MEALS() : new Set(), hid = b.meals.filter((m) => skip.has(m.id)).length;
  return `<div class="meals">${b.meals.filter((m) => !skip.has(m.id)).map((m) => { const x = mealOf(m); return `<div class="meal"><button class="add" data-act="meal-add" data-id="${esc(m.id)}"><b>${esc(x.name)}</b><span class="muted">${Math.round(mealKcal(x))} kcal · ${fmt(x.p)} g protein</span></button>${m.plate ? `<button class="tune" data-act="meal-tune" data-id="${esc(m.id)}" aria-label="Change amounts: ${esc(x.name)}">Adjust</button>` : ''}</div>`; }).join('')}</div>${hid ? `<p class="muted">${plural(hid, 'usual meal')} with dairy hidden.</p>` : ''}`;
}
export function repeatButton(d) {
  const n = S().meals.filter((m) => m.date === addDays(d, -1)).length;
  return `<button data-act="repeat" ${n ? '' : 'disabled'}>Repeat ${d === today() ? 'yesterday' : 'day before'}${n ? ` (${n})` : ''}</button>`;
}
export const mealList = (d) => {
  const list = S().meals.filter((m) => m.date === d).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  return list.length ? `<ul class="rows">${list.map((m) => `<li><button class="line" data-act="meal-open" data-id="${esc(m.id)}"><span>${esc(m.name)}${(m.servings ?? 1) !== 1 ? ` × ${fmt(m.servings)}` : ''}</span><span class="muted">${Math.round(mealKcal(m) * (m.servings ?? 1))} kcal</span></button></li>`).join('')}</ul>` : '';
};
const WORDS = { energy: ['Flat', 'Low', 'OK', 'Good', 'Strong'], digestion: ['Bad', 'Poor', 'OK', 'Good', 'Great'] };
export function scores(d) {
  const v = S().scores[d] || {};
  return `<div class="scores">${['energy', 'digestion'].map((k) => `<div><span>${k === 'energy' ? 'Energy' : 'Digestion'}</span><div class="dots" role="group" aria-label="${k} score">${[1, 2, 3, 4, 5].map((n) => `<button data-act="score" data-k="${k}" data-v="${n}" data-d="${d}" aria-pressed="${v[k] === n}" aria-label="${k} ${n} of 5, ${WORDS[k][n - 1]}">${n}</button>`).join('')}</div></div>`).join('')}</div>`;
}

export function viewFoodLog() {
  const d = day(), b = blockOn(S().blocks, d), t = dayTotals(S().meals, d);
  return `<div class="datenav"><button class="icon" data-act="food-day" data-v="-1" aria-label="Day before">‹</button><h2>${d === today() ? 'Today' : fmtDate(d)}</h2><button class="icon" data-act="food-day" data-v="1" aria-label="Next day" ${d >= today() ? 'disabled' : ''}>›</button></div>
  ${card('Eaten', `${foodSummary(d)}${mealList(d) || '<p class="muted">Nothing logged yet.</p>'}`, plural(t.n, 'meal'))}
  ${card('Add a meal', `${quickMeals(d)}
    <div class="grid2">${repeatButton(d)}<button data-act="saved">Saved meals</button>
    <label class="btn">Photo<input class="sr" type="file" accept="image/*" data-ch="meal-photo" aria-label="Photo of food"></label>
    <button data-act="scan">Scan barcode</button></div><button class="quiet" data-act="manual">Type it in</button>`, b ? STYLES[b.style].name : '')}
  ${card('How today felt', scores(d))}
  ${blocksCard()}`;
}
on({
  'food-day': (el) => { const d = addDays(day(), Number(el.dataset.v)); ui.date = d >= today() ? null : d; render(); },
  'meal-add': (el) => { const m = currentBlock(day())?.meals.find((x) => x.id === el.dataset.id); if (m) logMeal(m); },
  repeat: () => {
    const d = day(), add = repeatDay(S().meals, addDays(d, -1), d, nowOn(d)), ids = new Set(add.map((m) => m.id));
    if (!add.length) return;
    S().meals.push(...add); save(); render();
    toast(`${plural(add.length, 'meal')} repeated`, () => { app.S.meals = app.S.meals.filter((m) => !ids.has(m.id)); save(); render(); });
  },
  score: (el) => { const { k, d } = el.dataset, v = Number(el.dataset.v), row = (S().scores[d] ||= {}); if (row[k] === v) delete row[k]; else row[k] = v; save(); render(); },
});

// ---- adjust a plate: meat weight and egg count
let tune = null;
function drawTune() {
  const p = tune.plate, m = MEATS[p.meat], x = plate(p);
  const step = (k, label, value, by) => `<div class="stepper"><span>${label}</span><button class="icon" data-act="tune-by" data-k="${k}" data-v="${-by}" aria-label="Less ${label.toLowerCase()}">−</button><b>${value}</b><button class="icon" data-act="tune-by" data-k="${k}" data-v="${by}" aria-label="More ${label.toLowerCase()}">+</button></div>`;
  sheet('Adjust the plate', `<div class="seg">${Object.entries(MEATS).map(([k, v]) => `<button data-act="tune-meat" data-v="${k}" aria-pressed="${k === p.meat}">${v.name}</button>`).join('')}</div>
    ${step('amount', m.unit === 'g' ? 'Meat' : 'Patties', m.unit === 'g' ? `${p.amount} g` : p.amount, m.step)}${step('eggs', 'Eggs', p.eggs, 1)}${step('fat', 'Dripping or lard', `${p.fat || 0} g`, FAT.step)}
    <p class="muted">A tablespoon of dripping is about 15 g. Count only what you eat, not what stays in the pan. Weigh the steak after you trim it.</p>
    <p><b>${x.kcal} kcal</b> <span class="muted">P ${fmt(x.p)} · C ${fmt(x.c)} · F ${fmt(x.f)}</span></p>
    ${tune.id ? '' : '<label class="check"><input type="checkbox" id="tune-keep"> Make this my usual</label>'}
    <button class="primary" data-act="tune-save">${tune.id ? 'Save changes' : 'Add to the log'}</button>`);
}
on({
  'meal-tune': (el) => { const m = currentBlock(day())?.meals.find((x) => x.id === el.dataset.id); if (m) { tune = { usual: m, plate: { ...m.plate } }; drawTune(); } },
  'tune-meat': (el) => { const k = el.dataset.v; if (MEATS[k].unit !== MEATS[tune.plate.meat].unit) tune.plate.amount = MEATS[k].unit === 'g' ? 250 : 3; tune.plate.meat = k; drawTune(); },
  'tune-by': (el) => { const k = el.dataset.k; tune.plate[k] = Math.max(0, Math.min(k === 'eggs' ? 20 : k === 'fat' ? 100 : 1500, (tune.plate[k] || 0) + Number(el.dataset.v))); drawTune(); },
  'tune-save': () => {
    if (!tune.plate.amount && !tune.plate.eggs) { toast('Add some meat or eggs first'); return; }
    if (tune.id) {
      const m = S().meals.find((x) => x.id === tune.id);
      if (m) Object.assign(m, { plate: tune.plate, name: plateName(tune.plate), ...plate(tune.plate) });
      save(); closeSheet(); render(); return;
    }
    if ($('tune-keep')?.checked) tune.usual.plate = { ...tune.plate };
    logMeal({ ...tune.usual, plate: tune.plate });
  },
});

// ---- one logged meal
on({
  'meal-open': async (el) => {
    const m = S().meals.find((x) => x.id === el.dataset.id);
    if (!m) return;
    sheet('Edit meal', `${m.photoId ? '<img class="full" id="meal-img" alt="Meal photo" hidden>' : ''}
      <form data-form="meal-edit" data-id="${esc(m.id)}" class="form">${field('Name', 'name="name" required maxlength="80"', m.name)}${numbers(m)}
      ${field('Servings', 'name="servings" inputmode="decimal"', m.servings ?? 1)}<button class="primary">Save</button></form>
      ${m.plate ? `<button data-act="meal-retune" data-id="${esc(m.id)}">Change meat and eggs</button>` : ''}
      <div class="grid2"><button data-act="meal-usual" data-id="${esc(m.id)}">Add to usual meals</button><button class="danger" data-act="meal-del" data-id="${esc(m.id)}">Delete</button></div>`);
    if (m.photoId) { const r = await Photos.get(m.photoId).catch(() => null), img = $('meal-img'); if (r && img) { img.src = URL.createObjectURL(r.blob); img.hidden = false; img.onload = () => URL.revokeObjectURL(img.src); } }
  },
  'meal-retune': (el) => { const m = S().meals.find((x) => x.id === el.dataset.id); closeSheet(); tune = { id: m.id, plate: { ...m.plate } }; drawTune(); },
  'meal-usual': (el) => {
    const m = S().meals.find((x) => x.id === el.dataset.id), b = currentBlock(day());
    if (!m || !b) return;
    b.meals.push(m.plate ? { id: uid(), plate: { ...m.plate } } : { id: uid(), name: m.name, kcal: Math.round(mealKcal(m)), p: m.p, c: m.c, f: m.f });
    save(); closeSheet(); render(); toast('Added to usual meals');
  },
  'meal-del': (el) => { const s = S(), old = s.meals; s.meals = old.filter((m) => m.id !== el.dataset.id); save(); closeSheet(); render(); toast('Meal deleted', () => { app.S.meals = old; save(); render(); }); },
  manual: () => sheet('Type it in', `<form data-form="meal-new" class="form">${field('What was it?', 'name="name" required maxlength="80"')}${numbers({})}<label class="check"><input type="checkbox" name="keep"> Save it for next time</label><button class="primary">Add to the log</button></form>`),
});
const numbers = (m) => `<div class="grid4">${[['kcal', 'kcal'], ['p', 'Protein g'], ['c', 'Carbs g'], ['f', 'Fat g']].map(([k, t]) => field(t, `name="${k}" inputmode="decimal"`, m[k] ?? '')).join('')}</div>`;
function readMeal(f) {
  const v = Object.fromEntries(['kcal', 'p', 'c', 'f'].map((k) => [k, num(f.get(k))]));
  if (Object.values(v).every((x) => x === null) || Object.values(v).some((x) => x !== null && x < 0)) { toast('Enter the calories, or the protein, carbs and fat'); return null; }
  const m = { name: String(f.get('name')).trim() || 'Meal', p: v.p || 0, c: v.c || 0, f: v.f || 0 };
  return { ...m, kcal: Math.round(v.kcal ?? mealKcal(m)) };
}
onSubmit({
  'meal-new': (f) => { const m = readMeal(f); if (!m) return; if (f.get('keep')) S().myFoods.push({ id: uid(), ...m, serves: 1 }); logMeal(m); },
  'meal-edit': (f, form) => { const m = S().meals.find((x) => x.id === form.dataset.id), v = readMeal(f); if (!m || !v) return; if (m.plate && ['kcal', 'p', 'c', 'f'].some((k) => v[k] !== m[k])) delete m.plate; Object.assign(m, v, { servings: num(f.get('servings')) || 1 }); save(); closeSheet(); render(); },
});

// ---- saved meals: usual meals from every block, then everything carried over from the current app
function savedFoods() {
  const s = S(), out = [], seen = new Set(), none = noDairyOn(s, day()), skip = none ? DAIRY_MEALS() : new Set();
  const add = (list, group, per100) => { for (const x of list) { const m = mealOf(x), k = `${String(m.name).toLowerCase()}|${Math.round(mealKcal(m))}`; if (!m.name || seen.has(k) || skip.has(m.id)) continue; seen.add(k); out.push({ ...m, group, per100, milky: none && (m.milk === 'yes' || (!m.milk && !m.clear && !!dairyWord(m.name))) }); } };
  add([currentBlock(day()), ...s.blocks].filter(Boolean).flatMap((b) => b.meals), 'Usual meals');
  add(s.mealPresets, 'Quick meals'); add(s.myFoods, 'My foods');
  add(s.myRecipes.map((r) => ({ id: r.id, name: r.name, ...Meals.perServing(r) })), 'My recipes');
  add(s.labels, 'Saved labels', true); add(s.scanned, 'Scanned', true);
  add([...recipes(none).filter((r) => !r.dairy).map(({ id, name, kcal, p, c, f }) => ({ id, name, kcal, p, c, f, clear: true })), ...Meals.DOLCE, ...STAPLES.filter((x) => !x.id.startsWith('gironda'))], 'Recipes');
  return out;
}
let foods = [];
function drawSaved(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = foods.map((x, i) => [x, i]).filter(([x]) => words.every((w) => x.name.toLowerCase().includes(w))).slice(0, 60);
  let group = '';
  $('saved-list').innerHTML = hits.map(([x, i]) => { const h = x.group !== group ? `<h3>${(group = x.group)}</h3>` : ''; return `${h}<button class="line" data-act="saved-pick" data-v="${i}"><span>${esc(x.name)}${x.milky ? ' <small class="bad">has dairy</small>' : ''}</span><span class="muted">${Math.round(mealKcal(x))} kcal${x.per100 ? ' per 100 g' : ''}</span></button>`; }).join('') || '<p class="muted">Nothing saved matches. Type it in, or use a photo or barcode.</p>';
}
on({
  saved: () => { foods = savedFoods(); sheet('Saved meals', '<input type="search" data-in="saved" placeholder="Search meals" aria-label="Search saved meals"><div id="saved-list"></div>'); drawSaved(''); },
  'saved-pick': (el) => { const x = foods[Number(el.dataset.v)]; if (x.code) result(x); else if (x.per100) askGrams(x); else logMeal(x); },
});
onInput({ saved: (el) => drawSaved(el.value) });
let gramsFood = null;
function askGrams(x) {
  gramsFood = x;
  sheet('How much?', `<p><b>${esc(x.name)}</b><br><span class="muted">${line(x)} per 100 g</span></p><form data-form="grams" class="form">${field('Grams eaten', 'name="g" inputmode="decimal" required', x.serving || '')}<button class="primary">Add to the log</button></form>`);
}
onSubmit({ grams: (f) => { const g = num(f.get('g')), x = gramsFood; if (!(g > 0)) { toast('Enter the grams you ate'); return; } const k = g / 100; logMeal({ id: x.id || x.code, name: `${x.name}, ${fmt(g)} g`, kcal: mealKcal(x) * k, p: round1(x.p * k), c: round1(x.c * k), f: round1(x.f * k) }); } });

// ---- barcode
let scanning = null;
function drawScan(msg = '') {
  sheet('Scan a barcode', `${scanning.camera ? '<video id="cam" playsinline muted aria-label="Camera"></video>' : ''}<form data-form="code" class="row">${field('Barcode number', 'name="code" inputmode="numeric" required', scanning.code || '')}<button>Look up</button></form><p id="scan-say" role="status">${esc(msg)}</p><p class="muted">Looks the number up in Open Food Facts. Only the barcode is sent.</p>`, () => { Scan.stop(); scanning = null; });
}
async function lookup(code) {
  const me = scanning, s = S();
  Scan.stop(); me.camera = false; me.code = code;
  const known = s.scanned.find((x) => x.code === code);
  if (known?.milk && known.milk !== 'unknown') { result(known); return; } // works with no signal
  drawScan('Looking it up…');
  const r = await lookUp(code);
  if (scanning !== me) return;
  if (!r.ok) { if (known) result(known); else { drawScan(r.error); if (r.gone) $('scan-say').insertAdjacentHTML('afterend', '<button data-act="manual">Type it in</button>'); } return; }
  if (!r.food.blank) { s.scanned = [r.food, ...s.scanned.filter((x) => x.code !== code)].slice(0, 100); save(); }
  result(r.food);
}
// The answer first, then the numbers, then logging it if you eat it.
const MILK = { yes: ['✕ Has dairy', 'bad'], traces: ['✓ No dairy listed', 'ok', 'It may contain traces of milk.'], no: ['✓ No dairy listed', 'ok'], unknown: ['? Dairy not known', 'warn', 'No ingredients are listed for this one.'] };
function result(x) {
  gramsFood = x;
  const s = S(), d = day(), [say, cls, more = ''] = MILK[x.milk] || MILK.unknown, strict = !!s.settings.noDairy;
  sheet('Check this food', `<p><b>${esc(x.name)}</b></p>
    <div class="verdict ${strict || cls !== 'bad' ? cls : ''}" role="status"><b>${say}</b>${more ? `<span>${more}</span>` : ''}<span class="muted">Check the pack too: UK labels print <b>milk</b> in bold.</span></div>
    ${x.blank ? '<p>No calories are listed for it, so it can\'t be logged from here.</p><button data-act="manual">Type it in</button>' : `<dl class="gm four"><div><dt>kcal</dt><dd>${Math.round(mealKcal(x))}</dd></div><div><dt>Protein</dt><dd>${fmt(x.p)} g</dd></div><div><dt>Carbs</dt><dd>${fmt(x.c)} g</dd></div><div><dt>Fat</dt><dd>${fmt(x.f)} g</dd></div></dl><p class="muted">In 100 g.</p>
    <form data-form="grams" class="form">${field('Grams eaten', 'name="g" data-in="check-g" inputmode="decimal" required', x.serving || '')}<p id="check-say" role="status">${fits(x, x.serving, d)}</p><button class="primary">Add to the log</button></form>`}
    <button data-act="scan">Scan another</button>`);
}
function fits(x, g, d) {
  if (!(g > 0)) return '';
  const b = blockOn(S().blocks, d), t = b?.targets || {}, room = (Number(t.kcal || S().settings.kcalGoal) || 0) - dayTotals(S().meals, d).kcal, y = inTheDay({ ...x, kcal: mealKcal(x) }, g, room);
  return `<b>${y.kcal} kcal</b>, ${fmt(y.p)} g protein, ${fmt(y.c)} g carbs. ${y.left >= 0 ? `Leaves ${y.left} kcal today.` : `That's ${-y.left} kcal over today's target.`}${b?.style === 'gironda' && !isCarbDay(b, d) && y.c > t.c ? ` More carbs than your ${Math.round(t.c)} g for the day.` : ''}`;
}
onInput({ 'check-g': (el) => { $('check-say').innerHTML = fits(gramsFood, num(el.value), day()); } });
on({ scan: async () => {
  closeSheet();
  const me = (scanning = { camera: Scan.canScan(), code: '' });
  drawScan();
  if (!me.camera) return;
  try { await Scan.start($('cam'), lookup); if (scanning !== me) Scan.stop(); } catch { Scan.stop(); if (scanning === me && !me.code) { me.camera = false; $('cam')?.remove(); $('scan-say').textContent = 'The camera isn\'t available. Type the number under the barcode.'; } }
} });
onSubmit({ code: (f) => { const c = String(f.get('code')).trim(); if (Scan.validCode(c)) lookup(c); else toast('A barcode has 8 to 14 digits'); } });

// ---- photo
let shot = null;
function drawShot() {
  const p = shot, ready = FoodAI.ready();
  const body = p.items ? `${p.notes ? `<p class="note">${esc(p.notes)}</p>` : ''}${p.items.length ? '' : '<p>No food found in that photo.</p>'}
      ${p.items.map((x, i) => `<fieldset class="shot"><legend class="row"><input data-in="shot" data-i="${i}" data-k="name" aria-label="Food ${i + 1}" value="${esc(x.name)}"><button class="icon" data-act="shot-del" data-v="${i}" aria-label="Remove ${esc(x.name)}">✕</button></legend><div class="grid5">${[['grams', 'g'], ['kcal', 'kcal'], ['p', 'P'], ['c', 'C'], ['f', 'F']].map(([k, t]) => `<label class="field">${t}<input data-in="shot" data-i="${i}" data-k="${k}" inputmode="decimal" value="${esc(x[k])}"></label>`).join('')}</div>${x.confidence === 'low' ? '<span class="muted">Rough guess: check this one</span>' : ''}</fieldset>`).join('')}
      <p class="muted">Changing the grams rescales that food.</p><button class="primary" data-act="shot-save" ${p.items.length ? '' : 'disabled'}>Add ${plural(p.items.length, 'food')}</button><button class="quiet" data-act="shot-manual">Type it in instead</button>`
    : p.busy ? '<p role="status">Reading the photo…</p>'
      : `${p.error ? `<p class="bad" role="alert">${esc(p.error)}</p>` : ''}${ready ? `<label class="field">Anything it can't see? (optional)<input id="shot-note" placeholder="Fried in 1 tbsp butter" value="${esc(p.note)}"></label><button class="primary" data-act="shot-read">Work it out with ${FoodAI.providerName()}</button>` : '<p>To have the food worked out for you, add a photo key in More. You can still keep the photo and type the numbers.</p>'}<button data-act="shot-manual">Type it in</button>`;
  sheet('Photo of food', `<img class="full" src="${p.url}" alt="Your photo">${body}`, () => { URL.revokeObjectURL(p.url); if (!p.used) Photos.remove(p.rec.id).catch(() => {}); if (shot === p) shot = null; });
}
onChange({ 'meal-photo': async (el) => {
  const file = el.files[0];
  if (!file) return;
  try { const rec = await Photos.add(day(), 'meal', file); closeSheet(); shot = { rec, url: URL.createObjectURL(rec.blob), note: '' }; drawShot(); } catch { toast('That photo couldn\'t be opened'); }
} });
on({
  'shot-read': async () => {
    const p = shot;
    p.note = $('shot-note')?.value || ''; p.busy = true; p.error = ''; drawShot();
    const r = await FoodAI.analyse(p.rec.blob, p.note).catch(() => ({ ok: false, error: 'Something went wrong reading the photo. Try again.' }));
    if (shot !== p) return;
    p.busy = false;
    if (r.ok) { p.items = r.result.items; p.notes = r.result.notes; } else p.error = r.error;
    drawShot();
  },
  'shot-del': (el) => { shot.items.splice(Number(el.dataset.v), 1); drawShot(); },
  'shot-save': () => {
    const p = shot, d = day(), add = p.items.map((x) => ({ id: uid(), date: d, at: nowOn(d), name: `${x.name}${x.grams ? `, ${fmt(x.grams)} g` : ''}`, kcal: Math.round(x.kcal), p: x.p, c: x.c, f: x.f, servings: 1, kind: 'photo', slot: slot(), photoId: p.rec.id }));
    p.used = true; S().meals.push(...add); save(); closeSheet(); render(); toast(`Added ${plural(add.length, 'food')}`);
  },
  'shot-manual': () => { const p = shot; sheet('Photo of food', `<img class="full" src="${p.url}" alt="Your photo"><form data-form="shot-manual" class="form">${field('What was it?', 'name="name" required maxlength="80"')}${numbers({})}<button class="primary">Add to the log</button></form>`); },
});
onInput({ shot: (el) => {
  const x = shot.items[Number(el.dataset.i)], k = el.dataset.k;
  if (k === 'name') { x.name = el.value; return; }
  const v = num(el.value);
  if (v === null || v < 0) return;
  if (k === 'grams' && x.grams > 0 && v > 0) {
    const r = v / x.grams;
    for (const q of ['kcal', 'p', 'c', 'f']) { x[q] = q === 'kcal' ? Math.round(x[q] * r) : round1(x[q] * r); el.closest('.grid5').querySelector(`[data-k="${q}"]`).value = x[q]; }
  }
  if (k !== 'grams' || v > 0) x[k] = v;
} });
onSubmit({ 'shot-manual': (f) => { const m = readMeal(f), p = shot; if (!m) return; p.used = true; logMeal(m, { photoId: p.rec.id, kind: 'photo' }); } });

// ---- blocks
function blocksCard() {
  const s = S(), d = today(), now = blockOn(s.blocks, d), list = sortBlocks(s.blocks).filter((b) => b.end >= d);
  return card('Eating blocks', `${list.map((b) => `<div class="block ${b === now ? 'now' : ''}"><div class="row between"><b>${STYLES[b.style].name}</b><button data-act="block-edit" data-id="${esc(b.id)}">Edit</button></div>
      <p class="muted">${shortDate(b.start)} to ${shortDate(b.end)}${b === now ? ` · day ${blockDay(b, d)} of 28` : ''}<br>${b.targets.kcal} kcal · P ${b.targets.p} · C ${b.targets.c} · F ${b.targets.f}${b.carbDays.length ? `<br>Carb meals: ${b.carbDays.map(shortDate).join(', ')}` : ''}</p>
      ${b.style === 'gironda' ? '<p class="note">Very low in fibre and short on some nutrients. Check it with a GP or dietitian before starting.</p>' : ''}
      ${b === now ? `<button data-act="review" data-id="${esc(b.id)}">How it's going</button>` : ''}</div>`).join('') || '<p class="muted">No block running.</p>'}
    <button class="${list.length ? '' : 'primary'}" data-act="block-new">${list.length ? 'Queue the next block' : 'Start a block'}</button>`);
}
on({
  'block-new': () => sheet('Next eating block', `<form data-form="block" class="form">${Object.entries(STYLES).map(([k, v], i) => `<label class="pick"><input type="radio" name="style" value="${k}" ${i === 0 ? 'checked' : ''}><span><b>${v.name}</b><br><span class="muted">${v.about}</span></span></label>`).join('')}${field('Starts', 'name="start" type="date" required', nextStart(S().blocks, today()))}<p class="muted">Runs for 28 days. You can change its targets and meals afterwards.</p><button class="primary">Add block</button></form>`),
  'block-edit': (el) => { const b = S().blocks.find((x) => x.id === el.dataset.id); if (b) drawBlock(b); },
  'usual-del': (el) => { const b = S().blocks.find((x) => x.id === el.dataset.b); b.meals = b.meals.filter((m) => m.id !== el.dataset.id); save(); render(); drawBlock(b); },
  'block-del': (el) => ask('Remove this block? Your meals and check-ins stay.', 'Remove', () => { S().blocks = S().blocks.filter((b) => b.id !== el.dataset.id); save(); render(); }, true),
});
function drawBlock(b) {
  sheet('Edit block', `<form data-form="block-edit" data-id="${esc(b.id)}" class="form"><p><b>${STYLES[b.style].name}</b>, ${shortDate(b.start)} to ${shortDate(b.end)}</p><div class="grid4">${[['kcal', 'kcal'], ['p', 'Protein g'], ['c', 'Carbs g'], ['f', 'Fat g']].map(([k, t]) => field(t, `name="${k}" inputmode="numeric" required`, b.targets[k])).join('')}</div><button class="primary">Save targets</button></form>
    <h3>Usual meals</h3><ul class="rows">${b.meals.map((m) => { const x = mealOf(m); return `<li><span class="grow">${esc(x.name)}<br><span class="muted">${line(x)}</span></span><button class="icon" data-act="usual-del" data-b="${esc(b.id)}" data-id="${esc(m.id)}" aria-label="Remove ${esc(x.name)}">✕</button></li>`; }).join('')}</ul>
    <p class="muted">To add one, log it, open it in the list and tap Add to usual meals.</p><button class="danger" data-act="block-del" data-id="${esc(b.id)}">Remove block</button>`);
}
onSubmit({
  block: (f) => { const err = queueBlock(S(), f.get('style'), f.get('start'), Meals); if (err) { toast(err); return; } save(); closeSheet(); render(); toast('Block added'); },
  'block-edit': (f, form) => { const b = S().blocks.find((x) => x.id === form.dataset.id), v = Object.fromEntries(['kcal', 'p', 'c', 'f'].map((k) => [k, num(f.get(k))])); if (Object.values(v).some((x) => x === null || x < 0)) { toast('Fill in all four targets'); return; } b.targets = v; save(); closeSheet(); render(); toast('Targets saved'); },
});
