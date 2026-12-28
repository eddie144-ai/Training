// Food > Recipes: Gironda meals and Dolce-style recipes, each with what every ingredient adds, ready to log.
import { app, save } from './store.js';
import { S, card, on, onChange, onInput, render, seg, sheet, toast, ui, $ } from './ui.js';
import { esc, fmt, plural, round1, shortDate, today } from './util.js';
import { blockOn, dayTotals } from './blocks.js';
import { COURSES, findRecipes, guides, recipes, split } from './recipes.js';
import { logMeal } from './view-food.js';
import { noDairyOn, noDairyText, setNoDairy } from './dairy.js';

const FEW = 3, LABEL = { Snack: 'Snacks', Main: 'Mains' };
const NAMES = { gironda: 'Vince Gironda', dolce: 'Mike Dolce style' };
const f = { course: '', q: '', protein: false, fits: false };
const styleNow = () => S().settings.recipeStyle || (blockOn(S().blocks, today())?.style === 'dolce' ? 'dolce' : 'gironda');
const date = () => ui.date || today();
function left() {
  const s = S(), goal = blockOn(s.blocks, date())?.targets?.kcal || Number(s.settings.kcalGoal) || 0;
  return goal ? Math.round(goal - dayTotals(s.meals, date()).kcal) : 0;
}
const row = (r) => `<button class="alt recipe" data-act="rec-open" data-id="${esc(r.id)}"><b>${esc(r.name)}</b><span class="muted">${r.kcal} kcal · P ${fmt(r.p)} · C ${fmt(r.c)} · F ${fmt(r.f)}${r.mins ? ` · ${r.mins} min` : ''}</span></button>`;
const none = '<p class="muted">Nothing matches. Try fewer filters.</p>';
// All meals: a section each, with the first few. One meal: everything in it.
function list() {
  const room = left(), st = styleNow(), hits = findRecipes(recipes(noDairyOn(S(), date())), { ...f, style: st, under: f.fits && room > 0 ? room : 0 });
  if (f.course) return `<h3>${LABEL[f.course] || f.course} <span class="muted">${hits.length}</span></h3><div class="recipes">${hits.map(row).join('') || none}</div>`;
  return COURSES[st].map((c) => [c, hits.filter((r) => r.meal === c)]).filter(([, rs]) => rs.length).map(([c, rs]) => `<section class="recipes" aria-label="${LABEL[c] || c}"><h3>${LABEL[c] || c} <span class="muted">${rs.length}</span></h3>${rs.slice(0, FEW).map(row).join('')}${rs.length > FEW ? `<button data-act="rec-course" data-v="${c}">See all ${rs.length}: ${LABEL[c] || c}</button>` : ''}</section>`).join('') || none;
}
// On Recipes and Plan. The meals change from the start date, not before.
export const dairySwitch = () => `<label class="check"><input type="checkbox" data-ch="no-dairy" ${S().settings.noDairy ? 'checked' : ''}> <span>No dairy${S().settings.noDairy ? ` <span class="muted">${noDairyText(S(), today())}</span>` : ''}</span></label>`;
export function viewRecipes() {
  const st = styleNow(), room = left();
  return `${card('Recipes', `${seg('rec-style', Object.entries(NAMES), st, 'Style')}
      ${seg('rec-course', [['', 'All'], ...COURSES[st].map((c) => [c, LABEL[c] || c])], f.course, 'Meal')}
      <label class="field">Search<input type="search" data-in="rec-q" value="${esc(f.q)}" placeholder="chicken, eggs, oats"></label>
      <label class="check"><input type="checkbox" data-ch="rec-protein" ${f.protein ? 'checked' : ''}> High protein only</label>
      ${dairySwitch()}
      ${room > 0 ? `<label class="check"><input type="checkbox" data-ch="rec-fits" ${f.fits ? 'checked' : ''}> Fits the ${room} kcal left</label>` : ''}
      <div id="rec-list">${list()}</div>`)}
    ${card('What each one recommends', guides(blockOn(S().blocks, today())?.targets?.kcal || Number(S().settings.kcalGoal) || 2000).map((g) => { const mine = blockOn(S().blocks, today())?.targets?.p || Number(S().settings.proteinGoal) || 0; return `<h3>${g.name}</h3><p>${esc(g.text)}</p>${g.warn ? `<p class="muted">${esc(g.warn)}</p>` : ''}${g.protein && g.protein < mine ? `<p class="muted">That is less protein than your ${Math.round(mine)} g target. Keep yours while you're losing weight.</p>` : ''}`; }).join(''))}`;
}
const redraw = () => { const el = $('rec-list'); if (el) el.innerHTML = list(); };

