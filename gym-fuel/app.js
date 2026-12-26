'use strict';
/* Iron & Eggs (this folder was Gym & Fuel): Iron & Eggs Classic cut down to the gym and nutrition.
   Kept: the training programmes and set logger (4-week cycles and Mentzer HIT), personal records,
   the food log with macro targets, the Dolce recipes, barcode scanning and the weight log.
   Dropped: XP and levels, goals, journal, the eating window, carb-ups, Garmin, the channel and the other apps.
   Kept here as well: abstinence chains, a fasting timer (separate from fast days) and editable meal presets.
   No build step and no dependencies; data lives in this browser's localStorage. */

// ===========================================================================
// Constants
// ===========================================================================
const STORE_KEY = 'gymfuel.v1';
const DRAFTS_KEY = 'gymfuel.drafts';
const IRON_KEY = 'shtrainer.v1'; // Iron & Eggs Classic (shredded-trainer/): history to bring over, lifts and chains

const LOG_SLOTS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Dressing', 'Juice'];
const TAG_NAMES = { A: 'Athlete', H: 'Health', G: 'GF option', V: 'Vegan option' };
const MEASURES = ['waist', 'chest', 'arms', 'thighs', 'hips', 'neck'];
const cap = (w) => w[0].toUpperCase() + w.slice(1);
const FEELS = [[1, 'Rough'], [2, 'Hard'], [3, 'OK'], [4, 'Good'], [5, 'Great']];

// ===========================================================================
// Utilities
// ===========================================================================
const pad = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => isoDate(new Date());
const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return isoDate(d); };
const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 86400000);
const isoDay = (x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
// Day 1 is the start date (same rule as Cut day and the Trainer chains: the span in days, plus one).
// On 10 Nov 2026 that is day 127 from 7 Jul, day 119 from 15 Jul, and day 9 from 2 Nov.
const chainDays = (since, d = today()) => (!isoDay(since) || since > d ? 0 : daysBetween(since, d) + 1);
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDate = (s) => { const d = parseDate(s); return `${DOW[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`; };
const fmtTime = (iso) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const atOn = (date, hhmm) => { const d = parseDate(date); const [h, m] = (hhmm || '12:00').split(':').map(Number); d.setHours(h, m, 0, 0); return d.toISOString(); };
const nowOn = (date) => (date === today() ? new Date().toISOString() : atOn(date, '12:00'));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => { if (v === null || v === undefined || v === '') return null; const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
const round1 = (n) => Math.round(n * 10) / 10;
const fmtNum = (n) => (n === null || n === undefined ? '—' : Number.isInteger(n) ? String(n) : String(round1(n)));
const clone = (x) => JSON.parse(JSON.stringify(x));
const sum = (arr, f) => arr.reduce((t, x) => t + (f(x) || 0), 0);
const weekStart = (date) => addDays(date, -((parseDate(date).getDay() + 6) % 7)); // Monday
// Match exercises across programmes: case, punctuation and plurals ignored ("Incline Presses" = "incline press").
const exKey = (name) => String(name || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean)
  .map((w) => (w.endsWith('sses') ? w.slice(0, -2) : w.endsWith('s') && !w.endsWith('ss') && w.length > 3 ? w.slice(0, -1) : w)).join(' ');

// ===========================================================================
// State
// ===========================================================================
function programFromTemplate(t) {
  const p = clone(t);
  p.days = p.days.map((d, i) => ({ ...d, id: `${t.id}-d${i}`, exercises: d.exercises.map((e, j) => ({ ...e, id: `${t.id}-d${i}-e${j}` })) }));
  p.template = t.id;
  return p;
}

function freshState() {
  return {
    v: 1,
    settings: {
      kcalGoal: 1900, proteinGoal: 170, carbGoal: 80, fatGoal: 90,
      startWeight: null, target: 75, heightCm: null, sex: 'male', age: null, activity: 'moderate', setupDone: false,
      family: 'cycle', tier: 'intermediate', active: { cycle: 'my4week', hit: 'mentzer_ab', custom: null }, cycleStart: weekStart(today()),
      highContrast: false, driveAuto: false, cutStart: '2026-11-01',
      barKg: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25], currentGym: null, kindJoints: false,
      garminRemind: false, garminRemindAt: '21:00',
    },
    programs: Object.fromEntries(PROGRAM_TEMPLATES.map((t) => [t.id, programFromTemplate(t)])),
    baselines: {},
    workouts: [],
    meals: [],
    myFoods: [],
    scanned: [],
    labels: [],
    weights: [],
    measurements: [],
    targetLog: [],
    fastDays: {},
    girondaDays: {},
    fasts: [],
    chains: [],
    mealPresets: DEFAULT_PRESETS.map((p) => ({ ...p })),
    diary: [],
    photos: [],
    challenge: null,
    customExercises: [],
    exAliases: {},
    exPhotos: {},
    garmin: [],
    myRecipes: [],
    gyms: Library.seedGyms(),
    notice: null,
  };
}

// Owner's abstinence streaks. Added once, the first time an existing log has none.
// A new phone (no log yet) and a list the user has already edited are left alone.
const DEFAULT_CHAINS = [
  { id: 'weed', name: 'No weed', since: '2026-07-07' },
  { id: 'energy', name: 'No energy drinks', since: '2026-07-15' },
  { id: 'coffee', name: 'No coffee', since: '2026-11-02' },
  { id: 'gironda-eating', name: 'Vince Gironda eating', since: '2026-11-08' },
];
// One-tap meals on Fuel → Log. The steak numbers are this cut's plate, not the staple's.
const DEFAULT_PRESETS = [
  { id: 'gironda1', name: 'Gironda Meal 1: 6 eggs + 3 Lidl pork patties', kcal: 933, p: 77, c: 4, f: 66, ref: 'gironda1' },
  { id: 'gironda2', name: 'Eggs + steak: 6 eggs + 250 g rump', kcal: 880, p: 95, c: 1, f: 55, ref: 'gironda2' },
];

function cleanChain(c) {
  if (!c || typeof c !== 'object') return null;
  const name = String(c.name || '').trim().slice(0, 40);
  if (!name || !isoDay(c.since)) return null;
  return { id: String(c.id || uid()), name, since: c.since };
}
function cleanPreset(p) {
  if (!p || typeof p !== 'object') return null;
  const name = String(p.name || '').trim().slice(0, 80);
  const kcal = Number(p.kcal), pr = Number(p.p), c = Number(p.c), f = Number(p.f);
  if (!name || ![kcal, pr, c, f].every((n) => Number.isFinite(n))) return null;
  const out = { id: String(p.id || uid()), name, kcal: Math.round(kcal), p: round1(pr), c: round1(c), f: round1(f) };
  if (typeof p.ref === 'string' && p.ref) out.ref = p.ref.slice(0, 40);
  return out;
}
function cleanFast(f) {
  if (!f || typeof f !== 'object' || typeof f.start !== 'string') return null;
  const start = new Date(f.start);
  if (Number.isNaN(start.getTime())) return null;
  let end = null;
  if (f.end != null && f.end !== '') {
    const e = new Date(f.end);
    if (Number.isNaN(e.getTime()) || e < start) return null;
    end = e.toISOString();
  }
  return { id: String(f.id || uid()), start: start.toISOString(), end };
}
// True when the defaults were just filled in. An empty list is kept once chainsSeeded is set.
function seedChains(state) {
  if (!state.settings) state.settings = {};
  if (state.settings.chainsSeeded) return false;
  if (!Array.isArray(state.chains)) state.chains = [];
  if (state.chains.length) { state.settings.chainsSeeded = true; return false; }
  const used = state.meals.length + state.workouts.length + state.weights.length + state.measurements.length > 0;
  if (!used) return false;
  state.chains = DEFAULT_CHAINS.map((c) => ({ ...c }));
  state.settings.chainsSeeded = true;
  state.settings.girondaChainSeeded = true;
  return true;
}
// Eddie already has the three abstinence chains. Add this one once, and do not bring it back if he deletes it.
function ensureGirondaChain(state) {
  if (!state.settings) state.settings = {};
  if (state.settings.girondaChainSeeded) return false;
  if (!Array.isArray(state.chains)) state.chains = [];
  if (state.chains.some((c) => c.id === 'gironda-eating')) { state.settings.girondaChainSeeded = true; return false; }
  const used = state.chains.length || state.meals.length || state.workouts.length || state.weights.length || state.measurements.length;
  if (!used) return false;
  state.chains.push({ id: 'gironda-eating', name: 'Vince Gironda eating', since: '2026-11-08' });
  state.settings.girondaChainSeeded = true;
  return true;
}

function normalise(s) {
  if (!s || typeof s !== 'object') return freshState();
  const d = freshState();
  const out = { ...d, ...s, v: 1, settings: { ...d.settings, ...s.settings, active: { ...d.settings.active, ...(s.settings?.active || {}) } } };
  for (const k of ['workouts', 'meals', 'myFoods', 'scanned', 'labels', 'weights', 'measurements', 'targetLog']) if (!Array.isArray(out[k])) out[k] = [];
  out.labels = out.labels.map((x) => {
    if (!x || typeof x.name !== 'string' || !x.name.trim()) return null;
    const kcal = Number(x.kcal), p = Number(x.p), c = Number(x.c), f = Number(x.f);
    if (![kcal, p, c, f].every((n) => Number.isFinite(n) && n >= 0)) return null;
    return { id: String(x.id || uid()), name: x.name.trim().slice(0, 80), kcal: Math.round(kcal), p: round1(p), c: round1(c), f: round1(f) };
  }).filter(Boolean);
  if (!out.programs || typeof out.programs !== 'object') out.programs = {};
  if (!out.baselines || typeof out.baselines !== 'object') out.baselines = {};
  if (!out.fastDays || typeof out.fastDays !== 'object' || Array.isArray(out.fastDays)) out.fastDays = {};
  out.fasts = (Array.isArray(out.fasts) ? out.fasts : []).map(cleanFast).filter(Boolean);
  out.chains = (Array.isArray(out.chains) ? out.chains : []).map(cleanChain).filter(Boolean);
  out.girondaDays = {};
  if (s.girondaDays && typeof s.girondaDays === 'object' && !Array.isArray(s.girondaDays)) {
    for (const [k, v] of Object.entries(s.girondaDays)) if (isoDay(k) && (v === 'on' || v === 'off')) out.girondaDays[k] = v;
  }
  out.mealPresets = Array.isArray(s.mealPresets) ? s.mealPresets.map(cleanPreset).filter(Boolean) : DEFAULT_PRESETS.map((p) => ({ ...p }));
  out.diary = (Array.isArray(out.diary) ? out.diary : []).map((x) => Diary.cleanEntry(x)).filter(Boolean);
  if (!isoDay(out.settings.cutStart)) out.settings.cutStart = Cut.START_DATE;
  out.photos = Cut.cleanPhotos(out.photos);
  out.customExercises = (Array.isArray(out.customExercises) ? out.customExercises : []).map((x) => {
    const c = Library.cleanCustom(x);
    if (c && !c.id) c.id = `cx-${uid()}`;
    return c;
  }).filter((x) => x && x.id);
  out.exAliases = Library.cleanAliases(out.exAliases);
  out.exPhotos = Library.cleanPhotos(out.exPhotos);
  out.gyms = Library.ensureGyms(out.gyms);
  if (!(Number(out.settings.barKg) > 0)) out.settings.barKg = 20;
  const plateList = Array.isArray(s.settings?.plates) ? s.settings.plates.map(Number).filter((n) => n > 0 && n <= 60) : [];
  out.settings.plates = plateList.length ? plateList : [25, 20, 15, 10, 5, 2.5, 1.25];
  if (out.settings.currentGym && !out.gyms.some((g) => g.id === out.settings.currentGym)) out.settings.currentGym = null;
  out.settings.kindJoints = !!out.settings.kindJoints;
  out.garmin = Garmin.cleanDays(out.garmin).map((g) => (g.id ? g : { ...g, id: g.date }));
  out.myRecipes = (Array.isArray(out.myRecipes) ? out.myRecipes : []).map((x) => {
    const r = Meals.cleanRecipe(x);
    if (r && !r.id) r.id = `rc-${uid()}`;
    return r;
  }).filter((x) => x && x.id);
  out.settings.garminRemind = !!out.settings.garminRemind;
  if (!/^\d{2}:\d{2}$/.test(String(out.settings.garminRemindAt || ''))) out.settings.garminRemindAt = '21:00';
  if (!Array.isArray(s.settings?.milestonesSeen)) out.settings.milestonesSeen = Cut.milestones(out.weights, out.settings).earned;
  seedChains(out);
  ensureGirondaChain(out);
  for (const t of PROGRAM_TEMPLATES) {
    const cur = out.programs[t.id];
    if (!cur || (t.version && (cur.version || 1) < t.version && !cur.edited)) out.programs[t.id] = programFromTemplate(t);
  }
  return out;
}

// Once this phone holds Iron & Eggs 2027 data, this app is for looking only, so nothing gets logged in two places. Nothing
// here is saved, sent to Drive or deleted while it's on. "Log here again" turns it off (LOG_HERE).
const LOG_HERE = 'gymfuel.logHere';
const LOOK = (() => { try { return !!localStorage.getItem('ironeggs.v2') && localStorage.getItem(LOG_HERE) !== '1'; } catch { return false; } })();
if (LOOK) {
  const no = () => Promise.reject(new Error('Looking only')), ok = () => Promise.resolve(0), off = () => {};
  Object.assign(Photos, { add: no, addThumb: no, remove: ok, clear: ok, clearThumbs: ok, importFrom: ok });
  Object.assign(Diary, { put: no, remove: ok, clear: ok });
  if (typeof Drive !== 'undefined') Object.assign(Drive, { start: off, baseline: off, afterSave: off, onVisible: off, enable: no, uploadNow: no, reconnect: no });
}
let storageOk = true;
let lastRaw = null; // the stored data as this window last read or wrote it, to spot a change made by another app
function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    lastRaw = raw;
    if (!raw) return { ...freshState(), notice: 'start' };
    const parsed = JSON.parse(raw);
    // Anyone who used the app before the setup sheet existed has already set their targets.
    if (parsed?.settings && parsed.settings.setupDone === undefined) parsed.settings.setupDone = true;
    return normalise(parsed);
  } catch {
    storageOk = false;
    return freshState();
  }
}
let S = load();
try { if (typeof Drive !== 'undefined') Drive.baseline(S); } catch { /* auto-backup must not stop the app */ }
function save() {
  if (LOOK) return;
  try { seedChains(S); if (!Array.isArray(S.mealPresets)) S.mealPresets = DEFAULT_PRESETS.map((p) => ({ ...p })); } catch { /* seeding must not stop a save */ }
  try { const raw = JSON.stringify(S); localStorage.setItem(STORE_KEY, raw); lastRaw = raw; storageOk = true; } catch { storageOk = false; }
  try { if (typeof Drive !== 'undefined') Drive.afterSave(); } catch { /* auto-backup must not stop a save */ }
}
// Daily (daily/) logs meals and weigh-ins into this data while this app may be open in the background.
// Pick that up before anything is saved over it.
function reloadIfChanged() {
  const raw = rawKey(STORE_KEY);
  if (!raw || raw === lastRaw) return false;
  S = load();
  return true;
}
const rawKey = (k) => { try { return localStorage.getItem(k); } catch { return null; } };

// Bring weigh-ins, measurements, sessions, exercise weights, programmes, meals, foods and macro targets over from Iron & Eggs Classic.
// Iron & Eggs Classic itself is only read, never changed.
function ironData() {
  try { const d = JSON.parse(rawKey(IRON_KEY) || 'null'); return d && d.settings ? d : null; } catch { return null; }
}
function bringIron() {
  const src = ironData();
  if (!src) return false;
  const n = freshState();
  const st = src.settings || {};
  for (const k of ['kcalGoal', 'proteinGoal', 'carbGoal', 'fatGoal', 'startWeight', 'target', 'heightCm', 'sex', 'family', 'tier', 'cycleStart', 'highContrast']) if (st[k] != null) n.settings[k] = st[k];
  n.settings.active = { ...n.settings.active, ...(st.active || {}) };
  n.programs = { ...n.programs, ...(src.programs || {}) };
  n.baselines = { ...(src.baselines || {}) };
  n.workouts = (src.workouts || []).map((w) => ({ ...w }));
  n.meals = (src.meals || []).map((m) => ({ ...m }));
  n.myFoods = src.myFoods || [];
  n.scanned = src.scanned || [];
  n.weights = src.weights || [];
  n.measurements = src.measurements || [];
  n.settings.setupDone = true;
  S = normalise(n);
  Photos.importFrom('shtrainer-photos').then((k) => { if (k) { toast(`${k} progress photo${k === 1 ? '' : 's'} brought over too`); render(); } }, () => {});
  return true;
}

// ===========================================================================
// Nutrition
// ===========================================================================
const mealKcal = (m) => (m.kcal ?? (4 * (m.p || 0) + 4 * (m.c || 0) + 9 * (m.f || 0)));
const mealTotals = (m) => { const k = m.servings ?? 1; return { kcal: mealKcal(m) * k, p: (m.p || 0) * k, c: (m.c || 0) * k, f: (m.f || 0) * k }; };
const isFast = (date) => !!S.fastDays?.[date];
const mealsOn = (date) => S.meals.filter((m) => m.date === date).sort((a, b) => a.at.localeCompare(b.at));
function macrosOn(date) {
  const t = { kcal: 0, p: 0, c: 0, f: 0 };
  for (const m of mealsOn(date)) { const x = mealTotals(m); t.kcal += x.kcal; t.p += x.p; t.c += x.c; t.f += x.f; }
  return t;
}
function slotForTime(iso) {
  const h = new Date(iso).getHours();
  return h < 11 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 21 ? 'Dinner' : 'Snack';
}
function foodLibrary() {
  return [
    ...STAPLES.map((x) => ({ ...x, meal: 'Staple', kind: 'staple' })),
    ...RECIPES.map((x) => ({ ...x, kind: 'recipe' })),
    ...S.myFoods.map((x) => ({ ...x, meal: x.meal || 'My food', kind: 'mine', mine: true })),
  ];
}
const findFood = (id) => foodLibrary().find((f) => f.id === id);

const GIRONDA_MEALS = [['gironda1', 'Eggs + patties', '6 eggs · 3 pork patties'], ['gironda2', 'Steak + eggs', '6 eggs · 250 g steak']];
const hasIron = !!rawKey(IRON_KEY);
const girondaOn = () => S.settings.girondaBar ?? (hasIron || S.meals.some((m) => GIRONDA_MEALS.some(([id]) => id === m.ref)));
// Quick-add buttons: the foods this person logs most (last 30 days), so nobody sees someone else's staples.
function quickFoods(max = 3) {
  const from = addDays(today(), -29);
  const count = {};
  const bar = girondaOn();
  for (const m of S.meals) if (m.ref && m.date >= from && !(bar && GIRONDA_MEALS.some(([id]) => id === m.ref))) count[m.ref] = (count[m.ref] || 0) + 1;
  return Object.entries(count).sort((a, b) => b[1] - a[1]).map(([id]) => findFood(id)).filter(Boolean).slice(0, max);
}
function quickAdd() {
  const foods = quickFoods();
  return foods.length ? `<span class="muted small">Quick add:</span>${foods.map((g) => `<button class="small-btn" data-act="pick-food" data-id="${esc(g.id)}">${esc(g.name.split(':')[0])}</button>`).join('')}` : '';
}

// Average daily intake over the days in [from, to] that have food logged.
function intakeAvg(from, to) {
  const days = [...new Set(S.meals.filter((m) => m.date >= from && m.date <= to).map((m) => m.date))];
  if (!days.length) return null;
  const t = days.map(macrosOn);
  return { n: days.length, kcal: sum(t, (x) => x.kcal) / days.length, p: sum(t, (x) => x.p) / days.length };
}

// ===========================================================================
// Body weight
// ===========================================================================
const weightsSorted = () => [...S.weights].sort((a, b) => a.date.localeCompare(b.date));
const latestWeight = () => weightsSorted().pop() || null;
// ===========================================================================
// Adaptive calorie target: your real maintenance from the last 3 weeks
// ===========================================================================
// Energy balance: maintenance = average intake − (weight change × 7,700 kcal per kg). The weight change is the
// slope of a straight line through the weigh-ins, so one salty day doesn't swing it. Needs 8+ weigh-ins over 14+
// days and 12+ days logged in the 21 days before today (today is still being logged). A day marked as a fast
// day counts as logged, at 0 kcal plus anything eaten that day.
const ADAPT_DAYS = 21, KCAL_PER_KG = 7700, MAX_STEP = 300;
function adaptive() {
  const to = addDays(today(), -1), from = addDays(to, -(ADAPT_DAYS - 1));
  const ws = S.weights.filter((w) => w.date >= from && w.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  const days = [...new Set([...S.meals.filter((m) => m.date >= from && m.date <= to).map((m) => m.date), ...Object.keys(S.fastDays || {}).filter((d) => isFast(d) && d >= from && d <= to)])];
  const fasts = days.filter(isFast).length;
  const span = ws.length ? daysBetween(ws[0].date, ws[ws.length - 1].date) : 0;
  const base = { from, to, weighIns: ws.length, span, foodDays: days.length, fasts };
  if (ws.length < 8 || span < 14 || days.length < 12) return { ...base, ready: false };
  const xs = ws.map((w) => daysBetween(from, w.date)), ys = ws.map((w) => Number(w.kg));
  const mx = sum(xs, (x) => x) / xs.length, my = sum(ys, (y) => y) / ys.length;
  let sxy = 0, sxx = 0;
  xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; });
  const slope = sxx ? sxy / sxx : 0; // kg per day
  const intake = sum(days, (d) => macrosOn(d).kcal) / days.length;
  const tdee = intake - slope * KCAL_PER_KG;
  const out = { ...base, ready: true, slopeWeek: slope * 7, intake, tdee, current: my + slope * (xs[xs.length - 1] - mx) };
  if (tdee < 1200 || tdee > 5000) return { ...out, ready: false, odd: true };
  const st = S.settings, gap = (st.target ?? out.current) - out.current;
  out.goal = Math.abs(gap) < 1 ? 'maintain' : gap < 0 ? 'lose' : 'gain';
  const rateWeek = out.goal === 'lose' ? -0.5 : out.goal === 'gain' ? 0.25 : 0; // kg a week
  const floor = st.sex === 'female' ? 1200 : 1500;
  const ideal = Math.max(floor, tdee + (rateWeek * KCAL_PER_KG) / 7);
  const step = Math.max(-MAX_STEP, Math.min(MAX_STEP, ideal - st.kcalGoal));
  out.ideal = Math.round(ideal / 10) * 10;
  out.suggest = Math.max(floor, Math.round((st.kcalGoal + step) / 10) * 10);
  out.delta = out.suggest - st.kcalGoal;
  out.capped = Math.abs(ideal - st.kcalGoal) > MAX_STEP;
  return out;
}
// New calories with protein kept; carbs and fat share the rest as they do now (a low-carb plan stays low-carb).
function macrosFor(kcal) {
  const st = S.settings, rest = kcal - st.proteinGoal * 4;
  const ck = st.carbGoal * 4, fk = st.fatGoal * 9, tot = ck + fk;
  if (rest <= 0 || !tot) return { kcalGoal: kcal, carbGoal: st.carbGoal, fatGoal: st.fatGoal };
  return { kcalGoal: kcal, carbGoal: Math.round((rest * ck) / tot / 4), fatGoal: Math.round((rest * fk) / tot / 9) };
}
function adaptCard(a, where) {
  const st = S.settings;
  if (!a.ready) {
    return `<section class="card"><h2>Your real maintenance</h2>
      ${a.odd ? '<p class="small">The numbers don\'t add up yet. It usually means some meals or drinks weren\'t logged. Log everything for a week and it will settle.</p>'
        : `<p class="small">Needs about 3 weeks of your own data. In the last ${ADAPT_DAYS} days:</p>
      <div class="stats"><div class="stat"><b>${a.weighIns}/8</b><span>weigh-ins</span></div><div class="stat"><b>${a.span}/14</b><span>days between first and last</span></div><div class="stat"><b>${a.foodDays}/12</b><span>days logged (food or fast)</span></div></div>`}
      <p class="muted small">Then the app works out what you really burn from your weight trend and what you ate, and suggests a calorie target.</p></section>`;
  }
  const dir = a.slopeWeek < 0 ? 'losing' : 'gaining';
  const aim = a.goal === 'lose' ? 'lose about 0.5 kg a week' : a.goal === 'gain' ? 'gain about 0.25 kg a week' : 'hold your weight';
  const same = Math.abs(a.delta) < 100;
  return `<section class="card ${where === 'today' ? 'hero-card' : ''}" id="adapt-card"><h2>Your real maintenance <span class="right">last ${ADAPT_DAYS} days</span></h2>
    <div class="stats">
      <div class="stat"><b>${Math.round(a.tdee / 10) * 10}</b><span>kcal a day burned</span></div>
      <div class="stat"><b>${Math.round(a.intake)}</b><span>kcal a day eaten</span></div>
      <div class="stat"><b>${a.slopeWeek > 0 ? '+' : a.slopeWeek < 0 ? '−' : ''}${fmtNum(Math.abs(round1(a.slopeWeek)))} kg</b><span>a week (trend)</span></div>
    </div>
    <p class="small">You're ${Math.abs(a.slopeWeek) < 0.05 ? 'holding steady' : `${dir} ${fmtNum(Math.abs(round1(a.slopeWeek)))} kg a week`} on about ${Math.round(a.intake)} kcal. To ${aim}, eat about <b>${a.ideal} kcal</b> a day.</p>
    ${same ? `<p class="small good-text">✓ Your target of ${st.kcalGoal} kcal is right where it should be.</p>`
      : `<p class="small">Suggested target: <b>${a.suggest} kcal</b> (${a.delta > 0 ? '+' : '−'}${Math.abs(a.delta)} from ${st.kcalGoal})${a.capped ? `, a step of at most ${MAX_STEP} kcal a week towards ${a.ideal}` : ''}. Protein stays at ${st.proteinGoal} g; carbs and fat keep their share.</p>
      <div class="grid2"><button class="primary" data-act="adapt-apply" data-v="${a.suggest}">Use ${a.suggest} kcal</button>${where === 'today' ? '<button data-act="adapt-snooze">Not this week</button>' : '<span></span>'}</div>`}
    <p class="muted small">Based on ${a.weighIns} weigh-ins and ${a.foodDays} days logged${a.fasts ? `, ${a.fasts} of them fast days` : ''}. It's only as good as the log: missed snacks or drinks make maintenance look lower than it is, so mark fast days rather than leaving them blank. Floors of ${st.sex === 'female' ? '1,200' : '1,500'} kcal always apply.${(S.targetLog || []).length ? ` Last change: ${fmtDate(S.targetLog.at(-1).date)}, ${S.targetLog.at(-1).from} → ${S.targetLog.at(-1).to} kcal.` : ''}</p>
  </section>`;
}

function avgWeight(end, days) {
  const from = addDays(end, -(days - 1));
  const w = S.weights.filter((x) => x.date >= from && x.date <= end).map((x) => Number(x.kg));
  return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null;
}

// ===========================================================================
// Training
// ===========================================================================
const e1rm = (kg, reps) => (kg && reps ? kg * (1 + reps / 30) : 0);
const entryBest = (e) => Math.max(0, ...(e.sets || []).filter((s) => s && !s.wu).map((s) => e1rm(s.kg, s.reps)));
function historyKey(name) { return Cut.resolveKey(name, S.exAliases); }
const techOf = (e) => TECHNIQUES.find((t) => t.id === e?.tech) || null;
const logMode = (e) => techOf(e)?.log || 'normal';
const hasData = (s) => s.kg != null || s.reps != null || s.hold != null;
const setText = (s) => {
  const kg = s.kg == null ? 'BW' : fmtNum(s.kg);
  if (s.hold != null) return `${kg} kg${s.reps != null ? `×${fmtNum(s.reps)}` : ''} · ${fmtNum(s.hold)} s hold`;
  return s.reps == null ? `${kg} kg` : `${kg}×${fmtNum(s.reps)}`;
};
const workoutsOn = (date) => S.workouts.filter((w) => w.date === date).sort((a, b) => a.at.localeCompare(b.at));

// Sessions that beat the best estimated one-rep max for at least one exercise.
function prSessions() {
  const best = {};
  const prs = new Set();
  for (const w of [...S.workouts].sort((a, b) => a.at.localeCompare(b.at))) {
    for (const e of w.entries || []) {
      const b = entryBest(e);
      if (!b) continue;
      const k = historyKey(e.name);
      const prior = best[k] ?? (S.baselines[k] ? entryBest(S.baselines[k]) : 0);
      if (prior && b > prior + 0.01) prs.add(w.id);
      best[k] = Math.max(prior || 0, b);
    }
  }
  return prs;
}

// Best estimated one-rep max per exercise, for the records list.
function records() {
  const out = {};
  for (const w of S.workouts) {
    for (const e of w.entries || []) {
      for (const s of e.sets || []) {
        if (s?.wu) continue;
        const v = e1rm(s.kg, s.reps);
        const k = historyKey(e.name);
        if (v && (!out[k] || v > out[k].e1rm)) out[k] = { name: e.name, e1rm: v, set: s, date: w.date };
      }
    }
  }
  return Object.values(out).sort((a, b) => a.name.localeCompare(b.name));
}

// Last time you did an exercise: your newest session here, or a newer weight found in your other apps.
function lastEntryFor(name) {
  const k = historyKey(name);
  const ws = [...S.workouts].sort((a, b) => b.at.localeCompare(a.at));
  let own = null;
  for (const w of ws) {
    const e = (w.entries || []).find((x) => historyKey(x.name) === k && x.sets?.some((s) => hasData(s) && !s.wu));
    if (e) { own = { entry: e, date: w.date }; break; }
  }
  const b = S.baselines[k] || S.baselines[exKey(name)];
  return b && (!own || b.date > own.date) ? { entry: b, date: b.date, baseline: true } : own;
}

// Previous weights from your other apps on this phone: Iron & Eggs Classic (its sessions, and the starting
// weights from the Grok tracker built into it) and Trainer. For each exercise the newest one becomes the starting
// point here when it's newer than anything this app has. The other apps are only read.
function gatherLifts() {
  const ownDate = {};
  for (const w of S.workouts) for (const e of w.entries || []) if (e.sets?.some((s) => hasData(s) && !s.wu)) { const k = historyKey(e.name); if (!ownDate[k] || w.date > ownDate[k]) ownDate[k] = w.date; }
  let found = 0;
  for (const [key, label] of [[IRON_KEY, 'Iron & Eggs Classic'], [TRAINER_KEY, 'Trainer']]) {
    const src = readKey(key);
    if (!src || typeof src !== 'object') continue;
    const cands = [];
    for (const w of Array.isArray(src.workouts) ? src.workouts : []) for (const e of w?.entries || []) cands.push({ name: e?.name, date: w.date, sets: e?.sets });
    for (const b of Object.values(src.baselines && typeof src.baselines === 'object' ? src.baselines : {})) cands.push(b || {});
    for (const c of cands) {
      if (typeof c.name !== 'string' || !isoDay(c.date) || !Array.isArray(c.sets)) continue;
      const sets = c.sets.filter((x) => x && typeof x === 'object').map((x) => ({ kg: num(x.kg), reps: num(x.reps), hold: num(x.hold) })).filter(hasData);
      const k = historyKey(c.name);
      const prior = S.baselines[k] || S.baselines[exKey(c.name)];
      if (!sets.length || (ownDate[k] && ownDate[k] >= c.date) || (prior?.date && prior.date >= c.date)) continue;
      S.baselines[k] = { name: c.name, date: c.date, note: `From ${label}${c.note ? `: ${c.note}` : ''}`, sets };
      found++;
    }
  }
  return found;
}

function repRange(reps) {
  const m = String(reps).match(/(\d+)(?:\s*[–-]\s*(\d+))?/);
  return m ? [Number(m[1]), Number(m[2] || m[1])] : null;
}

function progressionHint(ex, family) {
  const last = lastEntryFor(ex.name);
  const range = repRange(ex.reps);
  const mode = logMode(ex);
  if (!last || !range || mode === 'singles') return '';
  if (mode === 'hold') {
    const holds = last.entry.sets.filter((s) => s.hold);
    return holds.length && holds.every((s) => s.hold >= range[1]) ? `Held ${range[1]} s or more last time: add weight.` : '';
  }
  const sets = last.entry.sets.filter((s) => s.reps);
  if (!sets.length || !sets.every((s) => s.reps >= range[1])) return '';
  return family === 'hit' ? 'Top of the range last time: add about 10% weight.' : 'All sets at the top of the range last time: add 2.5 kg.';
}

