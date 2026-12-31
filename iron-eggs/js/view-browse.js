// Train > Browse: every programme on its own card, every workout on its own tile.
import { save } from './store.js';
import { S, card, closeSheet, on, onChange, render, seg, sheet, toast, ui } from './ui.js';
import { clone, esc, plural, uid } from './util.js';
import { activeProgram } from './training.js';
import { MINE, addWorkouts } from './custom.js';
import { planText } from './plan.js';
import { KINDS, colourOf, keep, kindOf, shelf, sizeUp } from './workouts.js';

const open = new Map(); // programme id: opened or closed by hand
let kind = '';
const find = (el) => { const p = shelf(S(), activeProgram(S())).find((x) => x.id === el.dataset.p); return { p, d: p?.days.find((x) => x.id === el.dataset.id) }; };
const facts = (z) => `${plural(z.exercises, 'exercise')} · ${plural(z.sets, 'set')} · about ${z.mins} min`;
function tile(p, d, i) {
  const z = sizeUp(S(), d);
  return `<button class="wktile" data-act="br-day" data-p="${esc(p.id)}" data-id="${esc(d.id)}"><span class="no" aria-hidden="true">${i + 1}</span><span class="grow"><b>${esc(d.name)}</b>${z.groups.length ? `<span class="soft">${z.groups.join(', ')}</span>` : ''}<span class="muted">${z.exercises ? facts(z) : 'Nothing in it yet'}</span></span></button>`;
}
function tiles(p) {
  let group = '', n = 0;
  return p.days.map((d) => { const h = d.group && d.group !== group ? `<h3>${esc((group = d.group))}</h3>` : ''; if (h) n = 0; return h + tile(p, d, n++); }).join('');
}
export function viewBrowse() {
  const s = S(), now = activeProgram(s), all = shelf(s, now), list = all.filter((p) => !kind || kindOf(p) === kind), cycle = now?.days.some((d) => d.weeks?.length);
  return `${card('Pick a workout', `${seg('br-kind', [['', 'All'], ...Object.entries(KINDS)], kind, 'Kind')}<p class="muted">Do any workout once, or make its programme the one you follow. Times leave out warm-ups.</p><button data-act="wk-new">+ New workout</button>`)}
  ${list.map((p) => {
    const on_ = p === now, shown = open.get(p.id) ?? on_;
    return `<section class="prog c${colourOf(s, p.id)}" aria-label="${esc(p.name)}"><button class="proghead" data-act="br-open" data-p="${esc(p.id)}" aria-expanded="${shown}"><span class="grow"><b>${esc(p.name)}</b><span class="soft">${on_ ? '<span class="pr">In use</span> ' : ''}${KINDS[kindOf(p)] === 'Mine' ? '' : `${KINDS[kindOf(p)]} · `}${plural(p.days.length, 'workout')}</span></span><span class="chev" aria-hidden="true">${shown ? '−' : '+'}</span></button>
      ${shown ? `<div class="progbody">${p.about ? `<p>${esc(p.about)}</p>` : ''}${p.source ? `<p class="muted">${esc(p.source)}</p>` : ''}${tiles(p)}${on_ && cycle ? `<label class="field">4-week cycle started<input type="date" data-ch="cycle" value="${esc(s.settings.cycleStart)}"></label>` : ''}${on_ ? '' : `<button data-act="prog" data-id="${esc(p.id)}">Use this programme</button>`}</div>` : ''}</section>`;
  }).join('') || '<p class="muted">Nothing here yet. Tap New workout to make one.</p>'}`;
}
on({
  'br-kind': (el) => { kind = el.dataset.v; render(); },
  'br-open': (el) => { const id = el.dataset.p; open.set(id, !(open.get(id) ?? id === activeProgram(S())?.id)); render(); },
  'br-day': (el) => {
    const { p, d } = find(el), z = sizeUp(S(), d), at = `data-p="${esc(p.id)}" data-id="${esc(d.id)}"`;
    sheet(d.name, `<div class="wkpeek c${colourOf(S(), p.id)}"><b>${esc(p.name)}</b><span class="muted">${facts(z)}</span></div>
      <button class="primary" data-act="br-do" ${at}>Do this workout</button>
      <ul class="rows">${d.exercises.map((e) => `<li><span class="grow">${esc(e.name)}${e.note ? `<br><span class="muted">${esc(e.note)}</span>` : ''}${e.ss ? '<br><span class="muted">Superset with the next one</span>' : ''}</span><b>${esc(planText(e))}</b></li>`).join('')}${d.finish ? `<li><span class="grow">To finish<br><span class="muted">${esc(d.finish.text)}</span></span></li>` : ''}</ul>
      ${p.id === MINE ? '' : `<button data-act="br-copy" ${at}>Copy to My workouts</button><p class="muted">A copy is yours to rename and change. The original stays as it is.</p>`}`);
  },
  'br-do': (el) => { const { p, d } = find(el); keep(S(), p.id); go(d.id); },
  'br-copy': (el) => { const { d } = find(el), made = addWorkouts(S(), [{ name: d.name, finish: d.finish, exercises: d.exercises.map((e) => ({ ...clone(e), id: uid() })) }], ''); go(made.id); toast(`${d.name} copied to My workouts`); },
  prog: (el) => {
    const p = keep(S(), el.dataset.id), st = S().settings;
    if (!p) return;
    st.family = p.family; if (p.family === 'hit') st.tier = p.tier || 'intermediate';
    st.active[p.family] = p.id; go(null); toast(`Now following ${p.name}`);
  },
  programmes: () => { closeSheet(); ui.train = 'browse'; render(); window.scrollTo(0, 0); },
});
function go(id) { ui.dayId = id; ui.train = 'log'; save(); closeSheet(); render(); window.scrollTo(0, 0); }
onChange({ cycle: (el) => { if (el.value) { S().settings.cycleStart = el.value; save(); render(); } } });
