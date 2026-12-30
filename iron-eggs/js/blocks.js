// Eating blocks: 4 weeks of one style, each with its own targets and usual meals.
import { addDays, avg, daysBetween, isDay, round1, uid } from './util.js';
import { realSession } from './chains.js';

export const BLOCK_DAYS = 28;
export const STYLES = {
  gironda: { name: 'Gironda steak and eggs', carbs: 'very low', about: 'Steak or patties with eggs. A carb meal every fifth day.' },
  dolce: { name: 'Mike Dolce style', carbs: 'moderate', about: 'Whole foods: lean protein, oats, vegetables, fruit.' },
  bodybuilding: { name: 'Bodybuilding', carbs: 'higher', about: 'Lean protein and measured carbs, with lower fat.' },
};

// Per 100 g (or per patty). Steak and pork patties are worked back from the current app's own two plates, so
// 6 eggs + 250 g steak is still 880 kcal and 6 eggs + 3 patties is still 933. Beef uses the current app's food table.
export const EGG = { kcal: 71.5, p: 6.3, c: 0.35, f: 4.75 };
export const MEATS = {
  steak: { name: 'Steak', unit: 'g', per: 100, step: 25, kcal: 180.4, p: 22.88, c: 0, f: 10.6 },
  patties: { name: 'Pork patties', unit: 'patties', per: 1, step: 1, kcal: 168, p: 13.0667, c: 0.6333, f: 12.5 },
  beef: { name: 'Beef patties or mince', unit: 'g', per: 100, step: 25, kcal: 200, p: 29, c: 0, f: 9 },
};
// Dripping, lard or oil that ends up on the plate. All of them are about 9 kcal a gram.
export const FAT = { step: 5, kcal: 9, f: 1 };
export function plate({ meat, amount, eggs, fat = 0 }) {
  const m = MEATS[meat] || MEATS.steak;
  const k = Math.max(0, Number(amount) || 0) / m.per, n = Math.max(0, Number(eggs) || 0);
  const g = Math.max(0, Number(fat) || 0);
  const t = (f) => m[f] * k + EGG[f] * n + (FAT[f] || 0) * g;
  return { kcal: Math.round(t('kcal')), p: round1(t('p')), c: round1(t('c')), f: round1(t('f')) };
}
export function plateName({ meat, amount, eggs, fat = 0 }) {
  const m = MEATS[meat] || MEATS.steak;
  const what = m.unit === 'g' ? `${amount} g ${meat === 'beef' ? 'beef patties' : 'steak'}` : `${amount} pork ${Number(amount) === 1 ? 'patty' : 'patties'}`;
  return [Number(amount) > 0 ? what : '', Number(eggs) > 0 ? `${eggs} egg${Number(eggs) === 1 ? '' : 's'}` : '', Number(fat) > 0 ? `${fat} g dripping` : ''].filter(Boolean).join(' + ') || 'Empty plate';
}
const fixed = (id, name, m) => ({ id, name, kcal: Math.round(m.kcal), p: round1(m.p), c: round1(m.c), f: round1(m.f) });

// `Meals` is gym-fuel/meals.js, passed in so this file runs without a page.
export function usualMeals(style, Meals) {
  if (style === 'gironda') {
    return [
      { id: 'g-steak', plate: { meat: 'steak', amount: 250, eggs: 6 } },
      { id: 'g-patties', plate: { meat: 'patties', amount: 3, eggs: 6 } },
      { id: 'g-beef', plate: { meat: 'beef', amount: 250, eggs: 4 } },
    ];
  }
  if (style === 'dolce') return Meals.DOLCE.slice(0, 6).map((x) => fixed(x.id, x.name.replace(/^Dolce-style /, '').replace(/^./, (c) => c.toUpperCase()), x));
  const make = (id, name, lines) => fixed(id, name, Meals.sum(lines.map(([food, grams]) => ({ id: food, grams }))));
  return [
    make('b-oats', 'Egg whites, 2 eggs and oats', [['eggwhite', 200], ['egg', 100], ['oats', 60]]),
    make('b-chicken', 'Chicken, sweet potato and broccoli', [['chicken', 200], ['potato', 250], ['broccoli', 150]]),
    make('b-beef', 'Lean beef, quinoa and peppers', [['beef', 180], ['quinoa', 200], ['pepper', 100]]),
    make('b-yogurt', 'Yogurt, berries and almonds', [['yogurt', 250], ['berries', 100], ['almonds', 15]]),
  ];
}

