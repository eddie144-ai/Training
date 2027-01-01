// The daily screen: weight, chains, food and workout.
import { save } from './store.js';
import { S, ask, card, closeSheet, field, on, onSubmit, render, seg, sheet, toast, ui } from './ui.js';
import { addDays, dowLetter, esc, fmtDate, plural, shortDate, today, weekStart } from './util.js';
import { chainStatus, mark } from './chains.js';
import { STYLES, blockDay, blockOn, isCarbDay, nextBlock, sortBlocks } from './blocks.js';
import { weeklyCard, weightCard } from './view-body.js';
import { foodSummary, mealList, quickMeals, repeatButton, scores } from './view-food.js';
import { burnToday } from './view-burn.js';
import { planNext } from './view-day.js';
import { garminCard } from './view-garmin.js';
import { workoutCard } from './view-train.js';
import { cardioStrip, cardioTick, onCardioTick, planCard, viewWeek } from './view-week.js';
import { straightTalk } from './talk.js';

function chainRow(c, d) {
  const s = S(), st = chainStatus(c, s, d), log = s.chainLog[c.id] || {}, name = `<button class="chainname" data-act="chain" data-id="${esc(c.id)}"><b>${esc(c.name)}</b><span class="muted">`;
  const count = (n, w) => `<span class="count"><b>${n}</b><small>${w}</small></span>`;
  if (st.waiting) return `<li>${count('–', 'days')}${name}Starts ${shortDate(c.since)}</span></button></li>`;
  if (c.type === 'cardio') return `<li>${count(st.weeks, st.weeks === 1 ? 'week' : 'weeks')}${name}${st.done} of ${st.target} days this week</span></button>${cardioTick(d)}</li>`;
  if (c.type === 'gym') return `<li>${count(st.weeks, st.weeks === 1 ? 'week' : 'weeks')}${name}${st.done} of ${st.target} sessions this week</span></button><span class="pips" aria-hidden="true">${Array.from({ length: Math.max(st.target, st.done) }, (_, i) => `<i class="${i < st.done ? 'on' : ''}"></i>`).join('')}</span></li>`;
  if (c.type === 'clean') {
    const b = blockOn(s.blocks, d), late = new Date().getHours() >= 17, carb = isCarbDay(b, d);
    return `<li>${count(st.days, st.days === 1 ? 'day' : 'days')}${name}${log[d] === 'y' ? 'On plan today' : log[d] === 'n' ? 'Off plan today' : carb ? 'Carb meal counts as on plan' : late ? `${b ? STYLES[b.style].name : 'On plan'} today?` : 'Answer this evening'}</span></button>
      <span class="yesno ${late && !log[d] ? 'due' : ''}"><button data-act="clean" data-v="y" aria-pressed="${log[d] === 'y'}" aria-label="Clean eating: yes">Yes</button><button data-act="clean" data-v="n" aria-pressed="${log[d] === 'n'}" aria-label="Clean eating: no">No</button></span></li>`;
  }
  const slipped = log[d] === 'n';
  return `<li>${count(st.days, st.days === 1 ? 'day' : 'days')}${name}${slipped ? 'Slipped today. Day 1 is tomorrow' : `Since ${shortDate(st.from)}${st.best > st.days ? ` · best ${st.best}` : ''}`}</span></button><button class="tick" data-act="tick" data-id="${esc(c.id)}" aria-pressed="${log[d] === 'y'}" aria-label="${esc(c.name)} today">✓</button></li>`;
}
function chainsCard(d) {
  const s = S(), y = addDays(d, -1), clean = s.chains.find((c) => c.id === 'clean');
  const ask_ = clean && clean.since <= y && !s.chainLog.clean?.[y];
  return card('Chains', `<ul class="chains">${s.chains.filter((c) => !c.archived).map((c) => chainRow(c, d)).join('')}</ul>
    ${ask_ ? `<div class="row between note"><span>Yesterday: on plan?</span><span class="yesno"><button data-act="clean" data-v="y" data-d="${y}">Yes</button><button data-act="clean" data-v="n" data-d="${y}">No</button></span></div>` : ''}`);
}
function blockLine(d) {
  const b = blockOn(S().blocks, d), n = nextBlock(S().blocks, d);
  if (b) return `${STYLES[b.style].name} · day ${blockDay(b, d)}`;
  return n ? `${STYLES[n.style].name} from ${shortDate(n.start)}` : '';
}
function finishedBlock(d) {
  const b = sortBlocks(S().blocks).filter((x) => x.end < d && x.end >= addDays(d, -7)).pop();
  return b && !b.reviewed ? card('Block finished', `<p>${STYLES[b.style].name} ended on ${fmtDate(b.end)}.</p><div class="grid2"><button class="primary" data-act="review" data-id="${esc(b.id)}">See the review</button><button data-act="reviewed" data-id="${esc(b.id)}">Dismiss</button></div>`) : '';
}
// One card a week at most: once it's dismissed, the next one comes on Monday.
function talkCard(d) {
  if (S().settings.talkSeen === weekStart(d)) return '';
  const t = straightTalk(S(), d);
  if (!t) return '';
  const act = t.dayId ? `<button data-act="talk-day" data-id="${esc(t.dayId)}">Open that workout</button>` : t.tab ? `<button data-act="go" data-v="${t.tab}">Open ${t.tab}</button>` : '';
  return card('Straight talk', `<p class="say">${esc(t.say)}</p><p>${esc(t.fix)}</p><div class="${act ? 'grid2' : 'form'}">${act}<button data-act="talk-seen">Got it</button></div>`, '', `talk ${t.good ? 'good' : ''}`);
}
export function viewToday() {
  const d = today(), top = seg('today-tab', [['day', 'Today'], ['week', 'Week']], ui.today || 'day', 'Show');
  if (ui.today === 'week') return `${top}${viewWeek()}`;
  return `${top}${finishedBlock(d)}${weightCard(d)}${planCard(d)}${talkCard(d)}${burnToday(d)}${chainsCard(d)}
  ${card('Food', `${foodSummary(d)}${planNext(d)}${quickMeals(d)}<div class="grid2">${repeatButton(d)}<button data-act="go" data-v="food">More ways to add</button></div><button data-act="scan">Scan a barcode</button>${mealList(d)}${scores(d)}`, blockLine(d))}
  ${garminCard(d)}${workoutCard()}${weeklyCard()}`;
}
const set = (id, d, v) => { const now = S().chainLog[id]?.[d]; mark(S(), id, d, now === v ? null : v); save(); render(); };
on({
  tick: (el) => { const id = el.dataset.id; if (S().chainLog[id]?.[today()] === 'n') { openChain(id); return; } set(id, today(), 'y'); },
  clean: (el) => set('clean', el.dataset.d || today(), el.dataset.v),
  'talk-seen': () => { const s = S().settings, was = s.talkSeen; s.talkSeen = weekStart(today()); save(); render(); toast('Next one on Monday', () => { s.talkSeen = was; save(); render(); }); },
  'talk-day': (el) => { ui.dayId = el.dataset.id; ui.train = 'log'; ui.tab = 'train'; render(); },
  reviewed: (el) => { S().blocks.find((b) => b.id === el.dataset.id).reviewed = true; save(); render(); },
  chain: (el) => openChain(el.dataset.id),
  'chain-day': (el) => {
    const { id, d } = el.dataset, now = S().chainLog[id]?.[d];
    mark(S(), id, d, now === 'y' ? 'n' : now === 'n' ? null : 'y'); save(); render(); openChain(id);
  },
  slip: (el) => { const { id } = el.dataset, old = S().chainLog[id]?.[today()]; mark(S(), id, today(), 'n'); save(); closeSheet(); render(); toast('Slip recorded. Day 1 is tomorrow.', () => { mark(S(), id, today(), old); save(); render(); }); },
  'chain-hide': (el) => { const c = S().chains.find((x) => x.id === el.dataset.id); c.archived = !c.archived; save(); closeSheet(); render(); },
  'chain-new': () => sheet('New chain', `<form data-form="chain-new" class="form">${field('Name', 'name="name" required maxlength="40" placeholder="No sugar"')}${field('Day 1', 'name="since" type="date" required', today())}<button class="primary">Add chain</button></form>`),
});
onCardioTick(() => openChain(S().chains.find((c) => c.type === 'cardio').id));
export function openChain(id) {
  const s = S(), c = s.chains.find((x) => x.id === id), d = today(), st = chainStatus(c, s, d), log = s.chainLog[id] || {};
  const days = Array.from({ length: 14 }, (_, i) => addDays(d, i - 13)).filter((x) => x >= c.since);
  const weekly = c.type === 'gym' || c.type === 'cardio';
  const about = { cardio: `Counts weeks with ${c.target} days of fasted cardio, Monday to Sunday, at least ${c.mins} minutes in one go. Other days off can't break it.`, gym: `Counts weeks with ${c.target} completed sessions, Monday to Sunday, so rest days don't break it. It ticks itself when you complete a session.`, clean: 'Counts the days you answered yes. A no breaks it. A day you didn\'t answer does neither.', tap: 'Days count on their own. A forgotten tick doesn\'t break it. Only a slip does.' }[c.type];
  sheet(c.name, `<p>${about}</p>${st.waiting ? `<p><b>Starts ${fmtDate(c.since)}.</b></p>` : `<p>Best: <b>${plural(st.best, weekly ? 'week' : 'day')}</b></p>`}
    ${c.added && c.type === 'tap' ? '<p class="note">This chain wasn\'t in the current app, so it starts from the day you moved over. Set the real date below.</p>' : ''}
    ${c.type === 'cardio' ? `${cardioStrip(c.since)}<button class="primary" data-act="cardio">Log cardio</button>` : ''}${!weekly && days.length ? `<p class="muted">Last ${plural(days.length, 'day')}. Tap to change: ✓ kept, ✕ ${c.type === 'clean' ? 'off plan' : 'slipped'}, blank not answered.</p><div class="strip">${days.map((x) => `<button data-act="chain-day" data-id="${esc(id)}" data-d="${x}" class="${log[x] || ''}" aria-label="${fmtDate(x)}: ${log[x] === 'y' ? 'kept' : log[x] === 'n' ? 'slipped' : 'not answered'}"><small>${dowLetter(x)}</small>${log[x] === 'y' ? '✓' : log[x] === 'n' ? '✕' : '·'}</button>`).join('')}</div>` : ''}
    ${c.type === 'tap' && !st.waiting && log[d] !== 'n' ? `<button class="danger" data-act="slip" data-id="${esc(id)}">I slipped today</button>` : ''}
    <form data-form="chain" data-id="${esc(id)}" class="form">${field('Day 1', 'name="since" type="date" required', c.since)}${c.type === 'gym' ? field('Sessions a week', 'name="target" inputmode="numeric" required', c.target) : c.type === 'cardio' ? `<div class="grid2">${field('Days a week', 'name="target" inputmode="numeric" required', c.target)}${field('Minutes at least', 'name="mins" inputmode="numeric" required', c.mins)}</div>` : ''}<button>Save</button></form>
    <button class="quiet" data-act="chain-hide" data-id="${esc(id)}">${c.archived ? 'Show on Today again' : 'Hide from Today'}</button>`);
}
onSubmit({
  chain: (f, form) => {
    const c = S().chains.find((x) => x.id === form.dataset.id), n = Number(f.get('target'));
    const go = () => { c.since = f.get('since'); delete c.added; if (c.type === 'gym' && n >= 1 && n <= 14) c.target = Math.round(n); if (c.type === 'cardio') { const m = Number(f.get('mins')); if (n >= 1 && n <= 7) c.target = Math.round(n); if (m >= 5 && m <= 180) c.mins = Math.round(m); } save(); closeSheet(); render(); };
    if (f.get('since') > c.since && c.since <= today()) ask(`Move day 1 of ${c.name} to ${fmtDate(f.get('since'))}? The count gets shorter.`, 'Move it', go); else go();
  },
  'chain-new': (f) => { S().chains.push({ id: `c-${Date.now().toString(36)}`, name: String(f.get('name')).trim(), since: f.get('since'), type: 'tap' }); save(); closeSheet(); render(); },
});
