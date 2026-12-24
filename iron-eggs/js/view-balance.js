// Train > History: hard sets by muscle group for a week, against what the programme plans, with a plain warning.
/* global Library */
import { save } from './store.js';
import { S, card, on, onChange, render, sheet } from './ui.js';
import { addDays, esc, plural, shortDate, today, weekStart } from './util.js';
import { activeProgram, dayPool } from './training.js';
import { MUSCLE_GROUPS, balanceNow, balanceWarning, countedIn, planBalance, weekBalance } from './balance.js';

let back = 0; // weeks back from this one
const SHEET = 'What counted';
// Sets planned for a week, when the programme says which days belong to it.
function planFor(from) {
  const s = S(), prog = activeProgram(s);
  if (!prog?.days.some((d) => d.weeks?.length) || from < weekStart(s.settings.cycleStart || from)) return null;
  return planBalance(s, dayPool(s, prog, from)).sets;
}
export function balanceCard() {
  const s = S(), d = today();
  if (!s.workouts.length) return '';
  const date = addDays(d, -7 * back), b = weekBalance(s, date), plan = planFor(b.from), top = Math.max(1, ...Object.values(b.sets), ...Object.values(plan || {})), when = ['this week', 'last week'][back] || 'that week';
  const say = balanceWarning(b, d, when);
  return card('Weekly balance', `<div class="row between"><button class="icon" data-act="bal-week" data-v="1" aria-label="Week before">‹</button><b role="status">${back < 2 ? when[0].toUpperCase() + when.slice(1) : `${shortDate(b.from)} to ${shortDate(b.to)}`}</b><button class="icon" data-act="bal-week" data-v="-1" aria-label="Week after" ${back ? '' : 'disabled'}>›</button></div>
    ${say ? `<p class="note"><b>${esc(say)}</b></p>` : ''}
    <ul class="balance">${MUSCLE_GROUPS.map((g) => `<li><span>${g}</span><span class="bar" aria-hidden="true">${plan ? `<u style="width:${(plan[g] / top) * 100}%"></u>` : ''}<i style="width:${(b.sets[g] / top) * 100}%"></i></span><span><b>${b.sets[g]}</b>${plan ? ` <span class="muted">of ${plan[g]}</span>` : ''}</span></li>`).join('')}</ul>
    <p class="muted">Hard sets${plan ? ', out of what your programme plans for the week' : ''}. Warm-ups don't count, and each exercise counts for its main muscle.</p>
    ${b.unknown.length ? `<p class="note">${plural(b.unknown.length, 'exercise')} not sorted yet, so not counted.</p>` : ''}
    ${b.total || b.unknown.length ? '<button data-act="bal-list">See or change what counted</button>' : ''}`, plural(b.sessions, 'session'));
}
// For Today: this week's warning, or last week's until there is enough of this one to judge.
export function balanceLine() {
  const say = balanceNow(S(), today());
  return say ? `<p class="note">${esc(say)}</p>` : '';
}
function draw() {
  const list = countedIn(S(), addDays(today(), -7 * back));
  sheet(SHEET, `<p class="muted">Change a group here and it changes for every week.</p><ul class="rows">${list.map((x, i) => `<li><label class="grow" for="mg-${i}">${esc(x.name)}<br><span class="muted">${plural(x.sets, 'set')}</span></label><select id="mg-${i}" data-ch="bal-group" data-k="${esc(x.key)}">${x.group ? '' : '<option value="">Not sorted</option>'}${MUSCLE_GROUPS.map((g) => `<option ${g === x.group ? 'selected' : ''}>${g}</option>`).join('')}</select></li>`).join('')}</ul><button class="primary" data-act="close">Done</button>`);
}
on({
  'bal-week': (el) => { back = Math.max(0, back + Number(el.dataset.v)); render(); },
  'bal-list': () => draw(),
});
onChange({ 'bal-group': (el) => { if (!MUSCLE_GROUPS.includes(el.value)) return; (S().muscleGroups ||= {})[el.dataset.k] = el.value; save(); render(); draw(); } });
