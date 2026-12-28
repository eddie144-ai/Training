// A day of eating: picks a recipe and a portion for each meal so the day lands on your calories and protein.
// Plans live in state.dayPlans as { date: { style, n, meals: [{ id, recipe, k }] } }, k being the servings. No page code.
import { dayTotals } from './blocks.js';
import { addDays, round1, uid } from './util.js';

export const COUNTS = { gironda: [2, 3, 4], dolce: [3, 4, 5, 6] };
const PORTIONS = [0.5, 1, 1.5, 2], NEAR = 0.03;
const SLOTS = {
  gironda: { 2: 'MM', 3: 'MLM', 4: 'MLML' },
  dolce: { 3: 'BND', 4: 'BNSD', 5: 'BSNSD', 6: 'BSNSDS' },
};
const NAME = { M: 'Main', L: 'Light', B: 'Breakfast', N: 'Lunch', D: 'Dinner', S: 'Snack' };
export function slotsFor(style, n, carb = false) {
  const out = [...SLOTS[style][n]].map((x) => NAME[x]);
  if (style === 'gironda' && carb) out[out.lastIndexOf('Main')] = 'Carb day';
  return out;
}
const add = (list) => list.reduce((t, m) => ({ kcal: t.kcal + m.kcal, p: t.p + m.p, c: t.c + m.c, f: t.f + m.f }), { kcal: 0, p: 0, c: 0, f: 0 });
export const portion = (r, k) => ({ kcal: r.kcal * k, p: r.p * k, c: r.c * k, f: r.f * k });
// Side dishes aren't a meal on their own, and a snack can be small.
const pool = (all, style, slot) => all.filter((r) => !r.dairy && r.style === style && r.meal === slot && (slot === 'Snack' || r.kcal >= 200));

