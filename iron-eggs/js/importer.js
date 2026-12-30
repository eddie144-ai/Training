// Brings the current app's data (gym-fuel/, `gymfuel.v1`) into the 2027 version. The old data is only read.
// Every field comes across, including ones this version has no screen for, so nothing is lost.
// Until the switch, records added or changed in the old app are picked up on each open: `seen` remembers what was
// already brought over, so something deleted or edited here is not undone by the old copy.
import { clone } from './util.js';
import { setupChains } from './chains.js';
import { makeBlock } from './blocks.js';

export const VERSION = 2;
const byId = (x) => x.id, byDate = (x) => x.date;
const LISTS = {
  workouts: byId, meals: byId, weights: byDate, measurements: byDate, myFoods: byId, scanned: (x) => x.code, labels: byId,
  fasts: byId, diary: byId, photos: byId, customExercises: byId, garmin: byDate, myRecipes: byId, mealPresets: byId, targetLog: null, gyms: byId, videos: byId, cardio: byId,
};
const MAPS = ['programs', 'baselines', 'fastDays', 'girondaDays', 'exAliases', 'exPhotos', 'muscleGroups'];
export const LABELS = {
  cardio: 'Cardio', planDays: 'Changed days in your plan', workouts: 'Training sessions', meals: 'Meals', weights: 'Weigh-ins', measurements: 'Measurements', photos: 'Progress photo records',
  programs: 'Programmes', scanned: 'Scanned foods', exAliases: 'Renamed exercises', muscleGroups: 'Muscle groups you set', girondaDays: 'Gironda day marks', chainLog: 'Chain ticks', scores: 'Food scores', dayPlans: 'Eating plans', bests: 'Best lifts kept', customExercises: 'Your exercises', videos: 'Saved videos', diary: 'Diary entries', garmin: 'Garmin days', myFoods: 'Your foods', myRecipes: 'Your recipes', labels: 'Saved labels',
};

