// Fasted cardio, and the plan for each day. No page code in here.
//   state.cardio   [{ id, date, at, mins, kind, fasted }]
//   state.week     { 1..7: [item] }, Monday to Sunday: what repeats every week
//   state.planDays { date: [item] }: one day that differs from it
//   state.planDone { date: [item id] }: ticks for things that aren't cardio or gym, which tick themselves
// An item is { id, type: 'cardio' | 'gym' | 'other', name, mins?, time? }.
import { addDays, clone, daysBetween, isDay, nowOn, parseDate, uid, weekStart } from './util.js';
import { cardioDays, realSession, weekTarget } from './chains.js';

export const CARDIO_KINDS = ['Walk', 'Incline walk', 'Bike', 'Cross-trainer', 'Rower', 'Stairs', 'Run'];
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const dayNo = (date) => ((parseDate(date).getDay() + 6) % 7) + 1;
const cardioChain = (s) => s.chains.find((c) => c.type === 'cardio');
export const leastMins = (s) => Number(cardioChain(s)?.mins) || 30;

export function logCardio(s, date, { mins, kind, fasted = true }) {
  const x = { id: uid(), date, at: nowOn(date), mins: Math.round(mins), kind, fasted: !!fasted };
  s.cardio.push(x);
  s.settings.cardioLast = { mins: x.mins, kind };
  return x;
}
// What one tap logs: the same as last time, but never less than the minimum.
export const usualCardio = (s) => ({ kind: s.settings.cardioLast?.kind || CARDIO_KINDS[0], mins: Math.max(leastMins(s), Number(s.settings.cardioLast?.mins) || 0) });
// Takes off the day's fasted sessions of at least these minutes, the ones a tick stands for. Short or fed ones stay.
export function untickCardio(s, date, least = leastMins(s)) {
  const off = s.cardio.filter((x) => x.date === date && x.fasted && x.mins >= least);
  s.cardio = s.cardio.filter((x) => !off.includes(x));
  return off;
}
export const cardioOn = (s, date) => s.cardio.filter((x) => x.date === date);
export const cardioDone = (s, date) => cardioDays(s.cardio, leastMins(s)).has(date);

// The plan you start with: gym on four days, cardio on five, Sunday off. Used until you change something.
const START = { 1: 'cg', 2: 'cg', 3: 'c', 4: 'g', 5: 'cg', 6: 'c', 7: '' };
export function weekPlan(s) {
  if (Object.keys(s.week).length) return s.week;
  return Object.fromEntries(Object.entries(START).map(([n, x]) => [n, [...x].map((k) => (k === 'c' ? { id: `c${n}`, type: 'cardio', name: 'Fasted cardio', mins: leastMins(s) } : { id: `g${n}`, type: 'gym', name: 'Gym' }))]));
}
const inOrder = (list) => [...list].map((x, i) => [x, i]).sort(([a, i], [b, j]) => (a.time || '99').localeCompare(b.time || '99') || i - j).map(([x]) => x);
export const itemsOn = (s, date) => inOrder(s.planDays[date] || weekPlan(s)[dayNo(date)] || []);
export const isOneOff = (s, date) => !!s.planDays[date];

const tidy = (list) => list.map(({ to, ...x }) => ({ ...x, name: String(x.name || '').trim().slice(0, 60) || (x.type === 'gym' ? 'Gym' : x.type === 'cardio' ? 'Fasted cardio' : '') })).filter((x) => x.name);
// Saves an edited day, for that date only or for every week. An item with `to` (1 to 7) moves to that day instead.
export function saveDay(s, date, list, everyWeek) {
  const n = dayNo(date), stay = tidy(list.filter((x) => !x.to || x.to === n)), monday = weekStart(date);
  const moving = DAYS.map((_, i) => i + 1).map((to) => [to, tidy(list.filter((x) => x.to === to && to !== n))]).filter(([, xs]) => xs.length);
  if (everyWeek) {
    s.week = clone(weekPlan(s)); s.week[n] = stay; delete s.planDays[date];
    for (const [to, xs] of moving) { s.week[to] = [...(s.week[to] || []), ...xs]; const d = addDays(monday, to - 1); if (s.planDays[d]) s.planDays[d] = [...s.planDays[d], ...clone(xs)]; }
  } else {
    s.planDays[date] = stay;
    for (const [to, xs] of moving) { const d = addDays(monday, to - 1); s.planDays[d] = [...clone(itemsOn(s, d)), ...xs]; }
  }
}
// Back to what the week usually has.
export const resetDay = (s, date) => { delete s.planDays[date]; };

const trained = (s, date) => s.workouts.some((w) => w.date === date && realSession(w));
export function isDone(s, date, x) {
  if (x.type === 'cardio') return cardioOn(s, date).some((c) => c.fasted && c.mins >= (Number(x.mins) || leastMins(s)));
  if (x.type === 'gym') return trained(s, date);
  return !!s.planDone[date]?.includes(x.id);
}
export function tickOther(s, date, id) {
  const was = s.planDone[date] || [], now = was.includes(id) ? was.filter((k) => k !== id) : [...was, id];
  if (now.length) s.planDone[date] = now; else delete s.planDone[date];
}
// The week around a date: each day with its items, and how cardio and gym stand against their chains.
export function weekView(s, date) {
  const monday = weekStart(date), days = Array.from({ length: 7 }, (_, i) => { const d = addDays(monday, i); return { date: d, name: DAYS[i], oneOff: isOneOff(s, d), items: itemsOn(s, d).map((x) => ({ ...x, done: isDone(s, d, x) })) }; });
  const sum = (type, did) => {
    const c = s.chains.find((x) => x.type === type && !x.archived);
    if (!c || c.since > addDays(monday, 6)) return null;
    const live = days.filter((d) => d.date >= c.since), done = live.filter((d) => did(d.date)).length;
    return { need: weekTarget(c, monday), done, planned: live.filter((d) => did(d.date) || (d.date >= date && d.items.some((x) => x.type === type))).length };
  };
  return { monday, days, cardio: sum('cardio', (d) => cardioDone(s, d)), gym: sum('gym', (d) => trained(s, d)) };
}
// How many days are left this week, counting today, to reach the cardio target.
export function cardioLeft(s, date) {
  const c = cardioChain(s);
  if (!c || c.since > date || !isDay(c.since)) return null;
  const m = weekStart(date), ok = cardioDays(s.cardio, leastMins(s)), done = [...ok].filter((d) => d >= m && d <= date && d >= c.since).length;
  const days = 7 - daysBetween(m, date) - (ok.has(date) ? 1 : 0);
  return { need: Math.max(0, weekTarget(c, m) - done), days };
}
