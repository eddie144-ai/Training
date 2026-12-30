// Food > Plan: a day of meals that fits your calories and protein, ticked off as you eat them.
import { app, save } from './store.js';
import { S, card, closeSheet, meter, on, render, seg, sheet, toast } from './ui.js';
import { addDays, esc, fmt, nowOn, round1, today } from './util.js';
import { blockOn, isCarbDay } from './blocks.js';
import { recipes } from './recipes.js';
import { COUNTS, eaten, planDay, planTotals, shopping, swaps } from './day.js';
import { logMeal } from './view-food.js';
import { dairySwitch, openRecipe } from './view-recipes.js';
import { noDairyOn } from './dairy.js';

let ahead = 0; // 0 is today, 1 is tomorrow
const date = () => addDays(today(), ahead);
const mealsFor = (d) => recipes(noDairyOn(S(), d));
const recipe = (d, m) => mealsFor(d).find((r) => r.id === m.recipe);
const targets = (d) => { const s = S().settings, t = blockOn(S().blocks, d)?.targets; return { kcal: Number(t?.kcal || s.kcalGoal) || 2000, p: Number(t?.p || s.proteinGoal) || 150 }; };
function choice(d) {
  const s = S().settings, block = blockOn(S().blocks, d)?.style, style = s.planStyle || (COUNTS[block] ? block : s.recipeStyle) || 'gironda';
  return { style, n: COUNTS[style].includes(s.planMeals) ? s.planMeals : style === 'dolce' ? 4 : 3 };
}
const words = (r, k) => `${esc(r.name)}${k === 1 ? '' : ` <span class="muted">× ${fmt(k)}</span>`}`;
const mealRow = (d, m) => {
  const r = recipe(d, m), done = eaten(S(), d, m);
  if (!r) return '';
  const id = esc(m.id);
  return `<li class="${done ? 'done' : ''}"><button class="line" data-act="day-open" data-id="${id}" data-d="${d}"><span><small class="muted">${r.meal === 'Main' || r.meal === 'Light' ? 'Meal' : r.meal}</small><br><b>${words(r, m.k)}</b><br><span class="muted">${Math.round(r.kcal * m.k)} kcal · ${Math.round(r.p * m.k)} g protein${r.mins ? ` · ${r.mins} min` : ''}${r.dairy ? ' · <span class="bad">has dairy</span>' : ''}</span></span></button>
    ${done ? '<span class="muted">Eaten ✓</span>' : `<span class="acts">${d <= today() ? `<button data-act="day-ate" data-id="${id}" data-d="${d}" aria-label="Ate it: ${esc(r.name)}">Ate it</button>` : ''}<button data-act="day-swap" data-id="${id}" data-d="${d}" aria-label="Swap ${esc(r.name)}">Swap</button></span>`}</li>`;
};
// On Today: what's still to eat from the plan.
export function planNext(d) {
  const left = (S().dayPlans[d]?.meals || []).filter((m) => recipe(d, m) && !eaten(S(), d, m));
  return left.length ? `<h3>Still planned today</h3><ul class="dayplan">${left.map((m) => mealRow(d, m)).join('')}</ul>` : '';
}
export function viewDay() {
  const d = date(), s = S(), plan = s.dayPlans[d], { style, n } = choice(d), g = targets(d), t = planTotals(s, d, mealsFor(d));
  const carb = isCarbDay(blockOn(s.blocks, d), d), row = (name, v, goal, unit) => `<div class="macro"><span>${name}</span><b>${v}<small> / ${Math.round(goal)}${unit}</small></b>${meter(v, goal)}</div>`;
  const list = plan ? shopping(s, d, mealsFor(d)) : [], over = t.kcal - g.kcal, short = Math.round(g.p - t.p);
  const say = !plan || !t.left ? '' : over > g.kcal * 0.07 ? `That's ${over} kcal over. Change the rest, or swap a meal for something lighter.` : over < g.kcal * -0.07 ? `That's ${-over} kcal under your target.` : short > g.p * 0.07 ? `That's ${short} g short on protein. ${noDairyOn(s, d) ? 'Some egg whites or tinned fish' : 'A whey shake or some egg whites'} would close it.` : '';
  return `${card('Plan a day of eating', `${seg('day-ahead', [[0, 'Today'], [1, 'Tomorrow']], ahead, 'Day')}
      ${seg('day-style', [['gironda', 'Vince Gironda'], ['dolce', 'Mike Dolce style']], style, 'Style')}
      ${seg('day-n', COUNTS[style].map((x) => [x, `${x} meals`]), n, 'Meals')}
      ${dairySwitch()}
      ${carb && style === 'gironda' ? '<p class="note"><b>Carb meal day.</b> The last main is your carb meal.</p>' : ''}
      ${plan ? '' : `<p class="muted">Picks the meals and portions to fit ${Math.round(g.kcal)} kcal and ${Math.round(g.p)} g protein, counting anything already logged.</p>`}
      <button class="${plan ? '' : 'primary'}" data-act="day-make">${plan ? (plan.meals.some((m) => eaten(s, d, m)) ? 'Change the rest' : 'Show me another') : 'Plan my day'}</button>`)}
    ${plan ? card(ahead ? 'Tomorrow' : 'Today', `<div class="macros">${row('Calories', t.kcal, g.kcal, '')}${row('Protein', t.p, g.p, ' g')}</div>
      <p class="muted">Carbs ${t.c} g · Fat ${t.f} g. ${ahead ? 'Everything planned.' : 'Everything logged and still planned.'}</p>
      ${say ? `<p class="note">${say}</p>` : ''}
      <ul class="dayplan">${plan.meals.map((m) => mealRow(d, m)).join('')}</ul>
      ${list.length ? `<details><summary>What you need</summary><ul class="rows">${list.map((x) => `<li><span class="grow">${esc(x.name)}</span><b>${x.amount}</b></li>`).join('')}</ul><p class="muted">Amounts for your portions of the meals still to eat.</p></details>` : ''}
      <button class="quiet" data-act="day-clear">Clear this plan</button>`) : ''}`;
}
const find = (el) => S().dayPlans[el.dataset.d]?.meals.find((m) => m.id === el.dataset.id);
function put(d, plan, text) {
  const was = S().dayPlans[d];
  if (plan) S().dayPlans[d] = plan; else delete S().dayPlans[d];
  save(); render();
  if (text) toast(text, () => { if (was) app.S.dayPlans[d] = was; else delete app.S.dayPlans[d]; save(); render(); });
}
function make(text = '') {
  const d = date(), plan = planDay(S(), d, { ...choice(d), targets: targets(d), carb: isCarbDay(blockOn(S().blocks, d), d), all: mealsFor(d) });
  if (plan) put(d, plan, text); else toast('You\'ve already reached today\'s calories');
}
function ate(d, m) {
  const r = recipe(d, m), k = m.k;
  if (!r || eaten(S(), d, m)) return;
  logMeal({ id: r.id, kind: 'recipe', name: k === 1 ? r.name : `${r.name}, ${fmt(k)} servings`, kcal: Math.round(r.kcal * k), p: round1(r.p * k), c: round1(r.c * k), f: round1(r.f * k) }, { date: d, at: nowOn(d), planId: m.id });
}
on({
  'day-ahead': (el) => { ahead = Number(el.dataset.v); render(); },
  'day-style': (el) => { S().settings.planStyle = el.dataset.v; save(); render(); },
  'day-n': (el) => { S().settings.planMeals = Number(el.dataset.v); save(); render(); },
  'day-make': () => make(S().dayPlans[date()] ? 'Plan changed' : ''),
  'day-clear': () => put(date(), null, 'Plan cleared'),
  'day-ate': (el) => { const m = find(el); if (m) ate(el.dataset.d, m); },
  'day-open': (el) => {
    const d = el.dataset.d, m = find(el), done = m && eaten(S(), d, m);
    if (m) openRecipe(m.recipe, m.k, { date: d, done: !!done, future: d > today(), set: (k) => { m.k = k; save(); render(); }, eat: () => ate(d, m) });
  },
  'day-swap': (el) => {
    const { d, id } = el.dataset, m = find(el);
    if (!m) return;
    const opts = swaps(S(), d, id, { targets: targets(d), all: mealsFor(d) }).slice(0, 10);
    sheet('Swap this meal', `<p class="muted">Best fit for the rest of the day first.</p><div class="recipes">${opts.map(({ r, k }) => `<button class="alt recipe" data-act="day-pick" data-d="${d}" data-id="${esc(id)}" data-r="${esc(r.id)}" data-k="${k}"><b>${words(r, k)}</b><span class="muted">${Math.round(r.kcal * k)} kcal · P ${fmt(round1(r.p * k))} · C ${fmt(round1(r.c * k))} · F ${fmt(round1(r.f * k))}</span></button>`).join('')}</div>`);
  },
  'day-pick': (el) => { const d = el.dataset.d, plan = S().dayPlans[d]; closeSheet(); if (plan) put(d, { ...plan, meals: plan.meals.map((m) => (m.id === el.dataset.id ? { ...m, recipe: el.dataset.r, k: Number(el.dataset.k) } : m)) }, 'Meal swapped'); },
});
