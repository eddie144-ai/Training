// Straight talk: the one thing most worth fixing, from the log alone. Fixed rules in order of importance, no AI.
// Returns { good, say, fix, dayId?, tab? }, or null until there is a week of history. A good week is said to be good.
// Never add a rule that advises eating less or training through pain.
import { addDays, avg, daysBetween, fmt, isDay, plural, shortDate, weekStart } from './util.js';
import { cardioDays, realSession, weekTarget } from './chains.js';
import { blockOn, dayTotals } from './blocks.js';
import { activeProgram, dayPool, nextDay, recordSessions } from './training.js';

const kind = (name) => String(name || '').replace(/\s*\([^)]*\)\s*$/, ''); // both halves of the 4 weeks count as one day
const short = (name) => kind(name).replace(/^Day \d+\s*·\s*/, '');

// The programme day done least in the last 4 weeks, if it is well behind the one done most.
export function skippedDay(s, prog, date) {
  const pool = dayPool(s, prog, date), from = addDays(date, -27), n = {}, last = {};
  if (pool.length < 2) return null;
  for (const d of pool) n[kind(d.name)] = 0;
  for (const w of s.workouts) {
    const k = kind(prog.days.find((d) => d.id === w.dayId)?.name);
    if (w.programId !== prog.id || !(k in n) || w.date > date || !realSession(w)) continue;
    if (w.date >= from) n[k] += 1;
    if (!last[k] || w.date > last[k]) last[k] = w.date;
  }
  const by = pool.map((d) => ({ day: d, n: n[kind(d.name)], last: last[kind(d.name)] || '' })).sort((a, b) => a.n - b.n || a.last.localeCompare(b.last));
  const low = by[0], top = by[by.length - 1];
  return top.n - low.n >= 2 && low.n * 2 <= top.n ? { ...low, top } : null;
}

export function straightTalk(s, date) {
  const dates = [...s.workouts, ...s.meals, ...s.weights].map((x) => x.date).filter((d) => isDay(d) && d <= date).sort();
  if (!dates.length || daysBetween(dates[0], date) < 7) return null;
  const real = s.workouts.filter((w) => isDay(w.date) && w.date <= date && realSession(w));
  const prog = activeProgram(s), skip = prog ? skippedDay(s, prog, date) : null, day = skip?.day || nextDay(s, prog, date);
  const lastOne = real.map((w) => w.date).sort().pop();

  const gap = lastOne ? daysBetween(lastOne, date) : 0;
  if (gap > Math.max(6, prog?.restDays ? prog.restDays[1] + 2 : 0)) {
    return { say: `${plural(gap, 'day')} since your last session.`, fix: `${day ? `Do ${day.name} next.` : 'Pick a workout and do it.'} If you're ill or hurt, get right first.`, dayId: day?.id };
  }

  const mean = (end) => { const xs = s.weights.filter((w) => w.date > addDays(end, -7) && w.date <= end && Number(w.kg) > 0).map((w) => Number(w.kg)); return xs.length >= 3 ? avg(xs) : null; };
  const now = mean(date), two = mean(addDays(date, -14)), three = mean(addDays(date, -21));
  const rate = now && two ? (two - now) / 2 : 0;
  if (rate > now * 0.01) return { say: `You're losing ${fmt(rate)} kg a week. Over ${fmt(now * 0.01)} kg is too fast.`, fix: 'Eat all of your calorie target. Losing weight this fast can cost you muscle.', tab: 'food' };

  if (skip) return { say: `You keep skipping ${short(skip.day.name)}: ${plural(skip.n, 'session')} in 4 weeks, against ${skip.top.n} for ${short(skip.top.day.name)}.`, fix: `Do ${skip.day.name} next.${skip.last ? ` You last did it on ${shortDate(skip.last)}.` : ''}`, dayId: skip.day.id };

  const gym = s.chains.find((c) => c.type === 'gym' && !c.archived), monday = addDays(weekStart(date), -7), sunday = addDays(monday, 6);
  if (gym && gym.since <= sunday && !prog?.restDays) {
    const need = weekTarget(gym, monday), did = real.filter((w) => w.date >= monday && w.date <= sunday && w.date >= gym.since).length;
    if (did < need) return { say: `You did ${did} of ${plural(need, 'session')} last week.`, fix: day ? `Do ${day.name} today or tomorrow, so this week doesn't go the same way.` : 'Train today or tomorrow, so this week doesn\'t go the same way.', dayId: day?.id };
  }

  const cardio = s.chains.find((c) => c.type === 'cardio' && !c.archived);
  if (cardio && cardio.since <= sunday) {
    const need = weekTarget(cardio, monday), did = [...cardioDays(s.cardio, cardio.mins)].filter((d) => d >= monday && d <= sunday && d >= cardio.since).length;
    if (did < need) return { say: `You did fasted cardio on ${did} of ${plural(need, 'day')} last week.`, fix: 'Put it first thing, before anything else can get in the way. An easy walk counts.', tab: 'today' };
  }

  const goal = Number(s.settings.target) || 0, weighed = s.weights.map((w) => w.date).filter((d) => d <= date).sort().pop();
  if (goal && (!weighed || daysBetween(weighed, date) > 6)) return { say: `${weighed ? `No weigh-in for ${plural(daysBetween(weighed, date), 'day')}` : 'No weigh-ins yet'}, so you can't tell if you're getting closer to ${fmt(goal)} kg.`, fix: 'Weigh yourself tomorrow morning, before you eat.' };

  const week = Array.from({ length: 7 }, (_, i) => dayTotals(s.meals, addDays(date, -1 - i))).filter((t) => t.n);
  if (week.length < 5) return { say: `You logged food on ${week.length} of the last 7 days.`, fix: 'Log your next meal when you eat it. Your usual meals take one tap.', tab: 'food' };
  const want = blockOn(s.blocks, date)?.targets?.p || Number(s.settings.proteinGoal) || 0, got = avg(week.map((t) => t.p));
  if (got < want * 0.85) return { say: `Your protein averages ${Math.round(got)} g a day. Your target is ${Math.round(want)} g.`, fix: `Add about ${Math.round(want - got)} g a day. A 250 g steak has 57 g.`, tab: 'food' };

  if (goal && now && three && now > goal + 1 && three - now < 0.3) return { say: `Your weight hasn't dropped in 3 weeks: ${fmt(three)} kg then, ${fmt(now)} kg now.`, fix: 'Weigh your portions for a week before you change anything else.', tab: 'food' };

  const recent = real.filter((w) => w.date > addDays(date, -7)), prs = recordSessions(s), n = recent.filter((w) => prs[w.id]).length;
  return { good: true, say: recent.length ? `Good week: ${plural(recent.length, 'session')}${n ? `, ${n} with a PR` : ''}.` : 'You\'re on track.', fix: 'Don\'t change anything. Do the same again.' };
}