// ---- one recipe
let open = null; // { r, n, plan }, plan being the planned meal it was opened from
export function openRecipe(id, n = 1, plan = null) { const r = recipes(noDairyOn(S(), plan?.date || date())).find((x) => x.id === id); if (r) { open = { r, n, plan }; draw(); } }
function draw() {
  const { r, n, plan } = open, s = split(r), x = (v) => fmt(round1(v * n));
  sheet(r.name, `<p class="muted">${NAMES[r.style]} · ${r.meal}${r.mins ? ` · ${r.mins} min` : ''}${r.serves > 1 ? ` · makes ${r.serves}` : ''}</p>
    ${plan?.done ? `<p>You ate ${plural(n, 'serving')}.</p>` : `<div class="stepper"><span>Servings</span><button class="icon" data-act="rec-n" data-v="-0.5" aria-label="Fewer servings" ${n <= 0.5 ? 'disabled' : ''}>−</button><b>${fmt(n)}</b><button class="icon" data-act="rec-n" data-v="0.5" aria-label="More servings" ${n >= 5 ? 'disabled' : ''}>+</button></div>`}
    <p class="kcal"><b>${Math.round(r.kcal * n)}</b> kcal</p>
    <ul class="balance">${[['Protein', 'p'], ['Carbs', 'c'], ['Fat', 'f']].map(([t, k]) => `<li><span>${t}</span><span class="bar" aria-hidden="true"><i style="width:${s[k]}%"></i></span><span><b>${x(r[k])} g</b> <span class="muted">${s[k]}%</span></span></li>`).join('')}</ul>
    <p class="muted">The bars are each one's share of the calories.</p>
    ${plan?.done || plan?.future ? '' : `<button class="primary" data-act="rec-log">${plan ? 'Ate it' : 'Add to the log'}</button>`}
    ${r.dairy ? '<p class="note"><b>Has dairy.</b></p>' : ''}${r.note ? `<p class="note">${esc(r.note)}</p>` : ''}
    <h3>Ingredients${r.serves > 1 ? `, for all ${r.serves} servings` : ''}</h3>
    <ul class="rows">${r.lines.map((l) => `<li><span class="grow">${esc(l.amount)} ${esc(/^\d/.test(l.amount) && l.name === 'Whole egg' ? (l.amount === '1' ? 'egg' : 'eggs') : l.name.toLowerCase())}</span><span class="muted">${Math.round(l.kcal)} kcal</span></li>`).join('')}</ul>
    <h3>Method</h3><ol class="steps">${r.steps.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>
    <p class="muted">Calories are estimates from standard food tables. Weigh your own portions to be closer.</p>`);
}
on({
  'food-tab': (el) => { ui.food = el.dataset.v; render(); },
  'rec-style': (el) => { S().settings.recipeStyle = el.dataset.v; f.course = ''; save(); render(); },
  'rec-course': (el) => { f.course = el.dataset.v; render(); },
  'rec-open': (el) => openRecipe(el.dataset.id),
  'rec-n': (el) => { open.n = Math.max(0.5, Math.min(5, open.n + Number(el.dataset.v))); open.plan?.set(open.n); draw(); },
  'rec-log': () => { const { r, n, plan } = open; if (plan) { plan.eat(); return; } ui.food = 'log'; logMeal({ id: r.id, kind: 'recipe', name: n === 1 ? r.name : `${r.name}, ${fmt(n)} servings`, kcal: Math.round(r.kcal * n), p: round1(r.p * n), c: round1(r.c * n), f: round1(r.f * n) }); },
});
onInput({ 'rec-q': (el) => { f.q = el.value; redraw(); } });
onChange({
  'no-dairy': (el) => {
    const s = S(), was = { since: s.settings.noDairy, chains: s.chains }, made = setNoDairy(s, el.checked, today());
    save(); render();
    toast(el.checked ? `No dairy ${noDairyOn(s, today()) ? 'is on' : `starts ${shortDate(s.settings.noDairy)}`}${made ? ', and its chain is on Today' : ''}` : 'No dairy is off. Its chain stays', () => { if (was.since) app.S.settings.noDairy = was.since; else delete app.S.settings.noDairy; app.S.chains = was.chains; save(); render(); });
  },
  'rec-protein': (el) => { f.protein = el.checked; redraw(); },
  'rec-fits': (el) => { f.fits = el.checked; redraw(); },
});
