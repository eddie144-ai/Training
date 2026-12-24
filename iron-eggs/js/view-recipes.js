// Food > Recipes: Gironda meals and Dolce-style recipes, each with what every ingredient adds, ready to log.
import { S, card, on, onChange, onInput, render, seg, sheet, ui, $ } from './ui.js';
import { esc, fmt, plural, round1, today } from './util.js';
import { blockOn, dayTotals } from './blocks.js';
import { COURSES, findRecipes, guides, recipes, split } from './recipes.js';
import { logMeal } from './view-food.js';

const PAGE = 20;
const NAMES = { gironda: 'Vince Gironda', dolce: 'Mike Dolce style' };
const f = { style: '', course: '', q: '', protein: false, fits: false, show: PAGE };
const styleNow = () => f.style || (blockOn(S().blocks, today())?.style === 'dolce' ? 'dolce' : 'gironda');
const date = () => ui.date || today();
function left() {
  const s = S(), goal = blockOn(s.blocks, date())?.targets?.kcal || Number(s.settings.kcalGoal) || 0;
  return goal ? Math.round(goal - dayTotals(s.meals, date()).kcal) : 0;
}
function list() {
  const room = left(), hits = findRecipes(recipes(), { ...f, style: styleNow(), under: f.fits && room > 0 ? room : 0 });
  return `<p class="muted" role="status">${plural(hits.length, 'recipe')}</p><div class="recipes">${hits.slice(0, f.show).map((r) => `<button class="alt recipe" data-act="rec-open" data-id="${esc(r.id)}"><b>${esc(r.name)}</b><span class="muted">${r.kcal} kcal · P ${fmt(r.p)} · C ${fmt(r.c)} · F ${fmt(r.f)}${r.mins ? ` · ${r.mins} min` : ''}</span></button>`).join('') || '<p class="muted">Nothing matches. Try fewer filters.</p>'}</div>${hits.length > f.show ? '<button data-act="rec-more">Show more</button>' : ''}`;
}
export function viewRecipes() {
  const st = styleNow(), room = left();
  return `${card('Recipes', `${seg('rec-style', Object.entries(NAMES), st, 'Style')}
      <label class="field">Search<input type="search" data-in="rec-q" value="${esc(f.q)}" placeholder="chicken, eggs, oats"></label>
      <label class="field">Meal<select data-ch="rec-course"><option value="">Any</option>${COURSES[st].map((c) => `<option ${c === f.course ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      <label class="check"><input type="checkbox" data-ch="rec-protein" ${f.protein ? 'checked' : ''}> High protein only</label>
      ${room > 0 ? `<label class="check"><input type="checkbox" data-ch="rec-fits" ${f.fits ? 'checked' : ''}> Fits the ${room} kcal left</label>` : ''}
      <div id="rec-list">${list()}</div>`)}
    ${card('What each one recommends', guides(blockOn(S().blocks, today())?.targets?.kcal || Number(S().settings.kcalGoal) || 2000).map((g) => { const mine = blockOn(S().blocks, today())?.targets?.p || Number(S().settings.proteinGoal) || 0; return `<h3>${g.name}</h3><p>${esc(g.text)}</p>${g.warn ? `<p class="muted">${esc(g.warn)}</p>` : ''}${g.protein && g.protein < mine ? `<p class="muted">That is less protein than your ${Math.round(mine)} g target. Keep yours while you're losing weight.</p>` : ''}`; }).join(''))}`;
}
const redraw = () => { const el = $('rec-list'); if (el) el.innerHTML = list(); };

// ---- one recipe
let open = null; // { r, n }
function draw() {
  const { r, n } = open, s = split(r), x = (v) => fmt(round1(v * n));
  sheet(r.name, `<p class="muted">${NAMES[r.style]} · ${r.meal}${r.mins ? ` · ${r.mins} min` : ''}${r.serves > 1 ? ` · makes ${r.serves}` : ''}</p>
    <div class="stepper"><span>Servings</span><button class="icon" data-act="rec-n" data-v="-0.5" aria-label="Fewer servings" ${n <= 0.5 ? 'disabled' : ''}>−</button><b>${fmt(n)}</b><button class="icon" data-act="rec-n" data-v="0.5" aria-label="More servings" ${n >= 5 ? 'disabled' : ''}>+</button></div>
    <p class="kcal"><b>${Math.round(r.kcal * n)}</b> kcal</p>
    <ul class="balance">${[['Protein', 'p'], ['Carbs', 'c'], ['Fat', 'f']].map(([t, k]) => `<li><span>${t}</span><span class="bar" aria-hidden="true"><i style="width:${s[k]}%"></i></span><span><b>${x(r[k])} g</b> <span class="muted">${s[k]}%</span></span></li>`).join('')}</ul>
    <p class="muted">The bars are each one's share of the calories.</p>
    <button class="primary" data-act="rec-log">Add to the log</button>
    ${r.note ? `<p class="note">${esc(r.note)}</p>` : ''}
    <h3>Ingredients${r.serves > 1 ? `, for all ${r.serves} servings` : ''}</h3>
    <ul class="rows">${r.lines.map((l) => `<li><span class="grow">${esc(l.amount)} ${esc(/^\d/.test(l.amount) && l.name === 'Whole egg' ? (l.amount === '1' ? 'egg' : 'eggs') : l.name.toLowerCase())}</span><span class="muted">${Math.round(l.kcal)} kcal</span></li>`).join('')}</ul>
    <h3>Method</h3><ol class="steps">${r.steps.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>
    <p class="muted">Calories are estimates from standard food tables. Weigh your own portions to be closer.</p>`);
}
on({
  'food-tab': (el) => { ui.food = el.dataset.v; render(); },
  'rec-style': (el) => { Object.assign(f, { style: el.dataset.v, course: '', show: PAGE }); render(); },
  'rec-more': () => { f.show += PAGE; redraw(); },
  'rec-open': (el) => { const r = recipes().find((x) => x.id === el.dataset.id); if (r) { open = { r, n: 1 }; draw(); } },
  'rec-n': (el) => { open.n = Math.max(0.5, Math.min(5, open.n + Number(el.dataset.v))); draw(); },
  'rec-log': () => { const { r, n } = open; ui.food = 'log'; logMeal({ id: r.id, kind: 'recipe', name: n === 1 ? r.name : `${r.name}, ${fmt(n)} servings`, kcal: Math.round(r.kcal * n), p: round1(r.p * n), c: round1(r.c * n), f: round1(r.f * n) }); },
});
onInput({ 'rec-q': (el) => { f.q = el.value; f.show = PAGE; redraw(); } });
onChange({
  'rec-course': (el) => { f.course = el.value; f.show = PAGE; redraw(); },
  'rec-protein': (el) => { f.protein = el.checked; f.show = PAGE; redraw(); },
  'rec-fits': (el) => { f.fits = el.checked; f.show = PAGE; redraw(); },
});
