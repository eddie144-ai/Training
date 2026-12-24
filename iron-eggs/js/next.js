// What to lift today, worked out from the last sessions. Double progression: reach the top of the rep range on every
// set at your heaviest weight and it goes up; miss the bottom of it twice, or by a lot, and it comes down. No page code.
import { daysBetween, fmt } from './util.js';
import { hasData, historyKey, maximums, techOf, topSet } from './training.js';

const LAYOFF = 21; // days off after which nothing goes up
export const stepFor = (kg) => (kg < 20 ? 1 : 2.5);
const e1 = (x) => x.kg * (1 + x.reps / 30);
const down = (kg, step) => Math.max(step, Math.floor(kg / step + 1e-6) * step);

// "6–8" is [6, 8], "20" and "15/side" are one number. Anything else, such as "failure" or "45 s", has no range.
export function repRange(reps) {
  const m = /^(\d{1,3})(?:\s*(?:-|–|to)\s*(\d{1,3}))?(?:\s*(?:\/|each |per )\s*(?:side|arm|leg))?$/i.exec(String(reps ?? '').trim());
  if (!m) return null;
  const lo = Number(m[1]), hi = Number(m[2] || m[1]);
  return lo > 0 && hi >= lo ? [lo, hi] : null;
}
function sessionsFor(s, name) {
  const k = historyKey(s, name), out = [];
  for (const w of s.workouts) for (const e of w.entries || []) {
    if (historyKey(s, e.name) !== k) continue;
    const sets = (e.sets || []).filter((x) => hasData(x) && !x.wu && x.kg > 0 && x.reps > 0);
    if (!sets.length) continue;
    // What was asked for that day, if the programme still has it: a new phase asks for different reps.
    const asked = s.programs[w.programId]?.days.flatMap((d) => d.exercises).find((x) => x.id === e.exId);
    out.push({ date: w.date, at: w.at, sets, range: repRange(asked?.reps) });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
// Every set at the session's heaviest weight.
const heavy = (sets) => { const kg = topSet(sets).kg, at = sets.filter((x) => x.kg === kg).map((x) => x.reps); return { kg, low: Math.min(...at), best: Math.max(...at) }; };

// { kg, move: 'up' | 'same' | 'down' | 'start', why, sets } or null when there's nothing honest to say.
export function nextLift(s, e, name, date) {
  const range = repRange(e.reps);
  if (!range || techOf(e) || (e.plan && new Set(e.plan.map((x) => x.kg)).size > 1)) return null;
  const [lo, hi] = range, [last, before] = sessionsFor(s, name);
  if (!last) {
    const max = maximums(s)[historyKey(s, name)];
    if (!max?.bestE1) return null;
    const raw = (max.bestE1 * 0.9) / (1 + hi / 30);
    return { kg: down(raw, stepFor(raw)), move: 'start', why: 'A starting weight, a little under your best lift.', sets: [] };
  }
  const { kg, low, best } = heavy(last.sets), step = stepFor(kg), out = (to, move, why) => ({ kg: to, move, why, sets: last.sets });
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
  if (away > LAYOFF) return out(kg, 'same', `It's been ${away} days, so match last time first.`);
  if (low >= hi) return out(kg + step, 'up', `You got ${low === best ? low : `${low} or more`} on every set at ${fmt(kg)} kg.`);
  return out(kg, 'same', `Go up once every set at this weight reaches ${hi}.`);
}
// The weight for set i: lighter build-up sets stay as they were, and the heaviest ones move.
export function nextKg(n, i) {
  const x = n.sets[i];
  if (!x) return n.kg;
  return x.kg === topSet(n.sets).kg ? n.kg : Math.min(x.kg, n.kg);
}