// Starting targets keep the calories and protein already set in the app; the style decides carbs and fat.
export function targetsFor(style, settings = {}) {
  const kcal = Number(settings.kcalGoal) || 1900, p = Number(settings.proteinGoal) || 170;
  const rest = Math.max(0, kcal - p * 4);
  if (style === 'gironda') return { kcal, p, c: 20, f: Math.round(Math.max(0, rest - 80) / 9) };
  const fatShare = style === 'dolce' ? 0.3 : 0.22;
  const f = Math.round((kcal * fatShare) / 9);
  return { kcal, p, c: Math.round(Math.max(0, rest - f * 9) / 4), f };
}
export const carbDaysFor = (style, start) => (style === 'gironda' ? [5, 10, 15, 20, 25].map((n) => addDays(start, n - 1)) : []);

export function makeBlock(style, start, settings, Meals) {
  return {
    id: uid(), style, start, end: addDays(start, BLOCK_DAYS - 1),
    targets: targetsFor(style, settings), meals: usualMeals(style, Meals), carbDays: carbDaysFor(style, start),
  };
}
export const sortBlocks = (blocks) => [...(blocks || [])].sort((a, b) => a.start.localeCompare(b.start));
export const blockOn = (blocks, date) => (blocks || []).find((b) => b.start <= date && b.end >= date) || null;
export const nextBlock = (blocks, date) => sortBlocks(blocks).find((b) => b.start > date) || null;
export const blockDay = (b, date) => daysBetween(b.start, date) + 1;
export const isCarbDay = (b, date) => !!b?.carbDays?.includes(date);
// The first day after every block, or today if they are all in the past.
export function nextStart(blocks, date) {
  const last = sortBlocks(blocks).pop();
  return last && last.end >= date ? addDays(last.end, 1) : date;
}
// Returns '' when the block was added, or why not.
export function queueBlock(state, style, start, Meals) {
  if (!STYLES[style]) return 'Pick an eating style.';
  if (!isDay(start)) return 'Pick a start date.';
  const b = makeBlock(style, start, state.settings, Meals);
  const clash = (state.blocks || []).find((x) => x.start <= b.end && x.end >= b.start);
  if (clash) return `That overlaps the ${STYLES[clash.style].name} block (${clash.start} to ${clash.end}).`;
  (state.blocks ||= []).push(b);
  state.blocks = sortBlocks(state.blocks);
  return '';
}

export const mealKcal = (m) => m.kcal ?? 4 * (m.p || 0) + 4 * (m.c || 0) + 9 * (m.f || 0);
export function dayTotals(meals, date) {
  const t = { kcal: 0, p: 0, c: 0, f: 0, n: 0 };
  for (const m of meals || []) {
    if (m.date !== date) continue;
    const k = m.servings ?? 1;
    t.kcal += mealKcal(m) * k; t.p += (m.p || 0) * k; t.c += (m.c || 0) * k; t.f += (m.f || 0) * k; t.n += 1;
  }
  return t;
}
// Copies of one day's meals on another. A photo stays with the original.
export function repeatDay(meals, from, to, at) {
  return (meals || []).filter((m) => m.date === from).sort((a, b) => String(a.at).localeCompare(String(b.at)))
    .map(({ photoId, ...m }) => ({ ...m, id: uid(), date: to, at }));
}

export function blockReview(block, state, date) {
  const end = date < block.end ? date : block.end;
  const inside = (x) => x.date >= block.start && x.date <= end;
  const ws = (state.weights || []).filter(inside).sort((a, b) => a.date.localeCompare(b.date));
  const mean = (from, to) => avg(ws.filter((w) => w.date >= from && w.date <= to).map((w) => Number(w.kg)));
  const first = ws.length ? mean(ws[0].date, addDays(ws[0].date, 6)) : null;
  const last = ws.length ? mean(addDays(ws[ws.length - 1].date, -6), ws[ws.length - 1].date) : null;
  const span = ws.length ? daysBetween(ws[0].date, ws[ws.length - 1].date) : 0;
  const waists = (state.measurements || []).filter((m) => inside(m) && m.waist != null).sort((a, b) => a.date.localeCompare(b.date));
  const log = state.chainLog?.clean || {};
  const answers = Object.keys(log).filter((d) => d >= block.start && d <= end);
  const scores = Object.entries(state.scores || {}).filter(([d]) => d >= block.start && d <= end).map(([, v]) => v);
  const mark = (k) => avg(scores.map((s) => s[k]).filter((x) => x > 0));
  return {
    done: date > block.end, days: Math.max(0, daysBetween(block.start, end) + 1),
    // Needs a week between the first and last weigh-in, or the two averages are the same numbers.
    weight: span >= 7 ? { from: round1(first), to: round1(last), change: round1(last - first) } : null,
    waist: waists.length > 1 ? { from: waists[0].waist, to: waists[waists.length - 1].waist, change: round1(waists[waists.length - 1].waist - waists[0].waist) } : null,
    sessions: (state.workouts || []).filter((w) => inside(w) && realSession(w)).length,
    onPlan: answers.filter((d) => log[d] === 'y').length, offPlan: answers.filter((d) => log[d] === 'n').length,
    energy: mark('energy'), digestion: mark('digestion'),
  };
}
