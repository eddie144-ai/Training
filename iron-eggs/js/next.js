// What to lift today, worked out from the last sessions. Double progression: reach the top of the rep range on every
// set at your heaviest weight and it goes up; miss the bottom of it twice, or by a lot, and it comes down. In between,
// the aim is one more rep than last time. With no weight on it, only the reps or seconds climb. No page code.
import { daysBetween, fmt } from './util.js';
import { hasData, historyKey, maximums, techOf, topSet } from './training.js';

const LAYOFF = 21; // days off after which nothing goes up
export const stepFor = (kg) => (kg < 20 ? 1 : 2.5);
const e1 = (x) => x.kg * (1 + x.reps / 30);
const down = (kg, step) => Math.max(step, Math.floor(kg / step + 1e-6) * step);

// "6–8" is [6, 8], "20" and "15/side" are one number. Anything else, such as "failure" or "45 s", has no range.
export function repRange(reps) {
  const m = /^(\d{1,3})(?:\s*(?:-|–|to)\s*(\d{1,3}))?(?:\s*(?:\/|each |per )\s*(?:side|arm|leg|way))?$/i.exec(String(reps ?? '').trim());
  if (!m) return null;
  const lo = Number(m[1]), hi = Number(m[2] || m[1]);
  return lo > 0 && hi >= lo ? [lo, hi] : null;
}
// "45 s" and "30–60 s" are held for time, typed in the reps box. A single time has 15 seconds to grow into.
export function timeRange(reps) {
  const m = /^(\d{1,3})(?:\s*(?:-|–|to)\s*(\d{1,3}))?\s*s(?:ec(?:ond)?s?)?(?:\s*(?:\/|each |per )\s*(?:side|arm|leg|way))?$/i.exec(String(reps ?? '').trim());
  return m && Number(m[1]) > 0 ? [Number(m[1]), Math.max(Number(m[2]) || 0, m[2] ? Number(m[1]) : Number(m[1]) + 15)] : null;
}
function sessionsFor(s, name) {
  const k = historyKey(s, name), out = [];
  for (const w of s.workouts) for (const e of w.entries || []) {
    if (historyKey(s, e.name) !== k) continue;
    const sets = (e.sets || []).filter((x) => hasData(x) && !x.wu && x.reps > 0);
    if (!sets.length) continue;
    // What was asked for that day, if the programme still has it: a new phase asks for different reps.
    const asked = s.programs[w.programId]?.days.flatMap((d) => d.exercises).find((x) => x.id === e.exId);
    out.push({ date: w.date, at: w.at, exId: e.exId, sets, range: repRange(asked?.reps) });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
// Every set at the session's heaviest weight.
const heavy = (sets) => { const kg = topSet(sets).kg, at = sets.filter((x) => x.kg === kg).map((x) => x.reps); return { kg, low: Math.min(...at), best: Math.max(...at) }; };

// The same place in the routine first, so a lift done on two days for different reps builds up on each. Anything else
// done with that name counts when this day has no recent session of its own.
function history(s, e, name, date) {
  const all = sessionsFor(s, name), own = e.id ? all.filter((x) => x.exId === e.id) : [];
  return own.length && daysBetween(own[0].date, date) <= LAYOFF ? own : all;
}
// Last time's reps with one more step on the weakest set that has room.
function oneMore(sets, hi, step = 1, may = () => true) {
  const reps = sets.map((x) => x.reps), room = reps.map((r, i) => (r < hi && may(sets[i]) ? r : Infinity)), low = Math.min(...room);
  if (low < Infinity) { const i = room.indexOf(low); reps[i] = Math.min(hi, reps[i] + step); }
  return reps;
}
const list = (a) => (a.length > 1 && new Set(a).size === 1 ? `${a.length} × ${a[0]}` : a.join(', '));
// Nothing to load, or a hold: the reps or seconds go up.
function nextReps(e, [last], date) {
  const time = timeRange(e.reps), fail = /failure/i.test(e.reps || ''), range = time || repRange(e.reps) || (fail ? [1, Infinity] : null);
  if (!last || !range) return null;
  const [lo, hi] = range, unit = time ? ' s' : '', sets = last.sets, low = Math.min(...sets.map((x) => x.reps));
  const out = (reps, move, why) => ({ kg: null, reps, lo, unit, move, why, sets, date: last.date, aim: `${list(reps)}${unit}` });
  if (daysBetween(last.date, date) > LAYOFF) return out(sets.map((x) => x.reps), 'same', `It's been ${daysBetween(last.date, date)} days, so match last time first.`);
  if (low >= hi) return out(sets.map(() => lo), 'harder', `You got ${low}${unit} or more on every set. Add a little weight or make it harder, then build up again.`);
  if (low < lo) return out(sets.map((x) => Math.max(lo, x.reps)), 'more', `You got ${low}${unit} on one set. Get ${lo}${unit} or more on every set.`);
  return out(oneMore(sets, hi, time ? 5 : 1), 'more', time ? '5 seconds more than last time.' : 'One more rep than last time.');
}

// { kg, reps, lo, move: 'up' | 'same' | 'down' | 'start', why, sets } or null when there's nothing honest to say. With no
// weight to give, kg is null, move is 'more', 'harder' or 'same', and aim is the reps in words.
export function nextLift(s, e, name, date) {
  if (techOf(e) || (e.plan && new Set(e.plan.map((x) => x.kg)).size > 1)) return null;
  const done = history(s, e, name, date), range = repRange(e.reps), loaded = done.map((x) => ({ ...x, sets: x.sets.filter((y) => y.kg > 0) })).filter((x) => x.sets.length);
  if (!range || (done.length && !loaded.length)) return nextReps(e, done, date);
  const [lo, hi] = range, [last, before] = loaded;
  if (!last) {
    const max = maximums(s)[historyKey(s, name)];
    if (!max?.bestE1) return null;
    const raw = (max.bestE1 * 0.9) / (1 + hi / 30);
    return { kg: down(raw, stepFor(raw)), move: 'start', why: 'A starting weight, a little under your best lift.', sets: [], reps: [], lo };
  }
  const { kg, low, best } = heavy(last.sets), step = stepFor(kg), out = (to, move, why, reps = []) => ({ kg: to, move, why, sets: last.sets, reps, lo, date: last.date });
  const lower = () => Math.min(kg - step, down(e1({ kg, reps: low }) / (1 + lo / 30), step));
  const away = daysBetween(last.date, date);
  // Last time was a different rep range and it went to plan, so carry the effort over rather than the weight.
  const was = last.range;
  if (was && (was[0] !== lo || was[1] !== hi) && low >= was[0] && (low < lo || low > hi)) {
    const to = down(e1({ kg, reps: low }) / (1 + hi / 30), step);
    return out(to, to > kg ? 'up' : to < kg ? 'down' : 'same', `Last time was for ${was[0] === was[1] ? was[0] : was.join('–')} reps. This is about the same effort for ${lo === hi ? lo : `${lo}–${hi}`}.`);
  }
  if (low < lo * 0.67 && kg > step) return out(lower(), 'down', `You got ${low} at ${fmt(kg)} kg, well short of ${lo}.`);
  if (low < lo) {
    const prev = before && heavy(before.sets);
    if (prev && prev.kg >= kg && prev.low < lo && kg > step) return out(lower(), 'down', `Under ${lo} reps twice running at ${fmt(kg)} kg. Drop back and build up again.`);
    return out(kg, 'same', `You got ${low} last time. Get ${lo} or more on every set.`);
  }
  if (away > LAYOFF) return out(kg, 'same', `It's been ${away} days, so match last time first.`, last.sets.map((x) => x.reps));
  if (low >= hi) return out(kg + step, 'up', `You got ${low === best ? low : `${low} or more`} on every set at ${fmt(kg)} kg.`);
  const reps = oneMore(last.sets, hi, 1, (x) => x.kg === kg);
  return out(kg, 'same', `Aim for ${list(reps)}: one more rep than last time. The weight goes up once every set reaches ${hi}.`, reps);
}
// The weight for set i: lighter build-up sets stay as they were, and the heaviest ones move.
export function nextKg(n, i) {
  const x = n.sets[i];
  if (!x) return n.kg;
  return x.kg === topSet(n.sets).kg ? n.kg : Math.min(x.kg, n.kg);
}
// The reps to aim for on set i. A set that wasn't done last time starts at the bottom of the range.
export const aimFor = (n, i) => n.reps[i] ?? n.lo;
// What moves in the whole workout, for the top of the page: lifts is [{ name, next }].
export function summary(lifts) {
  const by = (...m) => lifts.filter((x) => m.includes(x.next?.move));
  return { up: by('up', 'harder'), more: by('same', 'more'), down: by('down'), start: by('start') };
}