// How far a set of meals is from what's left of the day. Lower is better.
function miss(picks, goal, liking) {
  const t = add(picks.map((x) => portion(x.r, x.k))), off = Math.abs(t.kcal - goal.kcal) / goal.day;
  const short = Math.max(0, goal.p - t.p) / Math.max(1, goal.dayP);
  let n = Math.max(0, off - NEAR) * 14 + off + short * 8;
  picks.forEach((x, i) => {
    n += (x.k === 1 ? 0 : x.k === 1.5 ? 0.12 : 0.25) + (x.r.serves > 2 ? 0.15 : 0) + (liking.get(x.r.id) || 0);
    if (picks.findIndex((y) => y.r.id === x.r.id) !== i) n += 3;
  });
  return n;
}
// What's left of the day after everything logged.
export function room(s, date, targets) {
  const t = dayTotals(s.meals, date);
  return { kcal: Math.round(targets.kcal - t.kcal), p: round1(targets.p - t.p), day: targets.kcal, dayP: targets.p, logged: t.n };
}
export const eaten = (s, date, m) => s.meals.find((x) => x.date === date && x.planId === m.id) || null;
// Recipes eaten or planned in the last three days count against being picked again. Liver is once a week, and raw eggs are only ever your own choice.
function leanings(s, date, all, rnd) {
  const out = new Map(all.map((r) => [r.id, rnd() * 0.3 + (/eggs are raw/.test(r.note) ? 9 : 0)])), up = (id, n) => { if (out.has(id)) out.set(id, out.get(id) + n); };
  for (let i = 0; i <= 7; i++) {
    const d = addDays(date, -i), ids = new Set([...s.meals.filter((m) => m.date === d).map((m) => m.ref), ...(i ? s.dayPlans[d]?.meals || [] : []).map((m) => m.recipe)]);
    for (const id of ids) up(id, /liver/.test(id) ? 9 : i <= 3 ? 0.35 : 0);
  }
  return out;
}
function solve(slots, all, style, goal, liking, rnd) {
  const pools = slots.map((x) => pool(all, style, x)), pick = (a) => a[Math.floor(rnd() * a.length)];
  let best = null, low = Infinity;
  for (let start = 0; start < 6; start++) {
    const now = pools.map((rs) => ({ r: pick(rs), k: 1 }));
    let at = miss(now, goal, liking);
    for (let moved = true, turns = 0; moved && turns < 12; turns++) {
      moved = false;
      for (let i = 0; i < now.length; i++) for (const r of pools[i]) for (const k of PORTIONS) {
        const was = now[i]; now[i] = { r, k };
        const n = miss(now, goal, liking);
        if (n < at - 1e-9) { at = n; moved = true; } else now[i] = was;
      }
    }
    if (at < low) { low = at; best = now.slice(); }
  }
  return best;
}
// Plans the meals not eaten yet, around everything already logged. Returns the new plan, or null if the day is full.
export function planDay(s, date, { style, n, targets, carb = false, all, rnd = Math.random }) {
  const old = s.dayPlans[date], kept = (old?.meals || []).filter((m) => eaten(s, date, m)), goal = room(s, date, targets);
  if (goal.kcal < 100) return null;
  const slots = slotsFor(style, n, carb).slice(Math.min(goal.logged, n - 1));
  const got = solve(slots, all, style, goal, leanings(s, date, all, rnd), rnd);
  return { style, n, meals: [...kept, ...got.map((x) => ({ id: uid(), recipe: x.r.id, k: x.k }))] };
}
// Other recipes for one meal, each at its best portion with the rest of the day as it is.
export function swaps(s, date, id, { targets, all }) {
  const plan = s.dayPlans[date], byId = new Map(all.map((r) => [r.id, r])), m = plan.meals.find((x) => x.id === id), was = byId.get(m.recipe);
  const rest = plan.meals.filter((x) => x.id !== id && !eaten(s, date, x)).map((x) => ({ r: byId.get(x.recipe), k: x.k })).filter((x) => x.r);
  const used = new Set([m.recipe, ...plan.meals.map((x) => x.recipe)]), goal = room(s, date, targets), none = new Map();
  return pool(all, was?.style || plan.style, was?.meal).filter((r) => !used.has(r.id))
    .map((r) => PORTIONS.map((k) => ({ r, k, off: miss([...rest, { r, k }], goal, none) })).sort((a, b) => a.off - b.off)[0]).sort((a, b) => a.off - b.off);
}
// The day as it stands: everything logged, plus what's still planned.
export function planTotals(s, date, all) {
  const byId = new Map(all.map((r) => [r.id, r])), t = dayTotals(s.meals, date);
  const todo = (s.dayPlans[date]?.meals || []).filter((m) => !eaten(s, date, m) && byId.has(m.recipe)).map((m) => portion(byId.get(m.recipe), m.k));
  const x = add([t, ...todo]);
  return { kcal: Math.round(x.kcal), p: Math.round(x.p), c: Math.round(x.c), f: Math.round(x.f), left: todo.length };
}
// Everything still to cook, added up across the meals: [{ name, amount }].
export function shopping(s, date, all) {
  const byId = new Map(all.map((r) => [r.id, r])), sum = new Map();
  for (const m of s.dayPlans[date]?.meals || []) {
    const r = byId.get(m.recipe);
    if (!r || eaten(s, date, m)) continue;
    for (const l of r.lines) { const x = sum.get(l.id) || { name: l.name, n: 0, id: l.id }; x.n += (l.n * m.k) / r.serves; sum.set(l.id, x); }
  }
  return [...sum.values()].map(({ id, name, n }) => ({ name, amount: id === 'egg' ? `${Math.ceil(n / 50 - 0.01)}` : id === 'porkpatty' ? `${Math.ceil(n - 0.01)}` : `${n < 20 ? Math.max(1, Math.round(n)) : Math.round(n / 5) * 5} g` })).sort((a, b) => a.name.localeCompare(b.name));
}
