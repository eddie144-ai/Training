// Start fresh: clears the log and keeps your best lifts. No page code in here.
// The best lifts live in state.bests as { key: { name, sets: [{ kg, reps, date }] } }: the heaviest set and, if it is a
// different one, the set with the best estimated max. training.js counts them as the best to beat.
import { weekStart } from './util.js';
import { NEW_YEAR, setupChains } from './chains.js';
import { makeBlock } from './blocks.js';
import { normalise, seenFrom } from './importer.js';
import { maximums } from './training.js';

// Your set-up rather than your log: the programme you've edited, your exercises and their names, and your targets.
const KEEP = ['programs', 'customExercises', 'exAliases', 'exPhotos', 'gyms', 'videos', 'muscleGroups'];
const LOG_SETTINGS = /^(last|need|talk|weekly)|^drive(LatestId|DailyId|DailyOn|Pending|AllowShrink|Sum|Ahead|NewSet)$/;

export function keptBests(s) {
  return Object.fromEntries(Object.entries(maximums(s)).map(([k, r]) => {
    const sets = [{ kg: r.bestKg, reps: r.bestKgReps, date: r.bestKgDate }];
    if (r.bestE1Kg !== r.bestKg || r.bestE1Reps !== r.bestKgReps) sets.push({ kg: r.bestE1Kg, reps: r.bestE1Reps, date: r.bestE1Date });
    return [k, { name: r.name, sets }];
  }));
}

// Returns a new state; the one passed in isn't changed. `old` is the current app's data, if it's on this phone: what
// it holds now is marked as already seen, so it can't flow back in.
export function startFresh(state, date, Meals, { keepDays = true, old = null } = {}) {
  const start = date > NEW_YEAR ? date : NEW_YEAR, taps = state.chains.filter((c) => c.type === 'tap');
  const settings = Object.fromEntries(Object.entries(state.settings).filter(([k]) => !LOG_SETTINGS.test(k)));
  const s = normalise({ ...Object.fromEntries(KEEP.filter((k) => state[k]).map((k) => [k, state[k]])), settings: { ...settings, followOld: false, cycleStart: weekStart(start) } });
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
