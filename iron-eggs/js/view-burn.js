// Your real calorie burn: a card on Body, and one on Today when a change is worth making.
import { app, save } from './store.js';
import { S, card, on, render, toast } from './ui.js';
import { addDays, clone, fmt, round1, today } from './util.js';
import { NEED, burnRate, setCalories, worthChanging } from './burn.js';

const AIM = { lose: (r) => `lose about ${fmt(round1(-r.aim))} kg a week`, gain: () => 'gain about 0.25 kg a week', hold: () => 'hold your weight' };
function body(r, onToday) {
  const way = Math.abs(r.week) < 0.05 ? 'holding steady' : `${r.week < 0 ? 'losing' : 'gaining'} ${fmt(Math.abs(round1(r.week)))} kg a week`;
  const next = !r.goal ? '<p class="muted">Set a goal weight to get a calorie target from this.</p>' : r.wait ? `<p class="muted">You changed your calories recently. The next check is in ${r.wait} ${r.wait === 1 ? 'day' : 'days'}, once the new number has had time to show.</p>`
    : worthChanging(r) ? `<p>To ${AIM[r.goal](r)}, eat about <b>${r.ideal} kcal</b>. Your target is ${r.now}.</p><div class="${onToday ? 'grid2' : 'form'}"><button class="primary" data-act="burn-use" data-v="${r.suggest}">Use ${r.suggest} kcal</button>${onToday ? '<button data-act="burn-later">Not this week</button>' : ''}</div>${r.suggest !== r.ideal ? '<p class="muted">One step at a time: 200 kcal at most.</p>' : ''}`
    : `<p><b>Your target of ${r.now} kcal is right.</b> Leave it alone.</p>`;
  return `<p>You burn about <b>${r.burn} kcal</b> a day. You've been eating ${r.eaten} and ${way}.</p>${next}<p class="muted">From the last 3 weeks. Food you didn't log makes this look lower than it is.</p>`;
}
export function burnCard() {
  const r = burnRate(S(), today());
  if (r.ready) return card('What you really burn', body(r, false));
  if (r.odd) return card('What you really burn', '<p>The numbers don\'t add up yet, which usually means some food wasn\'t logged. Log everything for a week and look again.</p>');
  const row = (name, v, need) => `<li><span class="grow">${name}</span><b>${Math.min(v, need)} of ${need}</b></li>`;
  return card('What you really burn', `<p>Needs about 3 weeks of weigh-ins and food. The first week doesn't count, because most of that change is water.</p><ul class="rows">${row('Weigh-ins', r.weighIns, NEED.weighIns)}${row('Days between first and last', r.span, NEED.span)}${row('Days of food logged', r.foodDays, NEED.foodDays)}</ul>`);
}
export function burnToday(d) {
  const later = S().settings.burnLater, r = later && later > d ? {} : burnRate(S(), d);
  return worthChanging(r) ? card('Time to adjust your calories', body(r, true)) : '';
}
on({
  'burn-use': (el) => {
    const s = S(), was = clone({ settings: s.settings, blocks: s.blocks });
    setCalories(s, Number(el.dataset.v), today()); save(); render();
    toast(`Target is now ${el.dataset.v} kcal`, () => { Object.assign(app.S, was); save(); render(); });
  },
  'burn-later': () => { S().settings.burnLater = addDays(today(), 7); save(); render(); },
});
