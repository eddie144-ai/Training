// The set editor: one card for each exercise, one row for each set. Used by New workout and by Edit this day.
import { lastFor } from './training.js';
import { planOf, planText, setPlan } from './plan.js';
import { S, on, onChange, onInput } from './ui.js';
import { esc, fmt } from './util.js';

let host = { list: [], changed() {} }; // the exercises on screen, and what to do after a change
// changed(true) means the cards need drawing again; changed(false) means only a number changed.
export function planCards(list, changed) {
  host = { list, changed };
  return list.map((e, i) => {
    const who = esc(e.name), at = `data-id="${esc(e.id)}"`, plan = planOf(e), last = lastFor(S(), e.name);
    const box = (n, k, unit) => `<label class="set"><input data-in="plan" ${at} data-n="${n}" data-k="${k}" inputmode="${k === 'kg' ? 'decimal' : 'numeric'}" maxlength="12" autocomplete="off" value="${esc(k === 'kg' ? (plan[n].kg == null ? '' : fmt(plan[n].kg)) : plan[n].reps)}" aria-label="${who}, set ${n + 1}, ${unit}"><span>${unit}</span></label>`;
    return `<fieldset class="shot plan"><legend class="sr">${who}</legend><div class="row"><b class="grow">${who}</b>
      <button class="icon" data-act="plan-move" data-v="-1" ${at} aria-label="Move ${who} up" ${i ? '' : 'disabled'}>↑</button><button class="icon" data-act="plan-move" data-v="1" ${at} aria-label="Move ${who} down" ${i < list.length - 1 ? '' : 'disabled'}>↓</button><button class="icon" data-act="plan-del" ${at} aria-label="Remove ${who}">✕</button></div>
      ${last ? `<p class="muted">Last time: ${esc(planText({ plan: last.sets.map((x) => ({ kg: x.kg ?? null, reps: x.reps != null ? fmt(x.reps) : x.hold != null ? `${fmt(x.hold)} s` : '' })) }))}</p>` : ''}
      ${plan.map((_, n) => `<div class="setrow plan"><span class="setno">${n + 1}</span>${box(n, 'kg', 'kg')}${box(n, 'reps', 'reps')}<button class="icon" data-act="plan-less" ${at} data-n="${n}" aria-label="Remove set ${n + 1} of ${who}" ${plan.length > 1 ? '' : 'disabled'}>−</button></div>`).join('')}
      <button data-act="plan-more" ${at} aria-label="Add a set to ${who}">+ Set</button>
      ${i < list.length - 1 ? `<label class="check"><input type="checkbox" data-ch="plan-ss" ${at} ${e.ss ? 'checked' : ''}> Superset with the next one</label>` : ''}</fieldset>`;
  }).join('');
}
const find = (el) => { const i = host.list.findIndex((e) => e.id === el.dataset.id); return { i, e: host.list[i] }; };
const again = (el) => { const { act, id } = el.dataset; host.changed(true); document.querySelector(`#sheet-wrap [data-act="${act}"][data-id="${CSS.escape(id)}"]:not(:disabled)`)?.focus({ preventScroll: true }); };
function type(el) {
  const { e } = find(el); if (!e) return;
  const plan = planOf(e).map((x) => ({ ...x })), n = Number(el.dataset.n);
  if (!plan[n]) return;
  plan[n][el.dataset.k] = el.value;
  setPlan(e, plan);
  host.changed(false); // every key, so closing the app mid-number loses nothing
}
onInput({ plan: type });
// Tapping a number selects it, so a copied set can be typed straight over.
document.addEventListener('focusin', (ev) => { if (ev.target.dataset?.in === 'plan') ev.target.select(); });
onChange({
  'plan-ss': (el) => { const { e } = find(el); if (e) { e.ss = el.checked; host.changed(false); } },
});
on({
  // A new set starts as a copy of the one above, so straight sets take one tap each.
  'plan-more': (el) => { const { e } = find(el), plan = planOf(e); setPlan(e, [...plan, { ...plan[plan.length - 1] }]); again(el); },
  'plan-less': (el) => { const { e } = find(el); setPlan(e, planOf(e).filter((_, n) => n !== Number(el.dataset.n))); again(el); },
  'plan-move': (el) => { const { i } = find(el), j = i + Number(el.dataset.v), l = host.list; if (!l[j]) return; [l[i], l[j]] = [l[j], l[i]]; again(el); },
  'plan-del': (el) => { host.list.splice(find(el).i, 1); host.changed(true); },
});