// ===========================================================================
// Exercise library: free-exercise-db (public domain), loaded on first use from exercises.json
// ===========================================================================
let LIB = null, libP = null, LIB_RAW = null;
function assembleLib(j) {
  const items = j.items.map(([id, name, level, equipment, primary, secondary, category, mechanic, steps, images]) =>
    Library.prepare({ id, name, level, equipment, primary, secondary, category, mechanic, steps, images, source: 'free' }));
  for (const p of Library.PACK) items.push(Library.prepare({ ...p, joints: { ...p.joints }, also: [...(p.also || [])] }));
  for (const c of S.customExercises || []) items.push(Library.prepare({ ...c, source: 'custom' }));
  LIB = { images: j.images, items };
  LIB.byId = new Map(items.map((x) => [x.id, x]));
  LIB.byKey = new Map();
  for (const x of items) if (!LIB.byKey.has(x.key)) LIB.byKey.set(x.key, x);
  return LIB;
}
function loadLib() {
  if (LIB) return Promise.resolve(LIB);
  const raw = LIB_RAW ? Promise.resolve(LIB_RAW) : fetch('exercises.json').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
  return (libP ||= raw.then((j) => { LIB_RAW = j; return assembleLib(j); }).catch((e) => { libP = null; throw e; }));
}
function refreshLib() {
  if (!LIB_RAW) return loadLib();
  assembleLib(LIB_RAW);
  return Promise.resolve(LIB);
}
// Generic names in the programmes (from Mentzer's books) and the library entry they mean.
const LIB_ALIAS = {
  deadlift: 'Barbell Deadlift', squat: 'Barbell Squat', 'machine or barbell squat': 'Barbell Squat', curl: 'Barbell Curl', 'machine or barbell curl': 'Barbell Curl',
  row: 'Bent Over Barbell Row', 'bench press': 'Barbell Bench Press - Medium Grip', 'incline press': 'Barbell Incline Bench Press - Medium Grip',
  'incline barbell press': 'Barbell Incline Bench Press - Medium Grip', dip: 'Dips - Triceps Version', 'weighted dip': 'Dips - Triceps Version',
  crunch: 'Crunches', 'sit up': 'Sit-Up', lateral: 'Side Lateral Raise', 'lateral raise': 'Side Lateral Raise', 'dumbbell lateral': 'Side Lateral Raise',
  'bent over dumbbell lateral': 'Reverse Flyes', 'bent over lateral raise': 'Reverse Flyes', 'reverse pec deck fly': 'Reverse Flyes',
  'leg curl': 'Lying Leg Curls', 'calf raise': 'Standing Calf Raises', 'tricep pressdown': 'Triceps Pushdown', 'reverse grip pressdown': 'Reverse Grip Triceps Pushdown',
  'pec deck': 'Butterfly', pullover: 'Bent-Arm Dumbbell Pullover', 'lat pulldown': 'Wide-Grip Lat Pulldown', shrug: 'Barbell Shrug',
  'wide grip seated row': 'Seated Cable Rows', 'palms up pulldown': 'Close-Grip Front Lat Pulldown', 'close grip palms up pulldown': 'Close-Grip Front Lat Pulldown',
  'straight arm lat machine pulldown': 'Straight-Arm Pulldown', 'hanging knee raise': 'Hanging Leg Raise', hyperextension: 'Hyperextensions (Back Extensions)',
  'hyperextension or deadlift': 'Hyperextensions (Back Extensions)', 'zottman curl': 'Zottman Curl', 'seated zottman curl': 'Zottman Curl',
  'dumbbell hammer concentration curl': 'Concentration Curls', 'flat bench dumbbell press': 'Dumbbell Bench Press', 'overhead dumbbell press': 'Dumbbell Shoulder Press',
};
// The library entry for a programme exercise: the one you linked, the same name, an alias, or the closest name
// that contains every word of yours (generic one-word names only through the alias list). null = no good match.
function libFor(e) {
  if (!LIB || !e) return null;
  if (e.libId && LIB.byId.get(e.libId)) return LIB.byId.get(e.libId);
  const k = exKey(e.name);
  const named = (n) => (n ? LIB.byKey.get(exKey(n)) : null);
  const base = libBase(e.name);
  const hit = LIB.byKey.get(k) || named(LIB_ALIAS[k]) || named(LIB_ALIAS[exKey(base)]);
  if (hit) return hit;
  const q = exKey(base).split(' ').filter((t) => t && t.length > 2);
  if (q.length < 2) return null;
  let best = null, score = 0;
  for (const l of LIB.items) {
    if (l.category === 'stretching' && !q.includes('stretch')) continue;
    if (!q.every((t) => (l.toks || []).some((x) => x.startsWith(t)))) continue;
    const sc = q.length / (l.toks.length || 1);
    if (sc > score || (sc === score && l.name.length < best.name.length)) { best = l; score = sc; }
  }
  return score >= 0.4 ? best : null;
}
function libForShown(e, draft) {
  if (draft?.swap?.libId || draft?.swap?.name) return libFor({ name: draft.swap.name || e?.name, libId: draft.swap.libId || '' });
  return libFor(e);
}
// "Squats (or Leg Presses)", "Pec Deck / Flyes": the first choice only.
function libBase(name) { return String(name).split(/\s+\/\s+|\s+or\s+|,|\(/i)[0].trim(); }
const libImg = (l, i) => (l.images[i] ? `${LIB.images}${encodeURIComponent(l.id)}/${l.images[i]}` : '');

const programs = (family, tier) => Object.values(S.programs).filter((p) => p.family === family && (!tier || (p.tier || 'intermediate') === tier));
function activeProgram() {
  const fam = S.settings.family;
  // My workouts: the one you picked, else your first; with none yet, Today keeps showing the 4-week cycle.
  if (fam === 'custom') return S.programs[S.settings.active.custom] || programs('custom')[0] || S.programs[S.settings.active.cycle] || programs('cycle')[0];
  const p = S.programs[S.settings.active[fam]];
  if (p && (fam !== 'hit' || (p.tier || 'intermediate') === S.settings.tier)) return p;
  return (fam === 'hit' ? programs(fam, S.settings.tier)[0] : null) || p || programs(fam)[0] || Object.values(S.programs)[0];
}
const cycleWeek = () => Math.floor(daysBetween(S.settings.cycleStart, today()) / 7) + 1;
const sessionsOf = (pid) => S.workouts.filter((w) => w.programId === pid).sort((a, b) => a.at.localeCompare(b.at));

function nextDay(prog) {
  const hist = sessionsOf(prog.id);
  const last = hist[hist.length - 1];
  let pool = prog.days;
  // A Coach Mike plan can carry weeks too, so a 4-week reply stays on this week's days.
  if (prog.family === 'cycle' || prog.days.some((d) => d.weeks?.length)) {
    const wk = ((cycleWeek() - 1) % 4 + 4) % 4 + 1; // the 4-week cycle repeats
    const inWeek = prog.days.filter((d) => d.weeks?.includes(wk));
    if (inWeek.length) pool = inWeek;
  }
  if (!last) return pool[0];
  const idx = pool.findIndex((d) => d.id === last.dayId);
  if (idx === -1) {
    // Last session was from another phase: start this phase where the day number matches.
    const lastNo = prog.days.findIndex((d) => d.id === last.dayId) % Math.max(1, pool.length);
    return lastNo >= 0 ? pool[(lastNo + 1) % pool.length] : pool[0];
  }
  return pool[(idx + 1) % pool.length];
}

function recovery(prog) {
  if (!prog.restDays) return null;
  const hist = sessionsOf(prog.id);
  const last = hist[hist.length - 1];
  if (!last) return { cls: '', text: 'No sessions yet' };
  const days = daysBetween(last.date, today());
  const [min, max] = prog.restDays;
  if (days < min) return { cls: 'warn', text: `Recovering · day ${days} of ${min}–${max}` };
  if (days <= max) return { cls: 'good', text: `Ready to train · day ${days}` };
  return { cls: 'bad', text: `Overdue · ${days} days since last session` };
}

// ===========================================================================
// UI state
// ===========================================================================
const TABS = [['today', 'Today'], ['train', 'Train'], ['fuel', 'Fuel'], ['diary', 'Diary'], ['body', 'Body']];
const SUBTABS = {
  train: [['log', 'Workout'], ['history', 'History']],
  fuel: [['log', 'Log'], ['recipes', 'Recipes']],
  body: [['weight', 'Weight'], ['measure', 'Measurements'], ['settings', 'Settings']],
};
const ui = {
  tab: 'today', sub: { train: 'log', fuel: 'log', body: 'weight' },
  dayId: null, editProgram: false, openSession: null, openTech: null,
  fuelDate: null, recipeFilter: 'All', recipeQuery: '', openRecipe: null, ingChecks: {},
  drafts: (() => { try { return JSON.parse(localStorage.getItem(DRAFTS_KEY) || '{}') || {}; } catch { return {}; } })(),
};
try { const r = JSON.parse(sessionStorage.getItem('gymfuel.ui') || 'null'); if (r && TABS.some(([k]) => k === r.tab)) { ui.tab = r.tab; Object.assign(ui.sub, r.sub || {}); } } catch { /* ignore */ }
const saveDrafts = () => { if (LOOK) return; try { localStorage.setItem(DRAFTS_KEY, JSON.stringify(ui.drafts)); } catch { /* ignore */ } };
const rememberUi = () => { try { sessionStorage.setItem('gymfuel.ui', JSON.stringify({ tab: ui.tab, sub: ui.sub })); } catch { /* ignore */ } };
const draftKey = (pid, did) => `${pid}|${did}`;
const getDraft = (pid, did) => (ui.drafts[draftKey(pid, did)] ||= {});
const draftStarted = (pid, did) => Object.entries(ui.drafts[draftKey(pid, did)] || {}).some(([k, v]) => {
  if (k === '_session' || k === '_once' || !v || typeof v !== 'object' || Array.isArray(v)) return false;
  return [...(v.sets || []), ...(v.warmups || [])].some((s) => s && Object.entries(s).some(([kk, x]) => kk !== 'wu' && String(x ?? '').trim()));
});

// ===========================================================================
// Small renderers
// ===========================================================================
function bar(value, goal, cls = '') {
  const pct = goal ? Math.min(100, Math.round((value / goal) * 100)) : 0;
  return `<div class="bar ${cls}" role="progressbar" aria-valuemin="0" aria-valuemax="${Math.round(goal)}" aria-valuenow="${Math.round(value)}"><i style="width:${pct}%"></i></div>`;
}
const chip = (text, cls = '') => `<span class="chip ${cls}">${esc(text)}</span>`;
const segmented = (act, items, current, label, extra = '') =>
  `<div class="seg" role="group" aria-label="${esc(label)}">${items.map(([v, l]) => `<button type="button" data-act="${act}" data-v="${esc(v)}" ${extra} aria-pressed="${String(v) === String(current)}">${esc(l)}</button>`).join('')}</div>`;
const macroLine = (x) => `${Math.round(x.kcal)} kcal · P ${fmtNum(round1(x.p))} · C ${fmtNum(round1(x.c))} · F ${fmtNum(round1(x.f))}`;
const macroChips = (x) => `<div class="macros"><span><b>${Math.round(mealKcal(x))}</b>kcal</span><span><b>${fmtNum(round1(x.p))}</b>protein</span><span><b>${fmtNum(round1(x.c))}</b>carbs</span><span><b>${fmtNum(round1(x.f))}</b>fat</span></div>`;
function dateNav(act, date) {
  const t = today();
  return `<div class="row between datenav">
    <button class="icon" data-act="${act}" data-dir="-1" aria-label="Previous day">‹</button>
    <button class="ghost grow" data-act="${act}" data-dir="0"><b>${date === t ? 'Today' : fmtDate(date)}</b><span class="muted small">&nbsp;${date === t ? fmtDate(date) : '· tap for today'}</span></button>
    <button class="icon" data-act="${act}" data-dir="1" aria-label="Next day" ${date >= t ? 'disabled' : ''}>›</button>
  </div>`;
}
function macroBars(mac) {
  const st = S.settings;
  return `
    <div class="macro"><span>Calories</span><b>${Math.round(mac.kcal)} / ${st.kcalGoal}</b></div>${bar(mac.kcal, st.kcalGoal, mac.kcal > st.kcalGoal ? 'over' : '')}
    <div class="macro"><span>Protein</span><b>${Math.round(mac.p)} / ${st.proteinGoal} g</b></div>${bar(mac.p, st.proteinGoal, mac.p >= st.proteinGoal ? 'good' : '')}
    <div class="macro"><span>Carbs</span><b>${Math.round(mac.c)} / ${st.carbGoal} g</b></div>${bar(mac.c, st.carbGoal, mac.c > st.carbGoal ? 'over' : '')}
    <div class="macro"><span>Fat</span><b>${Math.round(mac.f)} / ${st.fatGoal} g</b></div>${bar(mac.f, st.fatGoal, mac.f > st.fatGoal ? 'over' : '')}`;
}
function spark(values) {
  if (values.length < 2) return '';
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${28 - ((v - lo) / span) * 26}`).join(' ');
  return `<svg class="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
}

// ===========================================================================
// TODAY
// ===========================================================================
// ===========================================================================
// Growth: share my week, the 30-day challenge, backups, installing
// ===========================================================================
const APP_URL = 'eddie144-ai.github.io/Training/gym-fuel';
const CHALLENGE_DAYS = 30;
function challengeDay(d = today()) {
  const c = S.challenge;
  return c?.start ? daysBetween(c.start, d) + 1 : 0;
}
// Everything the week card shows, for the week so far (Monday to today).
function weekData(d = today()) {
  const ws = weekStart(d);
  const st = S.settings;
  const list = weightsSorted();
  const lw = list[list.length - 1];
  const prevWeek = [...list].reverse().find((w) => w.date < ws);
  const start = st.startWeight ?? list[0]?.kg ?? null;
  const sessions = S.workouts.filter((w) => w.date >= ws && w.date <= d);
  const intake = intakeAvg(ws, d);
  // Best estimated 1-rep max per lift this week, against the best before this week.
  const best = new Map(), before = new Map();
  for (const w of S.workouts) {
    for (const e of w.entries || []) {
      const v = entryBest(e);
      if (!v) continue;
      const k = historyKey(e.name), m = w.date >= ws && w.date <= d ? best : w.date < ws ? before : null;
      if (m && v > (m.get(k)?.v || 0)) m.set(k, { name: e.name, v });
    }
  }
  const lifts = [...best.entries()].sort((a, b) => b[1].v - a[1].v).slice(0, 3).map(([k, l]) => {
    const was = before.get(k)?.v;
    const ch = was ? round1(l.v - was) : null;
    return { name: l.name, value: `${fmtNum(round1(l.v))} kg`, change: ch == null ? '' : ch > 0 ? `▲ +${fmtNum(ch)}` : ch < 0 ? `▼ ${fmtNum(ch)}` : '=' };
  });
  const sign = (x) => `${x > 0 ? '+' : x < 0 ? '−' : '±'}${fmtNum(Math.abs(round1(x)))} kg`;
  const day = challengeDay(d);
  return {
    title: `Week of ${parseDate(ws).getDate()} ${MON[parseDate(ws).getMonth()]}`,
    subtitle: S.challenge && day >= 1 && day <= CHALLENGE_DAYS ? `Cut with me · day ${day} of ${CHALLENGE_DAYS}` : '',
    handle: (st.handle || '').trim(),
    weight: {
      now: lw ? `${fmtNum(lw.kg)} kg` : '—',
      week: lw && prevWeek && lw.date >= ws ? `${sign(lw.kg - prevWeek.kg)} this week` : '',
      total: lw && start != null ? `${sign(lw.kg - start)} since start` : '',
    },
    trend: list.filter((w) => w.date >= addDays(d, -27)).map((w) => Number(w.kg)),
    stats: [[String(sessions.length), `session${sessions.length === 1 ? '' : 's'}`], [intake ? String(Math.round(intake.kcal)) : '—', 'avg kcal a day'], [intake ? `${Math.round(intake.p)} g` : '—', 'avg protein a day']],
    lifts,
    footer: `Tracked with Iron & Eggs · ${APP_URL}`,
    background: st.background === 'plain' ? '' : 'bg.jpg',
  };
}
let shareBlob = null;
async function openShareWeek() {
  openSheet('Share my week', '<p class="muted small" id="share-wait">Making your card…</p>');
  try {
    const cv = await Share.weekCard(weekData());
    shareBlob = await Share.toBlob(cv);
  } catch { shareBlob = null; }
  const body = document.querySelector('.sheet-wrap .sheet-body');
  if (!body || !document.getElementById('share-wait')) return;
  if (!shareBlob) { body.innerHTML = '<p class="small warn-text">Couldn\'t make the image in this browser.</p>'; return; }
  const url = URL.createObjectURL(shareBlob);
  body.innerHTML = `<img class="sharecard" id="share-img" src="${url}" alt="Your week as an image">
    <label class="field">Your name or handle on the card (optional)<input id="share-handle" maxlength="40" placeholder="@yourname" value="${esc(S.settings.handle || '')}"></label>
    <div class="grid2"><button class="primary" data-act="share-week-go">Share</button><button data-act="share-week-save">Save image</button></div>
    <p class="muted small">Post it each week: weight trend, sessions, food and your best lifts. Nothing leaves your phone unless you share it.</p>`;
  document.getElementById('share-img').onload = () => URL.revokeObjectURL(url);
}
function backupBlob() {
  return new Blob([JSON.stringify({ kind: 'gym-fuel-backup', at: new Date().toISOString(), state: S })], { type: 'application/json' });
}
async function sendBackup(share) {
  const name = `iron-and-eggs-${today()}.json`;
  const how = share ? await Share.file(backupBlob(), name, 'Iron & Eggs backup') : (downloadText(name, JSON.stringify({ kind: 'gym-fuel-backup', at: new Date().toISOString(), state: S }), 'application/json'), 'saved');
  if (how === 'cancelled') return;
  S.settings.lastBackup = today(); save();
  toast(how === 'shared' ? 'Backup sent' : 'Backup saved to your downloads');
  render();
}
const hasHistory = () => S.meals.length + S.workouts.length + S.weights.length >= 5;
const backupDue = () => hasHistory() && (!S.settings.lastBackup || daysBetween(S.settings.lastBackup, today()) >= 7) && !(S.settings.backupSnooze && S.settings.backupSnooze > today());
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; if (ui.tab === 'today') render(); });
window.addEventListener('appinstalled', () => { installPrompt = null; S.settings.installDismissed = true; save(); });
const isInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function installSteps() {
  return isIOS()
    ? '<ol class="small installsteps"><li>Open this page in <b>Safari</b>.</li><li>Tap <b>Share</b> (the square with an arrow).</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol>'
    : '<ol class="small installsteps"><li>Open this page in <b>Chrome</b>.</li><li>Tap the <b>⋮</b> menu, top right.</li><li>Tap <b>Install app</b> (or <b>Add to Home screen</b>).</li></ol>';
}
function growthCards(d) {
  const st = S.settings;
  const out = [];
  if (st.setupDone && !isInstalled() && !st.installDismissed) {
    out.push(`<section class="card"><h2>Install Iron & Eggs</h2><p class="small">Put it on your home screen: it opens like an app, full screen, and works offline.</p>
      ${installPrompt ? '<button class="primary" data-act="install-go">Install</button>' : installSteps()}
      <button class="ghost" data-act="install-dismiss">Done, or not now</button></section>`);
  }
  const drive = typeof Drive !== 'undefined' ? Drive.status() : {};
  if (drive.ahead) out.push(`<section class="card"><h2>Google Drive</h2>${driveAhead(drive)}</section>`);
  if (backupDue()) {
    out.push(`<section class="card"><h2>Back up your log</h2><p class="small">Everything lives only on this phone${st.lastBackup ? `; the last backup was ${fmtDate(st.lastBackup)}` : ' and it has never been backed up'}. Send a copy to Drive, email or a chat so a new phone or a cleared browser can't wipe it.</p>
      <div class="grid2"><button class="primary" data-act="backup-share">Back up now</button><button data-act="backup-snooze">In a few days</button></div></section>`);
  }
  const day = challengeDay(d);
  if (S.challenge && day >= 1) {
    const ws = weekStart(d);
    const sessions = S.workouts.filter((w) => w.date >= ws && w.date <= d).length;
    const weighs = S.weights.filter((w) => w.date >= ws && w.date <= d).length;
    out.push(day > CHALLENGE_DAYS
      ? `<section class="card hero-card"><h2>Cut with me: done</h2><p class="small">You finished the ${CHALLENGE_DAYS}-day challenge. Share your last card, then go again.</p>
          <div class="grid2"><button class="primary" data-act="share-week">Share my week</button><button data-act="challenge-start">Start another 30 days</button></div>
          <button class="ghost" data-act="challenge-end">Close the challenge</button></section>`
      : `<section class="card hero-card"><h2>Cut with me <span class="right">day ${day} of ${CHALLENGE_DAYS}</span></h2>
          ${bar(day, CHALLENGE_DAYS, 'good')}
          <div class="stats"><div class="stat"><b>${sessions}/3</b><span>sessions this week</span></div><div class="stat"><b>${weighs}/7</b><span>weigh-ins this week</span></div></div>
          <p class="small">Three sessions and a daily weigh-in each week, food logged, and a card posted every Sunday.</p>
          <button class="primary" data-act="share-week">Share my week</button></section>`);
  }
  return out.join('');
}

// ---- My chains: No coffee and your own "No ___" chains (No weed, No energy drinks…) from Iron & Eggs Classic
// app and Trainer on this phone, plus Cut day and 4 sessions this week worked out here from the food and training
// logged in this app and Iron & Eggs Classic. The other chains aren't shown. The clean chains keep counting until you
// report a slip there, so they move on by the days since Iron & Eggs Classic last wrote its summary.
// Cut day and 4 sessions restarted at day 1 on 10 Oct 2026 (best streaks kept); your own chains kept their count.
const CHAINS_KEY = 'shtrainer.chains', TRAINER_KEY = 'trainer.v1';
const CHAINS_RESET = '2026-10-10';
const COFFEE_BEST = 5; // No coffee's best streak was set to 5 days at the reset; Cut day's best to 0
const CHAIN_STARTS = { coffee: '2026-10-14', cut: '2026-10-14' }; // both start again here: day 1 that day, day 0 until then
const BUILT_IN_CHAINS = ['coffee', 'diet', 'cut', 'fasting', 'protein', 'training', 'sessions', 'steps', 'sleep', 'plan'];
const SESSIONS_A_WEEK = 4;
const readKey = (k) => { try { return JSON.parse(rawKey(k) || 'null'); } catch { return null; } };
// A Trainer "No ___" chain: clean from `since` (or the day it was added), reset by each slip.
function trainerChains(d) {
  const t = readKey(TRAINER_KEY);
  const days = t?.days && typeof t.days === 'object' ? t.days : {};
  return (Array.isArray(t?.customChains) ? t.customChains : []).filter((c) => c && c.active !== false && typeof c.name === 'string').map((c) => {
    const from = isoDay(c.since) ? c.since : isoDay(c.created) ? c.created : null;
    if (!from || from > d) return null;
    const slips = Object.keys(days).filter((x) => isoDay(x) && x >= from && x <= d && days[x]?.chains?.[c.id] === false).sort();
    let best = 0, runFrom = from;
    for (const x of slips) { best = Math.max(best, daysBetween(runFrom, x)); runFrom = addDays(x, 1); }
    const day = slips[slips.length - 1] === d ? 0 : daysBetween(runFrom, d) + 1;
    return { id: c.id, name: c.name, day, best: Math.max(best, day), unit: 'day' };
  }).filter(Boolean);
}
// Records from this app and Iron & Eggs Classic, each once (a brought-over record keeps its id).
function mergedById(mine, theirs) {
  const ids = new Set(mine.map((x) => x.id));
  return [...mine, ...(Array.isArray(theirs) ? theirs : []).filter((x) => x && isoDay(x.date) && !ids.has(x.id))];
}
// Cut day: only the two Gironda meals. A day marked kept or broken in Iron & Eggs Classic, or a carb-up day there, wins.
function cutChain(d, iron) {
  const meals = mergedById(S.meals, iron?.meals);
  const status = (x) => {
    const o = iron?.days?.[x]?.chains?.cut;
    if (o === true || o === false) return o ? 'done' : 'miss';
    const refeed = !!iron?.days?.[x]?.refeed;
    const on = meals.filter((m) => m.date === x);
    if (!refeed && on.some((m) => !GIRONDA_MEALS.some(([id]) => id === m.ref))) return 'miss';
    if (refeed || GIRONDA_MEALS.every(([id]) => on.some((m) => m.ref === id))) return 'done';
    return x < d ? 'done' : 'pending';
  };
  let cur = 0, best = 0, st = 'off';
  for (let x = CHAIN_STARTS.cut; x <= d; x = addDays(x, 1)) {
    st = status(x);
    if (st === 'done') { cur++; best = Math.max(best, cur); } else if (st === 'miss') cur = 0;
  }
  if (d < CHAINS_RESET) return null;
  const today_ = meals.filter((m) => m.date === d);
  const sub = GIRONDA_MEALS.map(([id], i) => `Meal ${i + 1} ${today_.some((m) => m.ref === id) ? '✓' : '—'}`).join(' · ');
  // Days kept so far: today counts once both meals are logged (Cut day was reset to 0, best 0, on 10 Oct 2026).
  return { id: 'cut', name: 'Cut day', day: st === 'miss' ? 0 : cur, best, unit: 'day', sub };
}
// 4 sessions this week: Monday to Sunday, from the sessions logged here and in Iron & Eggs Classic.
function sessionsChain(d, iron) {
  if (d < CHAINS_RESET) return null;
  const dates = mergedById(S.workouts, iron?.workouts).map((w) => w.date);
  let cur = 0, best = 0, count = 0;
  for (let ws = weekStart(CHAINS_RESET); ws <= d; ws = addDays(ws, 7)) {
    count = dates.filter((x) => x >= ws && x <= addDays(ws, 6)).length;
    if (count >= SESSIONS_A_WEEK) { cur++; best = Math.max(best, cur); } else if (addDays(ws, 6) < d) cur = 0;
  }
  return { id: 'sessions', name: `${SESSIONS_A_WEEK} sessions this week`, day: cur, best, unit: 'wk', sub: `${Math.min(count, SESSIONS_A_WEEK)}/${SESSIONS_A_WEEK} this week` };
}
function myChains(d) {
  const sum = readKey(CHAINS_KEY);
  const iron = ironData();
  const ok = !!(sum?.chains?.length && isoDay(sum.date));
  const gap = ok ? Math.max(0, daysBetween(sum.date, d)) : 0;
  // From the summary: No coffee and your own chains, moved on by the days since it was written.
  const clean = (ok ? sum.chains : []).filter((c) => c.unit !== 'wk' && (c.id === 'coffee' || !BUILT_IN_CHAINS.includes(c.id))).map((c) => {
    let day = Number(c.day) || 0, best = Number(c.best) || 0;
    if (c.id === 'coffee' && sum.date < CHAINS_RESET && d >= CHAINS_RESET) day = daysBetween(CHAINS_RESET, d) + 1;
    else { day += gap; best = Math.max(best, day); }
    // No coffee restarted on the reset day, whatever an older copy of the app wrote.
    if (c.id === 'coffee' && d >= CHAINS_RESET) {
      day = d < CHAIN_STARTS.coffee ? 0 : Math.min(day, daysBetween(CHAIN_STARTS.coffee, d) + 1);
      best = Math.max(COFFEE_BEST, day, sum.date > CHAIN_STARTS.coffee ? Number(c.best) || 0 : 0);
    }
    return { ...c, day, best };
  });
  const have = (c) => clean.some((x) => x.id === c.id || String(x.name).toLowerCase() === c.name.toLowerCase());
  clean.push(...trainerChains(d).filter((c) => !have(c)));
  if (!clean.length && !iron) return null; // nobody else's chains on a friend's phone
  const bestFromSummary = (id) => Number((ok ? sum.chains : []).find((c) => c.id === id)?.best) || 0;
  const logged = [cutChain(d, iron), sessionsChain(d, iron)].filter(Boolean).map((c) => (c.id === 'cut' ? c : { ...c, best: Math.max(c.best, bestFromSummary(c.id)) }));
  return { date: ok ? sum.date : null, stale: gap > 0, chains: [...clean, ...logged] };
}
function chainsCard(d) {
  const sum = myChains(d);
  if (!sum?.chains.length) return '';
  const mine = new Set((S.chains || []).map((c) => String(c.name || '').toLowerCase()));
  const chains = mine.size ? sum.chains.filter((c) => !mine.has(String(c.name).toLowerCase())) : sum.chains;
  if (!chains.length) return '';
  return `<section class="card"><h2>My chains <span class="right">${chains.length}</span></h2>
    <div class="list">${chains.map((c) => `<div class="row between chainrow"><span class="grow"><b>${esc(c.name)}</b><br><span class="muted small">${c.sub ? `${esc(c.sub)} · ` : ''}best ${c.best}${c.unit === 'wk' ? ' wk' : ''}</span></span>
      <span class="daybadge ${c.day ? '' : 'zero'}" aria-label="${c.unit === 'wk' ? `${c.day} week${c.day === 1 ? '' : 's'}` : `Day ${c.day}`}"><small>${c.unit === 'wk' ? 'Weeks' : 'Day'}</small>${c.day}</span></div>`).join('')}</div>
    <p class="muted small">Cut day and sessions count from what you log here.${sum.stale ? ` No coffee and your own chains were last checked in ${fmtDate(sum.date)}.` : ''} Check in or report a slip in Iron &amp; Eggs Classic.</p>
    <a class="btn" href="../shredded-trainer/">Check in on my chains</a></section>`;
}

function girondaStatus(date) {
  const meals = (S.meals || []).filter((m) => m && m.date === date);
  return Cut.girondaDay(meals, S.girondaDays?.[date]);
}
function chainCount(c, d) {
  if (c.id !== 'gironda-eating') return chainDays(c.since, d);
  return Cut.girondaStreak(c.since, d, girondaStatus);
}
function chainsBoard(d) {
  const list = (S.chains || []).filter((c) => c && c.name && isoDay(c.since));
  const rows = list.map((c) => {
    const n = chainCount(c, d);
    const eating = c.id === 'gironda-eating';
    const mark = S.girondaDays?.[d];
    const confirm = eating && d === today() ? `<div class="row wrap">
        <button class="small-btn" data-act="gironda-on" aria-pressed="${mark === 'on'}">On plan today</button>
        <button class="small-btn" data-act="gironda-off" aria-pressed="${mark === 'off'}">Slipped</button>
      </div>
      <p class="muted small">A day counts when every meal is a Gironda plate, or the day's carbs are 20 g or under. Tap if the log is incomplete. An empty day does not break the run.</p>` : '';
    return `<div class="streak">
      <div class="row between"><span class="grow"><b>${esc(c.name)}</b><br><span class="muted small">since ${fmtDate(c.since)}</span></span>
        <span class="daybadge ${n ? '' : 'zero'}" aria-label="Day ${n}"><small>Day</small>${n}</span></div>
      ${confirm}
      <div class="row wrap">
        <button class="small-btn" data-act="chain-edit" data-id="${esc(c.id)}">Edit</button>
        <button class="small-btn" data-act="chain-reset" data-id="${esc(c.id)}">Reset</button>
        <button class="small-btn ghost danger" data-act="chain-del" data-id="${esc(c.id)}">Delete</button>
      </div></div>`;
  }).join('');
  return `<section class="card" id="chains-card"><h2>Chains <span class="right">${list.length}</span></h2>
    ${list.length ? `<div class="list">${rows}</div>` : '<p class="muted small">No chains yet. Add one, or they appear on their own once a log is on this phone.</p>'}
    <p class="muted small">The start date counts as day 1. Reset sets it to today.</p>
    <button data-act="chain-add">+ Add a chain</button></section>`;
}
function chainForm(c = {}) {
  return `<form id="chain-form" class="grid1" autocomplete="off" data-id="${esc(c.id || '')}">
    <label class="field">Name<input name="name" required maxlength="40" value="${esc(c.name || '')}" placeholder="No ___"></label>
    <label class="field">Start date<input name="since" type="date" required max="${today()}" value="${esc(c.since || today())}"></label>
    <p class="muted small">Day 1 is this date, and the count keeps going past a day, a week or a month.</p>
    <button class="primary" type="submit">Save</button>
  </form>`;
}

// ---- Fasting timer. fastDays (a whole day at 0 kcal) stays as it is; a timed fast also marks the days it covers.
function activeFast() {
  return (S.fasts || []).filter((f) => f && !f.end).sort((a, b) => b.start.localeCompare(a.start))[0] || null;
}
function elapsedParts(ms) {
  const mins = Math.max(0, Math.floor(ms / 60000));
  return { days: Math.floor(mins / 1440), hours: Math.floor((mins % 1440) / 60), mins: mins % 60 };
}
function fmtElapsed(ms) {
  const p = elapsedParts(ms);
  return `${p.days} ${p.days === 1 ? 'day' : 'days'} ${p.hours} h ${p.mins} min`;
}
function markFastSpan(startIso, endIso) {
  if (!S.fastDays || typeof S.fastDays !== 'object') S.fastDays = {};
  let changed = false;
  let d = isoDate(new Date(startIso));
  const last = isoDate(new Date(endIso));
  const stop = last > today() ? today() : last;
  if (!isoDay(d) || d > stop) return false;
  for (; d <= stop; d = addDays(d, 1)) if (!S.fastDays[d]) { S.fastDays[d] = true; changed = true; }
  return changed;
}
function markActiveFastDays() {
  const f = activeFast();
  return f ? markFastSpan(f.start, new Date().toISOString()) : false;
}
function completedFasts() {
  return (S.fasts || []).filter((f) => f && f.end).sort((a, b) => b.end.localeCompare(a.end));
}
function fastingCard() {
  const f = activeFast();
  const parts = f ? elapsedParts(Date.now() - new Date(f.start).getTime()) : null;
  const hist = completedFasts();
  return `<section class="card" id="fast-card"><h2>Fasting ${f ? '<span class="right">in progress</span>' : ''}</h2>
    ${f ? `<div class="stats" id="fast-elapsed" data-start="${esc(f.start)}" aria-live="polite">
        <div class="stat"><b data-part="d">${parts.days}</b><span>days</span></div>
        <div class="stat"><b data-part="h">${parts.hours}</b><span>hours</span></div>
        <div class="stat"><b data-part="m">${parts.mins}</b><span>minutes</span></div>
      </div>
      <p class="muted small">Started ${fmtDate(isoDate(new Date(f.start)))} at ${fmtTime(f.start)}. No 24-hour cap: a fast of several days keeps counting in days, hours and minutes.</p>
      <button class="primary" data-act="fast-stop">Stop fast</button>`
      : `<p class="small">Start a fast and leave it running. It can be a few hours or several days.</p>
      <button class="primary" data-act="fast-start">Start a fast</button>`}
    ${hist.length ? `<div class="list">${hist.slice(0, 12).map((x) => `<div class="row between">
        <span class="grow"><b>${fmtElapsed(new Date(x.end) - new Date(x.start))}</b><br><span class="muted small">${fmtDate(isoDate(new Date(x.start)))} ${fmtTime(x.start)} → ${fmtDate(isoDate(new Date(x.end)))} ${fmtTime(x.end)}</span></span>
        <button class="icon ghost" data-act="fast-del" data-id="${esc(x.id)}" aria-label="Delete fast of ${fmtElapsed(new Date(x.end) - new Date(x.start))}">✕</button>
      </div>`).join('')}</div>${hist.length > 12 ? `<p class="muted small">${hist.length - 12} older fasts not shown.</p>` : ''}` : '<p class="muted small">Finished fasts are listed here with the start, the end and how long they ran.</p>'}
    <p class="muted small">Each day a fast touches is also a fast day, so the calorie target counts it as 0 kcal plus anything you log.</p>
  </section>`;
}
let fastClock = null;
function paintFastElapsed() {
  const root = document.getElementById('fast-elapsed');
  if (!root?.dataset.start) return false;
  root.dataset.ticks = String((Number(root.dataset.ticks) || 0) + 1);
  const p = elapsedParts(Date.now() - new Date(root.dataset.start).getTime());
  const set = (k, v) => { const el = root.querySelector(`[data-part="${k}"]`); if (el) el.textContent = String(v); };
  set('d', p.days); set('h', p.hours); set('m', p.mins);
  if (markActiveFastDays()) save();
  return true;
}
function armFastClock() {
  clearInterval(fastClock);
  fastClock = null;
  if (!paintFastElapsed()) return;
  fastClock = setInterval(() => { if (!paintFastElapsed()) { clearInterval(fastClock); fastClock = null; } }, 1000);
}

function freshBadges() {
  const earned = Cut.milestones(S.weights, S.settings).earned;
  const seen = Array.isArray(S.settings.milestonesSeen) ? S.settings.milestonesSeen : [];
  const fresh = Cut.newBadges(earned, seen);
  if (fresh.length) {
    S.settings.milestonesSeen = [...new Set([...seen, ...fresh])];
    ui.badgeFlash = fresh;
  }
  return fresh;
}
function milestonesCard() {
  const m = Cut.milestones(S.weights, S.settings);
  const flash = ui.badgeFlash || [];
  ui.badgeFlash = null;
  const pct = Math.round(m.pct * 100);
  const lost = m.lost == null ? '—' : m.lost < 0 ? `+${fmtNum(Math.abs(m.lost))}` : fmtNum(m.lost);
  return `<section class="card" id="milestones-card">
    <h2>Milestones <span class="right">${pct}%</span></h2>
    ${bar(m.pct * 100, 100, 'good')}
    <div class="stats">
      <div class="stat"><b>${lost}</b><span>kg lost</span></div>
      <div class="stat"><b>${m.toGo == null ? '—' : fmtNum(m.toGo)}</b><span>kg to go</span></div>
      <div class="stat"><b>${pct}%</b><span>done</span></div>
    </div>
    <p class="muted small">From ${fmtNum(m.start)} kg on ${fmtDate(m.startDate)} to ${fmtNum(m.target)} kg. A badge at every 5 kg.</p>
    ${flash.length ? `<p class="good-text" id="badge-flash">New badge: ${flash.map((k) => `${k} kg`).join(', ')}.</p>` : ''}
    <div class="badges">${m.badges.map((b) => `<span class="badge ${b.earned ? 'on' : ''}" id="badge-${b.kg}">${b.kg}</span>`).join('')}</div>
  </section>`;
}
function reportRows(rep) {
  const change = rep.weightChange == null ? '—' : `${rep.weightChange > 0 ? '+' : rep.weightChange < 0 ? '−' : ''}${fmtNum(Math.abs(rep.weightChange))} kg`;
  return [
    ['Average weight', rep.avgWeight == null ? '—' : `${fmtNum(rep.avgWeight)} kg`],
    ['Change from last week', change],
    ['Sessions', `${rep.sessions} / ${rep.sessionTarget}`],
    ['Protein days', `${rep.proteinDays} at ${fmtNum(rep.proteinGoal)} g`],
    ['Average kcal', rep.avgKcal == null ? '—' : String(rep.avgKcal)],
    ['Average carbs', rep.avgCarbs == null ? '—' : `${fmtNum(rep.avgCarbs)} g`],
    ['Session time', Cut.fmtDuration(rep.sessionSec)],
    ...rep.chains.map((c) => [c.name, `Day ${c.day}`]),
  ];
}
function weeklyReportFor(monday) {
  return Cut.weeklyReport({ weights: S.weights, meals: S.meals, workouts: S.workouts, chains: S.chains, settings: S.settings }, monday);
}
function weeklyCard() {
  const weeks = Cut.weeksFor(today(), '2026-10-01');
  if (!weeks.length) return '';
  const monday = ui.reportWeek && weeks.some((w) => w.monday === ui.reportWeek) ? ui.reportWeek : weeks[0].monday;
  const rep = weeklyReportFor(monday);
  const rows = reportRows(rep);
  return `<section class="card" id="weekly-card">
    <h2>Weekly report</h2>
    <p id="week-range"><b>${fmtDate(rep.monday)} – ${fmtDate(rep.sunday)}</b>${weeks.find((w) => w.monday === monday)?.current ? ' · this week' : ''}</p>
    <label class="field">Week<select id="report-week">${weeks.map((w) => `<option value="${w.monday}" ${w.monday === monday ? 'selected' : ''}>${fmtDate(w.monday)} – ${fmtDate(w.sunday)}${w.current ? ' (this week)' : ''}</option>`).join('')}</select></label>
    <div class="stats">${rows.slice(0, 6).map(([label, value]) => `<div class="stat"><b>${esc(String(value))}</b><span>${esc(label)}</span></div>`).join('')}</div>
    <p class="small">Session time <b id="week-time">${esc(Cut.fmtDuration(rep.sessionSec))}</b></p>
    ${rep.chains.length ? `<div class="list">${rep.chains.map((c) => `<div class="row between"><span>${esc(c.name)}</span><b>Day ${c.day}</b></div>`).join('')}</div>` : '<p class="muted small">No chains on this phone.</p>'}
    <button type="button" class="primary" data-act="report-share">Share this week</button>
    <p class="muted small">Monday to Sunday. This week is listed on Sunday; finished weeks stay here. Averages use the days you logged. Chains keep counting from their start date.</p>
  </section>`;
}
function catchUpCard() {
  const y = addDays(today(), -1);
  const gap = Cut.catchUp(y, S.weights, S.meals);
  if (!gap.show) return '';
  const meals = presets().filter((p) => p.id === 'gironda1' || p.id === 'gironda2' || p.ref === 'gironda1' || p.ref === 'gironda2');
  const missing = [gap.needWeight ? 'no weigh-in' : '', gap.needFood ? 'no food log' : ''].filter(Boolean).join(' and ');
  return `<section class="card" id="catchup-card">
    <h2>Yesterday</h2>
    <p class="small">${fmtDate(y)} has ${missing}.</p>
    ${gap.needWeight ? `<form id="catch-weight" class="row" autocomplete="off"><input name="kg" inputmode="decimal" required aria-label="Yesterday's weight in kg" placeholder="Weight (kg)"><button class="primary" type="submit">Log yesterday</button></form>` : ''}
    ${gap.needFood ? `<div class="grid2">${meals.map((p) => `<button type="button" data-act="catch-meal" data-id="${esc(p.id)}">Log ${esc(p.name.split(':')[0])} for yesterday</button>`).join('')}</div>` : ''}
    <p class="muted small">Chains keep counting from their start date. A chain is broken only when you reset it or change the date.</p>
  </section>`;
}
const PR_WORDS = { weight: 'heavier than your best', reps: 'more reps at that weight', e1rm: 'a better estimated 1RM' };
function prText(name, sets) {
  const prior = Cut.priorSets(S.workouts, name, S.exAliases);
  const flags = [];
  for (const s of sets || []) if (!s?.wu) flags.push(...Cut.prFlags({ kg: num(s?.kg), reps: num(s?.reps) }, prior));
  const uniq = [...new Set(flags)];
  return uniq.length ? `Personal record: ${uniq.map((f) => PR_WORDS[f]).join(', ')}.` : '';
}
function strengthCard() {
  const rows = Cut.personalRecords(S.workouts, S.exAliases);
  return `<section class="card" id="strength-card"><h2>Strength PRs</h2>
    ${rows.length ? `<div class="list">${rows.map((r) => `<div><b>${esc(r.name)}</b><br><span class="muted small">${fmtNum(r.bestKg)} kg × ${fmtNum(r.bestKgReps)}${r.bestKgDate ? ` · ${fmtDate(r.bestKgDate)}` : ''}<br>Est. 1RM ${fmtNum(round1(r.bestE1))} kg (${fmtNum(r.bestE1Kg)}×${fmtNum(r.bestE1Reps)})</span></div>`).join('')}</div>` : '<p class="muted">Log a weight and reps and the best set for each exercise shows here.</p>'}
    <p class="muted small">A set is a record when it is heavier, when the same weight goes for more reps, or when the estimated 1-rep max is higher.</p>
  </section>`;
}