function hash(x) {
  const s = JSON.stringify(x);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
const keyOf = (name, x) => { const k = LISTS[name]?.(x); return k === undefined || k === null || k === '' ? `#${hash(x)}` : String(k); };
const listOf = (s, k) => (Array.isArray(s?.[k]) ? s[k].filter((x) => x && typeof x === 'object') : []);
const mapOf = (s, k) => (s?.[k] && typeof s[k] === 'object' && !Array.isArray(s[k]) ? s[k] : {});

export const isLegacy = (s) => !!(s && typeof s === 'object' && s.settings && typeof s.settings === 'object' && (s.v || 1) < VERSION);

// Fills in whatever a stored state lacks. Unknown fields are left alone.
export function normalise(s) {
  const out = { ...s, v: VERSION, settings: { kcalGoal: 1900, proteinGoal: 170, target: null, family: 'cycle', tier: 'intermediate', cycleStart: '2027-01-04', ...s.settings } };
  out.settings.active = { cycle: 'my4week', hit: 'mentzer_ab', custom: null, ...(s.settings?.active || {}) };
  for (const k of Object.keys(LISTS)) if (!Array.isArray(out[k])) out[k] = [];
  for (const k of [...MAPS, 'chainLog', 'scores', 'seen', 'bests', 'dayPlans', 'week', 'planDays', 'planDone']) if (!out[k] || typeof out[k] !== 'object' || Array.isArray(out[k])) out[k] = {};
  if (!Array.isArray(out.chains)) out.chains = [];
  if (!Array.isArray(out.blocks)) out.blocks = [];
  // The gym target started at 5 and is now 4. Moved once, so a 5 chosen later stays.
  if (!out.settings.gymFour) {
    out.chains = out.chains.map((c) => (c?.type === 'gym' && c.target === 5 ? { ...c, target: 4 } : c));
    out.settings.gymFour = true;
  }
  return out;
}

export function seenFrom(old) {
  const seen = {};
  for (const k of Object.keys(LISTS)) seen[k] = Object.fromEntries(listOf(old, k).map((x) => [keyOf(k, x), hash(x)]));
  for (const k of MAPS) seen[k] = Object.fromEntries(Object.entries(mapOf(old, k)).map(([id, x]) => [id, hash(x)]));
  return seen;
}

export function fresh(date, Meals) {
  const s = normalise({ settings: {} });
  s.chains = setupChains([], date);
  s.blocks = [makeBlock('gironda', '2027-01-01', s.settings, Meals)];
  return s;
}

export function importLegacy(raw, date, Meals) {
  const old = clone(raw);
  const s = normalise(old);
  // Drive ids point at the old app's files: keeping them would overwrite its backups. Drive is asked for again here.
  for (const k of Object.keys(s.settings)) if (/^(last)?drive/i.test(k)) delete s.settings[k];
  delete s.settings.lastBackup;
  s.oldChains = old.chains || [];
  s.chains = setupChains(old.chains, date);
  s.blocks = [makeBlock('gironda', '2027-01-01', s.settings, Meals)];
  s.seen = seenFrom(old);
  s.importedAt = new Date().toISOString();
  s.settings.followOld = true;
  return s;
}

// What came across, line by line: every old record must be in the new data, unchanged.
export function checkImport(old, s) {
  const rows = [];
  for (const k of [...Object.keys(LISTS), ...MAPS]) {
    const isMap = MAPS.includes(k);
    const have = new Map();
    if (isMap) for (const [id, x] of Object.entries(mapOf(s, k))) have.set(id, hash(x));
    else for (const x of listOf(s, k)) { const h = hash(x); have.set(h, (have.get(h) || 0) + 1); }
    let ok = 0, total = 0;
    if (isMap) for (const [id, x] of Object.entries(mapOf(old, k))) { total++; if (have.get(id) === hash(x)) ok++; }
    else for (const x of listOf(old, k)) { total++; const h = hash(x); if (have.get(h) > 0) { ok++; have.set(h, have.get(h) - 1); } }
    if (total) rows.push({ key: k, label: LABELS[k] || k, total, ok });
  }
  return { rows, clean: rows.every((r) => r.ok === r.total) };
}

// Adds what a backup has and this log lacks. Nothing here is changed or removed, except that `programmes` takes the
// backup's version of any programme that differs. Works on a copy, so the caller can show the counts first.
export function addMissing(state, backup, { programmes = false } = {}) {
  const s = clone(state), added = {}, differ = [];
  const count = (k) => { added[k] = (added[k] || 0) + 1; };
  for (const k of Object.keys(LISTS)) {
    const have = new Set(s[k].map((x) => keyOf(k, x)));
    for (const x of listOf(backup, k)) { const id = keyOf(k, x); if (!have.has(id)) { have.add(id); s[k].push(clone(x)); count(k); } }
  }
  for (const k of MAPS) for (const [id, x] of Object.entries(mapOf(backup, k))) {
    if (s[k][id] === undefined) { s[k][id] = clone(x); count(k); } else if (k === 'programs' && hash(s[k][id]) !== hash(x)) {
      differ.push(x.name || id);
      if (programmes) s[k][id] = clone(x);
    }
  }
  for (const [id, days] of Object.entries(mapOf(backup, 'chainLog'))) for (const [d, v] of Object.entries(days || {})) if ((s.chainLog[id] ||= {})[d] === undefined) { s.chainLog[id][d] = v; count('chainLog'); }
  for (const [k, b] of Object.entries(mapOf(backup, 'bests'))) if (!s.bests[k]) { s.bests[k] = clone(b); count('bests'); }
  for (const [d, v] of Object.entries(mapOf(backup, 'scores'))) if (s.scores[d] === undefined) { s.scores[d] = clone(v); count('scores'); }
  for (const [d, v] of Object.entries(mapOf(backup, 'dayPlans'))) if (!s.dayPlans[d]) { s.dayPlans[d] = clone(v); count('dayPlans'); }
  for (const [d, v] of Object.entries(mapOf(backup, 'planDays'))) if (!s.planDays[d]) { s.planDays[d] = clone(v); count('planDays'); }
  for (const [d, v] of Object.entries(mapOf(backup, 'planDone'))) s.planDone[d] ||= clone(v);
  if (!Object.keys(s.week).length) s.week = clone(mapOf(backup, 'week'));
  return { state: s, added, differ };
}

// Adds what is new in the old app since last time, and takes a changed record only if it wasn't also changed here.
export function followOld(s, old) {
  let added = 0, updated = 0;
  for (const k of Object.keys(LISTS)) {
    const seen = (s.seen[k] ||= {});
    const at = new Map(s[k].map((x, i) => [keyOf(k, x), i]));
    for (const x of listOf(old, k)) {
      const id = keyOf(k, x), h = hash(x);
      if (seen[id] === h) continue;
      const i = at.get(id);
      if (seen[id] === undefined && i === undefined) { s[k].push(clone(x)); at.set(id, s[k].length - 1); added++; }
      else if (seen[id] !== undefined && i !== undefined && hash(s[k][i]) === seen[id]) { s[k][i] = clone(x); updated++; }
      seen[id] = h;
    }
  }
  for (const k of MAPS) {
    const seen = (s.seen[k] ||= {});
    for (const [id, x] of Object.entries(mapOf(old, k))) {
      const h = hash(x);
      if (seen[id] === h) continue;
      if (seen[id] === undefined && s[k][id] === undefined) { s[k][id] = clone(x); added++; }
      else if (seen[id] !== undefined && s[k][id] !== undefined && hash(s[k][id]) === seen[id]) { s[k][id] = clone(x); updated++; }
      seen[id] = h;
    }
  }
  return { added, updated };
}
