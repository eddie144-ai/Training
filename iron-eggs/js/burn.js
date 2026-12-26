// What you really burn, from what you ate and how your weight moved, and the calories that follow from it. Same sums as
// the current app: burn = average eaten - (kg a day x 7,700). Nothing changes until you say so. No page code.
import { dayTotals, targetsFor } from './blocks.js';
import { addDays, daysBetween, isDay } from './util.js';

const DAYS = 21, KCAL_PER_KG = 7700, STEP = 200, WAIT = 14;
export const NEED = { weighIns: 8, span: 14, foodDays: 12 };
const goalKcal = (s, date) => { const b = s.blocks.find((x) => x.start <= date && x.end >= date); return { b, kcal: Number(b?.targets?.kcal || s.settings.kcalGoal) || 0 }; };

// { ready, weighIns, span, foodDays, burn, eaten, week, goal, now, ideal, suggest, delta, wait }
export function burnRate(s, date) {
  const to = addDays(date, -1), first = s.weights.map((w) => w.date).filter(isDay).sort()[0];
  // The first week of weigh-ins after starting is mostly water, so it isn't counted.
  const from = [addDays(to, -(DAYS - 1)), first ? addDays(first, 7) : '', isDay(s.freshOn) ? addDays(s.freshOn, 7) : ''].sort().pop();
  const ws = s.weights.filter((w) => w.date >= from && w.date <= to && Number(w.kg) > 0).sort((a, b) => a.date.localeCompare(b.date));
  const days = [...new Set([...s.meals.map((m) => m.date), ...Object.keys(s.fastDays || {}).filter((d) => s.fastDays[d])])].filter((d) => d >= from && d <= to);
  const span = ws.length ? daysBetween(ws[0].date, ws.at(-1).date) : 0, base = { ready: false, weighIns: ws.length, span, foodDays: days.length };
  if (ws.length < NEED.weighIns || span < NEED.span || days.length < NEED.foodDays) return base;
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length, xs = ws.map((w) => daysBetween(from, w.date)), ys = ws.map((w) => Number(w.kg)), mx = mean(xs), my = mean(ys);
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  const eaten = mean(days.map((d) => dayTotals(s.meals, d).kcal)), burn = eaten - slope * KCAL_PER_KG;
  if (burn < 1500 || burn > 5000) return { ...base, odd: true };
  const kg = my + slope * (xs.at(-1) - mx), target = Number(s.settings.target) || 0, gap = target ? target - kg : 0, now = goalKcal(s, date).kcal;
  const goal = !target ? '' : Math.abs(gap) < 1 ? 'hold' : gap < 0 ? 'lose' : 'gain', aim = goal === 'lose' ? -kg * 0.005 : goal === 'gain' ? 0.25 : 0;
  const out = { ...base, ready: true, burn: Math.round(burn / 10) * 10, eaten: Math.round(eaten), week: slope * 7, goal, aim, now };
  if (!goal || !now) return out;
  const floor = s.settings.sex === 'female' ? 1200 : 1500, ideal = Math.max(floor, burn + (aim * KCAL_PER_KG) / 7);
  const suggest = Math.round((now + Math.max(-STEP, Math.min(STEP, ideal - now))) / 10) * 10, last = s.settings.kcalSetOn;
  return { ...out, ideal: Math.round(ideal / 10) * 10, suggest, delta: suggest - now, wait: isDay(last) ? Math.max(0, WAIT - daysBetween(last, date)) : 0 };
}
export const worthChanging = (r) => !!r.ready && !r.wait && Math.abs(r.delta || 0) >= 100;
// Sets the new calories for this block and the ones after it. Protein stays; the style decides carbs and fat.
export function setCalories(s, kcal, date) {
  s.settings.kcalGoal = kcal; s.settings.kcalSetOn = date;
  for (const b of s.blocks) if (b.end >= date) b.targets = targetsFor(b.style, { kcalGoal: kcal, proteinGoal: b.targets?.p || s.settings.proteinGoal });
}