function garminFor(date) {
  return (S.garmin || []).find((g) => g.date === date) || null;
}
function grp(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
let garminTimer = null;
function armGarminReminder() {
  clearTimeout(garminTimer);
  garminTimer = null;
  if (!S.settings.garminRemind || garminFor(today()) || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const [hh, mm] = String(S.settings.garminRemindAt || '21:00').split(':').map(Number);
  const when = new Date();
  when.setHours(hh || 21, mm || 0, 0, 0);
  const wait = when.getTime() - Date.now();
  if (wait < 0 || wait > 18 * 3600000) return;
  garminTimer = setTimeout(() => {
    if (garminFor(today())) return;
    try { new Notification('Garmin tonight', { body: 'Photograph the watch before bed.', tag: 'garmin-tonight' }); } catch { /* the card on Today still shows */ }
    toast('Time to log Garmin.');
  }, wait);
}
function garminCard() {
  const row = garminFor(today());
  const recent = (S.garmin || []).filter((g) => g.date <= today()).slice(-14);
  const series = (key) => recent.map((g) => g[key]).filter((n) => n != null);
  const line = (label, key, fmt) => {
    const vals = series(key);
    const last = vals.length ? vals[vals.length - 1] : null;
    return `<div><span class="muted small">${label}</span><div><b>${last == null ? '—' : fmt(last)}</b></div>${spark(vals)}</div>`;
  };
  const when = S.settings.garminRemindAt || '21:00';
  const nudge = S.settings.garminRemind && !row && new Date().toTimeString().slice(0, 5) >= when;
  const notify = typeof Notification === 'undefined'
    ? 'This browser has no notification feature.'
    : Notification.permission === 'granted'
      ? 'Notifications are allowed. They fire only while this page is still open.'
      : 'Notifications are not allowed yet.';
  return `<section class="card" id="garmin-card">
    <h2>Garmin tonight ${row ? '<span class="right">logged</span>' : ''}</h2>
    ${nudge ? '<p class="small">Evening nudge: photograph the watch before bed.</p>' : ''}
    <p class="small">${row ? `Today: ${row.steps != null ? `${grp(row.steps)} steps` : 'steps —'} · sleep ${Garmin.fmtSleep(row.sleepMin)} · HRV ${row.hrv ?? '—'} · resting HR ${row.rhr ?? '—'}` : 'Not logged yet. Photograph the watch or Garmin Connect, then check every number.'}</p>
    ${row?.photoId ? `<img data-thumb="${esc(row.photoId)}" alt="Tonight's Garmin photo" class="exthumb">` : ''}
    <div class="grid2">
      <label class="btn" for="garmin-file">Garmin tonight</label>
      <button type="button" data-act="garmin-type">Type the numbers</button>
    </div>
    <input id="garmin-file" class="sr" type="file" accept="image/*" capture="environment">
    <label class="field check-field"><span>Evening nudge</span><input type="checkbox" id="garmin-remind" ${S.settings.garminRemind ? 'checked' : ''}></label>
    <label class="field">From<input type="time" id="garmin-time" value="${esc(when)}"></label>
    <p class="muted small">${esc(Garmin.REMINDER)} ${esc(notify)}</p>
    ${recent.length ? `<div class="grid2">${line('Steps', 'steps', grp)}${line('Sleep', 'sleepMin', Garmin.fmtSleep)}${line('Resting HR', 'rhr', String)}${line('HRV', 'hrv', String)}</div>
      <div class="list small">${[...recent].reverse().slice(0, 7).map((g) => `<div class="row between"><span>${fmtDate(g.date)}</span><span>${g.steps != null ? grp(g.steps) : '—'} steps · ${Garmin.fmtSleep(g.sleepMin)}</span></div>`).join('')}</div>` : '<p class="muted small">Steps, sleep, resting heart rate and HRV are charted after the first night.</p>'}
  </section>`;
}
function openGarminForm(parsed = {}, photoId = '', date = today()) {
  const g = parsed || {};
  openSheet('Garmin tonight', `<form id="garmin-form" class="grid2" autocomplete="off">
    <label class="field" style="grid-column:1/-1">Date<input type="date" name="date" required value="${esc(date)}" max="${today()}"></label>
    ${photoId ? `<img data-thumb="${esc(photoId)}" alt="Garmin screen" class="exthumb" style="grid-column:1/-1">` : ''}
    <input type="hidden" name="photoId" value="${esc(photoId)}">
    <label class="field">Steps<input name="steps" inputmode="numeric" value="${g.steps ?? ''}"></label>
    <label class="field">Sleep hours<input name="sleepH" inputmode="numeric" value="${g.sleepMin != null ? Math.floor(g.sleepMin / 60) : ''}"></label>
    <label class="field">Sleep minutes<input name="sleepM" inputmode="numeric" value="${g.sleepMin != null ? g.sleepMin % 60 : ''}"></label>
    <label class="field">HRV<input name="hrv" inputmode="numeric" value="${g.hrv ?? ''}"></label>
    <label class="field">Resting HR<input name="rhr" inputmode="numeric" value="${g.rhr ?? ''}"></label>
    <label class="field">Body Battery<input name="battery" inputmode="numeric" value="${g.battery ?? ''}"></label>
    <label class="field">Stress<input name="stress" inputmode="numeric" value="${g.stress ?? ''}"></label>
    <label class="field">Calories<input name="kcal" inputmode="numeric" value="${g.kcal ?? ''}"></label>
    <label class="field">Intensity minutes<input name="intensity" inputmode="numeric" value="${g.intensity ?? ''}"></label>
    <label class="field" style="grid-column:1/-1">Note<input name="note" maxlength="200" value="${esc(g.note || '')}"></label>
    <p class="muted small" style="grid-column:1/-1">${g.found?.length ? `Read from the photo: ${esc(g.found.join(', '))}. Change anything that looks wrong.` : 'No numbers came off the photo. Type them from the screen. The reader needs internet once, then works offline, and it often misses a stylised watch face.'}</p>
    <button class="primary" style="grid-column:1/-1" type="submit">Save this night</button>
  </form>`);
  paintThumbs(document.querySelector('.sheet'));
}
async function onGarminFile(file) {
  const photoId = `gm-${uid()}`;
  try { await Photos.addThumb(photoId, file); } catch { toast('Couldn\'t save the photo'); return; }
  let text = '';
  try {
    const read = await Label.readImage(file);
    if (read?.text) text = read.text;
  } catch { /* the form still opens */ }
  const parsed = Garmin.parseGarmin(text);
  openGarminForm(parsed, photoId, today());
}
function viewToday() {
  const d = today();
  const st = S.settings;
  const prog = activeProgram();
  const next = nextDay(prog);
  const done = workoutsOn(d);
  const rec = recovery(prog);
  const mac = macrosOn(d);
  const left = { kcal: st.kcalGoal - mac.kcal, p: st.proteinGoal - mac.p };
  const lw = latestWeight();
  const avg7 = avgWeight(d, 7), avgPrev = avgWeight(addDays(d, -7), 7);
  const ws = weekStart(d);
  const weekSessions = S.workouts.filter((w) => w.date >= ws && w.date <= d).length;
  const intake = intakeAvg(ws, d);
  const inProgress = draftStarted(prog.id, next.id);
  return `
  <img class="logo-banner" src="icons/logo.jpg" alt="Iron and Eggs: training and nutrition" width="960" height="524">
  ${(() => { const a = adaptive(); return a.ready && Math.abs(a.delta) >= 100 && st.adaptSnooze !== weekStart(d) ? adaptCard(a, 'today') : ''; })()}
  ${!st.setupDone ? `<section class="card alert"><h2>Set up your targets</h2><p class="small">Your calorie, protein and target weight are still the app's defaults. Takes a minute.</p><button class="primary" data-act="setup">Set up my targets</button></section>` : ''}
  ${milestonesCard()}
  ${catchUpCard()}
  ${growthCards(d)}
  ${chainsBoard(d)}
  ${chainsCard(d)}
  ${fastingCard()}
  <section class="card hero-card">
    <h2>Training <span class="right">${esc(prog.name)}</span></h2>
    ${done.length
      ? `<p>${chip('✓ Trained today', 'good')}</p><p class="muted small">${done.map((w) => esc(w.dayName)).join(', ')}</p>
         <p class="small">Next time: <b>${esc(next.name)}</b></p>`
      : `<h3>${esc(next.name)}</h3>
         <p class="muted small">${next.exercises.length} exercises${prog.family === 'cycle' ? ` · cycle week ${((cycleWeek() - 1) % 4 + 4) % 4 + 1}` : ''}</p>
         ${rec ? `<p>${chip(rec.text, rec.cls)}</p>` : ''}
         <button class="primary" data-act="go-train" data-did="${esc(next.id)}">${inProgress ? 'Carry on with this session' : 'Start this session'}</button>`}
  </section>
  <section class="card">
    <h2>Nutrition today <span class="right">${mealsOn(d).length} logged</span></h2>
    <div class="stats">
      <div class="stat"><b>${Math.round(Math.abs(left.kcal))}</b><span>kcal ${left.kcal >= 0 ? 'left' : 'over'}</span></div>
      <div class="stat"><b>${Math.round(Math.max(0, left.p))} g</b><span>protein to go</span></div>
    </div>
    ${macroBars(mac)}
    <div class="grid2"><button class="primary" data-act="food-picker">+ Add food</button><button data-act="scan-food">Scan a barcode</button></div>
    ${photoButton()}
    <div class="row wrap">${quickAdd()}<button class="small-btn" data-act="go-fuel">Food log</button>${fastButton(d)}</div>
  </section>
  ${garminCard()}
  <section class="card">
    <h2>Body weight</h2>
    <div class="stats">
      <div class="stat"><b>${lw ? `${fmtNum(lw.kg)} kg` : '—'}</b><span>${lw ? (lw.date === d ? 'today' : fmtDate(lw.date)) : 'no weigh-ins yet'}</span></div>
      <div class="stat"><b>${avg7 ? `${fmtNum(round1(avg7))} kg` : '—'}</b><span>7-day average</span></div>
      <div class="stat"><b>${avg7 && avgPrev ? `${avg7 - avgPrev > 0 ? '+' : ''}${fmtNum(round1(avg7 - avgPrev))}` : '—'}</b><span>vs last week</span></div>
    </div>
    ${lw?.date === d ? '' : `<form id="weigh-form" class="row" autocomplete="off"><input name="kg" inputmode="decimal" placeholder="Today's weight (kg)" aria-label="Today's weight in kg" required><button type="submit" class="primary">Log</button></form>`}
  </section>
  <section class="card">
    <h2>This week <span class="right">from Mon ${parseDate(ws).getDate()} ${MON[parseDate(ws).getMonth()]}</span></h2>
    <div class="stats">
      <div class="stat"><b>${weekSessions}</b><span>session${weekSessions === 1 ? '' : 's'}</span></div>
      <div class="stat"><b>${intake ? Math.round(intake.kcal) : '—'}</b><span>avg kcal/day</span></div>
      <div class="stat"><b>${intake ? `${Math.round(intake.p)} g` : '—'}</b><span>avg protein/day</span></div>
    </div>
    <button data-act="share-week">Share my week</button>
    ${S.challenge ? '' : '<button class="ghost" data-act="challenge-start">Start a 30-day "Cut with me" challenge</button>'}
  </section>
  ${weeklyCard()}
  ${!storageOk ? '<section class="card alert"><p class="small">This browser is blocking storage, so nothing will be saved. Turn off private mode or allow site data.</p></section>' : ''}`;
}

// ===========================================================================
// TRAIN
// ===========================================================================
// The weight to beat, in a circle.
function prevBadge(last) {
  if (!last) return '<span class="prevbadge none" aria-label="No previous weight"><small>Last</small>—</span>';
  const sets = last.entry.sets.filter(hasData);
  if (!sets.length) return '';
  const top = sets.reduce((a, b) => ((b.kg ?? -1) > (a.kg ?? -1) ? b : a), sets[0]);
  const kg = top.kg == null ? 'BW' : fmtNum(top.kg);
  const tail = top.hold != null ? `${fmtNum(top.hold)} s` : top.reps != null ? `× ${fmtNum(top.reps)}` : 'kg';
  return `<span class="prevbadge ${last.baseline ? 'base' : ''}" aria-label="Last time ${kg}${top.kg != null ? ' kg' : ''} ${tail}"><small>${last.baseline ? 'Start' : 'Last'}</small>${kg}<small>${tail}</small></span>`;
}

function exerciseRestSec(name) {
  const picked = Number(S.settings.restByName?.[historyKey(name)] ?? S.settings.restByName?.[exKey(name)]);
  if (Session.REST_CHOICES.includes(picked)) return picked;
  const fallback = Number(S.settings.restSec);
  return Session.REST_CHOICES.includes(fallback) ? fallback : Session.DEFAULT_REST;
}
function sessionOf(pid, did) {
  return (getDraft(pid, did)._session ||= {});
}
function beginSession(pid, did) {
  const sess = sessionOf(pid, did);
  if (!sess.startedAt) sess.startedAt = Date.now();
  return sess;
}
function startRest(pid, did, eid, manual) {
  const { ex } = findEx(pid, did, eid);
  if (!ex) return;
  if (!manual && (ex.ss || logMode(ex) === 'singles')) return;
  const sess = beginSession(pid, did);
  sess.restEnd = Session.restEndsAt(Date.now(), exerciseRestSec(ex.name));
  sess.restAlerted = false;
  saveDrafts();
  paintSession();
  holdWake();
}
function noteSet(pid, did, eid, index) {
  const { ex } = findEx(pid, did, eid);
  if (!ex || !Number.isInteger(index)) return;
  const dr = getDraft(pid, did)[eid];
  const set = dr?.sets?.[index];
  if (!Session.setReady(set, logMode(ex))) return;
  dr.rested ||= {};
  if (dr.rested[index]) return;
  dr.rested[index] = true;
  startRest(pid, did, eid, false);
}
let wakeSentinel = null;
function holdWake() {
  try {
    if (!navigator.wakeLock?.request || wakeSentinel) return;
    navigator.wakeLock.request('screen').then((lock) => {
      wakeSentinel = lock;
      lock.addEventListener?.('release', () => { if (wakeSentinel === lock) wakeSentinel = null; });
    }, () => { wakeSentinel = null; });
  } catch { wakeSentinel = null; }
}
function releaseWake() {
  const lock = wakeSentinel;
  wakeSentinel = null;
  lock?.release?.().catch(() => {});
}
let audioCtx = null;
function tone(freq, ms) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioCtx ||= new Ctx();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = freq;
    o.connect(g);
    g.connect(audioCtx.destination);
    const t = audioCtx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.15, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    o.start(t);
    o.stop(t + ms / 1000);
  } catch { /* this phone has no sound */ }
}
function restBeep() {
  tone(880, 180);
  setTimeout(() => tone(880, 280), 220);
  navigator.vibrate?.([180, 80, 220]);
}
function tickBeep() {
  tone(660, 60);
}
let sessionLoop = null;
function paintSession() {
  const bar = document.getElementById('session-bar');
  if (!bar) { clearInterval(sessionLoop); sessionLoop = null; return; }
  const sess = sessionOf(bar.dataset.pid, bar.dataset.did);
  const now = Date.now();
  const clock = document.getElementById('session-clock');
  if (clock) clock.textContent = sess.startedAt ? Session.formatClock(Session.elapsedSec(sess.startedAt, now)) : '0:00';
  const rest = document.getElementById('rest-clock');
  if (rest) {
    if (!sess.restEnd) { rest.textContent = '—'; rest.classList.remove('done'); }
    else {
      const left = Session.restLeft(sess.restEnd, now);
      rest.textContent = left ? Session.formatClock(left) : 'Go';
      rest.classList.toggle('done', left === 0);
      if (Session.shouldRestAlert(sess.restEnd, now, sess.restAlerted)) {
        sess.restAlerted = true;
        saveDrafts();
        restBeep();
      }
    }
  }
  const read = document.getElementById('tempo-read');
  if (read && sess.tempoStart && S.settings.tempoOn) {
    const tempo = S.settings.tempo || '3-1-1-0';
    const at = Session.tempoAt(tempo, now - sess.tempoStart);
    if (at) {
      read.dataset.phase = at.phase;
      read.innerHTML = `<b>${esc(at.phase)}</b> <span class="clock">${Math.ceil(at.left)}</span> <span class="muted">rep ${at.rep}</span>`;
      const mark = Session.tempoMark(tempo, now - sess.tempoStart);
      if (S.settings.tempoTicks && sess.tempoMark != null && mark !== sess.tempoMark) tickBeep();
      if (mark !== sess.tempoMark) { sess.tempoMark = mark; }
    }
  }
}
function armSessionLoop() {
  if (!document.getElementById('session-bar')) { clearInterval(sessionLoop); sessionLoop = null; return; }
  paintSession();
  if (!sessionLoop) sessionLoop = setInterval(paintSession, 200);
}
function sessionBar(prog, day) {
  const sess = sessionOf(prog.id, day.id);
  const now = Date.now();
  const clock = sess.startedAt ? Session.formatClock(Session.elapsedSec(sess.startedAt, now)) : '0:00';
  const left = sess.restEnd ? Session.restLeft(sess.restEnd, now) : null;
  const tempo = S.settings.tempo || '3-1-1-0';
  const on = !!S.settings.tempoOn;
  const running = !!(on && sess.tempoStart);
  const at = running ? Session.tempoAt(tempo, now - sess.tempoStart) : null;
  const def = Session.REST_CHOICES.includes(Number(S.settings.restSec)) ? Number(S.settings.restSec) : Session.DEFAULT_REST;
  return `<div class="card session-bar" id="session-bar" data-pid="${esc(prog.id)}" data-did="${esc(day.id)}">
    <div class="row between">
      <div><span class="muted small">Session</span><div class="clock" id="session-clock">${clock}</div></div>
      <div><span class="muted small">${left === 0 ? 'Rest done' : 'Rest'}</span><div class="clock rest-clock ${left === 0 ? 'done' : ''}" id="rest-clock" aria-live="polite">${left == null ? '—' : left ? Session.formatClock(left) : 'Go'}</div></div>
    </div>
    <div class="restpicks" role="group" aria-label="Default rest">${Session.REST_CHOICES.map((n) => `<button type="button" data-act="rest-default" data-v="${n}" aria-pressed="${def === n}">${n}</button>`).join('')}</div>
    <div class="row">
      <label class="field grow">Tempo<input id="tempo-set" value="${esc(tempo)}" inputmode="text" aria-label="Tempo" placeholder="3-1-1-0" autocomplete="off"></label>
      <button type="button" data-act="tempo-toggle" data-pid="${esc(prog.id)}" data-did="${esc(day.id)}" aria-pressed="${on}">${on ? 'Tempo on' : 'Tempo off'}</button>
    </div>
    ${on ? `<div class="row between">
      <div class="tempo-read" id="tempo-read" data-phase="${esc(at?.phase || '')}">${at ? `<b>${esc(at.phase)}</b> <span class="clock">${Math.ceil(at.left)}</span> <span class="muted">rep ${at.rep}</span>` : '<span class="muted">Ready</span>'}</div>
      <button type="button" data-act="tempo-ticks" data-pid="${esc(prog.id)}" data-did="${esc(day.id)}" aria-pressed="${!!S.settings.tempoTicks}">${S.settings.tempoTicks ? 'Ticks on' : 'Ticks off'}</button>
      <button type="button" class="primary" data-act="tempo-run" data-pid="${esc(prog.id)}" data-did="${esc(day.id)}">${running ? 'Stop' : 'Count'}</button>
    </div>` : ''}
  </div>`;
}
function restPicks(prog, day, e) {
  const sec = exerciseRestSec(e.name);
  const base = `data-pid="${esc(prog.id)}" data-did="${esc(day.id)}" data-eid="${esc(e.id)}"`;
  return `<div class="restpicks" role="group" aria-label="Rest after ${esc(e.name)}">${Session.REST_CHOICES.map((n) => `<button type="button" data-act="rest-pick" data-v="${n}" ${base} aria-pressed="${sec === n}">${n}</button>`).join('')}<button type="button" class="primary" data-act="rest-now" ${base}>Rest</button></div>`;
}

function jointChips(l) {
  if (!l?.joints) return '';
  const bits = Library.JOINTS.filter((a) => l.joints[a] && l.joints[a] !== 'ok')
    .map((a) => `<span class="chip ${l.joints[a] === 'avoid' ? 'bad' : 'warn'}">${esc(Library.JOINT_LABEL[a])}: ${l.joints[a]}</span>`);
  return bits.length ? `<span class="jointline">${bits.join('')}</span>` : '';
}
function exerciseLogCard(prog, day, e, i) {
  const draft = getDraft(prog.id, day.id)[e.id] || {};
  const lifted = (draft.swap && String(draft.swap.name || '').trim()) || e.name;
  const last = lastEntryFor(lifted);
  const workLast = (last?.entry.sets || []).filter((s) => hasData(s) && !s.wu);
  const hint = progressionHint(e, prog.family);
  const tech = techOf(e);
  const mode = logMode(e);
  const planned = Math.max(1, Number(e.sets) || 1, mode === 'singles' ? tech.sets : 1);
  const extra = Math.max(0, Number(draft.extra) || 0);
  const nSets = planned + extra;
  const ref = `${esc(prog.id)}|${esc(day.id)}|${esc(e.id)}`;
  const base = `data-pid="${esc(prog.id)}" data-did="${esc(day.id)}" data-eid="${esc(e.id)}"`;
  const input = (s, field, ph, label, im = 'numeric') => `<input inputmode="${im}" placeholder="${esc(ph)}" value="${esc(draft.sets?.[s]?.[field] ?? '')}" aria-label="${esc(e.name)} ${label}" data-draft="${ref}|${s}|${field}">`;
  const linked = libForShown(e, draft);
  const rows = Array.from({ length: nSets }, (_, s) => {
    const ls = workLast[s] || workLast[workLast.length - 1];
    const kg = input(s, 'kg', ls?.kg ?? 'kg', `set ${s + 1} kg`, 'decimal');
    const label = s < planned ? `Set ${s + 1}` : `Extra ${s - planned + 1}`;
    if (mode === 'singles') return `<div class="setrow two"><span class="muted small">Rep ${s + 1}</span>${kg}<span class="muted">kg × 1</span></div>`;
    if (mode === 'hold') return `<div class="setrow"><span class="muted small">Hold</span>${kg}<span class="muted">kg ·</span>${input(s, 'hold', ls?.hold ?? 'sec', `set ${s + 1} seconds held`)}</div>`;
    const reps = input(s, 'reps', ls?.reps ?? 'reps', `set ${s + 1} reps`);
    if (mode === 'failhold') return `<div class="setrow three"><span class="muted small">Set</span>${kg}<span class="muted">×</span>${reps}<span class="muted">+</span>${input(s, 'hold', ls?.hold ?? 'sec', `set ${s + 1} hold seconds`)}</div>`;
    const wu = !!draft.sets?.[s]?.wu;
    return `<div class="setrow ${s >= planned ? 'extra' : ''} ${wu ? 'warm' : ''}"><button type="button" class="small-btn" data-act="set-wu" data-i="${s}" ${base} aria-pressed="${wu}" aria-label="${esc(e.name)} set ${s + 1} warm-up">${wu ? 'Warm' : esc(label)}</button>${kg}<span class="muted">kg ×</span>${reps}</div>`;
  }).join('');
  const warms = (draft.warmups || []).map((s, wi) => `<div class="setrow warm">
      <button type="button" class="small-btn" data-act="warmup-del" data-i="${wi}" ${base} aria-label="Remove warm-up ${wi + 1}">Warm</button>
      <input inputmode="decimal" placeholder="kg" value="${esc(s?.kg ?? '')}" aria-label="${esc(e.name)} warm-up ${wi + 1} kg" data-draft="${ref}|wu${wi}|kg">
      <span class="muted">kg ×</span>
      <input inputmode="numeric" placeholder="reps" value="${esc(s?.reps ?? '')}" aria-label="${esc(e.name)} warm-up ${wi + 1} reps" data-draft="${ref}|wu${wi}|reps">
    </div>`).join('');
  const prevSs = i > 0 && day.exercises[i - 1]?.ss;
  const live = prText(lifted, draft.sets);
  return `<div class="excard ${e.ss ? 'ss-start' : ''} ${prevSs ? 'ss-end' : ''}">
    <div class="row between"><span class="grow"><b>${esc(lifted)}</b><br><span class="muted small">${esc(e.sets)} × ${esc(e.reps)}</span>${e.flash ? ' <span class="muted small">· only this workout</span>' : ''}${draft.swap ? `<br><span class="muted small">Swapped from ${esc(e.name)}. ${esc(draft.swap.why || '')}</span>` : ''}${jointChips(linked) ? `<br>${jointChips(linked)}` : ''}${LIB ? `<br><button class="linkish inline-link" data-act="howto" ${base}>${linked ? 'How to do it' : 'Find it in the library'}</button>` : ''}</span>${prevBadge(last)}</div>
    ${tech ? `<p class="small"><span class="chip tech">${esc(tech.name)}</span> ${esc(tech.summary)}</p>` : ''}
    ${e.note ? `<p class="muted small">${esc(e.note)}</p>` : ''}
    ${e.ss ? '<p class="small accent">Superset: go straight to the next exercise, no rest.</p>' : ''}
    ${workLast.length ? `<p class="muted small">${last.baseline ? 'Starting point' : 'Last'} (${fmtDate(last.date)}): ${workLast.map(setText).join(', ')}${last.entry.note ? ` · ${esc(last.entry.note)}` : ''}</p>` : ''}
    ${hint ? `<p class="small good-text">▲ ${esc(hint)}</p>` : ''}
    <p class="pr-live small good-text">${esc(live)}</p>
    ${warms}
    ${rows}
    ${restPicks(prog, day, e)}
    <div class="row wrap">
      ${mode === 'singles' ? '<button class="small-btn" data-act="rp-timer">10 s rest</button>' : `<button class="small-btn" data-act="set-add" ${base}>+ Add set</button>`}
      ${extra ? `<button class="small-btn" data-act="set-del" ${base}>− Remove extra set</button>` : ''}
      ${mode === 'normal' ? `<button class="small-btn" data-act="warmup-ramp" ${base}>Warm-up ramp</button>` : ''}
      ${workLast.length ? `<button class="small-btn" data-act="copy-last" ${base}>Fill from last time</button>` : ''}
      <button class="small-btn" data-act="swap-open" ${base}>Swap</button>
      <button class="small-btn" data-act="lib-open" data-mode="live-swap" ${base}>Change exercise</button>
      <button class="small-btn" data-act="ex-add" data-where="log" data-after="${esc(e.id)}" ${base}>Add after</button>
      <button class="small-btn" data-act="plates-open" ${base}>Plates</button>
      ${e.flash ? `<button class="small-btn danger" data-act="ex-del" ${base}>Remove</button>` : ''}
      <input class="grow" placeholder="Note (forced reps, negatives, feel…)" value="${esc(draft.note || '')}" aria-label="${esc(lifted)} note" data-draft="${ref}|note">
    </div>
  </div>`;
}

function sessionFeelCard(prog, day) {
  const dr = getDraft(prog.id, day.id)._session || {};
  return `<div class="excard">
    <b>How did it feel?</b>
    ${segmented('feel', FEELS, dr.feel, 'How the session felt', `data-pid="${esc(prog.id)}" data-did="${esc(day.id)}"`)}
    <input placeholder="Session notes (energy, pumps, sleep, anything off…)" value="${esc(dr.note || '')}" aria-label="Session notes" data-draft="${esc(prog.id)}|${esc(day.id)}|_session|note">
  </div>`;
}

function exerciseEditRow(prog, day, e, i) {
  const base = `data-pid="${esc(prog.id)}" data-did="${esc(day.id)}" data-eid="${esc(e.id)}"`;
  return `<div class="excard edit">
    <label class="field">Exercise<input value="${esc(e.name)}" data-edit="name" ${base}></label>
    <div class="grid3">
      <label class="field">Sets<input inputmode="numeric" value="${esc(e.sets)}" data-edit="sets" ${base}></label>
      <label class="field">Reps / target<input value="${esc(e.reps)}" data-edit="reps" ${base}></label>
      <label class="field check-field"><span>Superset →</span><input type="checkbox" ${e.ss ? 'checked' : ''} data-edit="ss" ${base}></label>
    </div>
    <label class="field">Technique<select data-edit="tech" ${base}><option value="">Normal sets</option>${TECHNIQUES.map((t) => `<option value="${t.id}" ${e.tech === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
    <label class="field">Note<input value="${esc(e.note || '')}" data-edit="note" ${base}></label>
    <div class="row wrap">
      <button class="small-btn" data-act="ex-move" data-dir="-1" ${base} ${i === 0 ? 'disabled' : ''}>↑ Up</button>
      <button class="small-btn" data-act="ex-move" data-dir="1" ${base} ${i === day.exercises.length - 1 ? 'disabled' : ''}>↓ Down</button>
      <button class="small-btn" data-act="lib-open" data-mode="swap" ${base}>Swap from library</button>
      <button class="small-btn danger" data-act="ex-del" ${base}>Remove</button>
    </div>
  </div>`;
}

function techniqueCards() {
  return `<section class="card"><h2>Advanced techniques</h2>
    <p class="muted small">Tag an exercise with a technique in Edit exercises and the logger changes to match: singles for Rest-Pause, Omni-Contraction and Infitonic; seconds held for static holds.</p>
    ${TECHNIQUES.map((t) => `<details class="tech-card"><summary><b>${esc(t.name)}</b><br><span class="muted small">${esc(t.summary)}</span></summary>
      <ol class="small">${t.how.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
      <p class="small accent">${esc(t.rules)}</p><p class="muted small">Source: ${esc(t.source)}</p></details>`).join('')}
  </section>`;
}

// Your own programmes (family 'custom'): made blank or copied from any other programme.
function cloneDays(days) {
  return clone(days).map((d) => ({ ...d, id: uid(), exercises: d.exercises.map((e) => ({ ...e, id: uid() })) }));
}
const REST_CHOICES = [['', 'No set rest: days in order'], ['1-2', '1–2 days between sessions'], ['2-3', '2–3 days'], ['4-7', '4–7 days (Mentzer style)']];
function newProgramForm(copyFrom) {
  const all = Object.values(S.programs);
  return `<form id="prog-new-form" class="grid1" autocomplete="off">
    <label class="field">Name<input name="name" required maxlength="60" placeholder="e.g. Push Pull Legs" value="${copyFrom ? esc(`${copyFrom.name} (my copy)`) : ''}"></label>
    <label class="field">Start from<select name="from"><option value="">Blank</option>${all.map((p) => `<option value="${esc(p.id)}" ${copyFrom?.id === p.id ? 'selected' : ''}>A copy of ${esc(p.name)}</option>`).join('')}</select></label>
    <label class="field">Days in the programme (for a blank one)<select name="days">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<option ${n === 3 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="field">Rest between sessions<select name="rest">${REST_CHOICES.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></label>
    <button class="primary" type="submit">Create</button>
    <p class="muted small">It goes in My workouts. Add exercises from the library or type your own; rename days and reorder them in Edit.</p>
  </form>`;
}

function coachContext() {
  const prog = activeProgram();
  const day = prog.days.find((d) => d.id === ui.dayId) || nextDay(prog);
  const style = prog.family === 'hit' ? 'Mentzer HIT' : prog.family === 'cycle' ? '4-week cycle' : 'My workouts';
  const exercises = (day?.exercises || []).map((e) => {
    const last = lastEntryFor(e.name);
    const sets = last ? last.entry.sets.filter(hasData) : [];
    const top = sets.reduce((a, b) => ((b.kg ?? -1) > (a.kg ?? -1) ? b : a), sets[0]);
    return { name: e.name, sets: e.sets, reps: e.reps, last: top ? setText(top) : '', lastDate: last?.date || '', due: progressionHint(e, prog.family) };
  });
  return {
    style, tier: prog.family === 'hit' ? (S.settings.tier || '') : '',
    programme: prog.name,
    rest: prog.restDays ? `${prog.restDays[0]}–${prog.restDays[1]} days between sessions` : 'sessions in order',
    nextDay: day?.name || '',
    exercises,
    otherDays: prog.days.filter((d) => d !== day).map((d) => `${d.name}: ${d.exercises.map((e) => e.name).join(', ') || 'no exercises'}`),
    drive: !!S.settings.lastDriveUpload,
  };
}
function coachCard() {
  return `<section class="card">
    <h2>Coach Mike</h2>
    <p class="small">Send him this log in his own chat. Paste the programme he sends back and it is saved under My workouts, ready to log.</p>
    <button data-act="coach-send">Send my log to Coach Mike</button>
    <form id="coach-form" class="grid1" autocomplete="off">
      <label class="field">His reply<textarea name="reply" rows="6" placeholder="Paste his JSON programme"></textarea></label>
      <button class="primary" type="submit">Use Coach Mike's programme</button>
    </form>
  </section>`;
}
function openCoachBrief() {
  const text = Coach.brief(coachContext());
  openSheet('Coach Mike', `<p class="small">Share this, or copy it into his chat. He should reply with one JSON programme.</p>
    <textarea id="coach-brief" readonly rows="12">${esc(text)}</textarea>
    <button class="primary" data-act="coach-share">Share this brief</button>`);
}
async function shareCoachBrief() {
  const text = document.getElementById('coach-brief')?.value || Coach.brief(coachContext());
  const how = await Share.file(new Blob([text], { type: 'text/plain' }), `coach-mike-${today()}.txt`, 'Iron & Eggs log for Coach Mike');
  if (how === 'cancelled') return;
  toast(how === 'shared' ? 'Brief sent. Paste his reply below.' : 'Brief saved. Send that file to Coach Mike.');
}

function currentGym() {
  return (S.gyms || []).find((g) => g.id === S.settings.currentGym) || null;
}
function gymBar(prog, day) {
  const gym = currentGym();
  const pd = `data-pid="${esc(prog.id)}" data-did="${esc(day.id)}"`;
  const label = gym ? gym.name : 'Choose gym';
  return `<div class="row wrap">
    <button class="small-btn" data-act="gym-open" ${pd}>${esc(label)}</button>
    ${gym ? `<button class="small-btn" data-act="gym-fit" ${pd}>Fit this day to the gym</button>` : ''}
    ${gym?.typical ? `<span class="muted small">${esc(Library.TYPICAL_NOTE)}</span>` : ''}
  </div>`;
}
function viewTrainLog() {
  const fam = S.settings.family;
  const familyTabs = segmented('family', [['cycle', '4-Week Cycle'], ['hit', 'Mentzer HIT'], ['custom', 'My workouts']], fam, 'Training style');
  if (fam === 'custom' && !programs('custom').length) {
    return `${familyTabs}
    <section class="card">
      <h2>My workouts</h2>
      <p>Build your own programme: as many days as you like, any exercises, your sets and reps.</p>
      <button class="primary" data-act="prog-new">+ Create a workout programme</button>
      <p class="muted small">Or start from a copy of any built-in programme and change it.</p>
    </section>
    ${coachCard()}`;
  }
  const prog = activeProgram();
  const suggested = nextDay(prog);
  const day = prog.days.find((d) => d.id === ui.dayId) || suggested;
  const rec = recovery(prog);
  const done = workoutsOn(today());
  const groups = [...new Set(prog.days.map((d) => d.group || ''))];
  const dayButtons = groups.map((g) => `
    ${g ? `<p class="muted small grouplabel">${esc(g)}</p>` : ''}
    <div class="daychips">${prog.days.filter((d) => (d.group || '') === g).map((d) => `<button data-act="pick-day" data-v="${esc(d.id)}" aria-pressed="${d.id === day.id}">${esc(d.name)}${d.id === suggested.id ? ' <span class="nexttag">next</span>' : ''}</button>`).join('')}</div>`).join('');
  const tmpl = PROGRAM_TEMPLATES.find((t) => t.id === prog.template);
  const tier = TIERS.find(([k]) => k === S.settings.tier);
  const pd = `data-pid="${esc(prog.id)}" data-did="${esc(day.id)}"`;
  return `
  ${familyTabs}
  ${fam === 'hit' ? `${segmented('tier', TIERS.map(([k, l]) => [k, l]), S.settings.tier, 'Mentzer level')}<p class="muted small tierdesc">${esc(tier[2])}</p>` : ''}
  <div class="chiprow">${programs(fam, fam === 'hit' ? S.settings.tier : null).map((p) => `<button class="pchip" data-act="pick-program" data-v="${esc(p.id)}" aria-pressed="${p.id === prog.id}">${esc(p.name)}</button>`).join('')}${fam === 'custom' ? '<button class="pchip" data-act="prog-new">+ New</button>' : ''}</div>
  ${done.length ? `<section class="card slim"><p>${chip('✓ Trained today', 'good')} <span class="muted small">${done.map((w) => esc(w.dayName)).join(', ')}</span></p></section>` : ''}
  <section class="card">
    <div class="row between wrap"><h3>${esc(prog.name)}</h3>${rec ? chip(rec.text, rec.cls) : prog.family === 'cycle' ? chip(`Cycle week ${((cycleWeek() - 1) % 4 + 4) % 4 + 1}`) : chip(`${prog.days.length} day${prog.days.length === 1 ? '' : 's'}, in order`)}</div>
    ${prog.about ? `<p class="muted small">${esc(prog.about)}</p>` : ''}
    ${prog.source ? `<p class="muted small">Source: ${esc(prog.source)}</p>` : ''}
    ${dayButtons}
    <div class="row between wrap"><h3 class="dayname">${esc(day.name)}</h3>
      <button class="small-btn" data-act="toggle-edit" aria-pressed="${ui.editProgram}">${ui.editProgram ? 'Done editing' : 'Edit exercises'}</button></div>
    ${ui.editProgram ? '' : `<div class="grid2"><button data-act="ex-add" data-where="log" ${pd}>+ Add exercise</button><button data-act="plates-open" ${pd}>Plates</button></div>`}
    ${ui.editProgram ? `
      ${prog.family === 'custom' ? `<label class="field">Programme name<input value="${esc(prog.name)}" data-edit="progname" ${pd}></label>` : ''}
      <label class="field">Day name<input value="${esc(day.name)}" data-edit="dayname" ${pd}></label>
      ${prog.days.length > 1 ? `<div class="row wrap"><span class="muted small">Day order:</span>
        <button class="small-btn" data-act="day-move" data-dir="-1" ${pd} ${prog.days[0].id === day.id ? 'disabled' : ''}>← Earlier</button>
        <button class="small-btn" data-act="day-move" data-dir="1" ${pd} ${prog.days.at(-1).id === day.id ? 'disabled' : ''}>Later →</button></div>` : ''}
      ${day.exercises.length ? '' : '<p class="muted small">No exercises on this day yet.</p>'}
      ${day.exercises.map((e, i) => exerciseEditRow(prog, day, e, i)).join('')}
      <div class="grid2">
        <button data-act="ex-add" data-where="edit" ${pd}>+ Add exercise</button>
        <button data-act="day-add" data-pid="${esc(prog.id)}">+ Add day</button>
      </div>
      ${prog.days.length > 1 ? `<button class="danger" data-act="day-del" ${pd}>Delete this day</button>` : ''}
      ${tmpl ? `<button class="ghost" data-act="prog-reset" data-pid="${esc(prog.id)}">Reset programme to the original</button>` : ''}
      <button class="ghost" data-act="prog-copy" data-pid="${esc(prog.id)}">Copy this programme to My workouts</button>
      ${prog.family === 'custom' ? `<button class="ghost danger" data-act="prog-del" data-pid="${esc(prog.id)}">Delete this programme</button>` : ''}
    ` : `
      ${sessionBar(prog, day)}
      ${gymBar(prog, day)}
      ${day.exercises.length ? '' : `<p class="muted">No exercises on this day yet. Tap <b>+ Add exercise</b>.</p>`}
      ${day.exercises.map((e, i) => exerciseLogCard(prog, day, e, i)).join('')}
      ${(getDraft(prog.id, day.id)._once || []).map((e) => exerciseLogCard(prog, day, e, -1)).join('')}
      ${sessionFeelCard(prog, day)}
      <button class="primary" data-act="complete" ${pd}>Complete session</button>
      ${draftStarted(prog.id, day.id) ? `<button class="ghost danger" data-act="draft-clear" ${pd}>Clear what I've entered</button>` : ''}
    `}
  </section>
  ${fam === 'hit' && S.settings.tier === 'advanced' ? techniqueCards() : ''}
  <button class="ghost" data-act="lib-open" data-mode="browse">Browse the exercise library</button>
  ${fam === 'hit' ? `<section class="card"><h2>Mentzer principles</h2><div class="list">${MENTZER_PRINCIPLES.map(([h, t]) => `<div><b>${esc(h)}</b><br><span class="muted small">${esc(t)}</span></div>`).join('')}</div></section>` : ''}
  ${coachCard()}`;
}

// ---- progress per lift: best estimated 1-rep max per session, over time
function liftSeries() {
  const by = new Map();
  for (const w of [...S.workouts].sort((a, b) => a.at.localeCompare(b.at))) {
    for (const e of w.entries || []) {
      const best = (e.sets || []).filter((st) => !st.wu).reduce((b, st) => { const v = e1rm(st.kg, st.reps); return v > (b?.v || 0) ? { v, st } : b; }, null);
      if (!best) continue;
      const k = historyKey(e.name);
      if (!by.has(k)) by.set(k, { key: k, name: e.name, pts: [] });
      by.get(k).pts.push({ date: w.date, v: best.v, set: best.st, id: w.id });
    }
  }
  return [...by.values()].sort((a, b) => b.pts.length - a.pts.length || a.name.localeCompare(b.name));
}
// Round axis steps: 1, 2, 2.5 or 5 × a power of ten, about 4 ticks over the range.
function niceTicks(lo, hi) {
  const span = hi - lo || 1, raw = span / 4, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw);
  const out = [];
  for (let t = Math.floor(lo / step) * step; t <= hi + step * 0.001; t += step) out.push(round1(t));
  if (out[out.length - 1] < hi) out.push(round1(out[out.length - 1] + step));
  return out;
}
function liftChart(sr) {
  const pts = sr.pts;
  const W = 340, H = 190, L = 40, R = 14, T = 16, B = 30;
  const t0 = parseDate(pts[0].date).getTime(), t1 = parseDate(pts[pts.length - 1].date).getTime();
  const vals = pts.map((p) => p.v);
  const ticks = niceTicks(Math.min(...vals), Math.max(...vals));
  const lo = ticks[0], hi = ticks[ticks.length - 1];
  const X = (d) => (t1 === t0 ? L + (W - L - R) / 2 : L + ((parseDate(d).getTime() - t0) / (t1 - t0)) * (W - L - R));
  const Y = (v) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
  const best = pts.reduce((a, b) => (b.v > a.v ? b : a), pts[0]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.date).toFixed(1)} ${Y(p.v).toFixed(1)}`).join('');
  const short = (d) => { const x = parseDate(d); return `${x.getDate()} ${MON[x.getMonth()]}`; };
  return `<svg class="liftchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(sr.name)}: estimated 1-rep max from ${fmtNum(round1(pts[0].v))} to ${fmtNum(round1(pts[pts.length - 1].v))} kg over ${pts.length} sessions">
    ${ticks.map((t) => `<line x1="${L}" x2="${W - R}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" class="grid"/><text x="${L - 6}" y="${(Y(t) + 4).toFixed(1)}" text-anchor="end" class="tick">${fmtNum(t)}</text>`).join('')}
    <text x="${L}" y="${H - 8}" class="tick">${short(pts[0].date)}</text>${pts.length > 1 ? `<text x="${W - R}" y="${H - 8}" text-anchor="end" class="tick">${short(pts[pts.length - 1].date)}</text>` : ''}
    ${pts.length > 1 ? `<path d="${line}" class="series"/>` : ''}
    ${pts.map((p, i) => `<g class="pt${p === best ? ' best' : ''}" data-act="chart-pt" data-i="${i}" tabindex="0" role="button" aria-label="${fmtDate(p.date)}: ${setText(p.set)}, ${fmtNum(round1(p.v))} kg estimated"><circle cx="${X(p.date).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="14" class="hit"/><circle cx="${X(p.date).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="${p === best ? 5 : 4}" class="dot"/></g>`).join('')}
    <text x="${Math.min(W - R, Math.max(L, X(best.date))).toFixed(1)}" y="${Math.max(11, Y(best.v) - 10).toFixed(1)}" text-anchor="${X(best.date) > W - 60 ? 'end' : X(best.date) < L + 40 ? 'start' : 'middle'}" class="label">Best ${fmtNum(round1(best.v))} kg</text>
  </svg>`;
}
function progressCard() {
  const all = liftSeries();
  if (!all.length) return '<section class="card"><h2>Progress</h2><p class="muted">Log a session with weights and reps and your lifts are charted here.</p></section>';
  const sr = all.find((x) => x.key === ui.chartEx) || all[0];
  const first = sr.pts[0], last = sr.pts[sr.pts.length - 1];
  const change = round1(last.v - first.v);
  return `<section class="card" id="progress-card">
    <h2>Progress <span class="right">estimated 1-rep max (kg)</span></h2>
    <label class="field">Exercise<select id="chart-ex">${all.map((x) => `<option value="${esc(x.key)}" ${x === sr ? 'selected' : ''}>${esc(x.name)} (${x.pts.length})</option>`).join('')}</select></label>
    <p class="small" id="chart-read">${sr.pts.length > 1 ? `${change >= 0 ? '+' : '−'}${fmtNum(Math.abs(change))} kg since ${fmtDate(first.date)} · ${sr.pts.length} sessions` : 'One session so far. The line appears after the next.'}</p>
    ${liftChart(sr)}
    <p class="muted small">Each dot is your best set that session, as an estimated 1-rep max (weight × (1 + reps ÷ 30)). Tap a dot for the set.</p>
    <details><summary class="small">Show as a table</summary><div class="list small">${[...sr.pts].reverse().map((p) => `<div class="row between"><span>${fmtDate(p.date)} · ${setText(p.set)}</span><b>${fmtNum(round1(p.v))} kg</b></div>`).join('')}</div></details>
  </section>`;
}

// ---- library sheets
let libMode = null; // { mode, pid, did, eid, afterId, where }
let gymPlan = null;
let machinePick = null;
let warmedPics = '';
function exerciseFromItem(l, sets, reps) {
  return { id: uid(), name: l.name, sets: sets || 3, reps: reps || '8–12', note: '', ss: false, tech: '', libId: l.id };
}
function onceList(pid, did) {
  const d = getDraft(pid, did);
  if (!Array.isArray(d._once)) d._once = [];
  return d._once;
}
function insertExercises(day, list, afterId) {
  let idx = day.exercises.length;
  if (afterId) {
    const at = day.exercises.findIndex((e) => e.id === afterId);
    if (at >= 0) idx = at + 1;
  }
  day.exercises.splice(idx, 0, ...list);
}
function placeNew(list) {
  const m = libMode || {};
  const prog = S.programs[m.pid];
  const day = prog?.days.find((d) => d.id === m.did);
  if (!prog || !day) return false;
  const once = m.where === 'log' && document.getElementById('lib-once')?.checked;
  if (once) {
    onceList(m.pid, m.did).push(...list.map((e) => ({ ...e, flash: true })));
    saveDrafts();
  } else {
    insertExercises(day, list, m.afterId);
    prog.edited = true;
  }
  return true;
}
function rememberAlias(newName, oldName) {
  const newK = exKey(newName);
  const oldK = historyKey(oldName);
  if (!newK || !oldK || newK === oldK) return false;
  const seen = new Set([newK]);
  let k = oldK;
  while (k && !seen.has(k)) { seen.add(k); k = S.exAliases?.[k]; }
  if (seen.has(k)) return false;
  (S.exAliases ||= {})[newK] = oldK;
  return true;
}
function aliasConflict(newK, oldK) {
  if (!newK || newK === oldK) return false;
  if (S.baselines?.[newK]) return true;
  return (S.workouts || []).some((w) => (w.entries || []).some((e) => historyKey(e.name) === newK));
}
function currentEx(pid, did, eid) {
  const found = findEx(pid, did, eid);
  if (found.ex) return found;
  const once = (getDraft(pid, did)._once || []).find((x) => x.id === eid) || null;
  const prog = S.programs[pid];
  const day = prog?.days.find((d) => d.id === did) || null;
  return { prog, day, i: -1, ex: once, once: !!once };
}
function paintThumbs(root) {
  const imgs = [...(root || document).querySelectorAll('img[data-thumb]')];
  if (!imgs.length || !window.Photos?.getThumb) return;
  for (const img of imgs) {
    Photos.getThumb(img.dataset.thumb).then((rec) => {
      if (!rec?.blob || !img.isConnected) return;
      const url = URL.createObjectURL(rec.blob);
      img.src = url;
      img.onload = () => URL.revokeObjectURL(url);
    }).catch(() => {});
  }
}
function warmProgramImages() {
  if (!LIB || !navigator.serviceWorker) return;
  const urls = [];
  const seen = new Set();
  for (const p of Object.values(S.programs || {})) {
    for (const d of p.days || []) {
      for (const ex of d.exercises || []) {
        const l = libFor(ex);
        if (!l || l.source !== 'free' || !l.images?.length) continue;
        l.images.forEach((_, i) => {
          const u = libImg(l, i);
          if (u && !seen.has(u)) { seen.add(u); urls.push(u); }
        });
      }
    }
  }
  const list = urls.slice(0, 80);
  const sig = list.join('|');
  if (!list.length || sig === warmedPics) return;
  warmedPics = sig;
  navigator.serviceWorker.ready.then((reg) => {
    (reg.active || navigator.serviceWorker.controller)?.postMessage({ type: 'warm-images', urls: list });
  }).catch(() => {});
}
function libRow(l) {
  const mode = libMode?.mode;
  const meta = [l.primary.join(', '), l.equipment, l.level].filter(Boolean).join(' · ');
  const tick = mode === 'add' ? `<input type="checkbox" data-lib-tick="${esc(l.id)}" aria-label="Select ${esc(l.name)}">` : '';
  const link = mode === 'swap' ? `<button class="small-btn" data-act="lib-pick" data-link="1" data-lib="${esc(l.id)}">Link</button>` : '';
  const verb = mode === 'add' ? 'Add' : (mode === 'swap' || mode === 'live-swap') ? 'Swap' : mode === 'gym' ? 'At this gym' : '';
  const edit = l.source === 'custom' && mode === 'add' ? `<button class="small-btn" data-act="ex-custom-edit" data-lib="${esc(l.id)}">Edit</button>` : '';
  return `<div class="row between">${tick}
    <button class="linkish grow" data-act="lib-howto" data-lib="${esc(l.id)}"><b>${esc(l.name)}</b><br><span class="muted small">${esc(meta)}</span></button>
    ${link}${edit}${verb ? `<button class="small-btn primary" data-act="lib-pick" data-lib="${esc(l.id)}">${verb}</button>` : ''}</div>`;
}
function usageLists() {
  const recent = [];
  const seen = new Set();
  const counts = new Map();
  const workouts = [...S.workouts].sort((a, b) => (b.at || b.date || '').localeCompare(a.at || a.date || ''));
  for (const w of workouts) {
    for (const e of w.entries || []) {
      if (!e?.name) continue;
      const k = historyKey(e.name);
      counts.set(k, (counts.get(k) || 0) + 1);
      if (seen.has(k)) continue;
      seen.add(k);
      const item = LIB.items.find((it) => historyKey(it.name) === k || it.key === exKey(e.name));
      if (item) recent.push(item);
    }
  }
  const used = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => LIB.items.find((it) => historyKey(it.name) === k)).filter(Boolean);
  const program = [];
  const have = new Set();
  for (const p of Object.values(S.programs || {})) for (const d of p.days || []) for (const e of d.exercises || []) {
    const item = libFor(e);
    if (item && !have.has(item.id)) { have.add(item.id); program.push(item); }
  }
  return { recent: recent.slice(0, 8), used: used.slice(0, 8), program: program.slice(0, 8), mine: LIB.items.filter((it) => it.source === 'custom').slice(0, 12) };
}
function openLibrary(mode) {
  libMode = mode;
  const titles = { add: 'Add an exercise', swap: 'Swap or link this exercise', 'live-swap': 'Change exercise', gym: 'Add a machine', browse: 'Exercise library' };
  openSheet(titles[mode.mode] || 'Exercise library', '<p class="muted small" id="lib-wait">Loading the exercise library…</p>');
  loadLib().then(() => {
    if (libMode !== mode || !document.getElementById('lib-wait')) return;
    const muscles = [...new Set(LIB.items.flatMap((x) => x.primary))].sort();
    const equip = [...new Set(LIB.items.map((x) => x.equipment).filter(Boolean))].sort();
    const cur = mode.eid ? currentEx(mode.pid, mode.did, mode.eid).ex : null;
    const n = LIB.items.length;
    document.querySelector('.sheet-wrap .sheet-body').innerHTML = `
      ${cur && mode.mode !== 'add' ? `<p class="small">Now: <b>${esc(cur.name)}</b>. ${mode.mode === 'swap' ? '<b>Link</b> keeps your name and adds the how-to. <b>Swap</b> changes the exercise.' : 'This changes the exercise for this workout.'}</p>` : ''}
      ${mode.mode === 'live-swap' ? '<label class="field check-field"><span>Save this swap on the day</span><input type="checkbox" id="swap-remember"></label>' : ''}
      <label class="field" for="lib-q">Search<input id="lib-q" type="search" placeholder="RDL, OHP, pec deck, chest supported row" data-live="lib-q" value="${esc(cur && mode.mode !== 'add' ? libBase(cur.name) : '')}"></label>
      <div class="grid2">
        <label class="field">Muscle<select id="lib-muscle" data-live="lib-q"><option value="">Any</option>${muscles.map((m) => `<option>${esc(m)}</option>`).join('')}</select></label>
        <label class="field">Equipment<select id="lib-equip" data-live="lib-q"><option value="">Any</option>${equip.map((m) => `<option>${esc(m)}</option>`).join('')}</select></label>
      </div>
      <div class="row wrap">
        <button type="button" class="pchip" data-act="lib-kind" aria-pressed="${S.settings.kindJoints ? 'true' : 'false'}">Kind to my joints</button>
        <button type="button" class="pchip" data-act="lib-mine" aria-pressed="${ui.libMine ? 'true' : 'false'}">Mine</button>
      </div>
      <p class="muted small">${esc(Library.GUIDANCE)}</p>
      ${mode.where === 'log' && mode.mode === 'add' ? '<label class="field check-field"><span>Only this workout</span><input type="checkbox" id="lib-once"></label>' : ''}
      <div id="lib-list" class="list"></div>
      ${mode.mode === 'add' ? '<button class="primary" data-act="lib-add-many" id="lib-add-many">Add selected</button>' : ''}
      ${mode.mode === 'add' ? '<label class="btn" for="machine-file">Photograph a machine</label><input id="machine-file" class="sr" type="file" accept="image/*" capture="environment">' : ''}
      <p class="muted small">${n} exercises: free-exercise-db plus the Iron &amp; Eggs pack. Your own exercises are saved on this phone.</p>`;
    drawLib();
    document.getElementById('lib-q')?.focus();
  }, () => { const w = document.getElementById('lib-wait'); if (w) w.textContent = 'Couldn\'t load the exercise library. It needs internet the first time.'; });
}
function drawLib() {
  const box = document.getElementById('lib-list');
  if (!box || !LIB) return;
  const raw = document.getElementById('lib-q')?.value || '';
  const mus = document.getElementById('lib-muscle')?.value;
  const eq = document.getElementById('lib-equip')?.value;
  const opts = { muscle: mus, equipment: eq, kind: !!S.settings.kindJoints, mine: !!ui.libMine };
  const mode = libMode?.mode;
  let html = '';
    const allow = (rows) => (rows || []).filter((l) => (!opts.muscle || l.primary.includes(opts.muscle)) && (!opts.equipment || l.equipment === opts.equipment) && (!opts.kind || Library.worst(l.joints) < 2) && (!opts.mine || l.source === 'custom'));
    if (!raw.trim()) {
    if (mode === 'add') {
      const u = usageLists();
      const section = (title, rows) => (rows.length ? `<p class="muted small grouplabel">${title}</p>${rows.map(libRow).join('')}` : '');
      html = opts.mine ? section('My exercises', allow(u.mine)) : section('Recent', allow(u.recent)) + section('Most used', allow(u.used.filter((x) => !u.recent.includes(x)))) + section('In my programmes', allow(u.program.slice(0, 8))) + section('My exercises', allow(u.mine));
    }
  } else {
    const hits = Library.search(LIB.items, raw, opts);
    html = hits.slice(0, 60).map(libRow).join('')
      + (hits.length > 60 ? `<p class="muted small">${hits.length - 60} more: narrow the search.</p>` : hits.length ? '' : '<p class="muted small">No matches. Create it below, or try fewer words.</p>');
  }
  if (mode === 'add') {
    const typed = raw.trim();
    html += `<button class="ghost" data-act="ex-create">+ Create "${esc(typed || 'a new exercise')}"</button>`;
  }
  box.innerHTML = html;
  for (const id of libMode?.picked || []) {
    const tick = box.querySelector(`[data-lib-tick="${String(id).replace(/"/g, '')}"]`);
    if (tick) tick.checked = true;
  }
}
function openHowTo(l, back) {
  const photo = l.photoId || S.exPhotos?.[l.id] || '';
  const src = l.source === 'pack' ? 'Iron & Eggs pack, written for this app.'
    : l.source === 'custom' ? 'Your exercise, saved on this phone.'
      : 'From free-exercise-db (public domain). Pictures load from GitHub when online.';
  openSheet(l.name, `
    ${l.images?.length ? `<div class="pair">${l.images.map((_, i) => `<figure><img src="${esc(libImg(l, i))}" alt="${esc(l.name)}, ${i ? 'end' : 'start'} position" loading="lazy"><figcaption>${i ? 'End' : 'Start'}</figcaption></figure>`).join('')}</div>` : ''}
    ${photo ? `<img data-thumb="${esc(photo)}" alt="${esc(l.name)}" class="exthumb">` : ''}
    <div class="row wrap">${[l.level, l.equipment, l.mechanic].filter(Boolean).map((x) => chip(x)).join('')}</div>
    ${jointChips(l)}
    <p class="muted small">${esc(Library.GUIDANCE)}</p>
    <p class="small"><b>Works:</b> ${esc((l.primary || []).join(', '))}${l.secondary?.length ? ` <span class="muted">· also ${esc(l.secondary.join(', '))}</span>` : ''}</p>
    ${l.steps?.length ? `<ol class="steps">${l.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
    <button data-act="ex-duplicate" data-lib="${esc(l.id)}">Save a copy to my exercises</button>
    ${back ? `<button class="ghost" data-act="lib-back">‹ Back to the library</button>` : ''}
    <p class="muted small">${esc(src)}</p>`);
  paintThumbs(document.querySelector('.sheet'));
}
function openCreate(prefill = {}) {
  const guessed = Library.guess(prefill.name || '');
  const primary = (Array.isArray(prefill.primary) ? prefill.primary[0] : prefill.primary) || guessed.primary;
  const joints = prefill.joints || guessed.joints;
  const equipment = prefill.equipment || guessed.equipment;
  const type = prefill.type || guessed.type;
  openSheet(prefill.id ? 'Edit exercise' : 'New exercise', `<form id="ex-create-form" class="grid1" autocomplete="off" ${prefill.id ? `data-id="${esc(prefill.id)}"` : ''}>
    <label class="field">Name<input name="name" required maxlength="80" value="${esc(prefill.name || '')}"></label>
    <div class="grid2">
      <label class="field">Muscle<select name="primary">${Library.MUSCLES.map((m) => `<option ${m === primary ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
      <label class="field">Equipment<select name="equipment">${Library.GEAR.map((m) => `<option ${m === equipment ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
    </div>
    <label class="field">Type<select name="type">${[['weight', 'Weight × reps'], ['bodyweight', 'Bodyweight'], ['time', 'Time or hold']].map(([v, label]) => `<option value="${v}" ${type === v ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
    <div class="grid2">${Library.JOINTS.map((a) => `<label class="field">${esc(Library.JOINT_LABEL[a])}<select name="j-${a}">${['ok', 'caution', 'avoid'].map((v) => `<option ${joints[a] === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`).join('')}</div>
    <p class="muted small">${esc(Library.GUIDANCE)}</p>
    <div class="grid2">
      <label class="field">Sets<input name="sets" inputmode="numeric" value="${esc(prefill.sets || guessed.sets || 3)}"></label>
      <label class="field">Reps<input name="reps" value="${esc(prefill.reps || guessed.reps || '8–12')}"></label>
    </div>
    <input type="hidden" name="photoId" value="${esc(prefill.photoId || '')}">
    ${prefill.photoId ? `<img data-thumb="${esc(prefill.photoId)}" alt="" class="exthumb">` : ''}
    <button class="primary" type="submit">Save</button>
    ${prefill.id ? `<button type="button" class="danger" data-act="ex-custom-del" data-lib="${esc(prefill.id)}">Delete from my exercises</button>` : ''}
  </form>`);
  paintThumbs(document.querySelector('.sheet'));
}
function openPlates(kg) {
  const bar = S.settings.barKg || 20;
  const list = S.settings.plates || [];
  const plan = kg ? Library.plates(Number(kg), bar, list) : null;
  openSheet('Plates', `<form id="plate-form" class="grid1" autocomplete="off">
    <label class="field">Weight on the bar (kg)<input name="target" inputmode="decimal" value="${esc(kg || '')}" required></label>
    <label class="field">Bar (kg)<input name="bar" inputmode="decimal" value="${esc(bar)}"></label>
    <label class="field">Plates you have, heaviest first<input name="plates" value="${esc(list.join(', '))}"></label>
    <button class="primary" type="submit">Work it out</button>
    <p id="plate-out">${esc(plan?.text || 'Each side is (weight − bar) ÷ 2. The usual UK set runs 25 down to 1.25 kg.')}</p>
  </form>`);
}
function openGym(pid, did) {
  const cur = currentGym();
  const gyms = S.gyms || [];
  openSheet('Gym', `
    <p class="small">Pick the gym for this workout. A list marked <b>${esc(Library.TYPICAL_NOTE)}</b> is a guess for a commercial gym, not an inventory.</p>
    <div class="list">${gyms.map((g) => `<button type="button" class="linkish" data-act="gym-pick" data-id="${esc(g.id)}" data-pid="${esc(pid || '')}" data-did="${esc(did || '')}"><b>${esc(g.name)}</b>${g.id === cur?.id ? ' <span class="chip good">Current</span>' : ''}${g.typical ? `<br><span class="muted small">${esc(Library.TYPICAL_NOTE)}</span>` : ''}</button>`).join('')}</div>
    ${cur ? gymEditor(cur, pid, did) : ''}`);
}
function gymEditor(g, pid, did) {
  const names = (g.machines || []).map((id) => LIB?.byId.get(id)?.name || id);
  return `<h3>${esc(g.name)}</h3>
    ${g.typical ? `<p class="small">${esc(Library.TYPICAL_NOTE)}. Untick what isn't there, then confirm.</p>` : '<p class="small">This is the list you confirmed.</p>'}
    <div class="list">${Library.GEAR.map((gear) => `<label class="check-field"><span>${esc(gear)}</span><input type="checkbox" data-gear="${esc(gear)}" ${g.gear.includes(gear) ? 'checked' : ''}></label>`).join('')}</div>
    <button type="button" data-act="gym-confirm" data-id="${esc(g.id)}" data-pid="${esc(pid || '')}" data-did="${esc(did || '')}">I've checked this list</button>
    <p class="small">Machines added here: ${names.length ? esc(names.join(', ')) : 'none yet'}.</p>
    <button type="button" data-act="lib-open" data-mode="gym">Add a machine that's here</button>`;
}
function openGymFit(pid, did) {
  const gym = currentGym();
  const prog = S.programs[pid];
  const day = prog?.days.find((d) => d.id === did);
  if (!gym || !day) return;
  const run = () => {
    const rows = day.exercises.map((e) => {
      const known = libFor(e);
      const g = Library.guess(e.name);
      const item = known || { name: e.name, equipment: g.equipment, primary: [g.primary], joints: g.joints, category: g.category };
      return { name: e.name, item, swaps: Cut.swapsFor(e.name) };
    });
    const plan = Library.fitPlan(rows, gym, LIB.items).map((p, i) => ({ ...p, exId: day.exercises[i].id }));
    gymPlan = plan;
    const line = (p, i) => {
      if (!p.replacement) return `<p class="small"><b>${esc(p.name)}</b> — ${p.reason === 'missing' ? 'no match in this kit' : 'keep'}</p>`;
      const why = p.reason === 'missing' ? 'Not in the kit list' : p.reason === 'avoid' ? 'Tagged avoid for a joint' : 'Kinder option. Tick to use it.';
      return `<label class="check-field"><span><b>${esc(p.name)}</b> → ${esc(p.replacement.name)}<br><span class="muted small">${esc(why)}</span></span><input type="checkbox" name="swap" value="${i}" ${p.action === 'swap' ? 'checked' : ''}></label>`;
    };
    openSheet(`Fit ${day.name}`, `<form id="gym-fit-form" class="grid1" data-pid="${esc(pid)}" data-did="${esc(did)}">
      <p class="small">${esc(gym.name)}. ${gym.typical ? esc(Library.TYPICAL_NOTE) + '. ' : ''}The day's muscles stay. Swaps use kit on the list and skip anything tagged avoid.</p>
      ${plan.map(line).join('') || '<p>No exercises on this day.</p>'}
      <label class="check-field"><span>Save the swaps on this day</span><input type="checkbox" name="remember" ${ui.editProgram ? 'checked' : ''}></label>
      <button class="primary" type="submit">Apply</button>
      <p class="muted small">${esc(Library.GUIDANCE)}</p>
    </form>`);
  };
  if (LIB) run(); else loadLib().then(run, () => toast('Couldn\'t load the exercise library'));
}
function openMachineResult() {
  const pick = machinePick;
  if (!pick) return;
  const note = pick.note || 'The phone reads words on the sticker. It works offline after the nutrition-label reader has downloaded once. Stylised logos often don\'t read, so you confirm the match.';
  openSheet('Which machine is this?', `
    <img data-thumb="${esc(pick.photoId)}" alt="The machine you photographed" class="exthumb">
    <p class="small">${esc(note)}</p>
    ${pick.text ? `<p class="muted small">Read: ${esc(String(pick.text).replace(/\s+/g, ' ').slice(0, 180))}</p>` : '<p class="small">No words came off the photo. Name it yourself.</p>'}
    ${(pick.matches || []).map((m) => `<button type="button" data-act="machine-use" data-lib="${esc(m.id)}">Use ${esc(m.name)}</button>`).join('')}
    <button type="button" data-act="machine-create">None of these. Create "${esc(pick.title || 'a new exercise')}"</button>
    ${currentGym() ? '<label class="check-field"><span>This machine is at my current gym</span><input type="checkbox" id="machine-at-gym" checked></label>' : ''}`);
  paintThumbs(document.querySelector('.sheet'));
}
async function onMachineFile(file) {
  const photoId = `mx-${uid()}`;
  try { await Photos.addThumb(photoId, file); } catch { toast('Couldn\'t save the photo'); return; }
  let text = '';
  let note = 'The phone reads words on the sticker. It works offline after the nutrition-label reader has downloaded once. Stylised logos often don\'t read, so you confirm the match.';
  try {
    const read = await Label.readImage(file);
    if (read?.text) text = read.text;
    if (read && read.ok === false && read.error) note = `${read.error} You can still name it.`;
  } catch { /* the form still works */ }
  try { if (!LIB) await loadLib(); } catch { /* suggestions need the library */ }
  const found = LIB ? Library.matchMachineText(text, LIB.items) : { matches: [], title: '' };
  machinePick = { photoId, text, title: found.title || '', matches: found.matches || [], note };
  openMachineResult();
}

function viewTrainHistory() {
  const prs = prSessions();
  const hist = [...S.workouts].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40);
  const recs = records();
  return `
  ${progressCard()}
  ${strengthCard()}
  <section class="card">
    <h2>Sessions <span class="right">${S.workouts.length}</span></h2>
    ${hist.length ? `<div class="list">${hist.map((w) => `<div>
      <div class="row between"><button class="linkish grow" data-act="open-session" data-id="${esc(w.id)}" aria-expanded="${ui.openSession === w.id}"><b>${esc(w.dayName)}</b>${prs.has(w.id) ? ` ${chip('PR', 'good')}` : ''}<br><span class="muted small">${fmtDate(w.date)} ${fmtTime(w.at)}${Number.isFinite(w.sec) ? ` · ${Session.formatClock(w.sec)}` : ''} · ${esc(w.programName || '')}</span></button>
      <button class="icon ghost" data-act="del-workout" data-id="${esc(w.id)}" aria-label="Delete session">✕</button></div>
      ${w.feel || w.note ? `<p class="small">${w.feel ? chip(`Felt: ${FEELS.find(([k]) => k === w.feel)?.[1] || ''}`, w.feel >= 4 ? 'good' : w.feel <= 2 ? 'warn' : '') : ''} ${w.note ? `<span class="muted">${esc(w.note)}</span>` : ''}</p>` : ''}
      ${ui.openSession === w.id ? `<div class="small muted">${(w.entries || []).map((e) => `${esc(e.name)}: ${e.sets.map(setText).join(', ')}${e.note ? ` (${esc(e.note)})` : ''}`).join('<br>') || 'No sets logged.'}</div>` : ''}
    </div>`).join('')}</div>` : '<p class="muted">No sessions yet. Log one in Workout and it shows here.</p>'}
  </section>
  <section class="card">
    <h2>Personal records <span class="right">estimated 1-rep max</span></h2>
    ${recs.length ? `<div class="list">${recs.map((r) => `<button class="linkish row between" data-act="chart-ex" data-v="${esc(historyKey(r.name))}"><span class="grow"><b>${esc(r.name)}</b><br><span class="muted small">${setText(r.set)} · ${fmtDate(r.date)}</span></span><b class="nowrap">${fmtNum(round1(r.e1rm))} kg</b></button>`).join('')}</div><p class="muted small">Tap one to chart it above.</p>` : '<p class="muted">Records appear once you log weight and reps.</p>'}
  </section>`;
}

// ===========================================================================
// FUEL
// ===========================================================================
function viewFuelLog() {
  const d = ui.fuelDate || today();
  const meals = mealsOn(d);
  return `
  ${dateNav('fuel-date', d)}
  <section class="card"><h2>Totals ${isFast(d) ? '<span class="right">fast day</span>' : ''}</h2>${macroBars(macrosOn(d))}${fastButton(d)}</section>
  <div class="grid2">
    <button class="primary" data-act="food-picker">+ Add food</button>
    <button data-act="oneoff">+ One-off meal</button>
  </div>
  <div class="grid2"><button data-act="scan-food">Scan a barcode</button>${photoButton(true)}</div>
  <button data-act="label-open">Read a nutrition label</button>
  ${savedLabelRow()}
  ${girondaBar(d)}
  ${styleMealCards(d)}
  ${presetBar(d)}
  ${quickAdd() ? `<div class="row wrap">${quickAdd()}</div>` : ''}
  <section class="card">
    <h2>Meals · ${d === today() ? 'today' : fmtDate(d)} <span class="right">${meals.length}</span></h2>
    ${meals.length ? `<div class="list">${meals.map((m) => `<div class="row between">
        <button class="linkish grow" data-act="edit-meal" data-id="${esc(m.id)}"><b>${esc(m.name)}</b>${(m.servings ?? 1) !== 1 ? ` <span class="chip">×${fmtNum(m.servings)}</span>` : ''}${m.photoId ? ' <span class="chip" title="Has a photo">photo</span>' : ''}<br><span class="muted small">${esc(m.slot || slotForTime(m.at))} · ${fmtTime(m.at)} · ${macroLine(mealTotals(m))}</span></button>
        <button class="icon ghost" data-act="del-meal" data-id="${esc(m.id)}" aria-label="Delete ${esc(m.name)}">✕</button></div>`).join('')}</div>` : '<p class="muted">Nothing logged for this day.</p>'}
    <button class="ghost" data-act="copy-yesterday" data-date="${d}">Copy meals from the day before</button>
    <p class="muted small">Tap a meal to change servings, macros, time or date.</p>
  </section>`;
}

// ---- Gironda bar: the two maximum-definition meals one tap away. Tap again to take it back off.
// On when Iron & Eggs Classic is on this phone or a Gironda meal has been logged; switch it in Body → Settings.
function girondaBar(d) {
  if (!girondaOn()) return '';
  const meals = mealsOn(d);
  const btns = GIRONDA_MEALS.map(([id, label, sub]) => {
    const f = findFood(id);
    const n = meals.filter((m) => m.ref === id).length;
    return `<button class="gbtn ${n ? 'done' : ''}" data-act="gironda" data-id="${id}" data-date="${d}" aria-pressed="${!!n}">
      <b>${n ? '✓ ' : ''}${label}</b><span class="small">${sub}</span><span class="muted small">${f.kcal} kcal · ${f.p} g protein</span></button>`;
  }).join('');
  const done = GIRONDA_MEALS.filter(([id]) => meals.some((m) => m.ref === id)).length;
  return `<section class="card"><h2>Gironda bar <span class="right">${done}/2 today</span></h2>
    <div class="grid2">${btns}</div>
    <p class="muted small">Maximum definition: steak and eggs, nothing else. Tap a meal to log it, tap again to take it off.</p></section>`;
}

// ---- Quick meals: one tap adds a preset to the day on screen. Edit the presets or add your own.
function presets() {
  if (!Array.isArray(S.mealPresets)) S.mealPresets = DEFAULT_PRESETS.map((p) => ({ ...p }));
  return S.mealPresets;
}
function presetBar(d) {
  const list = presets();
  const meals = mealsOn(d);
  const rows = list.map((p) => {
    const n = meals.filter((m) => m.ref === `preset:${p.id}` || (p.ref && m.ref === p.ref && m.kind === 'preset')).length;
    return `<div class="row">
      <button class="gbtn grow" data-act="preset-log" data-id="${esc(p.id)}" data-date="${esc(d)}">
        <b>${esc(p.name)}</b><span class="small">${p.kcal} kcal · P ${fmtNum(p.p)} · C ${fmtNum(p.c)} · F ${fmtNum(p.f)}</span>
        ${n ? `<span class="muted small">Added ${n} ${n === 1 ? 'time' : 'times'} this day</span>` : ''}
      </button>
      <button class="icon" data-act="preset-edit" data-id="${esc(p.id)}" aria-label="Edit ${esc(p.name)}">✎</button>
    </div>`;
  }).join('');
  return `<section class="card" id="presets-card"><h2>Quick meals <span class="right">tap to add</span></h2>
    ${rows || '<p class="muted small">No presets yet.</p>'}
    <button data-act="preset-add">+ Add a preset</button>
    <p class="muted small">Each tap adds that meal to ${d === today() ? 'today' : fmtDate(d)}. Edit one, or add your own.</p></section>`;
}
function presetForm(p = {}) {
  return `<form id="preset-form" class="grid2" autocomplete="off" data-id="${esc(p.id || '')}">
    <label class="field" style="grid-column:1/-1">Name<input name="name" required maxlength="80" value="${esc(p.name || '')}"></label>
    <label class="field">kcal<input name="kcal" inputmode="decimal" required value="${p.kcal ?? ''}"></label>
    <label class="field">Protein (g)<input name="p" inputmode="decimal" value="${p.p ?? 0}"></label>
    <label class="field">Carbs (g)<input name="c" inputmode="decimal" value="${p.c ?? 0}"></label>
    <label class="field">Fat (g)<input name="f" inputmode="decimal" value="${p.f ?? 0}"></label>
    <button class="primary" style="grid-column:1/-1" type="submit">Save</button>
    ${p.id ? `<button type="button" class="ghost danger" style="grid-column:1/-1" data-act="preset-del" data-id="${esc(p.id)}">Delete this preset</button>` : ''}
  </form>`;
}
function styleMealCards(d) {
  const btn = (meal) => {
    const n = mealsOn(d).filter((m) => m.ref === `${meal.style}:${meal.id}`).length;
    return `<button class="gbtn" data-act="style-log" data-style="${meal.style}" data-id="${esc(meal.id)}" data-date="${esc(d)}">
      <b>${n ? `${n}× ` : ''}${esc(meal.name)}</b>
      <span class="small">${meal.kcal} kcal · P ${fmtNum(meal.p)} · C ${fmtNum(meal.c)} · F ${fmtNum(meal.f)}</span>
      <span class="muted small">${esc(meal.blurb)}</span></button>`;
  };
  const mine = S.myRecipes || [];
  return `<section class="card" id="gironda-extra">
      <h2>Gironda <span class="right">cut</span></h2>
      <p class="muted small">More one-tap plates in the Gironda style, next to the two staples above. Eggs, beef, fish, liver and cottage cheese. The numbers are estimates.</p>
      <div class="grid1">${Meals.GIRONDA.map(btn).join('')}</div>
    </section>
    <section class="card" id="dolce-style">
      <h2>Dolce-style <span class="right">post-cut</span></h2>
      <p class="small">${esc(Meals.CREDIT)}</p>
      <p class="muted small">Quick plates, then twenty recipes with ingredients and a method. Macros are worked out from the ingredient weights.</p>
      <div class="grid1">${Meals.DOLCE.map(btn).join('')}</div>
      ${dolceRecipeList(d)}
    </section>
    <section class="card" id="my-recipes">
      <h2>My recipes <span class="right">one tap after the first</span></h2>
      ${mine.length ? mine.map((r) => {
        const one = Meals.perServing(r);
        return `<div class="row"><button class="gbtn grow" data-act="recipe-log" data-id="${esc(r.id)}" data-date="${esc(d)}"><b>${esc(r.name)}</b><span class="small">1 of ${r.serves} · ${one.kcal} kcal · P ${fmtNum(one.p)} · C ${fmtNum(one.c)} · F ${fmtNum(one.f)}</span></button>
          <button class="icon" data-act="recipe-edit" data-id="${esc(r.id)}" aria-label="Edit ${esc(r.name)}">✎</button></div>`;
      }).join('') : '<p class="muted small">None saved yet. Type one, or photograph a page and fill the numbers once.</p>'}
      <div class="grid2"><button data-act="recipe-new">+ My recipe</button><label class="btn" for="recipe-file">Photograph a recipe</label></div>
      <input id="recipe-file" class="sr" type="file" accept="image/*" capture="environment">
      <p class="muted small">A photo is read for words such as "200 g chicken" or "6 eggs". You still confirm the macros. The picture stays on this phone.</p>
    </section>`;
}
function dolceRecipeList(d) {
  const meal = ui.dolceMeal || 'all';
  const meals = [['all', 'All'], ['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['snack', 'Snack']];
  const list = Meals.DOLCE_RECIPES.filter((r) => meal === 'all' || r.meal === meal);
  const chips = `<div class="chiprow" role="group" aria-label="Meal">${meals.map(([v, label]) => `<button type="button" class="pchip" data-act="dolce-filter" data-v="${v}" aria-pressed="${meal === v}">${label}</button>`).join('')}</div>`;
  const rows = list.map((r) => {
    const one = Meals.perServing(r);
    return `<button class="linkish" data-act="dolce-open" data-id="${esc(r.id)}" data-date="${esc(d)}"><b>${esc(r.name)}</b> <span class="chip good">${esc(r.tag || 'No chopping')}</span><br><span class="muted small">${esc(r.meal)} · ${r.minutes} min · ${one.kcal} kcal · P ${fmtNum(one.p)} · C ${fmtNum(one.c)} · F ${fmtNum(one.f)} · fibre ${fmtNum(one.fi)} g</span></button>`;
  }).join('');
  return `${chips}<div class="list">${rows}</div>`;
}
let dolceCount = 1;
let dolceDate = null;
function openDolceRecipe(id, date) {
  const r = Meals.recipeById(id);
  if (!r) return;
  dolceCount = 1;
  dolceDate = date || ui.fuelDate || today();
  drawDolceRecipe(r);
}
function drawDolceRecipe(r) {
  const one = Meals.perServing(r);
  const n = dolceCount;
  const word = n === 1 ? 'serving' : 'servings';
  openSheet(r.name, `
    <p class="small">${esc(Meals.CREDIT)}</p>
    <p class="muted small">${esc(r.meal)} · makes ${r.serves} · ${r.minutes} min total · <span class="chip good">${esc(r.tag || 'No chopping')}</span></p>
    <p class="small"><b>Per serving:</b> ${one.kcal} kcal · P ${fmtNum(one.p)} g · C ${fmtNum(one.c)} g · F ${fmtNum(one.f)} g · fibre ${fmtNum(one.fi)} g</p>
    <p class="small"><b>Ingredients</b> (whole recipe)</p>
    <ul>${r.lines.map((l) => `<li>${l.grams} g ${esc(l.name)}</li>`).join('')}</ul>
    <p class="small"><b>Method</b></p>
    <ol class="steps">${r.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
    <div class="row">
      <button type="button" class="icon" data-act="dolce-step" data-dir="-1" data-id="${esc(r.id)}" aria-label="Fewer servings">−</button>
      <b class="grow" style="text-align:center">${n} ${word}</b>
      <button type="button" class="icon" data-act="dolce-step" data-dir="1" data-id="${esc(r.id)}" aria-label="More servings">+</button>
    </div>
    <button class="primary" data-act="dolce-log" data-id="${esc(r.id)}">Log ${n} ${word}</button>
    <button data-act="dolce-save" data-id="${esc(r.id)}">Save to My recipes</button>`);
}
function openRecipeForm(prefill = {}) {
  const lines = (prefill.lines || []).map((l) => {
    const bit = Meals.ofGrams(l.id, l.grams);
    return bit ? `${bit.grams} g ${bit.name}` : '';
  }).filter(Boolean).join('\n');
  openSheet(prefill.id ? 'Edit recipe' : 'My recipe', `<form id="recipe-form" class="grid2" autocomplete="off" data-id="${esc(prefill.id || '')}">
    <label class="field" style="grid-column:1/-1">Name<input name="name" required maxlength="80" value="${esc(prefill.name || '')}"></label>
    <label class="field" style="grid-column:1/-1">Servings the whole recipe makes<input name="serves" inputmode="numeric" value="${esc(prefill.serves || 1)}"></label>
    <input type="hidden" name="photoId" value="${esc(prefill.photoId || '')}">
    ${prefill.photoId ? `<img data-thumb="${esc(prefill.photoId)}" alt="Recipe photo" class="exthumb" style="grid-column:1/-1">` : ''}
    <label class="field" style="grid-column:1/-1">Ingredients, one per line<textarea id="recipe-lines" name="lines" rows="5" placeholder="200 g chicken&#10;150 g quinoa&#10;6 eggs">${esc(prefill.lineText || lines)}</textarea></label>
    <p id="recipe-calc" class="small" style="grid-column:1/-1"></p>
    <label class="field">kcal for the whole recipe<input name="kcal" inputmode="decimal" required value="${prefill.kcal ?? ''}"></label>
    <label class="field">Protein (g)<input name="p" inputmode="decimal" value="${prefill.p ?? ''}"></label>
    <label class="field">Carbs (g)<input name="c" inputmode="decimal" value="${prefill.c ?? ''}"></label>
    <label class="field">Fat (g)<input name="f" inputmode="decimal" value="${prefill.f ?? ''}"></label>
    <button class="primary" style="grid-column:1/-1" type="submit">Save recipe</button>
    ${prefill.id ? `<button type="button" class="ghost danger" style="grid-column:1/-1" data-act="recipe-del" data-id="${esc(prefill.id)}">Delete this recipe</button>` : ''}
    <p class="muted small" style="grid-column:1/-1">Logging later adds one serving. An egg is 50 g in the estimate. Unrecognised lines are left for you to type as macros.</p>
  </form>`);
  paintRecipeCalc();
  paintThumbs(document.querySelector('.sheet'));
}
function paintRecipeCalc() {
  const box = document.getElementById('recipe-lines');
  const out = document.getElementById('recipe-calc');
  if (!box || !out) return;
  const parsed = Meals.parseRecipeText(box.value);
  const missed = parsed.missed.length ? ` Not used: ${parsed.missed.slice(0, 3).join('; ')}.` : '';
  out.textContent = parsed.lines.length ? `From the lines: ${parsed.kcal} kcal · P ${fmtNum(parsed.p)} · C ${fmtNum(parsed.c)} · F ${fmtNum(parsed.f)}.${missed}` : (box.value.trim() ? `No ingredient lines recognised.${missed}` : 'Type ingredients to estimate the macros, or enter the numbers yourself.');
  if (parsed.lines.length) {
    const form = box.form;
    for (const k of ['kcal', 'p', 'c', 'f']) {
      const input = form.elements[k];
      if (input && !input.dataset.touched) input.value = parsed[k];
    }
  }
}
function styleById(style, id) {
  const list = style === 'dolce' ? Meals.DOLCE : Meals.GIRONDA;
  return list.find((m) => m.id === id) || null;
}
function logStyleMeal(meal, d) {
  const at = nowOn(d);
  S.meals.push({ id: uid(), date: d, at, name: meal.name, kcal: meal.kcal, p: meal.p, c: meal.c, f: meal.f, servings: 1, ref: `${meal.style}:${meal.id}`, kind: meal.style, slot: slotForTime(at) });
}
function logRecipe(r, d) {
  const one = Meals.perServing(r);
  const at = nowOn(d);
  S.meals.push({ id: uid(), date: d, at, name: r.name, kcal: one.kcal, p: one.p, c: one.c, f: one.f, servings: 1, ref: `recipe:${r.id}`, kind: 'recipe', slot: slotForTime(at) });
}
async function onRecipeFile(file) {
  const photoId = `rp-${uid()}`;
  try { await Photos.addThumb(photoId, file); } catch { toast('Couldn\'t save the photo'); return; }
  let text = '';
  try {
    const read = await Label.readImage(file);
    if (read?.text) text = read.text;
  } catch { /* the form still opens */ }
  const parsed = Meals.parseRecipeText(text);
  const title = String(text || '').split(/\n/).map((l) => l.trim()).find((l) => /[A-Za-z]{4}/.test(l) && l.length < 60) || '';
  openRecipeForm({ name: title.slice(0, 80), photoId, lineText: text, kcal: parsed.kcal, p: parsed.p, c: parsed.c, f: parsed.f, lines: parsed.lines });
}
function logPreset(p, d) {
  const at = nowOn(d);
  S.meals.push({
    id: uid(), date: d, at, name: p.name, kcal: p.kcal, p: p.p, c: p.c, f: p.f, servings: 1,
    ref: p.ref || `preset:${p.id}`, kind: 'preset', slot: slotForTime(at),
  });
}

// ---- fast days: a day on purpose with nothing (or very little) eaten, so the adaptive target counts it
function fastButton(d) {
  if (mealsOn(d).length && !isFast(d)) return '';
  return `<button class="small-btn" data-act="fast-toggle" data-date="${d}" aria-pressed="${isFast(d)}">${isFast(d) ? '✓ Fast day' : 'Mark as a fast day'}</button>`;
}

// ---- logging from a photo (photos.js stores it; foodai.js asks Claude when there's an API key)
function photoButton(inline) {
  return `<label class="btn ${inline ? '' : 'wide'}" for="meal-photo-in">Photo of food or label</label><input id="meal-photo-in" type="file" accept="image/*" capture="environment" class="sr">`;
}
let photoState = null; // { rec, url, status: 'ready'|'loading'|'done'|'error', items, notes, kind, error, note, used }
function openPhotoLog(rec) {
  photoState = { rec, url: URL.createObjectURL(rec.blob), status: 'ready', items: [], notes: '', kind: '', error: '', note: '' };
  drawPhoto();
}
const CONF = { high: ['sure', 'good'], medium: ['estimate', ''], low: ['rough guess', 'warn'] };
function drawPhoto() {
  const ps = photoState;
  if (!ps) return;
  const hasKey = FoodAI.ready();
  const slot = document.getElementById('ph-slot')?.value || slotForTime(new Date().toISOString());
  const rows = ps.items.map((it, i) => `<div class="excard phrow">
      <div class="row between"><input value="${esc(it.name)}" aria-label="Food ${i + 1} name" data-ph="${i}|name" class="grow">
        <button class="icon ghost" data-act="ph-del" data-i="${i}" aria-label="Remove ${esc(it.name)}">✕</button></div>
      <div class="phnums">
        <label class="field">grams<input inputmode="decimal" value="${fmtNum(it.grams)}" data-ph="${i}|grams" aria-label="${esc(it.name)} grams"></label>
        <label class="field">kcal<input inputmode="decimal" value="${fmtNum(it.kcal)}" data-ph="${i}|kcal" aria-label="${esc(it.name)} calories"></label>
        <label class="field">protein<input inputmode="decimal" value="${fmtNum(it.p)}" data-ph="${i}|p" aria-label="${esc(it.name)} protein"></label>
        <label class="field">carbs<input inputmode="decimal" value="${fmtNum(it.c)}" data-ph="${i}|c" aria-label="${esc(it.name)} carbs"></label>
        <label class="field">fat<input inputmode="decimal" value="${fmtNum(it.f)}" data-ph="${i}|f" aria-label="${esc(it.name)} fat"></label>
      </div>
      ${it.confidence ? `<span class="small">${chip(CONF[it.confidence][0], CONF[it.confidence][1])}</span>` : ''}
    </div>`).join('');
  const tot = ps.items.reduce((t, it) => ({ kcal: t.kcal + (it.kcal || 0), p: t.p + (it.p || 0), c: t.c + (it.c || 0), f: t.f + (it.f || 0) }), { kcal: 0, p: 0, c: 0, f: 0 });
  const html = `
    <img class="phprev" src="${ps.url}" alt="Your photo">
    ${ps.status === 'ready' || ps.status === 'error' ? `
      <label class="field">Anything the photo doesn't show? (optional)<textarea id="ph-note" placeholder="e.g. cooked in 1 tbsp butter, 250 g steak, half eaten">${esc(ps.note)}</textarea></label>
      ${ps.error ? `<p class="small warn-text">${esc(ps.error)}</p>` : ''}
      ${hasKey ? `<button class="primary" data-act="ph-ai">Work it out with ${FoodAI.providerName()}</button>` : '<p class="muted small">To have AI work out the food and its calories from the photo, add a Gemini (free) or Anthropic API key in Body → Settings.</p>'}
      <button data-act="ph-manual">Enter it myself</button>` : ''}
    ${ps.status === 'loading' ? '<p class="small">Reading the photo… this takes a few seconds.</p>' : ''}
    ${ps.status === 'done' ? `
      ${ps.kind === 'not_food' || !ps.items.length ? '<p class="small">No food found in this photo. Add it yourself below.</p>' : ''}
      ${ps.notes ? `<p class="small tip">${esc(ps.notes)}</p>` : ''}
      ${ps.left != null ? `<p class="muted small">${ps.left} free photo${ps.left === 1 ? '' : 's'} left today.</p>` : ''}
      ${rows}
      <button class="small-btn" data-act="ph-add-row">+ Add an item</button>
      ${ps.items.length ? `<p class="small"><b>Total:</b> ${macroLine(tot)}</p>` : ''}
      ${slotSelect('ph-slot', slot)}
      <button class="primary" data-act="ph-save" ${ps.items.length ? '' : 'disabled'}>Add ${ps.items.length} item${ps.items.length === 1 ? '' : 's'} to the log</button>
      <p class="muted small">Estimates from the photo: change any number before adding. Changing grams scales that item's calories and macros.</p>` : ''}`;
  const body = document.querySelector('.sheet-wrap .sheet-body');
  if (body && document.querySelector('.sheet-wrap [aria-label="Log from a photo"]')) body.innerHTML = html;
  else openSheet('Log from a photo', html);
}
async function photoAI() {
  const ps = photoState;
  ps.note = document.getElementById('ph-note')?.value || '';
  Object.assign(ps, { status: 'loading', error: '' });
  drawPhoto();
  const res = await FoodAI.analyse(ps.rec.blob, ps.note);
  if (photoState !== ps) return;
  if (!res.ok) { Object.assign(ps, { status: 'error', error: res.error }); drawPhoto(); return; }
  Object.assign(ps, { status: 'done', kind: res.result.kind, notes: res.result.notes || '', items: res.result.items, left: res.left ?? null });
  drawPhoto();
}
async function showMealPhoto(id) {
  try {
    const rec = await Photos.get(id);
    const img = document.getElementById('meal-photo');
    if (rec && img) { const u = URL.createObjectURL(rec.blob); img.src = u; img.hidden = false; img.onload = () => URL.revokeObjectURL(u); }
  } catch { /* photos unavailable */ }
}
// A meal photo is deleted with the last meal that uses it.
function dropPhotoIfUnused(id) {
  if (id && !S.meals.some((m) => m.photoId === id)) Photos.remove(id).catch(() => {});
}

function recipeCard(rcp) {
  const open = ui.openRecipe === rcp.id;
  const prep = PREP[rcp.id];
  const checks = ui.ingChecks[rcp.id] || {};
  const time = prep ? prep[0] + prep[1] : null;
  return `<article class="rcard">
    <div class="rhead">
      <div class="row between wrap"><span class="chip meal-${esc((rcp.meal || '').toLowerCase())}">${esc(rcp.meal || 'Food')}</span>
        <span class="muted small">${time ? `⏱ ${time} min · ` : ''}${rcp.serves > 1 ? `serves ${rcp.serves}` : '1 serving'}</span></div>
      <h3>${esc(rcp.name)}</h3>
      ${rcp.tags ? `<div class="row wrap tags">${rcp.tags.split('').map((t) => `<span class="tag">${esc(TAG_NAMES[t] || t)}</span>`).join('')}</div>` : ''}
    </div>
    ${macroChips(rcp)}
    ${rcp.note ? `<p class="small accent">${esc(rcp.note)}</p>` : ''}
    ${rcp.ingredients?.length || prep || rcp.method ? `<button class="ghost howto" data-act="open-recipe" data-id="${esc(rcp.id)}" aria-expanded="${open}">${open ? 'Hide method' : 'Ingredients & method'} ${open ? '▴' : '▾'}</button>` : ''}
    ${open ? `<div class="rbody">
      ${rcp.ingredients?.length ? `<p class="rlabel">Ingredients${rcp.serves > 1 ? ` (makes ${rcp.serves})` : ''}</p>
      <div class="ings">${rcp.ingredients.map((x, i) => `<button class="check" role="checkbox" aria-checked="${!!checks[i]}" data-act="ing-tick" data-id="${esc(rcp.id)}" data-i="${i}"><span class="box" aria-hidden="true">${checks[i] ? '✓' : ''}</span><span class="${checks[i] ? 'struck' : ''}">${esc(x)}</span></button>`).join('')}</div>` : ''}
      ${prep ? `<p class="rlabel">Method <span class="muted small">· prep ${prep[0]} min${prep[1] ? ` · cook ${prep[1]} min` : ''}</span></p>
      <ol class="steps">${prep[2].map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
      ${prep[3] ? `<p class="small tip">💡 ${esc(prep[3])}</p>` : ''}` : rcp.method ? `<p class="small">${esc(rcp.method)}</p>` : ''}
    </div>` : ''}
    <div class="row wrap rfoot">
      <button class="small-btn primary" data-act="pick-food" data-id="${esc(rcp.id)}">Log it…</button>
      ${rcp.mine ? `<button class="small-btn" data-act="edit-myfood" data-id="${esc(rcp.id)}">Edit</button>` : ''}</div>
  </article>`;
}

function filteredFoods() {
  const f = ui.recipeFilter, q = ui.recipeQuery.trim().toLowerCase();
  return foodLibrary().filter((x) => {
    if (f === 'Staples' && x.kind !== 'staple') return false;
    if (f === 'My foods' && x.kind !== 'mine') return false;
    if (MEAL_TYPES.includes(f) && x.meal !== f) return false;
    if (f === 'High protein' && !(x.p >= 25 && mealKcal(x) <= 450)) return false;
    if (f === 'All' && x.kind === 'staple') return false;
    return !q || x.name.toLowerCase().includes(q) || (x.ingredients || []).some((i) => i.toLowerCase().includes(q));
  });
}

function viewFuelRecipes() {
  const filters = ['All', 'High protein', 'Breakfast', 'Lunch', 'Dinner', 'Snack', 'Dressing', 'Juice', 'Staples', 'My foods'];
  return `
  <section class="card">
    <label class="field" for="recipe-q">Search recipes and ingredients<input id="recipe-q" type="search" value="${esc(ui.recipeQuery)}" placeholder="e.g. chicken, salmon, oat" data-live="recipe-q"></label>
    <div class="chiprow">${filters.map((x) => `<button class="pchip" data-act="recipe-filter" data-v="${esc(x)}" aria-pressed="${ui.recipeFilter === x}">${esc(x)}</button>`).join('')}</div>
    <p class="muted small">Dolce Diet recipes from <i>Living Lean</i>. Macros are per-serving estimates from the ingredients as written.</p>
  </section>
  <div class="rgrid">${filteredFoods().map(recipeCard).join('') || '<section class="card"><p class="muted">No matches.</p></section>'}</div>
  <button data-act="new-myfood">+ Create my own food or recipe</button>`;
}

// ===========================================================================
// BODY
// ===========================================================================
// 7-day trend: the average of weigh-ins in the 7 days ending on `end`, and how that average moved over the previous 7 days.
function weightTrend(d = today()) {
  const list = weightsSorted();
  if (!list.length) return { value: null, change: null, end: null };
  const end = avgWeight(d, 7) != null ? d : list[list.length - 1].date;
  const value = avgWeight(end, 7);
  const prev = avgWeight(addDays(end, -7), 7);
  return { value, change: value != null && prev != null ? value - prev : null, end };
}
function fmtDeltaKg(n) {
  if (n == null || Number.isNaN(n)) return '—';
  const v = round1(n);
  if (Math.abs(v) < 0.05) return '0';
  return `${v > 0 ? '+' : '−'}${fmtNum(Math.abs(v))}`;
}
function weightChart(points) {
  if (points.length < 2) return '';
  const trend = points.map((p) => ({ date: p.date, v: avgWeight(p.date, 7) })).filter((p) => p.v != null);
  const W = 340, H = 190, L = 42, R = 14, T = 16, B = 30;
  const t0 = parseDate(points[0].date).getTime(), t1 = parseDate(points[points.length - 1].date).getTime();
  const vals = [...points.map((p) => Number(p.kg)), ...trend.map((p) => p.v)];
  const ticks = niceTicks(Math.min(...vals), Math.max(...vals));
  const lo = ticks[0], hi = ticks[ticks.length - 1];
  const X = (date) => (t1 === t0 ? L + (W - L - R) / 2 : L + ((parseDate(date).getTime() - t0) / (t1 - t0)) * (W - L - R));
  const Y = (v) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
  const line = (pts, y) => pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.date).toFixed(1)} ${Y(y(p)).toFixed(1)}`).join('');
  const short = (date) => { const x = parseDate(date); return `${x.getDate()} ${MON[x.getMonth()]}`; };
  const last = trend[trend.length - 1];
  return `<svg class="liftchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weigh-ins and a 7-day average${last ? `, now ${fmtNum(round1(last.v))} kg` : ''}">
    ${ticks.map((t) => `<line x1="${L}" x2="${W - R}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" class="grid"/><text x="${L - 6}" y="${(Y(t) + 4).toFixed(1)}" text-anchor="end" class="tick">${fmtNum(t)}</text>`).join('')}
    <text x="${L}" y="${H - 8}" class="tick">${short(points[0].date)}</text><text x="${W - R}" y="${H - 8}" text-anchor="end" class="tick">${short(points[points.length - 1].date)}</text>
    <path d="${line(points, (p) => Number(p.kg))}" class="series"/>
    ${trend.length > 1 ? `<path d="${line(trend, (p) => p.v)}" class="trend"/>` : ''}
    ${points.map((p) => `<circle cx="${X(p.date).toFixed(1)}" cy="${Y(Number(p.kg)).toFixed(1)}" r="3.5" class="dot"><title>${fmtDate(p.date)}: ${fmtNum(p.kg)} kg</title></circle>`).join('')}
  </svg>`;
}
function viewBodyWeight() {
  const d = today();
  const st = S.settings;
  const list = weightsSorted();
  const lw = list[list.length - 1];
  const start = st.startWeight ?? list[0]?.kg ?? null;
  const avg7 = avgWeight(d, 7);
  const trend = weightTrend(d);
  const lost = start != null && lw ? start - lw.kg : null;
  const toGo = lw && st.target ? lw.kg - st.target : null;
  const pct = start != null && st.target && start !== st.target && lw ? Math.max(0, Math.min(1, (start - lw.kg) / (start - st.target))) : 0;
  const recent = list.filter((x) => x.date >= addDays(d, -59));
  const trendLine = trend.value == null
    ? 'Log a weigh-in to see the 7-day trend.'
    : `7-day trend <b id="weight-trend-value">${fmtNum(round1(trend.value))} kg</b>${trend.end !== d ? ` <span class="muted">on ${fmtDate(trend.end)}</span>` : ''}${trend.change == null ? '. Another week of weigh-ins shows the change.' : ` · <b id="weight-trend-change">${fmtDeltaKg(trend.change)} kg</b> over the last 7 days`}`;
  return `
  <section class="card" id="weight-card">
    <h2>Weight</h2>
    <div class="stats">
      <div class="stat"><b>${lw ? fmtNum(lw.kg) : '—'}</b><span>latest kg</span></div>
      <div class="stat"><b>${avg7 ? fmtNum(round1(avg7)) : '—'}</b><span>7-day avg</span></div>
      <div class="stat"><b>${lost != null ? `${lost >= 0 ? '−' : '+'}${fmtNum(round1(Math.abs(lost)))}` : '—'}</b><span>since start</span></div>
      <div class="stat"><b>${toGo != null ? fmtNum(round1(Math.max(0, toGo))) : '—'}</b><span>kg to ${fmtNum(st.target)}</span></div>
    </div>
    ${start != null && lw ? `${bar(pct, 1, 'good')}<p class="muted small">${Math.round(pct * 100)}% of the way from ${fmtNum(start)} kg to ${fmtNum(st.target)} kg</p>` : ''}
    <p class="small" id="weight-trend">${trendLine}</p>
    ${weightChart(recent)}
    ${recent.length > 1 ? '<p class="muted small chart-legend"><i class="swatch raw"></i> Weigh-ins <i class="swatch trend"></i> 7-day average</p>' : ''}
    <form id="weight-form" class="grid2" autocomplete="off">
      <label class="field">Weight (kg)<input name="kg" inputmode="decimal" required></label>
      <label class="field">Date<input name="date" type="date" value="${d}" max="${d}" required></label>
      <button class="primary" style="grid-column:1/-1" type="submit">Save weigh-in</button>
    </form>
  </section>
  ${adaptCard(adaptive(), 'body')}
  <section class="card">
    <h2>Weigh-ins <span class="right">${list.length}</span></h2>
    ${list.length ? `<div class="list">${[...list].reverse().slice(0, 30).map((w) => `<div class="row between"><span class="grow">${fmtDate(w.date)}</span><b>${fmtNum(w.kg)} kg</b><button class="icon ghost" data-act="del-weight" data-date="${esc(w.date)}" aria-label="Delete weigh-in for ${fmtDate(w.date)}">✕</button></div>`).join('')}</div>` : '<p class="muted">No weigh-ins yet.</p>'}
  </section>`;
}

// US Navy body-fat estimate from height, waist and neck (and hips for women), all in cm.
function navyBodyFat(m) {
  const h = S.settings.heightCm;
  if (!h || !m.waist || !m.neck) return null;
  if (S.settings.sex === 'female') {
    if (!m.hips || m.waist + m.hips <= m.neck) return null;
    return round1(495 / (1.29579 - 0.35004 * Math.log10(m.waist + m.hips - m.neck) + 0.22100 * Math.log10(h)) - 450);
  }
  if (m.waist <= m.neck) return null;
  return round1(495 / (1.0324 - 0.19077 * Math.log10(m.waist - m.neck) + 0.15456 * Math.log10(h)) - 450);
}

// ---- progress photos (photos.js): front, side and back, first next to latest
const POSES = ['front', 'side', 'back'];
let photoUrls = [];
let photoCache = [];
function photoCaption(p) {
  const day = Cut.cutDay(p.date, Cut.startDate(S.settings));
  const kg = Cut.weightOn(S.weights, p.date);
  return `${cap(p.pose)} · Day ${day || '—'} · ${kg == null ? 'no weigh-in' : `${fmtNum(kg)} kg`} · ${fmtDate(p.date)}`;
}
function paintCompare() {
  const before = document.getElementById('compare-before');
  const after = document.getElementById('compare-after');
  const imgB = document.getElementById('compare-img-before');
  const imgA = document.getElementById('compare-img-after');
  const range = document.getElementById('compare-range');
  if (!before || !imgB || !imgA) return;
  const b = photoCache.find((p) => p.id === before.value);
  const a = photoCache.find((p) => p.id === after.value);
  if (b?.url) { imgB.src = b.url; const capB = document.getElementById('compare-cap-before'); if (capB) capB.textContent = `Before · ${photoCaption(b)}`; }
  if (a?.url) { imgA.src = a.url; const capA = document.getElementById('compare-cap-after'); if (capA) capA.textContent = `After · ${photoCaption(a)}`; }
  imgB.style.clipPath = `inset(0 ${100 - Number(range?.value ?? 50)}% 0 0)`;
}
function photosCard() {
  return `<section class="card" id="photos-card"><h2>Progress photos <span class="right">every 2–4 weeks</span></h2>
    <label class="field">Date of the photo<input id="photo-date" type="date" value="${today()}" max="${today()}"></label>
    <div class="grid3">${POSES.map((pose) => `<div class="grid1">
      <label class="btn">Take ${pose}<input type="file" accept="image/*" capture="environment" class="sr photo-in" data-pose="${pose}" aria-label="Take a ${pose} photo"></label>
      <label class="btn">Upload ${pose}<input type="file" accept="image/*" class="sr photo-in" data-pose="${pose}" aria-label="Upload a ${pose} photo"></label>
    </div>`).join('')}</div>
    <div id="photo-grid"><p class="muted small">Loading…</p></div>
    <p class="muted small">Same light, same place, same time of day. The picture stays on this phone. A backup keeps the date and the pose, not the file.</p></section>`;
}
async function fillPhotos() {
  const grid = document.getElementById('photo-grid');
  if (!grid) return;
  let all;
  try { all = (await Photos.all()).filter((p) => POSES.includes(p.pose)); } catch { grid.innerHTML = '<p class="muted small">Photos aren\'t available in this browser.</p>'; return; }
  if (!document.getElementById('photo-grid')) return;
  for (const u of photoUrls) URL.revokeObjectURL(u);
  photoUrls = [];
  const known = new Set((S.photos || []).map((p) => p.id));
  const extra = all.filter((p) => !known.has(p.id));
  if (extra.length) {
    S.photos = Cut.cleanPhotos([...(S.photos || []), ...extra.map((p) => ({ id: p.id, date: p.date, pose: p.pose, at: p.at }))]);
    save();
  }
  if (!all.length) { photoCache = []; grid.innerHTML = '<p class="muted small">No photos yet. Take your first set today.</p>'; return; }
  photoCache = all.map((p) => { const url = URL.createObjectURL(p.blob); photoUrls.push(url); return { ...p, url }; });
  const img = (p) => { const hit = photoCache.find((x) => x.id === p.id); return `<figure><img src="${hit?.url || ''}" alt="${p.pose} photo, ${fmtDate(p.date)}"><figcaption>${esc(photoCaption(p))} <button class="icon ghost" data-act="photo-del" data-id="${esc(p.id)}" aria-label="Delete ${p.pose} photo from ${fmtDate(p.date)}">✕</button></figcaption></figure>`; };
  const rows = POSES.map((pose) => {
    const ps = all.filter((p) => p.pose === pose).sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at));
    if (!ps.length) return '';
    const f = ps[0], l = ps[ps.length - 1];
    const shown = ui.photoAll === pose ? ps : f === l ? [f] : [f, l];
    return `<div class="photo-row"><div class="row between"><b class="small">${cap(pose)}${ps.length > 1 ? ` <span class="muted">· first and latest, ${daysBetween(f.date, l.date)} days apart</span>` : ''}</b>
      ${ps.length > 2 ? `<button class="small-btn ghost" data-act="photo-all" data-v="${pose}">${ui.photoAll === pose ? 'Show less' : `All ${ps.length}`}</button>` : ''}</div>
      <div class="pair">${shown.map(img).join('')}</div></div>`;
  }).join('');
  const sorted = [...photoCache].sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at));
  const opts = (pick) => sorted.map((p) => `<option value="${esc(p.id)}" ${p.id === pick ? 'selected' : ''}>${esc(photoCaption(p))}</option>`).join('');
  const compare = sorted.length < 2 ? '' : `<div id="photo-compare">
    <h3>Before and after</h3>
    <label class="field">Before<select id="compare-before">${opts(sorted[0].id)}</select></label>
    <label class="field">After<select id="compare-after">${opts(sorted[sorted.length - 1].id)}</select></label>
    <div class="compare">
      <img id="compare-img-after" alt="Later photo">
      <img id="compare-img-before" alt="Earlier photo">
      <input id="compare-range" type="range" min="0" max="100" value="50" aria-label="Before and after">
    </div>
    <p class="small" id="compare-cap-before"></p>
    <p class="small" id="compare-cap-after"></p>
  </div>`;
  grid.innerHTML = rows + compare;
  paintCompare();
}

function viewBodyMeasure() {
  const meas = [...S.measurements].sort((a, b) => b.date.localeCompare(a.date));
  const first = meas[meas.length - 1];
  const last = meas[0];
  const bf = last ? navyBodyFat(last) : null;
  const waists = [...meas].reverse().filter((m) => m.waist != null).map((m) => m.waist);
  return `
  <section class="card">
    <h2>Measurements (cm)</h2>
    ${last ? `<div class="stats">
      ${MEASURES.filter((m) => last[m] != null).map((m) => {
        const d = first && first !== last && first[m] != null ? round1(last[m] - first[m]) : null;
        return `<div class="stat"><b>${fmtNum(last[m])}</b><span>${cap(m)}${d !== null ? ` · ${d > 0 ? '+' : ''}${fmtNum(d)}` : ''}</span></div>`;
      }).join('')}
      ${bf !== null ? `<div class="stat"><b>${fmtNum(bf)}%</b><span>Body fat (Navy est.)</span></div>` : ''}
    </div>
    ${waists.length > 1 ? `<p class="muted small">Waist trend</p>${spark(waists)}` : ''}
    <p class="muted small">Changes are since your first entry (${fmtDate(first.date)}).${S.settings.heightCm ? '' : ` Add your height in Body → Settings for a body-fat estimate from waist and neck${S.settings.sex === 'female' ? ' and hips' : ''}.`}</p>` : ''}
    <form id="meas-form" class="grid3" autocomplete="off">
      ${MEASURES.map((m) => `<label class="field">${cap(m)}<input name="${m}" inputmode="decimal" placeholder="${last?.[m] ?? ''}"></label>`).join('')}
      <label class="field" style="grid-column:1/-1">Date<input name="date" type="date" value="${today()}" max="${today()}"></label>
      <button class="primary" style="grid-column:1/-1" type="submit">Save measurements</button>
    </form>
    <p class="muted small">Measure weekly, same time of day, tape level and snug. Waist at the navel; neck just below the Adam's apple; arms and thighs at the widest point.</p>
  </section>
  <section class="card">
    <h2>History <span class="right">${meas.length}</span></h2>
    ${meas.length ? `<div class="list">${meas.slice(0, 20).map((x) => `<div class="row between"><span class="grow"><b>${fmtDate(x.date)}</b><br><span class="muted small">${MEASURES.filter((m) => x[m] != null).map((m) => `${m} ${fmtNum(x[m])}`).join(' · ')}${navyBodyFat(x) !== null ? ` · ${fmtNum(navyBodyFat(x))}% BF` : ''}</span></span>
      <button class="icon ghost" data-act="del-meas" data-date="${esc(x.date)}" aria-label="Delete measurements for ${fmtDate(x.date)}">✕</button></div>`).join('')}</div>` : '<p class="muted">No measurements yet.</p>'}
  </section>
  ${photosCard()}`;
}

function fmtUpload(iso) {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return 'No upload yet.';
  return `Last upload ${fmtTime(iso)}, ${d.getDate()} ${MON[d.getMonth()]}.`;
}
// The Drive backup has entries this log lacks: usually the app was opened in another browser or on another phone.
function driveAhead(d) {
  if (!d.ahead) return '';
  const { sessions: n, other: m } = d.ahead, what = [n && `${n} session${n === 1 ? '' : 's'}`, m && `${m} other entr${m === 1 ? 'y' : 'ies'}`].filter(Boolean).join(' and ');
  return `<p class="warn-text small" role="alert"><b>Backup paused.</b> Your Drive backup has ${what} that this log doesn't, so it hasn't been replaced. You may have logged in another browser or on another phone.</p>
    <button class="primary" data-act="drive-combine">Add them to this log</button>
    <button data-act="drive-separate">Keep both, in separate backups</button>`;
}
function driveCard() {
  const d = (typeof Drive !== 'undefined' && Drive.status) ? Drive.status() : { available: false, enabled: false };
  const note = `<p class="muted small">Send one manual backup first, so you already have a copy. Android recommended. Your data goes only to your own Drive; the app can only see files it created.</p>`;
  if (!d.available) {
    return `<section class="card">
    <h2>Google Drive</h2>
    <label class="field check-field"><span>Auto-save to Google Drive</span><input type="checkbox" id="drive-toggle" disabled></label>
    <p class="muted small">Auto-save to Google Drive isn't available in this copy of the app yet.</p>
    ${note}
  </section>`;
  }
  let head = 'On.';
  if (!d.enabled) head = 'Off.';
  else if (d.busy) head = 'Uploading…';
  else if (d.needsReconnect || d.error === 'reconnect') head = 'Reconnect Drive to keep saving.';
  else if (d.ahead) head = 'Paused.';
  else if (d.pending && d.error === 'offline') head = 'Pending — offline, will retry when you are back online.';
  else if (d.pending) head = 'Pending — will retry.';
  else if (d.error === 'auth') head = 'Drive didn\'t connect.';
  else if (d.error === 'http') head = 'Couldn\'t reach Drive. Will retry.';
  else if (d.error === 'empty' && S.settings.lastDriveCount) head = 'The log is empty, so it wasn\'t sent.';
  else if (d.error === 'empty') head = 'Nothing to back up yet.';
  else if (d.connected) head = 'Connected.';
  const extra = !d.enabled && !d.lastUpload ? '' : ` ${fmtUpload(d.lastUpload)}`;
  const line = `${head}${extra}`;
  return `<section class="card">
    <h2>Google Drive</h2>
    <label class="field check-field"><span>Auto-save to Google Drive</span><input type="checkbox" id="drive-toggle" ${d.enabled ? 'checked' : ''}></label>
    <p class="small" id="drive-status">${line}</p>
    ${driveAhead(d)}
    ${d.newSet ? `<p class="warn-text small">Your earlier backup file wasn't found in this Google account, so a new set was started on ${fmtDate(d.newSet)}. If you have more than one Google account, the older backups are in the other one.</p><button data-act="drive-newset">OK</button>` : ''}
    ${d.shrink ? `<p class="warn-text small">This log has fewer records than the last Drive upload (more than 30% smaller), so it wasn't sent. Upload it only if you meant to delete that much.</p>
    <button data-act="drive-shrink">Upload this smaller log</button>` : ''}
    <div class="grid2"><button data-act="drive-now" ${d.enabled ? '' : 'disabled'}>Upload now</button><button data-act="drive-reconnect" ${d.enabled ? '' : 'disabled'}${d.needsReconnect ? ' class="primary"' : ''}>Reconnect Drive</button></div>
    ${note}
  </section>`;
}

function viewBodySettings() {
  const st = S.settings;
  const iron = ironData();
  return `
  <section class="card">
    <h2>Daily targets</h2>
    <form id="targets-form" class="grid2" autocomplete="off">
      <label class="field">Calories (kcal)<input name="kcalGoal" inputmode="numeric" value="${st.kcalGoal}" required></label>
      <label class="field">Protein (g)<input name="proteinGoal" inputmode="numeric" value="${st.proteinGoal}" required></label>
      <label class="field">Carbs (g)<input name="carbGoal" inputmode="numeric" value="${st.carbGoal}" required></label>
      <label class="field">Fat (g)<input name="fatGoal" inputmode="numeric" value="${st.fatGoal}" required></label>
      <label class="field">Start weight (kg)<input name="startWeight" inputmode="decimal" value="${st.startWeight ?? ''}" placeholder="104.8"></label>
      <label class="field">Cut started<input name="cutStart" type="date" value="${esc(st.cutStart || '2026-11-01')}"></label>
      <label class="field">Target weight (kg)<input name="target" inputmode="decimal" value="${st.target ?? ''}"></label>
      <label class="field">Height (cm)<input name="heightCm" inputmode="decimal" value="${st.heightCm ?? ''}" placeholder="for body fat"></label>
      <label class="field">Sex (for body fat)<select name="sex"><option value="male" ${st.sex !== 'female' ? 'selected' : ''}>Male</option><option value="female" ${st.sex === 'female' ? 'selected' : ''}>Female</option></select></label>
      <label class="field">4-week cycle started<input name="cycleStart" type="date" value="${esc(st.cycleStart)}" required></label>
      <button class="primary" style="grid-column:1/-1" type="submit">Save</button>
    </form>
    <p class="muted small">Milestones use the start weight. Leave it blank to start from 104.8 kg. The cut date is day 1 on progress photos. Badges sit at 100, 95, 90, 85, 80 and 75 kg.</p>
    <button class="ghost" data-act="setup">Work out targets from my stats again</button>
  </section>
  <section class="card">
    <h2>From Iron &amp; Eggs Classic</h2>
    ${iron
      ? `<p class="small">Bring over your weigh-ins (${(iron.weights || []).length}), measurements (${(iron.measurements || []).length}), sessions (${(iron.workouts || []).length}), exercise weights, programmes, meals (${(iron.meals || []).length}), your foods and macro targets. Iron &amp; Eggs isn't changed.</p>
         <button data-act="bring-iron">Replace this app's data with Iron &amp; Eggs Classic data</button>`
      : '<p class="muted small">Iron &amp; Eggs Classic data isn\'t in this browser. Open this app from the same site and phone as Iron &amp; Eggs Classic to copy it, or restore a backup below.</p>'}
  </section>
  <section class="card">
    <h2>Photo logging</h2>
    <p class="small">Take a photo of a meal, drink, snack, packet, nutrition label or menu and the AI lists each food with its weight, calories and macros for you to check.</p>
    ${segmented('ai-provider', [...(FoodAI.getFreeUrl() ? [['free', 'Free']] : []), ['gemini', FoodAI.getFreeUrl() ? 'My Gemini key' : 'Gemini (free)'], ['claude', 'Claude (paid)']], FoodAI.getProvider(), 'Which AI reads the photo')}
    ${FoodAI.getProvider() === 'free' ? `
      <p class="small">No key needed: the app's free service reads the photo with Google's Gemini. Up to 10 photos a day per internet connection.</p>
      <p class="muted small">On Google's free tier, Google may use what's sent (your food photos and notes) to improve its products. For no daily limit, use your own key instead.</p>`
    : FoodAI.getProvider() === 'gemini' ? `
      <label class="field">Gemini API key<input id="ai-gkey" type="password" autocomplete="off" spellcheck="false" placeholder="AIza…" value="${FoodAI.getGeminiKey() ? '••••••••' : ''}"></label>
      ${FoodAI.getGeminiKey() ? '<p class="small good-text">✓ A Gemini key is saved on this phone. It\'s the same one Deliberation Council uses, so a change here changes it there too.</p><button class="ghost danger" data-act="ai-gkey-clear">Remove the Gemini key from this phone</button>' : ''}
      <label class="field">Gemini model<input id="ai-gmodel" autocomplete="off" spellcheck="false" value="${esc(FoodAI.getGeminiModel())}"></label>
      <p class="muted small">Get a free key at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com</a>. The free tier has daily limits and Google may use what you send (your food photos) to improve its products. Default model ${esc(FoodAI.DEFAULT_GEMINI_MODEL)}; change it if Google retires that one.</p>`
    : `
      <label class="field">Your Anthropic API key<input id="ai-key" type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…" value="${FoodAI.getKey() ? '••••••••' : ''}"></label>
      ${FoodAI.getKey() ? '<button class="ghost danger" data-act="ai-key-clear">Remove the key from this phone</button>' : ''}
      <label class="field">Model<select id="ai-model">${FoodAI.MODELS.map(([m, l]) => `<option value="${m}" ${FoodAI.getModel() === m ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      <p class="muted small">Get a key at <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">console.anthropic.com</a> (pay as you go). Each photo is one request: roughly a few pence with Opus 5.5, less with Sonnet or Haiku.</p>`}
    <p class="muted small">Keys stay on this phone only, are never in backups, and are sent only to that company with your photo. Without a key you can still attach a photo and enter the food yourself.</p>
    <details class="small"><summary>Free service address (app owner)</summary>
      <label class="field">Address of the deployed free service<input id="ai-free-url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://gym-fuel-food-ai.….workers.dev" value="${esc(FoodAI.getFreeUrl())}"></label>
    </details>
  </section>
  <section class="card">
    <h2>Backup</h2>
    <p class="muted small">Everything lives only in this browser${st.lastBackup ? `. Last backup: ${fmtDate(st.lastBackup)}` : ''}. Photos aren't in backups.</p>
    <button class="primary" data-act="backup-share">Send a backup to Drive, email or a chat</button>
    <div class="grid2"><button data-act="backup">Save backup file</button><label class="btn" for="restore-file">Restore…</label></div>
    <input id="restore-file" type="file" accept="application/json,.json" class="sr">
  </section>
  ${driveCard()}
  <section class="card">
    <h2>Display</h2>
    <label class="field check-field"><span>High contrast</span><input type="checkbox" id="hc-toggle" ${st.highContrast ? 'checked' : ''}></label>
    <label class="field check-field"><span>Gironda bar in Fuel</span><input type="checkbox" id="gironda-toggle" ${girondaOn() ? 'checked' : ''}></label>
    <label class="field">Background<select id="bg-pick"><option value="photo" ${st.background !== 'plain' ? 'selected' : ''}>Photo</option><option value="plain" ${st.background === 'plain' ? 'selected' : ''}>Plain</option></select></label>
    <label class="field">Name or handle on your share cards<input id="handle-set" maxlength="40" placeholder="@yourname" value="${esc(st.handle || '')}"></label>
  </section>
  <section class="card">
    <h2>Reset</h2>
    <button class="danger" data-act="reset-all">Delete all data</button>
  </section>`;
}

// ===========================================================================
// Sheets (bottom panels for forms and confirmations)
// ===========================================================================
let scanState = null;
function closeSheet() {
  if (scanState) { Scan.stop(); scanState = null; }
  if (photoState) { URL.revokeObjectURL(photoState.url); if (!photoState.used) dropPhotoIfUnused(photoState.rec.id); photoState = null; }
  dropPending();
  document.querySelector('.sheet-wrap')?.remove();
}
function openSheet(title, html) {
  document.querySelector('.sheet-wrap')?.remove();
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="row between"><h3>${esc(title)}</h3><button class="icon ghost" data-act="sheet-close" aria-label="Close">✕</button></div>
    <div class="sheet-body">${html}</div></div>`;
  wrap.addEventListener('click', (e) => { if (e.target === wrap) closeSheet(); });
  document.body.appendChild(wrap);
  wrap.querySelector('input:not([type=hidden]),textarea,select,button:not([data-act=sheet-close])')?.focus();
}

let askYes = null;
function ask(message, yesLabel, onYes) {
  askYes = onYes;
  openSheet('Confirm', `<p class="ask-text">${esc(message)}</p><div class="ask-btns">
    <button type="button" data-act="sheet-close">Cancel</button>
    <button type="button" class="primary" data-act="ask-yes">${esc(yesLabel)}</button></div>`);
}

const slotSelect = (id, selected) => `<label class="field">Meal<select id="${id}" name="slot">${LOG_SLOTS.map((s) => `<option ${s === selected ? 'selected' : ''}>${s}</option>`).join('')}</select></label>`;

function mealForm(id, m, extra = '') {
  return `<form id="${id}" class="grid2" autocomplete="off" ${m.id ? `data-id="${esc(m.id)}"` : ''}>
    <label class="field" style="grid-column:1/-1">Name<input name="name" required maxlength="80" value="${esc(m.name || '')}"></label>
    ${slotSelect(`${id}-slot`, m.slot || slotForTime(m.at || new Date().toISOString()))}
    <label class="field">Servings<input name="servings" inputmode="decimal" value="${fmtNum(m.servings ?? 1)}"></label>
    <label class="field">kcal per serving<input name="kcal" inputmode="decimal" value="${m.kcal ?? ''}" placeholder="auto from macros"></label>
    <label class="field">Protein (g)<input name="p" inputmode="decimal" value="${m.p ?? ''}"></label>
    <label class="field">Carbs (g)<input name="c" inputmode="decimal" value="${m.c ?? ''}"></label>
    <label class="field">Fat (g)<input name="f" inputmode="decimal" value="${m.f ?? ''}"></label>
    <label class="field">Time<input name="time" type="time" value="${m.at ? fmtTime(m.at) : fmtTime(new Date().toISOString())}"></label>
    <label class="field">Date<input name="date" type="date" value="${esc(m.date || ui.fuelDate || today())}"></label>
    ${extra}
    <button class="primary" style="grid-column:1/-1" type="submit">Save</button>
  </form>`;
}

function myFoodForm(f = {}) {
  return `<form id="myfood-form" class="grid2" autocomplete="off" ${f.id ? `data-id="${esc(f.id)}"` : ''}>
    <label class="field" style="grid-column:1/-1">Name<input name="name" required maxlength="80" value="${esc(f.name || '')}"></label>
    <label class="field">Type<select name="meal">${MEAL_TYPES.map((t) => `<option ${t === (f.meal || 'Snack') ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="field">Servings it makes<input name="serves" inputmode="numeric" value="${f.serves ?? 1}"></label>
    <label class="field">kcal per serving<input name="kcal" inputmode="decimal" value="${f.kcal ?? ''}" placeholder="auto from macros"></label>
    <label class="field">Protein (g)<input name="p" inputmode="decimal" value="${f.p ?? ''}"></label>
    <label class="field">Carbs (g)<input name="c" inputmode="decimal" value="${f.c ?? ''}"></label>
    <label class="field">Fat (g)<input name="f" inputmode="decimal" value="${f.f ?? ''}"></label>
    <label class="field" style="grid-column:1/-1">Ingredients (one per line)<textarea name="ingredients">${esc((f.ingredients || []).join('\n'))}</textarea></label>
    <label class="field" style="grid-column:1/-1">Method<textarea name="method">${esc(f.method || '')}</textarea></label>
    <button class="primary" style="grid-column:1/-1" type="submit">Save</button>
    ${f.id ? `<button class="ghost danger" style="grid-column:1/-1" type="button" data-act="del-myfood" data-id="${esc(f.id)}">Delete this food</button>` : ''}
  </form>`;
}

function openFoodPicker() {
  openSheet('Add food', `
    ${slotSelect('picker-slot', slotForTime(new Date().toISOString()))}
    <label class="field" for="picker-q">Search<input id="picker-q" type="search" placeholder="Name or ingredient" data-live="picker-q"></label>
    <div class="list picker-list">${foodLibrary().map((x) => `<button class="linkish pick" data-act="pick-food" data-id="${esc(x.id)}" data-name="${esc((x.name + ' ' + (x.ingredients || []).join(' ')).toLowerCase())}">
      <b>${esc(x.name)}</b><br><span class="muted small">${esc(x.meal || '')} · ${macroLine({ ...x, kcal: mealKcal(x) })} per serving</span></button>`).join('')}
      ${(S.scanned || []).map((x) => `<button class="linkish pick" data-act="open-product" data-code="${esc(x.code)}" data-name="${esc(x.name.toLowerCase())}">
      <b>${esc(x.name)}</b><br><span class="muted small">Saved product · ${macroLine(x)} per 100 g</span></button>`).join('')}</div>
    <div id="off-results" class="list" aria-live="polite"><p class="muted small">Type 3 or more letters to search Open Food Facts too.</p></div>`);
}

// Searching Open Food Facts by name from the Add food sheet: waits for a pause in typing, keeps answers for the
// session so the same words never cost a second request (the service allows about 10 searches a minute).
const offCache = new Map();
let offTimer = null, offShown = [];
function offSearchSoon(q) {
  clearTimeout(offTimer);
  const box = document.getElementById('off-results');
  if (!box) return;
  const words = q.trim().toLowerCase();
  if (words.length < 3) { box.innerHTML = '<p class="muted small">Type 3 or more letters to search Open Food Facts too.</p>'; return; }
  if (offCache.has(words)) { drawOff(words, offCache.get(words)); return; }
  if (!navigator.onLine) { box.innerHTML = '<p class="muted small">Offline: showing your own foods and saved products only.</p>'; return; }
  box.innerHTML = '<p class="muted small">Searching Open Food Facts…</p>';
  offTimer = setTimeout(async () => {
    const res = await Scan.search(words);
    if (res.ok) offCache.set(words, res);
    const input = document.getElementById('picker-q');
    if (input && input.value.trim().toLowerCase() === words) drawOff(words, res);
  }, 700);
}
function drawOff(words, res) {
  const box = document.getElementById('off-results');
  if (!box) return;
  if (!res.ok) { box.innerHTML = `<p class="small warn-text">${esc(res.error)}</p>`; return; }
  offShown = res.foods;
  box.innerHTML = res.foods.length
    ? `<p class="rlabel">Open Food Facts</p>${res.foods.map((f, i) => `<button class="linkish" data-act="off-pick" data-i="${i}"><b>${esc(f.name)}</b><br><span class="muted small">${macroLine(f)} per 100 g</span></button>`).join('')}`
    : `<p class="muted small">Nothing on Open Food Facts for "${esc(words)}".</p>`;
}
// A product (searched or saved) opens the grams sheet, the same one a scanned barcode uses.
function openProduct(food, msg) {
  scanState = { status: 'found', food, msg, code: food.code, slot: document.getElementById('picker-slot')?.value };
  drawScan();
}

function openServings(food, slot) {
  openSheet(food.name, `
    <p class="muted small">Per serving: ${macroLine({ ...food, kcal: mealKcal(food) })}${food.serves > 1 ? ` · recipe makes ${food.serves}` : ''}</p>
    ${slotSelect('serv-slot', slot || slotForTime(new Date().toISOString()))}
    <div class="grid4">${[0.5, 1, 1.5, 2].map((k) => `<button data-act="log-food" data-id="${esc(food.id)}" data-servings="${k}">×${k}</button>`).join('')}</div>
    <form id="servings-form" class="row" data-id="${esc(food.id)}" autocomplete="off"><input name="servings" inputmode="decimal" placeholder="Other amount (servings)" aria-label="Servings"><button type="submit">Log</button></form>
    ${food.serves > 1 ? `<button class="ghost" data-act="log-food" data-id="${esc(food.id)}" data-servings="${food.serves}">Whole recipe (×${food.serves})</button>` : ''}`);
}

// Nutrition panel: per 100 g from a photo (label.js, on this phone) or typed in, then scaled by the grams eaten.
function savedLabels() {
  return (S.labels || []).filter((x) => x && x.name);
}
function savedLabelRow() {
  const list = savedLabels();
  if (!list.length) return '';
  return `<div class="row wrap"><span class="muted small">Saved labels:</span>${list.slice(0, 8).map((l) => `<button class="small-btn" data-act="label-pick" data-id="${esc(l.id)}">${esc(l.name)}</button>`).join('')}</div>`;
}
function labelPreview() {
  const form = document.getElementById('label-form');
  const out = document.getElementById('label-preview');
  if (!form || !out || typeof Label === 'undefined') return;
  const grams = num(form.elements.grams?.value);
  const per = { kcal: num(form.elements.kcal?.value), p: num(form.elements.p?.value), c: num(form.elements.c?.value), f: num(form.elements.f?.value) };
  if (per.kcal == null || !grams || grams <= 0) { out.textContent = 'Per 100 g, then the grams you ate.'; return; }
  const s = Label.scale100({ kcal: per.kcal, p: per.p ?? 0, c: per.c ?? 0, f: per.f ?? 0 }, grams);
  out.textContent = s ? `${fmtNum(grams)} g → ${s.kcal} kcal · P ${fmtNum(s.p)} · C ${fmtNum(s.c)} · F ${fmtNum(s.f)}` : '';
}
function labelForm(product) {
  const p = product || {};
  return `<form id="label-form" class="grid2" autocomplete="off" ${p.id ? `data-id="${esc(p.id)}"` : ''}>
    <label class="field" style="grid-column:1/-1">Name<input name="name" required maxlength="80" value="${esc(p.name || '')}" placeholder="e.g. Asda roast chicken"></label>
    <label class="field">kcal per 100 g<input name="kcal" inputmode="decimal" required value="${p.kcal ?? ''}"></label>
    <label class="field">Fat per 100 g<input name="f" inputmode="decimal" required value="${p.f ?? ''}"></label>
    <label class="field">Carbs per 100 g<input name="c" inputmode="decimal" required value="${p.c ?? ''}"></label>
    <label class="field">Protein per 100 g<input name="p" inputmode="decimal" required value="${p.p ?? ''}"></label>
    <label class="field" style="grid-column:1/-1">Grams eaten<input name="grams" inputmode="decimal" required placeholder="e.g. 400"></label>
    <p class="small" id="label-preview" style="grid-column:1/-1">Per 100 g, then the grams you ate.</p>
    <label class="field check-field" style="grid-column:1/-1"><span>Save for next time</span><input type="checkbox" name="keep" checked></label>
    <button class="primary" style="grid-column:1/-1" type="submit">Add to the log</button>
  </form>`;
}
function openLabel(product) {
  const saved = savedLabels();
  const note = product ? 'Saved label. Enter the grams and check the per 100 g numbers.' : 'Photograph the nutrition panel, or type the per 100 g column. The reference intake (RI) and the kJ line are ignored.';
  openSheet('Nutrition label', `
    <p class="small" id="label-note">${esc(note)}</p>
    <img id="label-photo" class="phprev" alt="Nutrition panel" hidden>
    <label class="btn" for="label-file">Photograph the nutrition panel</label>
    <input id="label-file" type="file" accept="image/*" capture="environment" class="sr">
    ${saved.length ? `<div class="list">${saved.slice(0, 12).map((l) => `<div class="row between"><button class="linkish grow" data-act="label-pick" data-id="${esc(l.id)}"><b>${esc(l.name)}</b><br><span class="muted small">${l.kcal} kcal · P ${fmtNum(l.p)} · C ${fmtNum(l.c)} · F ${fmtNum(l.f)} per 100 g</span></button><button class="icon ghost" data-act="label-del" data-id="${esc(l.id)}" aria-label="Delete ${esc(l.name)}">✕</button></div>`).join('')}</div>` : ''}
    ${labelForm(product)}
    <p class="muted small">Reading happens on this phone. The first time it downloads the reader (needs a connection once); after that it works offline.</p>`);
  const grams = document.querySelector('#label-form [name="grams"]');
  if (product && grams) grams.focus();
  labelPreview();
}
function applyLabelRead(res) {
  const note = document.getElementById('label-note');
  const form = document.getElementById('label-form');
  if (!form) return;
  if (!res?.ok) {
    if (note) note.textContent = res?.error || 'Couldn\'t read that photo. Type the per 100 g numbers from the pack.';
    return;
  }
  const per = res.per || {};
  const filled = ['kcal', 'f', 'c', 'p'].filter((k) => per[k] != null);
  for (const k of filled) if (form.elements[k]) form.elements[k].value = per[k];
  if (note) note.textContent = per.ok ? 'Check these against the pack, then enter the grams.' : 'Some of the per 100 g column didn\'t read. Fill in the blanks from the pack.';
  labelPreview();
}
async function readLabelFile(file) {
  const img = document.getElementById('label-photo');
  const note = document.getElementById('label-note');
  if (img) { img.hidden = false; img.src = URL.createObjectURL(file); }
  if (note) note.textContent = 'Reading the per 100 g column…';
  if (typeof Label === 'undefined') { applyLabelRead({ ok: false, error: 'The label reader isn\'t in this copy. Type the per 100 g numbers.' }); return; }
  const res = await Label.readImage(file);
  if (!document.getElementById('label-form')) return;
  applyLabelRead(res);
}

// Barcode scanning (scan.js) into the food log.
function scanSheet() {
  scanState = { status: 'idle', food: null, msg: '', code: '' };
  drawScan();
}
function drawScan() {
  const sc = scanState, f = sc.food;
  const recent = (S.scanned || []).slice(0, 6);
  const html = `
    ${sc.status === 'camera' ? '<video id="scan-video" playsinline muted aria-label="Camera view for scanning"></video><button type="button" data-act="scan-stop">Stop camera</button>' : ''}
    <form id="scan-form" class="row">${Scan.canScan() && sc.status !== 'camera' ? '<button type="button" data-act="scan-cam">Scan</button>' : ''}<input id="x-code" inputmode="numeric" placeholder="Barcode number" aria-label="Barcode number" value="${esc(sc.code)}"><button type="submit" style="white-space:nowrap" ${sc.status === 'loading' ? 'disabled' : ''}>${sc.status === 'loading' ? '…' : 'Look up'}</button></form>
    ${sc.msg ? `<p class="small ${sc.status === 'error' ? 'warn-text' : 'muted'}">${esc(sc.msg)}</p>` : ''}
    ${f ? `<form id="scan-add" class="grid2"><p class="small" style="grid-column:1/-1"><b>${esc(f.name)}</b><br><span class="muted">per 100 g: ${f.kcal} kcal · P ${round1(f.p)} · C ${round1(f.c)} · F ${round1(f.f)}</span></p>
      <label class="field">Grams eaten<input id="x-sg" inputmode="decimal" required value="${f.serving || ''}"></label><button class="primary" type="submit" style="align-self:end">Add to log</button></form>` : ''}
    ${recent.length && !f ? `<div class="row wrap">${recent.map((x) => `<button type="button" class="small-btn" data-act="scan-recent" data-v="${esc(x.code)}">${esc(x.name.split(' · ')[0])}</button>`).join('')}</div>` : ''}
    <p class="muted small">Looks up Open Food Facts; only the barcode is sent. Products are remembered for offline use.</p>`;
  const body = document.querySelector('.sheet-wrap .sheet-body');
  if (body && document.querySelector('.sheet-wrap [aria-label="Scan a barcode"]')) body.innerHTML = html;
  else openSheet('Scan a barcode', html);
}
async function scanLookup(code) {
  if (!scanState) return;
  const sc = scanState;
  sc.code = code;
  const known = (S.scanned || []).find((x) => x.code === code);
  if (known) { Object.assign(sc, { status: 'found', food: known, msg: 'Saved earlier, works offline.' }); drawScan(); return; }
  Object.assign(sc, { status: 'loading', food: null, msg: 'Looking it up…' }); drawScan();
  const res = await Scan.lookup(code);
  if (scanState !== sc) return;
  if (res.ok) {
    S.scanned = [res.food, ...(S.scanned || []).filter((x) => x.code !== code)].slice(0, 50); save();
    Object.assign(sc, { status: 'found', food: res.food, msg: 'From Open Food Facts. Check it against the pack.' });
  } else Object.assign(sc, { status: 'error', msg: res.error });
  drawScan();
}

const ACTIVITY = [['light', 'Light (train 2–3 days)', 1.375], ['moderate', 'Moderate (3–5 days)', 1.55], ['high', 'Very active (6–7 days)', 1.725]];
// A starting point from Mifflin-St Jeor: maintenance calories, then a deficit to lose or a small surplus to gain.
// Protein about 2 g per kg (of target weight when cutting), fat about 25% of calories, carbs the rest.
function suggestTargets({ sex, age, heightCm, weight, target, activity }) {
  if (!age || !heightCm || !weight) return null;
  const bmr = 10 * weight + 6.25 * heightCm - 5 * age + (sex === 'female' ? -161 : 5);
  const tdee = bmr * (ACTIVITY.find(([k]) => k === activity)?.[2] || 1.55);
  const goal = !target || Math.abs(target - weight) < 1 ? 'maintain' : target < weight ? 'lose' : 'gain';
  const floor = sex === 'female' ? 1200 : 1500;
  const kcal = Math.round(Math.max(floor, goal === 'lose' ? tdee - 500 : goal === 'gain' ? tdee + 300 : tdee) / 10) * 10;
  const protein = Math.round(2 * (goal === 'lose' ? Math.min(weight, target) : weight));
  const fat = Math.round((kcal * 0.25) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { goal, tdee: Math.round(tdee), kcal, protein, fat, carbs };
}

function setupForm() {
  const st = S.settings;
  const lw = latestWeight();
  const progs = Object.values(S.programs);
  // New users start on the general 10 lbs programme rather than the owner's own plan.
  const progId = st.setupDone ? st.active[st.family] : 'tenlbs';
  return `<form id="setup-form" class="grid2" autocomplete="off">
    <p class="small" style="grid-column:1/-1">Tell the app about you and it suggests daily targets. You can change any of it later in Body → Settings.</p>
    <label class="field">Sex<select name="sex"><option value="male" ${st.sex !== 'female' ? 'selected' : ''}>Male</option><option value="female" ${st.sex === 'female' ? 'selected' : ''}>Female</option></select></label>
    <label class="field">Age<input name="age" inputmode="numeric" value="${st.age ?? ''}" required></label>
    <label class="field">Height (cm)<input name="heightCm" inputmode="decimal" value="${st.heightCm ?? ''}" required></label>
    <label class="field">Weight now (kg)<input name="weight" inputmode="decimal" value="${lw?.kg ?? ''}" required></label>
    <label class="field">Target weight (kg)<input name="target" inputmode="decimal" value="${st.setupDone ? st.target ?? '' : ''}" required></label>
    <label class="field">Activity<select name="activity">${ACTIVITY.map(([k, l]) => `<option value="${k}" ${st.activity === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
    <label class="field" style="grid-column:1/-1">Training programme<select name="program">${progs.map((p) => `<option value="${esc(p.id)}" ${p.id === progId ? 'selected' : ''}>${esc(p.name)}${p.family === 'hit' ? ' (Mentzer HIT)' : ''}</option>`).join('')}</select></label>
    <p class="setup-sug small" id="setup-sug" style="grid-column:1/-1">Fill in your age, height and weight to get suggested targets.</p>
    <label class="field">Calories (kcal)<input name="kcalGoal" inputmode="numeric" value="${st.setupDone ? st.kcalGoal : ''}" required></label>
    <label class="field">Protein (g)<input name="proteinGoal" inputmode="numeric" value="${st.setupDone ? st.proteinGoal : ''}" required></label>
    <label class="field">Carbs (g)<input name="carbGoal" inputmode="numeric" value="${st.setupDone ? st.carbGoal : ''}" required></label>
    <label class="field">Fat (g)<input name="fatGoal" inputmode="numeric" value="${st.setupDone ? st.fatGoal : ''}" required></label>
    <button class="primary" style="grid-column:1/-1" type="submit">Save my targets</button>
    <p class="muted small" style="grid-column:1/-1">Suggestions are a starting estimate, not medical advice. Watch your weekly average weight and adjust by 100–200 kcal if it isn't moving the way you want.</p>
  </form>`;
}
// Recomputes the suggestion as the form changes; fills target boxes the user hasn't typed in themselves.
function refreshSetup(form) {
  const v = (k) => num(form.elements[k]?.value);
  const sug = suggestTargets({ sex: form.elements.sex.value, age: v('age'), heightCm: v('heightCm'), weight: v('weight'), target: v('target'), activity: form.elements.activity.value });
  const box = document.getElementById('setup-sug');
  if (!sug) { box.textContent = 'Fill in your age, height and weight to get suggested targets.'; return; }
  box.innerHTML = `<b>Suggested:</b> ${sug.kcal} kcal · protein ${sug.protein} g · carbs ${sug.carbs} g · fat ${sug.fat} g<br><span class="muted">Maintenance is about ${sug.tdee} kcal; this is set to ${sug.goal === 'lose' ? 'lose about 0.5 kg a week' : sug.goal === 'gain' ? 'gain slowly' : 'hold your weight'}.</span>`;
  for (const [k, val] of [['kcalGoal', sug.kcal], ['proteinGoal', sug.protein], ['carbGoal', sug.carbs], ['fatGoal', sug.fat]]) {
    const el = form.elements[k];
    if (!el.dataset.touched) el.value = val;
  }
}
function openSetup() {
  openSheet('Set up your targets', setupForm());
  const f = document.getElementById('setup-form');
  if (f) refreshSetup(f);
}

function showWelcome() {
  const iron = ironData();
  openSheet('Welcome to Iron & Eggs', `
    <img class="logo-banner" src="icons/logo.jpg" alt="Iron and Eggs: training and nutrition" width="960" height="524">
    <p>Your training and nutrition in one place: workout programmes and a set logger, a food log with macro targets, recipes, barcode scanning, your weight, measurements and progress photos.</p>
    <p class="muted small">Everything stays on this phone. Nothing is uploaded or shared.</p>
    ${isInstalled() ? '' : `<details class="small"><summary>Put it on your home screen</summary>${installSteps()}</details>`}
    ${iron ? `<p class="small">Your data from Iron &amp; Eggs Classic is in this browser. Bring over your sessions, exercise weights, programmes, meals, weigh-ins, measurements and targets? Iron &amp; Eggs Classic isn't changed.</p>
      <button class="primary" data-act="bring-iron-now">Bring over my data</button>
      <button data-act="setup">I'm new: set up my targets</button>`
      : '<button class="primary" data-act="setup">Set up my targets</button>'}`);
}

// ===========================================================================
// Cut diary. Clips stay in IndexedDB. The log keeps the note, not the file.
// ===========================================================================
let diaryUrls = [];
let diaryRec = null;
let diaryStarting = false;
let pendingClip = null;

function dropPending() {
  if (!pendingClip) return;
  const clip = pendingClip;
  pendingClip = null;
  if (clip.url) URL.revokeObjectURL(clip.url);
}
function pickMime(kind) {
  const list = kind === 'audio'
    ? ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']
    : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
  if (typeof MediaRecorder === 'undefined') return '';
  return list.find((t) => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } }) || '';
}
function showDiaryStart() {
  const live = document.getElementById('diary-live');
  const start = document.getElementById('diary-start');
  if (live) live.hidden = true;
  if (start) start.hidden = false;
}
function stopDiaryRecorder() {
  const rec = diaryRec?.recorder;
  if (rec && rec.state !== 'inactive') {
    try { rec.stop(); } catch { diaryRec?.stream?.getTracks().forEach((t) => t.stop()); }
  }
}
function finishDiaryRecording() {
  const rec = diaryRec;
  if (!rec) return;
  diaryRec = null;
  clearInterval(rec.timer);
  rec.stream?.getTracks().forEach((t) => t.stop());
  const preview = document.getElementById('diary-preview');
  if (preview) preview.srcObject = null;
  const blob = new Blob(rec.chunks, { type: rec.mime || (rec.kind === 'audio' ? 'audio/webm' : 'video/webm') });
  showDiaryStart();
  if (!blob.size) { toast('Nothing was recorded.'); return; }
  openDiarySave({ blob, mime: blob.type, kind: rec.kind, at: new Date(rec.started).toISOString() });
}
async function startDiary(kind, facing) {
  if (diaryRec || diaryStarting) return;
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    toast('This browser can’t record. Pick a clip instead.');
    return;
  }
  diaryStarting = true;
  let stream = null;
  try {
    const video = { facingMode: { ideal: facing || 'user' } };
    if (kind === 'audio') stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    else {
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true, video }); }
      catch { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video }); }
    }
    if (ui.tab !== 'diary') { stream.getTracks().forEach((t) => t.stop()); return; }
    const mime = pickMime(kind);
    const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    const chunks = [];
    rec.ondataavailable = (ev) => { if (ev.data && ev.data.size) chunks.push(ev.data); };
    const started = Date.now();
    rec.onstop = () => finishDiaryRecording();
    rec.start(1000);
    diaryRec = { recorder: rec, stream, chunks, kind, mime: rec.mimeType || mime, started, timer: null };
    const live = document.getElementById('diary-live');
    const start = document.getElementById('diary-start');
    const preview = document.getElementById('diary-preview');
    const clock = document.getElementById('diary-rec-clock');
    if (live) live.hidden = false;
    if (start) start.hidden = true;
    if (preview) {
      if (kind === 'audio') { preview.hidden = true; preview.srcObject = null; }
      else { preview.hidden = false; preview.srcObject = stream; preview.play?.().catch(() => {}); }
    }
    if (clock) clock.textContent = '0:00';
    diaryRec.timer = setInterval(() => {
      if (!clock?.isConnected) return;
      const sec = Math.max(0, Math.round((Date.now() - started) / 1000));
      clock.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    }, 250);
  } catch {
    stream?.getTracks().forEach((t) => t.stop());
    toast('The camera or microphone was blocked. You can still pick a clip.');
  } finally {
    diaryStarting = false;
  }
}
function clipKind(file) {
  const type = file.type || '';
  const name = file.name || '';
  if (type.startsWith('audio') || /\.(m4a|mp3|wav|ogg|aac)$/i.test(name)) return 'audio';
  return 'video';
}
function openDiarySave(clip) {
  dropPending();
  const at = clip.at;
  const date = isoDate(new Date(at));
  const weight = Diary.weightKg(S.weights, date);
  const cut = Diary.cutDay(date);
  const url = URL.createObjectURL(clip.blob);
  pendingClip = { blob: clip.blob, mime: clip.mime || clip.blob.type || '', kind: clip.kind, at, date, weight, cutDay: cut, url, saving: false };
  const tag = clip.kind === 'audio' ? 'audio' : 'video';
  const dayLabel = cut >= 1 ? `Day ${cut} of the cut` : 'Before the cut';
  const wLabel = weight != null ? `${fmtNum(weight)} kg` : 'no weigh-in that day';
  openSheet('Save diary entry', `
    <${tag} class="diary-clip" controls playsinline src="${url}"></${tag}>
    <p><b>${esc(fmtDate(date))} · ${esc(fmtTime(at))}</b><br>${esc(dayLabel)} · ${esc(wLabel)}</p>
    <form id="diary-save" autocomplete="off">
      <label class="field">Title (optional)<input name="title" maxlength="100" placeholder="Morning weigh-in"></label>
      <label class="field">Note (optional)<textarea name="note" maxlength="2000" rows="3"></textarea></label>
      <div class="grid2">
        <button class="primary" type="submit">Save entry</button>
        <button type="button" data-act="diary-discard">Discard</button>
      </div>
    </form>`);
}
function viewDiary() {
  const day = Diary.cutDay(today());
  const w = Diary.weightKg(S.weights, today());
  const head = day >= 1 ? `Day ${day} of the cut to 75 kg. Gironda started 8 Nov 2026.` : 'The cut starts 8 Nov 2026.';
  const weigh = w != null ? ` Today’s weigh-in: ${fmtNum(w)} kg.` : ' No weigh-in logged today.';
  return `
  <section class="card">
    <h2>Cut diary</h2>
    <p>${head}${weigh}</p>
    <div id="diary-live" hidden>
      <video id="diary-preview" playsinline muted autoplay></video>
      <p class="clock" id="diary-rec-clock" aria-live="polite">0:00</p>
      <button type="button" class="primary" data-act="diary-stop">Stop</button>
    </div>
    <div id="diary-start" class="grid2">
      <button type="button" class="primary" data-act="diary-rec" data-facing="user">Front camera</button>
      <button type="button" data-act="diary-rec" data-facing="environment">Back camera</button>
      <button type="button" data-act="diary-voice">Voice note</button>
      <button type="button" data-act="diary-pick">Pick a clip</button>
    </div>
    <input id="diary-file" class="sr" type="file" accept="video/*,audio/*" tabindex="-1" aria-label="Choose a video or voice clip">
    <p class="muted small">Clips stay on this phone. A backup keeps the date, weight, note and any YouTube link, not the video.</p>
  </section>
  <section class="card">
    <h2>Timeline</h2>
    <div id="diary-list"><p class="muted small">Loading…</p></div>
  </section>`;
}
async function fillDiary() {
  const box = document.getElementById('diary-list');
  if (!box) return;
  for (const u of diaryUrls) URL.revokeObjectURL(u);
  diaryUrls = [];
  const entries = [...(S.diary || [])].sort((a, b) => String(b.at).localeCompare(String(a.at)));
  if (!entries.length) {
    box.innerHTML = '<p class="muted">No notes yet. Record a short one after a weigh-in or a session.</p>';
    return;
  }
  const bits = [];
  for (const e of entries) {
    let media = '<p class="muted small">This clip isn’t on this phone. The note is still here.</p>';
    try {
      const rec = await Diary.get(e.id);
      if (!box.isConnected) return;
      if (rec?.blob) {
        const url = URL.createObjectURL(rec.blob);
        diaryUrls.push(url);
        const tag = e.kind === 'audio' ? 'audio' : 'video';
        media = `<${tag} class="diary-clip" controls playsinline src="${url}"></${tag}>`;
      }
    } catch { media = '<p class="muted small">Clips aren’t available in this browser.</p>'; }
    const day = e.cutDay >= 1 ? `Day ${e.cutDay}` : 'Before the cut';
    const weight = e.weight != null ? `${fmtNum(e.weight)} kg` : 'no weigh-in';
    const yt = e.youtube?.url ? `<p><a href="${esc(e.youtube.url)}" target="_blank" rel="noopener">On YouTube (${esc(e.youtube.privacy || 'private')})</a></p>` : '';
    const ytBtn = e.kind === 'video' ? `<button type="button" data-act="diary-yt" data-id="${esc(e.id)}">Upload to YouTube</button>` : '';
    bits.push(`<article class="diary-entry">
      <h3>${esc(e.title || (e.kind === 'audio' ? 'Voice note' : 'Video note'))}</h3>
      <p class="muted small">${esc(fmtDate(e.date))} · ${esc(fmtTime(e.at))} · ${esc(day)} · ${esc(weight)}</p>
      ${e.note ? `<p>${esc(e.note)}</p>` : ''}
      ${media}
      ${yt}
      <div class="diary-actions">
        <button type="button" data-act="diary-share" data-id="${esc(e.id)}">Share</button>
        <button type="button" data-act="diary-download" data-id="${esc(e.id)}">Save</button>
        ${ytBtn}
        <button type="button" class="danger" data-act="diary-del" data-id="${esc(e.id)}">Delete</button>
      </div>
    </article>`);
  }
  if (box.isConnected) box.innerHTML = bits.join('');
}
async function shareDiary(entry, saveOnly) {
  let rec = null;
  try { rec = await Diary.get(entry.id); } catch { rec = null; }
  if (!rec?.blob) { toast('This clip isn’t on this phone.'); return; }
  const ext = Diary.extFor(rec.mime || entry.mime, entry.kind);
  const name = `cut-day-${entry.cutDay || 'note'}-${entry.date}.${ext}`;
  const how = await Share.file(rec.blob, name, entry.title || 'Cut diary', saveOnly);
  if (how === 'saved') toast(saveOnly ? 'Saved to this phone' : 'Saved (sharing isn’t available here)');
  else if (how === 'shared') toast('Shared');
}
function openYoutube(entry) {
  document.querySelector('.toast')?.remove();
  const draft = Diary.youtubeDraft(entry);
  openSheet('Upload to YouTube', `
    <p class="muted small">Nothing is uploaded until you tap Upload now. It stays private unless you change that below.</p>
    <form id="yt-form" autocomplete="off">
      <label class="field">Title<input id="yt-title" name="title" maxlength="100" value="${esc(draft.title)}"></label>
      <label class="field">Description<textarea id="yt-desc" name="description" maxlength="5000" rows="5">${esc(draft.description)}</textarea></label>
      <label class="field">Who can watch
        <select id="yt-privacy" name="privacy">
          <option value="private" selected>Private</option>
          <option value="unlisted">Unlisted</option>
          <option value="public">Public</option>
        </select>
      </label>
      <div class="bar" id="yt-bar-wrap" hidden><i id="yt-bar" style="width:0%"></i></div>
      <p id="yt-status" class="small"></p>
      <button type="button" class="primary" id="yt-go" data-act="yt-go" data-id="${esc(entry.id)}">Upload now</button>
    </form>
    <details class="small"><summary>If YouTube says no</summary>
      <p>Use the same Google Cloud project as the Drive backup. Enable YouTube Data API v3. On the consent screen add <span class="nowrap">https://www.googleapis.com/auth/youtube.upload</span>. While the app is in Testing, the Gmail on the channel has to be a test user. The first time, Google may say the app isn’t verified: choose Advanced, then continue. Each upload uses about 1,600 of the 10,000 daily units, about 6 a day.</p>
    </details>`);
}
async function startYoutubeUpload(entry) {
  const btn = document.getElementById('yt-go');
  const status = document.getElementById('yt-status');
  const barWrap = document.getElementById('yt-bar-wrap');
  const bar = document.getElementById('yt-bar');
  if (!btn || btn.dataset.busy === '1') return;
  const privacy = document.getElementById('yt-privacy')?.value || 'private';
  const title = document.getElementById('yt-title')?.value || '';
  const description = document.getElementById('yt-desc')?.value || '';
  btn.dataset.busy = '1';
  btn.disabled = true;
  let rec = null;
  try { rec = await Diary.get(entry.id); } catch { rec = null; }
  if (!rec?.blob) {
    if (status) status.textContent = 'This clip isn’t on this phone, so it can’t be uploaded.';
    btn.disabled = false;
    btn.dataset.busy = '';
    return;
  }
  if (barWrap) barWrap.hidden = false;
  if (status) status.textContent = 'Signing in with Google…';
  try {
    const result = await YouTube.send({
      blob: rec.blob,
      title,
      description,
      privacy,
      onProgress: (p) => {
        const pct = Math.max(0, Math.min(100, Math.round(p * 100)));
        if (bar) bar.style.width = `${pct}%`;
        if (status?.isConnected) status.textContent = pct ? `Uploading… ${pct}%` : 'Uploading…';
      },
    });
    const live = (S.diary || []).find((x) => x.id === entry.id);
    const saved = live && Diary.cleanEntry({ ...live, youtube: { id: result.id, privacy: result.privacy } });
    if (live && saved?.youtube) live.youtube = saved.youtube;
    save();
    if (status?.isConnected) status.innerHTML = `Uploaded. <a href="${esc(result.url)}" target="_blank" rel="noopener">Open on YouTube</a>`;
    toast('Uploaded to YouTube');
    if (ui.tab === 'diary') fillDiary();
  } catch (err) {
    const problem = err?.problem || Diary.youtubeProblem(err?.status, err?.body);
    if (status?.isConnected) status.textContent = problem.text;
    if (btn.isConnected) { btn.disabled = false; btn.dataset.busy = ''; }
  }
}

// ===========================================================================
// Render
// ===========================================================================
const ICONS = {
  today: '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  train: '<path d="M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  fuel: '<path d="M7 3v8a3 3 0 0 0 3 3v7M7 3v5M10 3v5M17 3c-2 2-2 6 0 8v10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  diary: '<rect x="3" y="7" width="12" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15 11l6-3v8l-6-3" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  body: '<path d="M4 18l5-5 4 3 7-8M15 8h5v5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
};

function viewFor() {
  switch (ui.tab) {
    case 'today': return viewToday();
    case 'train': return ui.sub.train === 'history' ? viewTrainHistory() : viewTrainLog();
    case 'fuel': return ui.sub.fuel === 'recipes' ? viewFuelRecipes() : viewFuelLog();
    case 'diary': return viewDiary();
    case 'body': return { weight: viewBodyWeight, measure: viewBodyMeasure, settings: viewBodySettings }[ui.sub.body]?.() ?? viewBodyWeight();
  }
  return '';
}

let toastTimer;
function toast(msg) {
  if (LOOK) msg = 'Looking only. Nothing here was saved.';
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = msg;
  document.body.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 3000);
}

function render(opts = {}) {
  document.documentElement.dataset.contrast = S.settings.highContrast ? 'high' : 'normal';
  document.documentElement.dataset.bg = S.settings.background === 'plain' ? 'plain' : 'photo';
  const themeMeta = document.querySelector('meta[name=theme-color]');
  if (themeMeta) themeMeta.content = S.settings.highContrast ? '#000000' : '#121211';
  document.getElementById('title').textContent = ui.tab === 'today' ? 'Iron & Eggs' : TABS.find(([k]) => k === ui.tab)[1];
  const mac = macrosOn(today());
  document.getElementById('kcal-pill').textContent = `${Math.round(mac.kcal)} / ${S.settings.kcalGoal} kcal`;
  const subs = SUBTABS[ui.tab];
  document.getElementById('view').innerHTML = (subs ? `<div class="subtabs">${segmented('sub', subs, ui.sub[ui.tab], 'Section')}</div>` : '') + viewFor();
  document.getElementById('nav').innerHTML = TABS.map(([k, label]) =>
    `<button data-tab="${k}" ${ui.tab === k ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg><span>${label}</span></button>`).join('');
  if (opts.scrollTop) window.scrollTo(0, 0);
  if (ui.tab === 'body' && ui.sub.body === 'measure') fillPhotos();
  if (ui.tab === 'diary') fillDiary();
  if (ui.tab === 'train' && !LIB) loadLib().then(() => { warmProgramImages(); if (ui.tab === 'train' && !document.querySelector('.sheet-wrap') && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) render(); }, () => {});
  else if (ui.tab === 'train') warmProgramImages();
  paintThumbs();
  armGarminReminder();
  armFastClock();
  armSessionLoop();
  const sessionBarEl = document.getElementById('session-bar');
  if (sessionBarEl) {
    const live = sessionOf(sessionBarEl.dataset.pid, sessionBarEl.dataset.did);
    if (live.startedAt || live.restEnd || live.tempoStart) holdWake();
  } else releaseWake();
  rememberUi();
}
function commit(opts) { save(); render(opts); }

// ===========================================================================
// Actions
// ===========================================================================
function addMealFromFood(food, servings, date, slot) {
  const d = date || ui.fuelDate || today();
  const at = nowOn(d);
  S.meals.push({ id: uid(), date: d, at, name: food.name, kcal: mealKcal(food), p: food.p ?? 0, c: food.c ?? 0, f: food.f ?? 0, servings, ref: food.id, kind: food.kind || 'recipe', slot: slot || slotForTime(at) });
}

function findEx(pid, did, eid) {
  const prog = S.programs[pid];
  const day = prog?.days.find((d) => d.id === did);
  const i = day ? day.exercises.findIndex((e) => e.id === eid) : -1;
  return { prog, day, i, ex: i >= 0 ? day.exercises[i] : null };
}

function loggedSets(dr, mode) {
  const warm = (dr.warmups || []).map((s) => ({ kg: num(s?.kg), reps: num(s?.reps), wu: true }));
  const work = (dr.sets || []).map((s) => {
    const out = { kg: num(s?.kg), reps: mode === 'singles' ? (num(s?.kg) != null ? 1 : null) : mode === 'hold' ? null : num(s?.reps), hold: num(s?.hold) };
    if (s?.wu) out.wu = true;
    return out;
  });
  return [...warm, ...work].filter(hasData).map((s) => {
    const out = s.hold == null ? { kg: s.kg, reps: s.reps } : { kg: s.kg, reps: s.reps, hold: s.hold };
    if (s.wu) out.wu = true;
    return out;
  });
}
function completeSession(pid, did) {
  const prog = S.programs[pid];
  const day = prog.days.find((d) => d.id === did);
  const draft = getDraft(pid, did);
  const all = [...day.exercises, ...(draft._once || [])];
  const entries = all.map((e) => {
    const dr = draft[e.id] || {};
    const mode = logMode(e);
    const sets = loggedSets(dr, mode);
    const lifted = (dr.swap && String(dr.swap.name || '').trim()) || e.name;
    const note = [dr.swap?.why, (dr.note || '').trim()].filter(Boolean).join(' · ');
    return { exId: e.id, name: lifted, tech: e.tech || '', sets, note };
  }).filter((e) => e.sets.length || e.note);
  if (day.exercises.some((e) => e.flash)) {
    day.exercises = day.exercises.filter((e) => !e.flash);
    prog.edited = true;
  }
  const sess = draft._session || {};
  const w = { id: uid(), date: today(), at: new Date().toISOString(), programId: pid, programName: prog.name, family: prog.family, dayId: did, dayName: day.name, entries };
  if (sess.startedAt) w.sec = Session.elapsedSec(sess.startedAt, Date.now());
  if (sess.feel) w.feel = Number(sess.feel);
  if ((sess.note || '').trim()) w.note = sess.note.trim();
  S.workouts.push(w);
  delete ui.drafts[draftKey(pid, did)];
  saveDrafts();
  releaseWake();
  ui.dayId = null;
  toast(prSessions().has(w.id) ? 'Session saved · new personal record!' : 'Session saved');
}

function downloadText(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function restoreFrom(txt) {
  let data;
  try { data = JSON.parse(txt || ''); } catch { data = null; }
  if (!data || data.kind !== 'gym-fuel-backup' || !data.state?.settings) { toast('That isn\'t a backup from this app'); return; }
  ask('Replace all current data with this backup?', 'Replace', () => { S = normalise(data.state); toast('Backup restored'); });
}

let rpTimer = null;
function restTimer(btn) {
  clearInterval(rpTimer);
  let n = 10;
  btn.textContent = `${n} s…`;
  rpTimer = setInterval(() => {
    n -= 1;
    if (!btn.isConnected) { clearInterval(rpTimer); return; }
    if (n <= 0) { clearInterval(rpTimer); btn.textContent = 'Go! · 10 s rest'; navigator.vibrate?.(200); return; }
    btn.textContent = `${n} s…`;
  }, 1000);
}

document.addEventListener('click', (e) => {
  const tab = e.target.closest('[data-tab]');
  if (tab) { if (tab.dataset.tab !== ui.tab) stopDiaryRecorder(); ui.tab = tab.dataset.tab; ui.editProgram = false; render({ scrollTop: true }); return; }
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const a = el.dataset.act;
  let { pid, did, eid } = el.dataset;

  switch (a) {
    case 'sheet-close': closeSheet(); return;
    case 'ask-yes': { const f = askYes; closeSheet(); askYes = null; if (f) { f(); commit({ scrollTop: true }); } return; }
    case 'sub': ui.sub[ui.tab] = el.dataset.v; render({ scrollTop: true }); return;
    case 'go-train': ui.tab = 'train'; ui.sub.train = 'log'; ui.dayId = did || null; ui.editProgram = false; render({ scrollTop: true }); return;
    case 'go-fuel': ui.tab = 'fuel'; ui.sub.fuel = 'log'; ui.fuelDate = today(); render({ scrollTop: true }); return;

    // ---- train
    case 'family': S.settings.family = el.dataset.v; ui.dayId = null; ui.editProgram = false; break;
    case 'tier': S.settings.tier = el.dataset.v; ui.dayId = null; break;
    case 'pick-program': S.settings.active[S.settings.family] = el.dataset.v; ui.dayId = null; ui.editProgram = false; break;
    case 'pick-day': ui.dayId = el.dataset.v; render(); return;
    case 'toggle-edit': ui.editProgram = !ui.editProgram; render(); return;
    case 'feel': { const dr = (getDraft(pid, did)._session ||= {}); dr.feel = dr.feel === Number(el.dataset.v) ? null : Number(el.dataset.v); saveDrafts(); render(); return; }
    case 'set-add': case 'set-del': {
      const dr = (getDraft(pid, did)[eid] ||= {});
      dr.extra = Math.max(0, (Number(dr.extra) || 0) + (a === 'set-add' ? 1 : -1));
      if (a === 'set-del') { const { ex } = currentEx(pid, did, eid); dr.sets?.splice((Number(ex?.sets) || 1) + dr.extra, 1); }
      saveDrafts(); render(); return;
    }
    case 'copy-last': {
      const { ex } = currentEx(pid, did, eid);
      const shown = getDraft(pid, did)[eid]?.swap?.name || ex?.name;
      const last = lastEntryFor(shown);
      if (!last || !ex) return;
      const dr = (getDraft(pid, did)[eid] ||= {});
      const sets = last.entry.sets.filter((s) => hasData(s) && !s.wu);
      dr.sets = sets.map((s) => ({ kg: s.kg ?? '', reps: s.reps ?? '', hold: s.hold ?? '' }));
      dr.extra = Math.max(0, sets.length - (Number(ex.sets) || 1));
      saveDrafts(); render(); return;
    }
    case 'set-wu': {
      const dr = (getDraft(pid, did)[eid] ||= {});
      const i = Number(el.dataset.i);
      dr.sets ||= [];
      const row = (dr.sets[i] ||= {});
      row.wu = !row.wu;
      saveDrafts(); render(); return;
    }
    case 'warmup-del': {
      const dr = getDraft(pid, did)[eid];
      if (dr?.warmups) dr.warmups.splice(Number(el.dataset.i), 1);
      saveDrafts(); render(); return;
    }
    case 'warmup-ramp': {
      const { ex } = currentEx(pid, did, eid);
      if (!ex) return;
      const shown = getDraft(pid, did)[eid]?.swap?.name || ex.name;
      const last = lastEntryFor(shown);
      const work = (last?.entry.sets || []).filter((s) => s && !s.wu && s.kg > 0);
      const top = work.reduce((m, s) => Math.max(m, Number(s.kg) || 0), 0);
      const step = (S.settings.plates || []).filter((n) => n > 0).sort((a, b) => a - b)[0] || 2.5;
      const roundTo = (n) => (n > 0 ? Math.max(step, Math.round(n / step) * step) : '');
      const dr = (getDraft(pid, did)[eid] ||= {});
      dr.warmups = [{ kg: roundTo(top * 0.5), reps: 8 }, { kg: roundTo(top * 0.7), reps: 4 }];
      saveDrafts(); render(); return;
    }
    case 'plates-open': {
      const { ex } = currentEx(pid, did, eid);
      const kg = ex ? (getDraft(pid, did)[eid]?.sets || []).map((s) => num(s?.kg)).filter((n) => n > 0).pop() : null;
      openPlates(kg || '');
      return;
    }
    case 'rp-timer': restTimer(el); return;
    case 'rest-now': startRest(pid, did, eid, true); return;
    case 'rest-pick': {
      const sec = Number(el.dataset.v);
      const { ex } = findEx(pid, did, eid);
      if (!ex || !Session.REST_CHOICES.includes(sec)) return;
      (S.settings.restByName ||= {})[historyKey(ex.name)] = sec;
      const sess = sessionOf(pid, did);
      if (sess.restEnd && Session.restLeft(sess.restEnd, Date.now()) > 0) {
        sess.restEnd = Session.restEndsAt(Date.now(), sec);
        sess.restAlerted = false;
        saveDrafts();
      }
      save();
      render();
      return;
    }
    case 'rest-default': {
      const sec = Number(el.dataset.v);
      if (!Session.REST_CHOICES.includes(sec)) return;
      S.settings.restSec = sec;
      save();
      render();
      return;
    }
    case 'tempo-toggle': S.settings.tempoOn = !S.settings.tempoOn; if (!S.settings.tempoOn) { const sess = sessionOf(pid, did); if (pid) delete sess.tempoStart; } save(); render(); return;
    case 'tempo-ticks': S.settings.tempoTicks = !S.settings.tempoTicks; save(); render(); return;
    case 'tempo-run': {
      const sess = beginSession(pid, did);
      if (sess.tempoStart) delete sess.tempoStart;
      else { sess.tempoStart = Date.now(); sess.tempoMark = null; S.settings.tempoOn = true; }
      saveDrafts();
      save();
      render();
      holdWake();
      return;
    }
    case 'complete': {
      if (!draftStarted(pid, did)) { ask('Nothing entered yet. Save this session with no sets?', 'Save anyway', () => completeSession(pid, did)); return; }
      completeSession(pid, did); break;
    }
    case 'draft-clear': ask('Clear everything entered for this session?', 'Clear', () => { delete ui.drafts[draftKey(pid, did)]; saveDrafts(); }); return;
    case 'ex-move': {
      const { prog, day, i } = findEx(pid, did, eid);
      const j = i + Number(el.dataset.dir);
      if (j < 0 || j >= day.exercises.length) return;
      [day.exercises[i], day.exercises[j]] = [day.exercises[j], day.exercises[i]];
      prog.edited = true; break;
    }
    case 'ex-del': {
      const once = getDraft(pid, did)._once || [];
      const oi = once.findIndex((x) => x.id === eid);
      if (oi >= 0) {
        once.splice(oi, 1);
        delete getDraft(pid, did)[eid];
        saveDrafts(); render(); return;
      }
      const { prog, day, i, ex } = findEx(pid, did, eid);
      if (!ex) return;
      ask(`Remove ${ex.name} from ${day.name}?`, 'Remove', () => { day.exercises.splice(i, 1); prog.edited = true; });
      return;
    }
    case 'ex-add': openLibrary({ mode: 'add', pid, did, afterId: el.dataset.after || (el.dataset.where === 'log' ? (ui.focusEid || '') : ''), where: el.dataset.where || (ui.editProgram ? 'edit' : 'log') }); return;
    case 'ex-add-custom':
    case 'ex-create': {
      const name = document.getElementById('lib-q')?.value.trim() || '';
      openCreate(name && name !== 'a new exercise' ? Library.guess(name) : {});
      return;
    }
    case 'day-add': {
      const prog = S.programs[pid];
      const day = { id: uid(), name: `Day ${prog.days.length + 1}`, exercises: [] };
      prog.days.push(day); prog.edited = true; ui.dayId = day.id; break;
    }
    case 'day-del': {
      const prog = S.programs[pid];
      const day = prog.days.find((d) => d.id === did);
      ask(`Delete ${day.name}? Logged sessions are kept.`, 'Delete', () => { prog.days = prog.days.filter((d) => d.id !== did); prog.edited = true; ui.dayId = null; });
      return;
    }
    case 'adapt-apply': {
      const kcal = Number(el.dataset.v), from = S.settings.kcalGoal;
      if (!kcal) return;
      Object.assign(S.settings, macrosFor(kcal));
      S.targetLog.push({ date: today(), from, to: kcal });
      toast(`Calorie target now ${kcal} kcal`); break;
    }
    case 'adapt-snooze': S.settings.adaptSnooze = weekStart(today()); break;
    case 'prog-new': openSheet('New workout programme', newProgramForm(null)); return;
    case 'coach-send': openCoachBrief(); return;
    case 'coach-share': shareCoachBrief(); return;
    case 'prog-copy': openSheet('Copy to My workouts', newProgramForm(S.programs[pid])); return;
    case 'prog-del': {
      const prog = S.programs[pid];
      ask(`Delete ${prog.name}? Sessions you logged with it stay in your history.`, 'Delete', () => {
        delete S.programs[pid];
        if (S.settings.active.custom === pid) S.settings.active.custom = programs('custom')[0]?.id || null;
        ui.dayId = null; ui.editProgram = false;
      });
      return;
    }
    case 'day-move': {
      const prog = S.programs[pid];
      const i = prog.days.findIndex((d) => d.id === did), j = i + Number(el.dataset.dir);
      if (i < 0 || j < 0 || j >= prog.days.length) return;
      [prog.days[i], prog.days[j]] = [prog.days[j], prog.days[i]];
      prog.edited = true; ui.dayId = did; break;
    }
    case 'prog-reset': {
      const prog = S.programs[pid];
      ask(`Reset ${prog.name} to the original? Your edits to it are lost; logged sessions are kept.`, 'Reset', () => { S.programs[pid] = programFromTemplate(PROGRAM_TEMPLATES.find((t) => t.id === prog.template)); ui.dayId = null; });
      return;
    }
    case 'open-session': ui.openSession = ui.openSession === el.dataset.id ? null : el.dataset.id; render(); return;
    case 'del-workout': ask('Delete this session?', 'Delete', () => { S.workouts = S.workouts.filter((w) => w.id !== el.dataset.id); }); return;

    // ---- fuel
    case 'fuel-date': { const dir = Number(el.dataset.dir); ui.fuelDate = dir === 0 ? today() : addDays(ui.fuelDate || today(), dir); if (ui.fuelDate > today()) ui.fuelDate = today(); render(); return; }
    case 'food-picker': openFoodPicker(); return;
    case 'pick-food': {
      const food = findFood(el.dataset.id);
      const slot = document.getElementById('picker-slot')?.value;
      if (food) openServings(food, slot);
      return;
    }
    case 'gironda': {
      const d = el.dataset.date, mine = mealsOn(d).filter((m) => m.ref === el.dataset.id);
      const food = findFood(el.dataset.id), name = food.name.split(':')[0];
      if (mine.length) { const gone = mine[mine.length - 1]; S.meals = S.meals.filter((m) => m !== gone); toast(`${name} taken off`); } else { addMealFromFood(food, 1, d); toast(`Logged ${name}`); }
      break;
    }
    case 'log-food': {
      const food = findFood(el.dataset.id);
      addMealFromFood(food, Number(el.dataset.servings), null, document.getElementById('serv-slot')?.value);
      closeSheet(); toast(`Logged ${food.name.split(':')[0]}`); break;
    }
    case 'oneoff': openSheet('One-off meal', mealForm('oneoff-form', { date: ui.fuelDate || today() }, `<label class="field check-field" style="grid-column:1/-1"><span>Save to my foods too</span><input type="checkbox" name="keep"></label>`)); return;
    case 'edit-meal': { const m = S.meals.find((x) => x.id === el.dataset.id); if (m) { openSheet('Edit meal', `${m.photoId ? '<img id="meal-photo" class="phprev" alt="Photo of this meal" hidden>' : ''}${mealForm('meal-edit-form', m)}`); if (m.photoId) showMealPhoto(m.photoId); } return; }
    case 'del-meal': { const gone = S.meals.find((m) => m.id === el.dataset.id); S.meals = S.meals.filter((m) => m.id !== el.dataset.id); dropPhotoIfUnused(gone?.photoId); toast('Meal removed'); break; }
    case 'copy-yesterday': {
      const d = el.dataset.date, prev = mealsOn(addDays(d, -1));
      if (!prev.length) { toast('Nothing logged the day before'); return; }
      for (const m of prev) S.meals.push({ ...m, id: uid(), date: d, at: atOn(d, fmtTime(m.at)) });
      toast(`Copied ${prev.length} meal${prev.length === 1 ? '' : 's'}`); break;
    }
    case 'recipe-filter': ui.recipeFilter = el.dataset.v; render(); return;
    case 'open-recipe': ui.openRecipe = ui.openRecipe === el.dataset.id ? null : el.dataset.id; render(); return;
    case 'ing-tick': { const c = (ui.ingChecks[el.dataset.id] ||= {}); c[el.dataset.i] = !c[el.dataset.i]; render(); return; }
    case 'new-myfood': openSheet('My food or recipe', myFoodForm()); return;
    case 'edit-myfood': openSheet('Edit my food', myFoodForm(S.myFoods.find((x) => x.id === el.dataset.id))); return;
    case 'del-myfood': S.myFoods = S.myFoods.filter((x) => x.id !== el.dataset.id); closeSheet(); toast('Food deleted'); break;
    case 'scan-food': scanSheet(); return;
    case 'label-open': openLabel(null); return;
    case 'label-pick': {
      const product = savedLabels().find((x) => x.id === el.dataset.id);
      if (product) openLabel(product);
      return;
    }
    case 'label-del': {
      const gone = savedLabels().find((x) => x.id === el.dataset.id);
      if (!gone) return;
      ask(`Delete ${gone.name}?`, 'Delete', () => { S.labels = savedLabels().filter((x) => x.id !== gone.id); openLabel(null); });
      return;
    }
    case 'scan-cam': {
      scanState.status = 'camera'; scanState.msg = 'Point the camera at the barcode.'; drawScan();
      Scan.start(document.getElementById('scan-video'), (code) => scanLookup(code)).catch((err) => { Scan.stop(); if (scanState) { Object.assign(scanState, { status: 'error', msg: /scanner|detector/.test(err?.message || '') ? 'Couldn\'t load the scanner. It needs internet the first time. Type the number instead.' : 'The camera isn\'t available. Allow camera access, or type the number instead.' }); drawScan(); } });
      return;
    }
    case 'scan-stop': Scan.stop(); Object.assign(scanState, { status: 'idle', msg: '' }); drawScan(); return;
    case 'scan-recent': scanLookup(el.dataset.v); return;
    case 'off-pick': { const f = offShown[Number(el.dataset.i)]; if (f) openProduct(f, 'From Open Food Facts. Check it against the pack.'); return; }
    case 'open-product': { const f = (S.scanned || []).find((x) => x.code === el.dataset.code); if (f) openProduct(f, 'Saved earlier, works offline.'); return; }

    // ---- body
    case 'setup': openSetup(); return;
    case 'photo-all': ui.photoAll = ui.photoAll === el.dataset.v ? null : el.dataset.v; fillPhotos(); return;
    case 'photo-del': ask('Delete this photo?', 'Delete', () => { const id = el.dataset.id; S.photos = (S.photos || []).filter((p) => p.id !== id); Photos.remove(id).then(() => render(), () => toast('Couldn\'t delete it')); }); return;
    case 'swap-open': {
      const { ex } = currentEx(pid, did, eid);
      if (!ex) return;
      const dr = getDraft(pid, did)[eid] || {};
      const lifted = (dr.swap && dr.swap.name) || ex.name;
      const options = Cut.swapsFor(lifted);
      const list = options.length
        ? options.map((o) => `<button type="button" class="linkish" data-act="swap-pick" data-pid="${esc(pid)}" data-did="${esc(did)}" data-eid="${esc(eid)}" data-name="${esc(o.name)}" data-why="${esc(o.why)}" data-lib="${esc(o.libId || '')}"><b>${esc(o.name)}</b><br><span class="muted small">${esc(o.area)}</span><br><span class="small">${esc(o.why)}</span></button>`).join('')
        : `<p>No kinder swap is listed for ${esc(lifted)}.</p>`;
      const clear = dr.swap ? `<button type="button" data-act="swap-clear" data-pid="${esc(pid)}" data-did="${esc(did)}" data-eid="${esc(eid)}">Use ${esc(ex.name)} again</button>` : '';
      openSheet('Swap', `${list}${clear}<p class="muted small">${esc(Cut.PHYSIO)}</p>`);
      return;
    }
    case 'swap-pick': {
      const dr = (getDraft(pid, did)[eid] ||= {});
      dr.swap = { name: el.dataset.name, why: el.dataset.why, libId: el.dataset.lib || '' };
      saveDrafts(); closeSheet(); render(); return;
    }
    case 'swap-clear': {
      const dr = getDraft(pid, did)[eid];
      if (dr) delete dr.swap;
      saveDrafts(); closeSheet(); render(); return;
    }
    case 'catch-meal': {
      const p = presets().find((x) => x.id === el.dataset.id);
      const date = addDays(today(), -1);
      if (!p) return;
      S.meals.push({ id: uid(), date, at: atOn(date, '12:00'), name: p.name, kcal: p.kcal, p: p.p, c: p.c, f: p.f, servings: 1, ref: p.ref || `preset:${p.id}`, kind: 'preset', slot: 'Lunch' });
      toast(`Logged ${p.name.split(':')[0]} for yesterday`);
      break;
    }
    case 'report-share': {
      const weeks = Cut.weeksFor(today(), '2026-10-01');
      const monday = ui.reportWeek && weeks.some((w) => w.monday === ui.reportWeek) ? ui.reportWeek : weeks[0]?.monday;
      if (!monday) return;
      const rep = weeklyReportFor(monday);
      const rows = reportRows(rep);
      Share.reportCard({ range: `${fmtDate(rep.monday)} – ${fmtDate(rep.sunday)}`, rows, note: 'Chains keep counting from their start date. Iron & Eggs' }).then((cv) => Share.toBlob(cv)).then((blob) => {
        if (!blob) { toast('Couldn\'t make the image'); return; }
        return Share.file(blob, `iron-and-eggs-week-${monday}.png`, 'Weekly report');
      }).then((how) => { if (how && how !== 'cancelled') toast(how === 'shared' ? 'Shared' : 'Image saved'); });
      return;
    }
    case 'lib-open': openLibrary({ mode: el.dataset.mode, pid, did, eid }); return;
    case 'lib-back': if (libMode) openLibrary(libMode); return;
    case 'lib-howto': { const l = LIB?.byId.get(el.dataset.lib); if (l) openHowTo(l, true); return; }
    case 'howto': {
      const { ex } = currentEx(pid, did, eid);
      const l = ex && libForShown(ex, getDraft(pid, did)[eid]);
      if (l) openHowTo(l, false); else openLibrary({ mode: 'swap', pid, did, eid, where: 'log' });
      return;
    }
    case 'lib-pick': {
      const l = LIB?.byId.get(el.dataset.lib);
      const m = libMode;
      if (!l || !m) return;
      if (m.mode === 'gym') {
        const g = currentGym();
        if (g && !g.machines.includes(l.id)) g.machines.push(l.id);
        closeSheet(); toast(`${l.name} added to ${g?.name || 'this gym'}`); break;
      }
      if (m.mode === 'add') {
        placeNew([exerciseFromItem(l)]);
        closeSheet(); toast(`${l.name} added`); break;
      }
      const { prog, day, ex } = currentEx(m.pid, m.did, m.eid);
      if (!ex || !prog) return;
      if (m.mode === 'live-swap') {
        const remember = document.getElementById('swap-remember')?.checked;
        if (remember && day?.exercises?.includes(ex)) {
          const prev = ex.name;
          ex.name = l.name; ex.libId = l.id;
          if (!aliasConflict(exKey(l.name), historyKey(prev))) rememberAlias(l.name, prev);
          prog.edited = true;
          const dr = getDraft(m.pid, m.did)[ex.id];
          if (dr) delete dr.swap;
        } else {
          const dr = (getDraft(m.pid, m.did)[ex.id] ||= {});
          dr.swap = { name: l.name, why: 'For this workout', libId: l.id };
          saveDrafts();
        }
        closeSheet(); toast(`Swapped to ${l.name}`); break;
      }
      if (!day) return;
      if (el.dataset.link) { ex.libId = l.id; toast('Linked: How to do it now shows this one'); }
      else {
        const prev = ex.name;
        ex.name = l.name; ex.libId = l.id;
        if (prev !== l.name && !aliasConflict(exKey(l.name), historyKey(prev))) rememberAlias(l.name, prev);
        toast(`Swapped to ${l.name}`);
      }
      prog.edited = true;
      closeSheet(); break;
    }
    case 'lib-add-many': {
      const ids = [...(libMode?.picked || [])];
      const list = ids.map((id) => LIB?.byId.get(id)).filter(Boolean).map((l) => exerciseFromItem(l));
      if (!list.length) { toast('Tick the exercises to add'); return; }
      placeNew(list);
      closeSheet(); toast(list.length === 1 ? `${list[0].name} added` : `${list.length} exercises added`); break;
    }
    case 'lib-kind':
      S.settings.kindJoints = !S.settings.kindJoints;
      el.setAttribute('aria-pressed', S.settings.kindJoints ? 'true' : 'false');
      save(); drawLib(); return;
    case 'lib-mine':
      ui.libMine = !ui.libMine;
      el.setAttribute('aria-pressed', ui.libMine ? 'true' : 'false');
      drawLib(); return;
    case 'ex-custom-edit': {
      const c = (S.customExercises || []).find((x) => x.id === el.dataset.lib);
      if (c) openCreate(c);
      return;
    }
    case 'ex-custom-del': {
      const id = el.dataset.lib;
      ask('Delete this exercise from your list? Workouts that already use the name keep it.', 'Delete', () => {
        S.customExercises = (S.customExercises || []).filter((x) => x.id !== id);
        if (LIB_RAW) refreshLib();
      });
      return;
    }
    case 'ex-duplicate': {
      const l = LIB?.byId.get(el.dataset.lib);
      if (!l) return;
      const g = Library.guess(l.name);
      openCreate({ name: l.name, equipment: Library.GEAR.includes(l.equipment) ? l.equipment : g.equipment, primary: l.primary, joints: l.joints, type: g.type, sets: 3, reps: '8–12' });
      return;
    }
    case 'gym-open': openGym(pid, did); return;
    case 'gym-pick': {
      S.settings.currentGym = el.dataset.id;
      save();
      render();
      openGym(el.dataset.pid, el.dataset.did);
      return;
    }
    case 'gym-confirm': {
      const g = (S.gyms || []).find((x) => x.id === el.dataset.id);
      if (g) g.typical = false;
      save(); toast('Gym list saved'); openGym(el.dataset.pid, el.dataset.did); return;
    }
    case 'gym-fit': openGymFit(pid, did); return;
    case 'machine-use': {
      const l = LIB?.byId.get(el.dataset.lib);
      if (!l || !machinePick) return;
      (S.exPhotos ||= {})[l.id] = machinePick.photoId;
      if (document.getElementById('machine-at-gym')?.checked && currentGym() && !currentGym().machines.includes(l.id)) currentGym().machines.push(l.id);
      if (libMode?.mode === 'add' && libMode.pid) placeNew([exerciseFromItem(l)]);
      const name = l.name;
      machinePick = null;
      closeSheet(); toast(libMode?.pid ? `${name} added` : `Photo saved on ${name}`); break;
    }
    case 'machine-create': {
      const pick = machinePick;
      const g = Library.guess(pick?.title || '');
      openCreate({ ...g, name: pick?.title || '', photoId: pick?.photoId || '', primary: g.primary });
      return;
    }
    case 'chart-ex': ui.chartEx = el.dataset.v; render(); document.getElementById('progress-card')?.scrollIntoView({ block: 'start' }); return;
    case 'chart-pt': {
      const sr = liftSeries().find((x) => x.key === ui.chartEx) || liftSeries()[0];
      const p = sr?.pts[Number(el.dataset.i)];
      const out = document.getElementById('chart-read');
      if (p && out) out.innerHTML = `<b>${fmtDate(p.date)}</b> · ${esc(setText(p.set))} · ${fmtNum(round1(p.v))} kg estimated`;
      document.querySelectorAll('.liftchart .pt').forEach((g) => g.classList.toggle('on', g === el));
      return;
    }
    case 'fast-toggle': {
      const d = el.dataset.date;
      if (isFast(d)) delete S.fastDays[d]; else { S.fastDays[d] = true; toast('Fast day: counted as 0 kcal plus anything you log'); }
      break;
    }
    case 'fast-start': {
      if (activeFast()) return;
      const start = new Date().toISOString();
      if (!Array.isArray(S.fasts)) S.fasts = [];
      S.fasts.push({ id: uid(), start, end: null });
      markFastSpan(start, start);
      toast('Fast started');
      break;
    }
    case 'fast-stop': {
      const f = activeFast();
      if (!f) return;
      f.end = new Date().toISOString();
      markFastSpan(f.start, f.end);
      toast(`Fast stopped · ${fmtElapsed(new Date(f.end) - new Date(f.start))}`);
      break;
    }
    case 'fast-del':
      ask('Delete this fast? Days it marked stay marked.', 'Delete', () => { S.fasts = (S.fasts || []).filter((x) => x.id !== el.dataset.id); });
      return;
    case 'gironda-on':
    case 'gironda-off': {
      const v = a === 'gironda-on' ? 'on' : 'off';
      const date = today();
      if (!S.girondaDays || typeof S.girondaDays !== 'object') S.girondaDays = {};
      if (S.girondaDays[date] === v) delete S.girondaDays[date];
      else S.girondaDays[date] = v;
      break;
    }
    case 'chain-add': openSheet('New chain', chainForm()); return;
    case 'chain-edit': {
      const c = (S.chains || []).find((x) => x.id === el.dataset.id);
      if (c) openSheet('Edit chain', chainForm(c));
      return;
    }
    case 'chain-reset': {
      const c = (S.chains || []).find((x) => x.id === el.dataset.id);
      if (!c) return;
      ask(`Reset ${c.name}? The start date becomes today, so this is day 1 again.`, 'Reset', () => { c.since = today(); S.settings.chainsSeeded = true; });
      return;
    }
    case 'chain-del': {
      const c = (S.chains || []).find((x) => x.id === el.dataset.id);
      if (!c) return;
      ask(`Delete ${c.name}?`, 'Delete', () => {
        S.chains = S.chains.filter((x) => x.id !== c.id);
        S.settings.chainsSeeded = true;
        if (c.id === 'gironda-eating') S.settings.girondaChainSeeded = true;
      });
      return;
    }
    case 'preset-log': {
      const p = presets().find((x) => x.id === el.dataset.id);
      const d = el.dataset.date || ui.fuelDate || today();
      if (!p) return;
      logPreset(p, d);
      toast(`Added ${p.name.split(':')[0]}`);
      break;
    }
    case 'dolce-filter': ui.dolceMeal = el.dataset.v; render(); return;
    case 'dolce-open': openDolceRecipe(el.dataset.id, el.dataset.date); return;
    case 'dolce-step': {
      const r = Meals.recipeById(el.dataset.id);
      if (!r) return;
      dolceCount = Math.max(1, Math.min(6, dolceCount + Number(el.dataset.dir)));
      drawDolceRecipe(r);
      return;
    }
    case 'dolce-log': {
      const r = Meals.recipeById(el.dataset.id);
      if (!r) return;
      const one = Meals.perServing(r);
      const n = dolceCount;
      const d = dolceDate || ui.fuelDate || today();
      const at = nowOn(d);
      S.meals.push({ id: uid(), date: d, at, name: r.name, kcal: one.kcal, p: one.p, c: one.c, f: one.f, fi: one.fi, servings: n, ref: `dolce-recipe:${r.id}`, kind: 'dolce', slot: slotForTime(at) });
      closeSheet();
      toast(n === 1 ? `Logged ${r.name}` : `Logged ${n} servings`);
      break;
    }
    case 'dolce-save': {
      const r = Meals.recipeById(el.dataset.id);
      if (!r) return;
      const copy = Meals.cleanRecipe({ id: `rc-${uid()}`, name: r.name, serves: r.serves, lines: r.lines, kcal: r.kcal, p: r.p, c: r.c, f: r.f, note: Meals.CREDIT });
      if (!copy) return;
      (S.myRecipes ||= []).push(copy);
      closeSheet();
      toast('Saved to My recipes. Edit it there if you want.');
      break;
    }
    case 'style-log': {
      const meal = styleById(el.dataset.style, el.dataset.id);
      if (!meal) return;
      logStyleMeal(meal, el.dataset.date || ui.fuelDate || today());
      toast(`Logged ${meal.name.split(':')[0]}`);
      break;
    }
    case 'recipe-log': {
      const r = (S.myRecipes || []).find((x) => x.id === el.dataset.id);
      if (!r) return;
      logRecipe(r, el.dataset.date || ui.fuelDate || today());
      toast(`Logged ${r.name}`);
      break;
    }
    case 'recipe-new': openRecipeForm(); return;
    case 'recipe-edit': {
      const r = (S.myRecipes || []).find((x) => x.id === el.dataset.id);
      if (r) openRecipeForm(r);
      return;
    }
    case 'recipe-del': {
      const r = (S.myRecipes || []).find((x) => x.id === el.dataset.id);
      if (!r) return;
      ask(`Delete ${r.name}? Meals already logged stay.`, 'Delete', () => { S.myRecipes = S.myRecipes.filter((x) => x.id !== r.id); closeSheet(); });
      return;
    }
    case 'garmin-type': openGarminForm(garminFor(today()) || {}, garminFor(today())?.photoId || '', today()); return;
    case 'preset-add': openSheet('New preset', presetForm()); return;
    case 'preset-edit': {
      const p = presets().find((x) => x.id === el.dataset.id);
      if (p) openSheet('Edit preset', presetForm(p));
      return;
    }
    case 'preset-del': {
      const p = presets().find((x) => x.id === el.dataset.id);
      if (!p) return;
      ask(`Delete ${p.name}?`, 'Delete', () => { S.mealPresets = presets().filter((x) => x.id !== p.id); closeSheet(); });
      return;
    }
    case 'ph-ai': photoAI(); return;
    case 'ph-manual': {
      const ps = photoState;
      const url = ps.url, id = ps.rec.id;
      // The one-off form takes over: saving it attaches the photo; cancelling drops it (closeSheet).
      openSheet('One-off meal', `<img class="phprev" src="${url}" alt="Your photo">${mealForm('oneoff-form', { date: ui.fuelDate || today(), name: (document.getElementById('ph-note')?.value || '').slice(0, 80) }, `<input type="hidden" name="photoId" value="${esc(id)}">`)}`);
      return;
    }
    case 'ph-del': photoState.items.splice(Number(el.dataset.i), 1); drawPhoto(); return;
    case 'ph-add-row': photoState.items.push({ name: 'Food', grams: 100, kcal: 0, p: 0, c: 0, f: 0, confidence: '' }); drawPhoto(); return;
    case 'ph-save': {
      const ps = photoState;
      const d = ui.fuelDate || today(), at = nowOn(d), slot = document.getElementById('ph-slot')?.value || slotForTime(at);
      for (const it of ps.items) S.meals.push({ id: uid(), date: d, at, name: it.grams ? `${it.name} (${fmtNum(it.grams)} g)` : it.name, kcal: Math.round(it.kcal || 0), p: round1(it.p || 0), c: round1(it.c || 0), f: round1(it.f || 0), servings: 1, ref: null, kind: 'photo', slot, photoId: ps.rec.id });
      ps.used = true;
      toast(`${ps.items.length} item${ps.items.length === 1 ? '' : 's'} added`);
      closeSheet(); break;
    }
    case 'ai-key-clear': FoodAI.setKey(''); toast('API key removed from this phone'); render(); return;
    case 'ai-gkey-clear': ask('Remove the Gemini key from this phone? Deliberation Council uses the same key, so it will need it again too.', 'Remove', () => { FoodAI.setGeminiKey(''); toast('Gemini key removed'); }); return;
    case 'ai-provider': FoodAI.setProvider(el.dataset.v); render(); return;
    case 'del-meas': S.measurements = S.measurements.filter((m) => m.date !== el.dataset.date); toast('Measurements removed'); break;
    case 'del-weight': S.weights = S.weights.filter((w) => w.date !== el.dataset.date); break;
    case 'bring-iron': ask('Replace everything here with your data from Iron & Eggs Classic?', 'Replace', () => { if (bringIron()) toast('Iron & Eggs Classic data brought over'); }); return;
    case 'bring-iron-now': closeSheet(); if (bringIron()) toast('Iron & Eggs Classic data brought over'); break;
    case 'backup': sendBackup(false); return;
    case 'backup-share': sendBackup(true); return;
    case 'drive-now': if (typeof Drive !== 'undefined') Drive.uploadNow(); return;
    case 'drive-reconnect': if (typeof Drive !== 'undefined') Drive.reconnect(); return;
    case 'drive-combine': Drive.combine().then((n) => { render(); toast(n < 0 ? 'Couldn\'t reach Drive. Nothing was changed.' : `Added ${n} session${n === 1 ? '' : 's'}`); }); return;
    case 'drive-separate': Drive.keepSeparate().then(() => render()); return;
    case 'drive-newset': delete S.settings.driveNewSet; break;
    case 'drive-shrink': if (typeof Drive !== 'undefined') Drive.confirmShrink(); return;
    case 'backup-snooze': S.settings.backupSnooze = addDays(today(), 3); break;
    case 'share-week': openShareWeek(); return;
    case 'share-week-go': case 'share-week-save': {
      if (!shareBlob) return;
      Share.file(shareBlob, `iron-and-eggs-week-${today()}.png`, `My week on Iron & Eggs · ${APP_URL}`, a === 'share-week-save')
        .then((how) => { if (how !== 'cancelled') toast(how === 'shared' ? 'Shared' : 'Image saved'); });
      return;
    }
    case 'challenge-start': S.challenge = { start: today() }; toast(`Day 1 of ${CHALLENGE_DAYS}. Share your first card on Sunday`); break;
    case 'challenge-end': S.challenge = null; break;
    case 'install-go': if (installPrompt) { installPrompt.prompt(); installPrompt.userChoice?.finally(() => { installPrompt = null; render(); }); } return;
    case 'install-dismiss': S.settings.installDismissed = true; break;
    case 'diary-rec': startDiary('video', el.dataset.facing || 'user'); return;
    case 'diary-voice': startDiary('audio'); return;
    case 'diary-stop': stopDiaryRecorder(); return;
    case 'diary-pick': document.getElementById('diary-file')?.click(); return;
    case 'diary-discard': closeSheet(); return;
    case 'diary-share': case 'diary-download': {
      const entry = (S.diary || []).find((x) => x.id === el.dataset.id);
      if (entry) shareDiary(entry, a === 'diary-download');
      return;
    }
    case 'diary-del': ask('Delete this diary entry? The clip is removed from this phone. A YouTube video, if you uploaded one, stays on YouTube.', 'Delete', () => {
      const id = el.dataset.id;
      S.diary = (S.diary || []).filter((x) => x.id !== id);
      Diary.remove(id).catch(() => {});
    }); return;
    case 'diary-yt': {
      const entry = (S.diary || []).find((x) => x.id === el.dataset.id);
      if (!entry || entry.kind !== 'video') { toast('Only a video can go to YouTube'); return; }
      openYoutube(entry);
      return;
    }
    case 'yt-go': {
      const entry = (S.diary || []).find((x) => x.id === el.dataset.id);
      if (!entry || entry.kind !== 'video') { toast('Only a video can go to YouTube'); return; }
      startYoutubeUpload(entry);
      return;
    }
    case 'reset-all': ask('Delete all of this app\'s data on this phone? This can\'t be undone.', 'Delete everything', () => { S = freshState(); ui.drafts = {}; saveDrafts(); Photos.clear().catch(() => {}); Photos.clearThumbs?.().catch(() => {}); Diary.clear().catch(() => {}); }); return;
    default: return;
  }
  commit();
});

// Typing into set inputs saves the draft without re-rendering (so focus isn't lost).
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'compare-range') { paintCompare(); return; }
  if (t.dataset.draft) {
    const [pid, did, eid, s, field] = t.dataset.draft.split('|');
    ui.focusEid = eid;
    const dr = (getDraft(pid, did)[eid] ||= {});
    if (s === 'note') dr.note = t.value;
    else if (String(s).startsWith('wu')) {
      const i = Number(String(s).slice(2));
      dr.warmups ||= [];
      (dr.warmups[i] ||= {})[field] = t.value;
    } else { dr.sets ||= []; (dr.sets[Number(s)] ||= {})[field] = t.value; if (!dr.sets[Number(s)].wu) noteSet(pid, did, eid, Number(s)); }
    saveDrafts();
    const live = t.closest('.excard')?.querySelector('.pr-live');
    if (live && s !== 'note') {
      const { ex } = findEx(pid, did, eid);
      const shown = dr.swap?.name || ex?.name || '';
      live.textContent = prText(shown, dr.sets);
    }
    return;
  }
  if (t.dataset.live === 'recipe-q') {
    ui.recipeQuery = t.value;
    const pos = t.selectionStart;
    render();
    const again = document.getElementById('recipe-q');
    again.focus(); again.setSelectionRange(pos, pos);
    return;
  }
  if (t.form?.id === 'label-form') { labelPreview(); return; }
  if (t.form?.id === 'setup-form') {
    if (['kcalGoal', 'proteinGoal', 'carbGoal', 'fatGoal'].includes(t.name)) t.dataset.touched = t.value.trim() ? '1' : '';
    else refreshSetup(t.form);
    return;
  }
  if (t.dataset.live === 'lib-q') { drawLib(); return; }
  if (t.id === 'recipe-lines') { paintRecipeCalc(); return; }
  if (t.form?.id === 'recipe-form' && ['kcal', 'p', 'c', 'f'].includes(t.name)) t.dataset.touched = '1';
  if (t.dataset.ph && photoState) {
    const [i, k] = t.dataset.ph.split('|');
    const it = photoState.items[Number(i)];
    if (!it) return;
    if (k === 'name') { it.name = t.value; return; }
    const v = num(t.value) ?? 0;
    if (k === 'grams' && it.grams > 0 && v > 0) {
      // Scale this item from its previous weight, and show the new numbers without redrawing (focus stays put).
      const r = v / it.grams;
      for (const m of ['kcal', 'p', 'c', 'f']) {
        it[m] = m === 'kcal' ? Math.round(it[m] * r) : round1(it[m] * r);
        const box = document.querySelector(`[data-ph="${i}|${m}"]`);
        if (box) box.value = fmtNum(it[m]);
      }
    }
    it[k] = v;
    return;
  }
  if (t.dataset.live === 'picker-q') {
    const q = t.value.trim().toLowerCase();
    document.querySelectorAll('.picker-list .pick').forEach((b) => { b.hidden = !!q && !b.dataset.name.includes(q); });
    offSearchSoon(q);
  }
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.edit) {
    const { prog, day, ex } = findEx(t.dataset.pid, t.dataset.did, t.dataset.eid);
    const k = t.dataset.edit;
    if (k === 'dayname') { if (t.value.trim()) day.name = t.value.trim(); }
    else if (k === 'progname') { if (t.value.trim()) prog.name = t.value.trim().slice(0, 60); }
    else if (ex) {
      if (k === 'ss') ex.ss = t.checked;
      else if (k === 'sets') ex.sets = Math.max(1, Math.round(num(t.value) || 1));
      else if (k === 'name') {
        const next = t.value.trim();
        if (!next || next === ex.name) { /* unchanged */ }
        else {
          const prev = ex.name;
          const oldK = historyKey(prev);
          const newK = exKey(next);
          ex.name = next;
          if (newK !== oldK && aliasConflict(newK, oldK)) {
            save();
            ask(`"${next}" already has its own log. Merge it with ${prev}?`, 'Merge logs', () => { rememberAlias(next, prev); toast('Logs merged. One history for both names.'); });
            return;
          }
          if (newK !== oldK) { rememberAlias(next, prev); toast('Renamed. Your log stays with this lift.'); }
        }
      }
      else ex[k] = t.value;
    }
    prog.edited = true;
    commit();
    return;
  }
  if (t.id === 'meal-photo-in') {
    const file = t.files?.[0];
    t.value = '';
    if (file) Photos.add(ui.fuelDate || today(), 'meal', file).then(openPhotoLog, () => toast('Couldn\'t save the photo'));
    return;
  }
  if (t.id === 'ai-key') { if (t.value.includes('•')) return; FoodAI.setKey(t.value); toast(t.value.trim() ? 'API key saved on this phone' : 'API key removed'); render(); return; }
  if (t.id === 'ai-model') { FoodAI.setModel(t.value); toast('Model saved'); return; }
  if (t.id === 'ai-gkey') { if (t.value.includes('•')) return; FoodAI.setGeminiKey(t.value); toast(t.value.trim() ? 'Gemini key saved on this phone' : 'Gemini key removed'); render(); return; }
  if (t.id === 'ai-free-url') { FoodAI.setFreeUrl(t.value); toast(FoodAI.getFreeUrl() ? 'Free service address saved' : 'Free service address cleared'); render(); return; }
  if (t.id === 'ai-gmodel') { FoodAI.setGeminiModel(t.value); toast('Gemini model saved'); return; }
  if (t.classList?.contains('photo-in')) {
    const file = t.files?.[0];
    const date = document.getElementById('photo-date')?.value || today();
    if (file && isoDay(date) && date <= today()) {
      Photos.add(date, t.dataset.pose, file).then((rec) => {
        S.photos = Cut.cleanPhotos([...(S.photos || []).filter((p) => p.id !== rec.id), rec]);
        save();
        toast(`${cap(t.dataset.pose)} photo saved`);
        fillPhotos();
      }, () => toast('Couldn\'t save the photo'));
    }
    t.value = '';
    return;
  }
  if (t.id === 'compare-before' || t.id === 'compare-after') { paintCompare(); return; }
  if (t.id === 'report-week') { ui.reportWeek = t.value; render(); return; }
  if (t.id === 'chart-ex') { ui.chartEx = t.value; render(); return; }
  // The library list redraws on 'input' only: redrawing again on 'change' (when the search box loses focus to a
  // tap on a result) would replace the result under the finger and lose the tap.
  if (t.id === 'bg-pick') { S.settings.background = t.value === 'plain' ? 'plain' : 'photo'; commit(); return; }
  if (t.id === 'handle-set' || t.id === 'share-handle') {
    S.settings.handle = t.value.trim().slice(0, 40); save();
    if (t.id === 'share-handle') openShareWeek(); else toast('Saved');
    return;
  }
  if (t.id === 'hc-toggle') { S.settings.highContrast = t.checked; commit(); return; }
  if (t.id === 'gironda-toggle') { S.settings.girondaBar = t.checked; commit(); return; }
  if (t.id === 'drive-toggle') {
    if (typeof Drive === 'undefined' || !Drive.available()) { t.checked = false; return; }
    S.settings.driveAuto = t.checked;
    save();
    if (t.checked) Drive.enable(); else Drive.disable();
    render();
    return;
  }
  if (t.id === 'tempo-set') {
    const parsed = Session.parseTempo(t.value);
    if (!parsed) { toast('Tempo is four numbers, like 3-1-1-0'); return; }
    S.settings.tempo = parsed.join('-');
    save();
    return;
  }
  if (t.id === 'label-file') {
    const file = t.files?.[0];
    t.value = '';
    if (file) readLabelFile(file);
    return;
  }
  if (t.id === 'garmin-file') {
    const file = t.files?.[0];
    t.value = '';
    if (file) onGarminFile(file);
    return;
  }
  if (t.id === 'recipe-file') {
    const file = t.files?.[0];
    t.value = '';
    if (file) onRecipeFile(file);
    return;
  }
  if (t.id === 'garmin-remind') {
    S.settings.garminRemind = t.checked;
    save();
    if (t.checked && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission().then(() => { render(); armGarminReminder(); }).catch(() => {});
    } else armGarminReminder();
    render();
    return;
  }
  if (t.id === 'garmin-time') {
    if (/^\d{2}:\d{2}$/.test(t.value)) { S.settings.garminRemindAt = t.value; save(); armGarminReminder(); }
    return;
  }
  if (t.id === 'machine-file') {
    const file = t.files?.[0];
    t.value = '';
    if (file) onMachineFile(file);
    return;
  }
  if (t.dataset.gear && currentGym()) {
    const g = currentGym();
    const gear = t.dataset.gear;
    g.gear = t.checked ? [...new Set([...g.gear, gear])] : g.gear.filter((x) => x !== gear);
    save();
    return;
  }
  if (t.matches?.('[data-lib-tick]')) {
    if (libMode) {
      libMode.picked ||= new Set();
      if (t.checked) libMode.picked.add(t.dataset.libTick);
      else libMode.picked.delete(t.dataset.libTick);
    }
    const n = libMode?.picked?.size || 0;
    const b = document.getElementById('lib-add-many');
    if (b) b.textContent = n ? `Add ${n}` : 'Add selected';
    return;
  }
  if (t.id === 'restore-file') {
    const file = t.files?.[0];
    if (file) file.text().then(restoreFrom);
    t.value = '';
  }
});

const formNum = (fd, k) => num(fd.get(k));
function macrosFrom(fd) {
  const p = formNum(fd, 'p') ?? 0, c = formNum(fd, 'c') ?? 0, f = formNum(fd, 'f') ?? 0;
  return { kcal: formNum(fd, 'kcal') ?? Math.round(4 * p + 4 * c + 9 * f), p, c, f };
}

document.addEventListener('submit', (e) => {
  const f = e.target;
  e.preventDefault();
  const fd = new FormData(f);
  switch (f.id) {
    case 'scan-form': scanLookup(document.getElementById('x-code').value.trim()); return;
    case 'label-form': {
      const form = f;
      const name = String(fd.get('name') || '').trim().slice(0, 80);
      const raw = (k) => { const v = String(fd.get(k) ?? '').trim(); return v === '' ? null : num(v); };
      const kcal = raw('kcal'), protein = raw('p'), carbs = raw('c'), fat = raw('f'), grams = raw('grams');
      if (!name) { toast('Name the food'); return; }
      if (kcal == null || protein == null || carbs == null || fat == null) { toast('Enter kcal, fat, carbs and protein per 100 g'); return; }
      if (!grams || grams <= 0 || grams > 5000) { toast('Enter the grams eaten'); return; }
      const scaled = Label.scale100({ kcal, p: protein, c: carbs, f: fat }, grams);
      const d = ui.fuelDate || today(), at = nowOn(d);
      S.meals.push({ id: uid(), date: d, at, name: `${name} (${fmtNum(grams)} g)`, kcal: scaled.kcal, p: scaled.p, c: scaled.c, f: scaled.f, servings: 1, ref: null, kind: 'label', slot: slotForTime(at) });
      if (fd.get('keep')) {
        const saved = { name, kcal: Math.round(kcal), p: round1(protein), c: round1(carbs), f: round1(fat) };
        const cur = form.dataset.id && (S.labels || []).find((x) => x.id === form.dataset.id);
        if (cur) Object.assign(cur, saved);
        else S.labels = [{ id: uid(), ...saved }, ...(S.labels || [])].slice(0, 40);
      }
      closeSheet(); toast(`Logged ${name}`); break;
    }
    case 'scan-add': {
      const food = scanState?.food, g = num(document.getElementById('x-sg').value);
      if (!food || !g || g <= 0) { toast('Enter the grams eaten'); return; }
      const k = g / 100;
      const d = ui.fuelDate || today(), at = nowOn(d);
      S.meals.push({ id: uid(), date: d, at, name: `${food.name} (${fmtNum(g)} g)`, kcal: Math.round(food.kcal * k), p: round1(food.p * k), c: round1(food.c * k), f: round1(food.f * k), servings: 1, ref: null, kind: 'scan', slot: scanState.slot || slotForTime(at) });
      if (food.code) S.scanned = [food, ...(S.scanned || []).filter((x) => x.code !== food.code)].slice(0, 50); // remembered for offline use
      closeSheet(); toast('Added to your log'); break;
    }
    case 'weigh-form': case 'weight-form': {
      const kg = formNum(fd, 'kg');
      if (!kg || kg < 20 || kg > 400) { toast('Enter a weight in kg'); return; }
      const date = fd.get('date') || today();
      S.weights = S.weights.filter((w) => w.date !== date);
      S.weights.push({ date, kg: round1(kg) });
      if (S.settings.startWeight == null) S.settings.startWeight = round1(kg);
      const fresh = freshBadges();
      toast(fresh.length ? `${fmtNum(round1(kg))} kg saved · badge ${fresh.join(', ')} kg` : `${fmtNum(round1(kg))} kg saved`); break;
    }
    case 'catch-weight': {
      const kg = formNum(fd, 'kg');
      if (!kg || kg < 20 || kg > 400) { toast('Enter a weight in kg'); return; }
      const date = addDays(today(), -1);
      S.weights = S.weights.filter((w) => w.date !== date);
      S.weights.push({ date, kg: round1(kg) });
      const fresh = freshBadges();
      toast(fresh.length ? `${fmtNum(round1(kg))} kg for yesterday · badge ${fresh.join(', ')} kg` : `${fmtNum(round1(kg))} kg saved for yesterday`); break;
    }
    case 'targets-form': {
      const st = S.settings;
      for (const k of ['kcalGoal', 'proteinGoal', 'carbGoal', 'fatGoal']) { const v = formNum(fd, k); if (v != null && v >= 0) st[k] = Math.round(v); }
      st.startWeight = formNum(fd, 'startWeight');
      if (isoDay(fd.get('cutStart'))) st.cutStart = fd.get('cutStart');
      { const h = formNum(fd, 'heightCm'); st.heightCm = h && h > 100 && h < 250 ? h : null; }
      st.sex = fd.get('sex') === 'female' ? 'female' : 'male';
      const tgt = formNum(fd, 'target'); if (tgt) st.target = tgt;
      if (fd.get('cycleStart')) st.cycleStart = fd.get('cycleStart');
      toast('Saved'); break;
    }
    case 'setup-form': {
      const st = S.settings;
      const age = formNum(fd, 'age'), h = formNum(fd, 'heightCm'), w = formNum(fd, 'weight'), tgt = formNum(fd, 'target');
      if (!age || age < 13 || age > 100) { toast('Enter your age'); return; }
      if (!h || h < 100 || h > 250) { toast('Enter your height in cm'); return; }
      if (!w || w < 30 || w > 400 || !tgt || tgt < 30 || tgt > 400) { toast('Enter your weight and target in kg'); return; }
      Object.assign(st, { sex: fd.get('sex') === 'female' ? 'female' : 'male', age: Math.round(age), heightCm: round1(h), target: round1(tgt), activity: fd.get('activity') });
      for (const k of ['kcalGoal', 'proteinGoal', 'carbGoal', 'fatGoal']) { const v = formNum(fd, k); if (v != null && v >= 0) st[k] = Math.round(v); }
      const prog = S.programs[fd.get('program')];
      if (prog) { st.family = prog.family; st.active[prog.family] = prog.id; if (prog.family === 'hit') st.tier = prog.tier || 'intermediate'; }
      const lw = latestWeight();
      if (!lw || lw.kg !== round1(w)) { S.weights = S.weights.filter((x) => x.date !== today()); S.weights.push({ date: today(), kg: round1(w) }); }
      if (!st.setupDone || st.startWeight == null) st.startWeight = round1(w);
      st.setupDone = true;
      ui.dayId = null;
      closeSheet(); toast('Targets saved. Good luck!'); break;
    }
    case 'prog-new-form': {
      const name = String(fd.get('name') || '').trim();
      if (!name) return;
      const src = S.programs[fd.get('from')];
      const n = Math.min(7, Math.max(1, Number(fd.get('days')) || 3));
      const rest = String(fd.get('rest') || '');
      const prog = {
        id: `my-${uid()}`, family: 'custom', name: name.slice(0, 60), edited: true,
        days: src ? cloneDays(src.days).map(({ weeks, group, ...d }) => d) : Array.from({ length: n }, (_, i) => ({ id: uid(), name: `Day ${i + 1}`, exercises: [] })),
      };
      if (rest) prog.restDays = rest.split('-').map(Number);
      else if (src?.restDays) prog.restDays = [...src.restDays];
      if (src) prog.about = `Copied from ${src.name}.`;
      S.programs[prog.id] = prog;
      S.settings.family = 'custom'; S.settings.active.custom = prog.id;
      ui.dayId = prog.days[0].id; ui.editProgram = !src; ui.tab = 'train'; ui.sub.train = 'log';
      closeSheet(); toast(src ? `${prog.name} created from a copy` : `${prog.name} created: add exercises to each day`); break;
    }
    case 'coach-form': {
      const parsed = Coach.programme(String(fd.get('reply') || ''));
      if (!parsed.ok) { toast(parsed.error); return; }
      const prog = parsed.programme;
      prog.id = `my-${uid()}`;
      for (const day of prog.days) { day.id = uid(); for (const e of day.exercises) e.id = uid(); }
      S.programs[prog.id] = prog;
      S.settings.family = 'custom'; S.settings.active.custom = prog.id;
      ui.dayId = prog.days[0].id; ui.editProgram = false; ui.tab = 'train'; ui.sub.train = 'log';
      toast(`${prog.name} saved from Coach Mike`); break;
    }
    case 'meas-form': {
      const date = fd.get('date') || today();
      const row = {};
      for (const m of MEASURES) { const v = formNum(fd, m); if (v != null && v > 0 && v < 300) row[m] = round1(v); }
      if (!Object.keys(row).length) { toast('Enter at least one measurement'); return; }
      const prev = S.measurements.find((x) => x.date === date) || {};
      S.measurements = S.measurements.filter((x) => x.date !== date);
      S.measurements.push({ ...prev, ...row, date });
      toast('Measurements saved'); break;
    }
    case 'servings-form': {
      const k = formNum(fd, 'servings');
      if (!k || k <= 0) { toast('Enter how many servings'); return; }
      const food = findFood(f.dataset.id);
      addMealFromFood(food, k, null, document.getElementById('serv-slot')?.value);
      closeSheet(); toast(`Logged ${food.name.split(':')[0]}`); break;
    }
    case 'oneoff-form': case 'meal-edit-form': {
      const name = String(fd.get('name') || '').trim();
      if (!name) return;
      const date = fd.get('date') || today();
      const m = f.id === 'meal-edit-form' ? S.meals.find((x) => x.id === f.dataset.id) : { id: uid(), kind: 'oneoff', ref: null };
      if (!m) return;
      Object.assign(m, { name, date, at: atOn(date, fd.get('time')), slot: fd.get('slot'), servings: formNum(fd, 'servings') || 1, ...macrosFrom(fd) });
      if (f.id === 'oneoff-form') {
        if (fd.get('photoId')) m.photoId = String(fd.get('photoId'));
        S.meals.push(m);
        if (fd.get('keep')) S.myFoods.push({ id: uid(), name, meal: m.slot, serves: 1, kcal: m.kcal, p: m.p, c: m.c, f: m.f, ingredients: [], method: '' });
      }
      ui.fuelDate = date;
      closeSheet(); toast('Saved'); break;
    }
    case 'diary-save': {
      const clip = pendingClip;
      if (!clip?.blob) { toast('That clip is gone. Record it again.'); return; }
      if (clip.saving) return;
      clip.saving = true;
      const blob = clip.blob;
      const entry = Diary.cleanEntry({
        id: uid(), at: clip.at, date: clip.date, kind: clip.kind,
        title: String(fd.get('title') || ''), note: String(fd.get('note') || ''),
        weight: clip.weight, cutDay: clip.cutDay, mime: clip.mime || blob.type || '', bytes: blob.size || 0,
      });
      if (!entry) { clip.saving = false; toast('Couldn’t save that entry'); return; }
      const btn = f.querySelector('button[type=submit]');
      if (btn) btn.disabled = true;
      Diary.put(entry.id, blob, entry.mime).then(() => {
        if (pendingClip !== clip) { Diary.remove(entry.id).catch(() => {}); return; }
        pendingClip = null;
        if (clip.url) URL.revokeObjectURL(clip.url);
        S.diary = [...(S.diary || []), entry];
        closeSheet();
        commit();
        toast('Diary entry saved');
      }).catch(() => {
        if (pendingClip === clip) clip.saving = false;
        if (btn) btn.disabled = false;
        toast('Couldn’t store the clip on this phone.');
      });
      return;
    }
    case 'yt-form': return;
    case 'chain-form': {
      const name = String(fd.get('name') || '').trim().slice(0, 40);
      const since = String(fd.get('since') || '');
      if (!name || !isoDay(since) || since > today()) { toast('Enter a name and a start date up to today'); return; }
      if (!Array.isArray(S.chains)) S.chains = [];
      const cur = f.dataset.id && S.chains.find((x) => x.id === f.dataset.id);
      if (cur) Object.assign(cur, { name, since });
      else S.chains.push({ id: uid(), name, since });
      S.settings.chainsSeeded = true;
      closeSheet(); toast('Chain saved'); break;
    }
    case 'preset-form': {
      const name = String(fd.get('name') || '').trim().slice(0, 80);
      if (!name) return;
      const cur = f.dataset.id && presets().find((x) => x.id === f.dataset.id);
      const data = { name, ...macrosFrom(fd) };
      if (cur) Object.assign(cur, data);
      else presets().push({ id: uid(), ...data });
      closeSheet(); toast('Preset saved'); break;
    }
    case 'garmin-form': {
      const date = String(fd.get('date') || '');
      if (!isoDay(date) || date > today()) { toast('Pick a date up to today'); return; }
      const sleepH = num(fd.get('sleepH'));
      const sleepM = num(fd.get('sleepM'));
      const sleepMin = sleepH == null && sleepM == null ? null : Math.round((sleepH || 0) * 60 + (sleepM || 0));
      const day = Garmin.cleanDay({
        id: garminFor(date)?.id || uid(),
        date,
        steps: num(fd.get('steps')),
        sleepMin,
        hrv: num(fd.get('hrv')),
        rhr: num(fd.get('rhr')),
        battery: num(fd.get('battery')),
        stress: num(fd.get('stress')),
        kcal: num(fd.get('kcal')),
        intensity: num(fd.get('intensity')),
        note: fd.get('note'),
        photoId: fd.get('photoId'),
        at: new Date().toISOString(),
      });
      if (!day) { toast('Enter at least one number, or keep the photo'); return; }
      S.garmin = Garmin.cleanDays([...(S.garmin || []).filter((g) => g.date !== date), day]);
      closeSheet(); toast('Garmin night saved'); break;
    }
    case 'recipe-form': {
      const parsed = Meals.parseRecipeText(String(fd.get('lines') || ''));
      const data = Meals.cleanRecipe({
        id: f.dataset.id || `rc-${uid()}`,
        name: fd.get('name'),
        serves: num(fd.get('serves')) || 1,
        lines: parsed.lines,
        kcal: num(fd.get('kcal')),
        p: num(fd.get('p')),
        c: num(fd.get('c')),
        f: num(fd.get('f')),
        photoId: fd.get('photoId'),
      });
      if (!data) { toast('Name it and add macros or ingredients'); return; }
      const cur = (S.myRecipes ||= []).find((x) => x.id === data.id);
      if (cur) Object.assign(cur, data);
      else S.myRecipes.push(data);
      closeSheet(); toast('Recipe saved. One tap logs a serving.'); break;
    }
    case 'myfood-form': {
      const name = String(fd.get('name') || '').trim();
      if (!name) return;
      const data = {
        name, meal: fd.get('meal'), serves: Math.max(1, Math.round(formNum(fd, 'serves') || 1)), ...macrosFrom(fd),
        ingredients: String(fd.get('ingredients') || '').split('\n').map((x) => x.trim()).filter(Boolean), method: String(fd.get('method') || '').trim(),
      };
      const cur = f.dataset.id && S.myFoods.find((x) => x.id === f.dataset.id);
      if (cur) Object.assign(cur, data); else S.myFoods.push({ id: uid(), ...data });
      closeSheet(); toast('Food saved'); break;
    }
    case 'ex-create-form': {
      const name = String(fd.get('name') || '').trim();
      if (!name) { toast('Name the exercise'); return; }
      const joints = {};
      for (const a of Library.JOINTS) joints[a] = String(fd.get(`j-${a}`) || 'ok');
      const data = Library.cleanCustom({
        id: f.dataset.id || `cx-${uid()}`,
        name,
        equipment: fd.get('equipment'),
        primary: [fd.get('primary')],
        category: /walk/.test(name.toLowerCase()) ? 'cardio' : 'strength',
        type: fd.get('type'),
        joints,
        steps: [],
        photoId: fd.get('photoId') || '',
      });
      if (!data) return;
      const cur = (S.customExercises ||= []).find((x) => x.id === data.id);
      const prevName = cur?.name;
      if (cur) Object.assign(cur, data);
      else S.customExercises.push(data);
      if (prevName && prevName !== data.name && !aliasConflict(exKey(data.name), historyKey(prevName))) rememberAlias(data.name, prevName);
      if (LIB_RAW) refreshLib();
      const made = LIB?.byId.get(data.id);
      if (!cur && made && libMode?.pid) placeNew([exerciseFromItem(made, Math.max(1, Math.round(num(fd.get('sets')) || 3)), String(fd.get('reps') || '8–12'))]);
      closeSheet();
      toast(cur ? 'Exercise updated' : `${data.name} saved. You can search for it next time.`);
      break;
    }
    case 'plate-form': {
      const target = num(fd.get('target'));
      const bar = num(fd.get('bar'));
      const list = String(fd.get('plates') || '').split(/[^0-9.]+/).map(Number).filter((n) => n > 0 && n <= 60);
      if (bar > 0) S.settings.barKg = bar;
      if (list.length) S.settings.plates = list;
      const plan = Library.plates(target, S.settings.barKg, S.settings.plates);
      const out = document.getElementById('plate-out');
      if (out) out.textContent = plan.text || plan.reason || '';
      save();
      return;
    }
    case 'gym-fit-form': {
      const prog = S.programs[f.dataset.pid];
      const day = prog?.days.find((d) => d.id === f.dataset.did);
      if (!prog || !day || !gymPlan) return;
      const picked = new Set(fd.getAll('swap').map(Number));
      const remember = !!fd.get('remember');
      let n = 0;
      for (const i of picked) {
        const p = gymPlan[i];
        const ex = day.exercises.find((e) => e.id === p?.exId);
        if (!p?.replacement || !ex) continue;
        if (remember) {
          const prev = ex.name;
          ex.name = p.replacement.name;
          ex.libId = p.replacement.id;
          if (!aliasConflict(exKey(ex.name), historyKey(prev))) rememberAlias(ex.name, prev);
          prog.edited = true;
          const dr = getDraft(prog.id, day.id)[ex.id];
          if (dr) delete dr.swap;
        } else {
          const dr = (getDraft(prog.id, day.id)[ex.id] ||= {});
          dr.swap = { name: p.replacement.name, why: 'For this gym', libId: p.replacement.id };
          saveDrafts();
        }
        n += 1;
      }
      gymPlan = null;
      closeSheet();
      toast(n ? `${n} exercise${n === 1 ? '' : 's'} swapped for this gym` : 'No swaps ticked');
      break;
    }
    default: return;
  }
  commit();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeSheet();
  if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('.liftchart .pt')) { e.preventDefault(); e.target.closest('.pt').dispatchEvent(new MouseEvent('click', { bubbles: true })); }
});
// Coming back to the app on a new day shows the new day.
const idle = () => !document.querySelector('.sheet-wrap') && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
let aheadDrawn = false;
function driveStatusPaint() {
  const ahead = !!Drive.status().ahead, news = ahead !== aheadDrawn;
  aheadDrawn = ahead;
  const onToggle = document.activeElement?.id === 'drive-toggle';
  if (((ui.tab === 'body' && ui.sub.body === 'settings') || (ui.tab === 'today' && news)) && (idle() || onToggle)) render();
}
document.addEventListener('change', (e) => {
  if (e.target?.id !== 'diary-file') return;
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file) return;
  openDiarySave({ blob: file, mime: file.type || '', kind: clipKind(file), at: new Date().toISOString() });
});
window.addEventListener('pagehide', () => stopDiaryRecorder());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  reloadIfChanged();
  try { if (markActiveFastDays()) save(); } catch { /* a fast crossing midnight must not block opening */ }
  try {
    if (typeof Drive !== 'undefined') { Drive.afterSave(); Drive.onVisible(); }
  } catch { /* auto-backup must not block opening the app */ }
  if (idle()) render();
  else paintSession();
  if (document.getElementById('session-bar')) holdWake();
});
window.addEventListener('storage', (e) => {
  if (e.key !== STORE_KEY || !reloadIfChanged()) return;
  try { if (typeof Drive !== 'undefined') Drive.afterSave(); } catch { /* auto-backup */ }
  if (idle()) render();
});

try { if (gatherLifts()) save(); } catch { /* another app's data unreadable: skip */ }
try {
  navigator.storage?.persist?.().catch(() => {}); // ask the browser not to clear the log when space runs low
} catch { /* not supported */ }
try {
  if (typeof Drive !== 'undefined') Drive.start({ getState: () => S, save, today, onStatus: driveStatusPaint });
} catch { /* auto-backup must not stop the app */ }
if (LOOK) {
  const bar = document.getElementById('look-bar');
  bar.hidden = false;
  document.getElementById('look-back').onclick = () => ask('Turn logging back on in this app? What you log here may not reach Iron & Eggs 2027.', 'Log here again', () => { try { localStorage.setItem(LOG_HERE, '1'); } catch { /* storage blocked */ } location.reload(); });
}
render();
if (S.notice === 'start' && !LOOK) {
  S.notice = null;
  // A brand-new phone doesn't inherit the owner's streaks. An older log with no chains still gets them.
  const used = S.meals.length + S.workouts.length + S.weights.length + S.measurements.length > 0;
  if (!S.settings.chainsSeeded && !used) { S.settings.chainsSeeded = true; if (!Array.isArray(S.chains)) S.chains = []; }
  save();
  showWelcome();
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').then((r) => r.update()).catch(() => {}));
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
}
