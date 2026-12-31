// Chains. Four kinds:
//   tap   - abstinence. Day 1 is the start date and days count on their own, as in the old app. A tap confirms a
//           day; a forgotten tap never breaks the chain. Only a recorded slip does, and day 1 is then the day after.
//   gym   - whole weeks (Monday to Sunday) with 4 completed sessions, so rest days can't break it.
//   clean - an evening yes or no. Yes counts, no breaks, an unanswered day does neither.
//   cardio - whole weeks with enough days of fasted cardio, each day needing one go of at least `mins` minutes.
// Answers live in state.chainLog[chainId][date] = 'y' | 'n'.
import { addDays, daysBetween, isDay, weekStart } from './util.js';

export const NEW_YEAR = '2027-01-01';
export const GYM_TARGET = 4;
export const CARDIO = { id: 'cardio', name: 'Fasted cardio', type: 'cardio', target: 5, mins: 30 };
export const WEED_SINCE = '2026-07-07'; // the start date the current app seeds for No weed

const isWeed = (c) => c.id === 'weed' || /\bweed\b/i.test(c.name);
const isEnergy = (c) => c.id === 'energy' || /energy/i.test(c.name);
const isCoffee = (c) => c.id === 'coffee' || /coffee/i.test(c.name);

// The 2027 list from the old one. Nothing is deleted: a replaced chain is kept as archived.
export function setupChains(old, date) {
  const list = (old || []).filter((c) => c && c.name && isDay(c.since)).map((c) => ({ ...c, id: String(c.id), type: 'tap' }));
  const take = (test) => { const i = list.findIndex(test); return i < 0 ? null : list.splice(i, 1)[0]; };
  const weed = take(isWeed) || { id: 'weed', name: 'No weed', since: date, type: 'tap', added: true };
  const energy = take(isEnergy) || { id: 'energy', name: 'No energy drinks', since: date, type: 'tap', added: true };
  const oldCoffee = take(isCoffee);
  const coffee = { id: 'coffee', name: 'No coffee', since: NEW_YEAR, type: 'tap', ...(oldCoffee ? { before2027: oldCoffee.since } : {}) };
  for (const c of list) if (c.id === 'gironda-eating') c.archived = true; // Clean eating takes over
  return [weed, energy, coffee,
    { id: 'gym', name: 'Gym', since: NEW_YEAR, type: 'gym', target: GYM_TARGET },
    { id: 'clean', name: 'Clean eating', since: NEW_YEAR, type: 'clean' },
    ...list.filter((c) => !['gym', 'clean'].includes(c.id))];
}

// Added once, after Gym. Hiding it later sticks.
export function addCardioChain(s, date) {
  if (s.settings.cardioChain || !s.chains.length) return;
  s.settings.cardioChain = true;
  if (s.chains.some((c) => c.type === 'cardio')) return;
  const at = s.chains.findIndex((c) => c.type === 'gym'), c = { ...CARDIO, since: date > NEW_YEAR ? date : NEW_YEAR };
  s.chains.splice(at < 0 ? s.chains.length : at + 1, 0, c);
}

function slipsOf(chain, log, date) {
  return Object.keys(log || {}).filter((d) => log[d] === 'n' && d >= chain.since && d <= date).sort();
}

export function tapStatus(chain, log, date) {
  const slips = slipsOf(chain, log, date);
  const runs = [];
  let from = chain.since;
  for (const s of slips) { runs.push(Math.max(0, daysBetween(from, s))); from = addDays(s, 1); }
  const days = from > date ? 0 : daysBetween(from, date) + 1;
  return { days, best: Math.max(days, Number(chain.best) || 0, ...runs), from, waiting: chain.since > date };
}

export function cleanStatus(chain, log, date) {
  let run = 0, best = 0, yes = 0;
  for (const d of Object.keys(log || {}).filter((x) => x >= chain.since && x <= date).sort()) {
    if (log[d] === 'y') { run += 1; yes += 1; best = Math.max(best, run); } else if (log[d] === 'n') run = 0;
  }
  return { days: run, best, yes, waiting: chain.since > date };
}

export const realSession = (w) => (w?.entries || []).some((e) => (e.sets || []).some((s) => s && !s.wu && (s.kg != null || s.reps != null || s.hold != null)));

// Sessions needed in a week. The week the chain starts part-way through is scaled down (Fri to Sun of 4 a week = 2).
export function weekTarget(chain, monday) {
  const target = Number(chain.target) || GYM_TARGET;
  if (chain.since <= monday) return target;
  const left = 7 - daysBetween(monday, chain.since);
  return Math.max(1, Math.round((target * left) / 7));
}
// The dates with one fasted go of at least that long.
export const cardioDays = (list, mins) => new Set((list || []).filter((x) => x && isDay(x.date) && x.fasted && x.mins >= mins).map((x) => x.date));
export function gymStatus(chain, workouts, date) {
  return weeksStatus(chain, (workouts || []).filter((w) => isDay(w.date) && realSession(w)).map((w) => w.date), date);
}
function weeksStatus(chain, dates, date) {
  const count = {};
  for (const d of dates) {
    if (d < chain.since || d > date) continue;
    const k = weekStart(d);
    count[k] = (count[k] || 0) + 1;
  }
  const now = weekStart(date);
  let run = 0, best = 0;
  if (chain.since <= date) {
    for (let m = weekStart(chain.since); m <= now; m = addDays(m, 7)) {
      const hit = (count[m] || 0) >= weekTarget(chain, m);
      if (hit) { run += 1; best = Math.max(best, run); } else if (m !== now) run = 0; // the week in progress can't break it
    }
  }
  return { weeks: run, best, done: count[now] || 0, target: weekTarget(chain, now), waiting: chain.since > date };
}

export function chainStatus(chain, state, date) {
  const log = state.chainLog?.[chain.id];
  if (chain.type === 'gym') return gymStatus(chain, state.workouts, date);
  if (chain.type === 'cardio') return weeksStatus(chain, [...cardioDays(state.cardio, Number(chain.mins) || CARDIO.mins)], date);
  if (chain.type === 'clean') return cleanStatus(chain, log, date);
  return tapStatus(chain, log, date);
}
export function mark(state, id, date, value) {
  const log = ((state.chainLog ||= {})[id] ||= {});
  if (value === 'y' || value === 'n') log[date] = value; else delete log[date];
}
