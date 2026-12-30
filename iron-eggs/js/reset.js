// Start fresh: clears the log and keeps your best lifts. No page code in here.
// The best lifts live in state.bests as { key: { name, sets: [{ kg, reps, date }] } }: the heaviest set and, if it is a
// different one, the set with the best estimated max. training.js counts them as the best to beat.
import { isDay, num, weekStart } from './util.js';
import { NEW_YEAR, setupChains } from './chains.js';
import { makeBlock } from './blocks.js';
import { normalise, seenFrom } from './importer.js';
import { maximums } from './training.js';

// Your set-up rather than your log: the programme you've edited, your exercises and their names, and your targets.
const KEEP = ['programs', 'customExercises', 'exAliases', 'exPhotos', 'gyms', 'videos', 'muscleGroups', 'week'];
const LOG_SETTINGS = /^(last|need|talk|weekly|burn|kcalSet|evenNo)|^drive(LatestId|DailyId|DailyOn|Pending|AllowShrink|Sum|Ahead|NewSet)$/;

export function keptBests(s) {
  return Object.fromEntries(Object.entries(maximums(s)).map(([k, r]) => {
    const sets = [{ kg: r.bestKg, reps: r.bestKgReps, date: r.bestKgDate }];
    if (r.bestE1Kg !== r.bestKg || r.bestE1Reps !== r.bestKgReps) sets.push({ kg: r.bestE1Kg, reps: r.bestE1Reps, date: r.bestE1Date });
    return [k, { name: r.name, sets }];
  }));
}

// The numbers asked for on the way: { kg, target, kcal, p }. A blank weight or goal is fine; an impossible one isn't.
export function checkYou(v) {
  const n = Object.fromEntries(['kg', 'target', 'kcal', 'p'].map((k) => [k, num(v[k])])), typed = (k) => String(v[k] ?? '').trim() !== '';
  const off = (k, lo, hi) => (n[k] === null ? typed(k) : n[k] < lo || n[k] > hi);
  if (off('kg', 30, 300) || off('target', 30, 300)) return { error: 'Enter weights between 30 and 300 kg' };
  if (n.kcal === null || off('kcal', 1200, 6000)) return { error: 'Enter calories between 1200 and 6000' };
  if (n.p === null || off('p', 50, 400)) return { error: 'Enter protein between 50 and 400 g' };
  return { you: n };
}
// Returns a new state; the one passed in isn't changed. `old` is the current app's data, if it's on this phone: what
// it holds now is marked as already seen, so it can't flow back in.
export function startFresh(state, date, Meals, { keepDays = true, old = null, from = '', you = null } = {}) {
  const start = isDay(from) && from >= date ? from : date > NEW_YEAR ? date : NEW_YEAR, taps = state.chains.filter((c) => c.type === 'tap');
  const settings = Object.fromEntries(Object.entries(state.settings).filter(([k]) => !LOG_SETTINGS.test(k)));
  const s = normalise({ ...Object.fromEntries(KEEP.filter((k) => state[k]).map((k) => [k, state[k]])), settings: { ...settings, followOld: false, cycleStart: weekStart(start) } });
  if (you) {
    Object.assign(s.settings, { target: you.target, kcalGoal: you.kcal, proteinGoal: you.p, startWeight: you.kg });
    if (you.kg !== null) s.weights = [{ date, kg: you.kg }];
  }
  s.bests = keptBests(state);
  s.blocks = [makeBlock('gironda', start, s.settings, Meals)];
  const others = state.chains.length ? state.chains.filter((c) => c.type !== 'tap') : setupChains([], date).filter((c) => c.type !== 'tap');
  const moved = new Map([...others.map((c) => [c.id, { ...c, since: start }]), ...taps.map((c) => [c.id, keepDays ? c : { id: c.id, name: c.name, type: c.type, since: start, ...(c.archived ? { archived: true } : {}) }])]);
  s.chains = (state.chains.length ? state.chains : others).map((c) => moved.get(c.id));
  if (keepDays) for (const c of taps) if (state.chainLog[c.id]) s.chainLog[c.id] = state.chainLog[c.id];
  if (old) s.seen = seenFrom(old);
  s.freshOn = date;
  return JSON.parse(JSON.stringify(s));
}
