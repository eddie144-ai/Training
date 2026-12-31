// The workout: logging sets, swapping, rest and session clocks, the programme editor and history.
/* global Library, Cut, Session */
import { app, save, saveDrafts } from './store.js';
import { $, S, ask, card, closeSheet, field, on, onChange, onInput, onSubmit, render, seg, sheet, toast, ui } from './ui.js';
import { clone, esc, fmt, fmtDate, plural, today } from './util.js';
import { activeProgram, addCustom, addOnce, alternatives, buildLibrary, completeSession, draftKey, findExercise, historyKey, lastFor, lifted, logMode, maximums, nextDay, readSets, recordSessions, recordText, restSeconds, newExercise, setRest, shownName, swapExercise, techOf, todaysList, topSet } from './training.js';
import { MINE, addWorkouts, fromSession } from './custom.js';
import { groupFor } from './balance.js';
import { namesCard } from './view-names.js';
import { pickBox } from './view-pick.js';
import { viewVideos } from './view-videos.js';
import { balanceCard, balanceLine, evenCard } from './view-balance.js';
import { fillable, planText, withoutKg } from './plan.js';
import { aimFor, nextKg, nextLift, summary } from './next.js';
import { planCards } from './view-plan.js';
import { viewBrowse } from './view-browse.js';
import { colourOf } from './workouts.js';
import { liftChart } from './charts.js';
import { Drive } from './drive.js';

let raw = null, lib = null;
export async function library() {
  raw ||= await fetch('../gym-fuel/exercises.json').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
  return (lib ||= buildLibrary(raw, S().customExercises));
}
const draftOf = (pid, did) => (app.drafts[draftKey(pid, did)] ||= {});
export function current() {
  // The programme in use, then your own workouts. One of those can be done any day without changing programme.
  const prog = activeProgram(S()), mine = S().programs[MINE], all = [prog, ...(mine && mine !== prog ? [mine] : [])];
  const find = (test) => { for (const p of all) { const day = p.days.find((d) => test(p, d)); if (day) return { prog: p, day }; } return null; };
  // A workout picked from another programme for today: by its id, or because it was started in the last 12 hours.
  const others = Object.values(S().programs).filter((p) => !all.includes(p)), going = (p, d) => Date.now() - (app.drafts[draftKey(p.id, d.id)]?._session?.startedAt || 0) < 432e5;
  const once = (test) => { for (const p of others) { const day = p.days.find((d) => test(p, d)); if (day) return { prog: p, day }; } return null; };
  return find((p, d) => d.id === ui.dayId) || (ui.dayId && once((p, d) => d.id === ui.dayId)) || find(going) || once(going) || find((p, d) => started(p.id, d.id)) || { prog, day: nextDay(S(), prog) };
}
export function started(pid, did) {
  const d = app.drafts[draftKey(pid, did)];
  return !!d && (!!d._session?.startedAt || Object.values(d).some((x) => x?.sets?.length));
}
const setText = (x) => `${x.kg == null ? '' : `${fmt(x.kg)} kg`}${x.reps != null ? `${x.kg == null ? '' : ' × '}${fmt(x.reps)}` : ''}${x.hold != null ? ` ${fmt(x.hold)} s` : ''}`.trim();

// The pan from the logo: a bronze iron plate with a fried egg in it. The personal best sits above the yolk and the last
// session's heaviest set below it. The iron turns gold when the sets being typed set a record. Tap for the chart.
function plate(key, name, max, top, hot) {
  const say = (x) => `${fmt(x.kg)} kg${x.reps ? ` × ${fmt(x.reps)}` : ''}`;
  const line = (x, y) => {
    if (!x) return `<text class="num" x="60" y="${y}" font-size="20">–</text>`;
    const kg = fmt(x.kg), reps = x.reps ? `×${fmt(x.reps)}` : '', size = Math.min(22.5, 53 / (kg.length * 0.52 + reps.length * 0.3));
    return `<text class="num" x="60" y="${y}" font-size="${size.toFixed(1)}">${kg}<tspan class="reps" font-size="${(size * 0.58).toFixed(1)}">${reps}</tspan></text>`;
  };
  const pb = max && { kg: max.bestKg, reps: max.bestKgReps };
  return `<button class="plate ${hot ? 'hot' : ''}" data-act="max" data-v="${esc(key)}" aria-label="${esc(name)}: ${pb ? `personal best ${say(pb)}` : 'no personal best yet'}${top ? `, last lift ${say(top)}` : ''}. See the chart"><svg viewBox="0 0 120 120" aria-hidden="true">
    <circle class="rim" cx="60" cy="60" r="58"/><circle class="lip" cx="60" cy="60" r="52.4"/><circle class="face" cx="60" cy="60" r="51.4"/>
    <use href="#pan-holes"/><circle class="ring" cx="60" cy="60" r="38.8"/><circle class="well" cx="60" cy="60" r="37.4"/><use class="egg" href="#pan-egg"/>
    <text class="arc"><textPath href="#plate-top" startOffset="50%">PERSONAL BEST</textPath></text><text class="arc"><textPath href="#plate-foot" startOffset="50%">LAST LIFT</textPath></text>
    ${line(pb, 47.5)}${line(top, 88.5)}
    <text class="kg" x="39" y="63.5">KG</text><text class="kg" x="81" y="63.5">KG</text>
    <circle class="yolk" cx="60" cy="60" r="9.5"/><ellipse class="shine" cx="56.6" cy="56" rx="3" ry="1.8" transform="rotate(-35 56.6 56)"/></svg></button>`;
}
// Shared by every plate on the screen.
const PLATE_DEFS = `<svg class="defs" aria-hidden="true"><defs>
  <path id="plate-top" d="M 17.5 60 A 42.5 42.5 0 0 1 102.5 60"/><path id="plate-foot" d="M 10 60 A 50 50 0 0 0 110 60"/>
  <path id="pan-egg" d="M95.9 56.9Q96.8 60.0 96.4 63.2Q96.0 66.4 95.0 69.4Q94.0 72.4 92.6 75.2Q91.2 78.0 89.2 80.4Q87.2 82.8 85.1 85.1Q83.0 87.5 80.7 89.7Q78.4 91.9 75.4 92.9Q72.3 93.9 69.2 94.0Q66.0 94.2 63.0 94.9Q60.0 95.6 56.8 95.9Q53.6 96.1 50.5 95.3Q47.5 94.4 44.6 93.0Q41.7 91.6 39.3 89.6Q36.9 87.6 35.0 85.0Q33.2 82.5 31.2 80.1Q29.2 77.8 27.3 75.2Q25.4 72.6 24.9 69.4Q24.3 66.3 24.6 63.1Q24.8 60.0 24.8 56.9Q24.8 53.8 25.3 50.7Q25.8 47.5 27.1 44.7Q28.4 41.8 30.1 39.1Q31.8 36.4 34.4 34.4Q36.9 32.5 39.8 31.2Q42.7 30.0 45.3 28.4Q47.9 26.8 50.7 25.2Q53.6 23.7 56.8 23.6Q60.0 23.6 63.1 24.2Q66.2 24.9 69.2 25.5Q72.3 26.2 75.1 27.5Q78.0 28.8 80.6 30.6Q83.3 32.3 85.7 34.3Q88.2 36.3 89.7 39.2Q91.1 42.0 91.8 45.1Q92.5 48.2 93.7 51.0Q94.9 53.9 95.9 56.9Z"/>
  <g id="pan-holes" fill="none" stroke-linecap="round"><g class="edge"><path d="M17.2 75.6A45.5 45.5 0 0 1 17.2 44.4"/><path d="M102.8 44.4A45.5 45.5 0 0 1 102.8 75.6"/></g>
    <g class="hole"><path d="M17.2 75.6A45.5 45.5 0 0 1 17.2 44.4"/><path d="M102.8 44.4A45.5 45.5 0 0 1 102.8 75.6"/></g><g class="grip"><path d="M14.4 73.5A47.6 47.6 0 0 1 14.4 46.5"/><path d="M105.6 46.5A47.6 47.6 0 0 1 105.6 73.5"/></g>
    <path class="edge2" d="M26.5 38.2 17.2 32.2M93.5 38.2 102.8 32.2M26.5 81.8 17.2 87.8M93.5 81.8 102.8 87.8"/></g>
  <linearGradient id="iron-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b39c8e"/><stop offset=".45" stop-color="#6b5a51"/><stop offset="1" stop-color="#3a302c"/></linearGradient>
  <linearGradient id="iron-face" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6a594f"/><stop offset="1" stop-color="#352c29"/></linearGradient>
  <linearGradient id="yolk-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe19a"/><stop offset=".5" stop-color="#b97a00"/><stop offset="1" stop-color="#f7c653"/></linearGradient>
  <linearGradient id="yolk-face" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffc94a"/><stop offset="1" stop-color="#e09a0c"/></linearGradient>
  <radialGradient id="egg-white" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fffdf5"/><stop offset=".78" stop-color="#f6f1e2"/><stop offset="1" stop-color="#e3d6b8"/></radialGradient>
  <radialGradient id="egg-yolk" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#ffd23c"/><stop offset=".6" stop-color="#ffab0a"/><stop offset="1" stop-color="#e27a00"/></radialGradient>
</defs></svg>`;
const pr = '<span class="pr">PR</span>';
const beaten = (e, dr) => recordText(S(), shownName(e, dr), readSets({ sets: dr?.sets }, logMode(e)));

// ---- one exercise
const liftFor = (e, dr) => (dr?.only ? null : nextLift(S(), dr?.swap ? { ...e, plan: withoutKg(e) } : e, shownName(e, dr), today()));
// The session the target builds on, which for a lift done on two days may not be the latest one.
const lastShown = (name, lift) => { const last = lastFor(S(), name); return lift?.date && last && !last.start && lift.date !== last.date ? { sets: lift.sets, date: lift.date, here: true } : last; };
// What to beat today, at the top of the workout. Nothing until there's a session to build on.
function targets(day, draft) {
  const t = summary(todaysList(day, draft).map((e) => ({ name: shownName(e, draft[e.id]), next: liftFor(e, draft[e.id]) }))), kg = (x) => `${esc(x.name)}${x.next.kg == null ? '' : ` <b>${fmt(x.next.kg)} kg</b>`}`;
  const line = (h, l) => (l.length ? `<p><b>${h}</b><br>${l.map(kg).join(' · ')}</p>` : '');
  const html = line('↑ Go up', t.up) + (t.more.length ? `<p><b>Beat last time</b><br>${t.more.map((x) => esc(x.name)).join(' · ')}</p>` : '') + line('↓ Drop back and rebuild', t.down) + line('Start at', t.start);
  return html ? card('Today’s targets', html, '', 'targets') : '';
}
function exercise(prog, day, e, draft, maxes, i, all) {
  const dr = draft[e.id] || {}, name = shownName(e, dr), mode = logMode(e), tech = techOf(e), lift = liftFor(e, dr), loads = lift?.kg != null, last = lastShown(name, lift), key = historyKey(S(), name), max = maxes[key], top = topSet(lastFor(S(), name)?.sets), record = beaten(e, dr);
  const plan = dr.swap ? withoutKg(e) : e.plan, canFill = !dr.only && plan?.some((x) => { const f = fillable(x); return f.kg || f.reps; });
  const planned = dr.only || Math.max(1, mode === 'singles' ? tech.sets : 1, Number(e.sets) || 1);
  const n = planned + (dr.only ? 0 : Number(dr.extra) || 0), ref = `data-eid="${esc(e.id)}"`;
  const box = (i, k, label) => { const hint = (k === 'kg' && loads ? nextKg(lift, i) : k === 'reps' && lift && Number.isFinite(aimFor(lift, i)) ? aimFor(lift, i) : null) ?? (plan?.[Math.min(i, plan.length - 1)]?.[k] || null) ?? ( last?.sets[i]?.[k] ?? last?.sets[last.sets.length - 1]?.[k]); return `<label class="set"><input data-in="set" ${ref} data-i="${i}" data-k="${k}" inputmode="decimal" autocomplete="off" placeholder="${hint == null ? '' : typeof hint === 'number' ? fmt(hint) : esc(hint)}" value="${esc(dr.sets?.[i]?.[k] ?? '')}" aria-label="${esc(name)}, set ${i + 1}, ${label}"><span>${label}</span></label>`; };
  const cols = { singles: [['kg', 'kg']], hold: [['kg', 'kg'], ['hold', 'sec']], failhold: [['kg', 'kg'], ['reps', 'reps'], ['hold', 'sec']] }[mode] || [['kg', 'kg'], ['reps', 'reps']];
  const rows = Array.from({ length: n }, (_, i) => { const warm = !!dr.sets?.[i]?.wu; return `<div class="setrow c${cols.length}"><button class="setno" data-act="warm" ${ref} data-i="${i}" aria-pressed="${warm}" aria-label="Set ${i + 1}, mark as warm-up">${warm ? 'W' : i + 1}</button>${cols.map(([k, t]) => box(i, k, t)).join('')}</div>`; }).join('');
  const sec = restSeconds(S(), name, e.rest);
  return `<article class="ex ${e.ss ? 'ss' : ''}"><p class="exno"><b>${i + 1}</b> of ${all}</p>
    <div class="exhead"><div class="extext"><button class="exname" data-act="swap" ${ref}><b>${esc(name)}</b><span>Swap</span></button>
    <p class="muted">${dr.only ? `${plural(dr.only, 'set')} done, then swapped` : esc(planText({ ...e, plan }))}${dr.swap ? ` · today only, instead of ${esc(e.name)}` : ''}${e.swappedFrom ? ` · took over from ${esc(e.swappedFrom)}` : e.flash ? ' · this workout only' : ''}${tech ? `<br><b>${esc(tech.name)}:</b> ${esc(tech.summary)}` : ''}${e.note ? `<br>${esc(e.note)}` : ''}${e.ss ? '<br>Superset: go straight to the next one' : ''}</p>
    ${last ? `<p>${last.start ? 'Start from' : last.here ? 'Last time on this day' : 'Last time'} <b>${last.sets.map(setText).join(', ')}</b> <span class="muted">${fmtDate(last.date)}</span></p>` : ''}${lift ? `<p class="next ${lift.move}">${loads ? `${{ up: '↑ Go up to', down: '↓ Drop to', same: 'Stay at', start: 'Start at' }[lift.move]} <b>${fmt(lift.kg)} kg</b>` : lift.move === 'harder' ? '↑ <b>Make it harder</b>' : `${lift.move === 'more' ? '↑ ' : ''}Aim for <b>${esc(lift.aim)}</b>`} <span class="muted">${esc(lift.why)}</span></p>` : ''}</div>${max || top ? plate(key, name, max, top, !!record) : ''}</div>
    ${rows}
    <p class="record" role="status">${esc(record)}</p>
    ${dr.only ? '' : `<div class="row wrap"><button data-act="set-more" ${ref}>+ Set</button>${dr.extra ? `<button data-act="set-less" ${ref}>− Set</button>` : ''}${loads ? `<button data-act="lift" ${ref}>Use ${fmt(lift.kg)} kg</button>` : ''}${canFill ? `<button data-act="planned" ${ref}>As planned</button>` : ''}${last ? `<button data-act="same" ${ref}>Same as last time</button>` : ''}${e.flash ? `<button class="danger" data-act="once-del" ${ref}>Remove</button>` : ''}</div>`}
    <div class="rest" role="group" aria-label="Rest after ${esc(name)}"><span>Rest</span>${Session.REST_CHOICES.map((v) => `<button data-act="rest-pick" ${ref} data-v="${v}" aria-pressed="${v === sec}">${v}</button>`).join('')}<button class="go" data-act="rest-go" ${ref}>Start</button></div>
    <input data-in="ex-note" ${ref} placeholder="Note" aria-label="Note for ${esc(name)}" value="${esc(dr.note || '')}">
  </article>`;
}

// Days with a phase, such as "Weeks 1-2", are listed under it.
const dayOptions = (p, day, next) => {
  const one = (d) => `<option value="${esc(d.id)}" ${d.id === day.id ? 'selected' : ''}>${esc(d.name)}${d.id === next?.id ? ' (next)' : ''}</option>`, groups = [...new Set(p.days.map((d) => d.group || ''))];
  return groups.map((g) => { const list = p.days.filter((d) => (d.group || '') === g).map(one).join(''); return g ? `<optgroup label="${esc(g)}">${list}</optgroup>` : list; }).join('');
};
function viewWorkout() {
  const { prog, day } = current();
  if (!day) return card(prog.name, '<p>This programme has no days yet.</p><button data-act="programmes">Change programme</button>');
  const draft = app.drafts[draftKey(prog.id, day.id)] || {}, sess = draft._session || {};
  const inUse = activeProgram(S()), mine = S().programs[MINE], next = nextDay(S(), inUse), maxes = maximums(S());
  const other = prog !== inUse && prog !== mine;
  return `<div class="wkpage c${colourOf(S(), prog.id)}">${PLATE_DEFS}<div class="clockbar" id="clockbar"><div><span class="muted">Session</span><b id="clock">0:00</b></div><div><span class="muted">Rest</span><b id="rest-clock">—</b></div><button class="quiet" data-act="rest-stop" id="rest-stop" hidden>Skip rest</button></div>
  ${card(day.name, `<label class="field">Workout<select data-ch="day">${other ? `<optgroup label="${esc(prog.name)}, today only">${dayOptions(prog, day)}</optgroup>` : ''}${dayOptions(inUse, day, next)}${mine && mine !== inUse ? `<optgroup label="My workouts">${dayOptions(mine, day)}</optgroup>` : ''}</select></label>
    <div class="row wrap"><button data-act="wk-new">+ New workout</button><button data-act="edit-day">Edit this day</button><button data-act="programmes">Browse workouts</button></div>`, esc(prog.name), 'wkhead')}
  ${targets(day, draft)}${started(prog.id, day.id) ? '' : namesCard()}${todaysList(day, draft).length ? '' : card('Nothing in it yet', '<p>Add your first exercise below. What you add is kept in this workout for next time.</p>')}
  ${todaysList(day, draft).map((e, i, l) => exercise(prog, day, e, draft, maxes, i, l.length)).join('')}
  <button data-act="add-ex">+ Add an exercise</button>
  ${card('Finish', `${day.finish ? `<div class="note"><b>Then:</b> ${esc(day.finish.text)}<button data-act="cardio" data-kind="Incline walk" data-mins="${Number(day.finish.mins) || 15}">Log the walk</button></div>` : ''}${seg('feel', [[1, 'Rough'], [2, 'Hard'], [3, 'OK'], [4, 'Good'], [5, 'Great']], sess.feel, 'How it felt')}<input data-in="sess-note" placeholder="Session note" aria-label="Session note" value="${esc(sess.note || '')}"><button class="primary" data-act="complete">Complete session</button>${started(prog.id, day.id) ? '<button class="quiet" data-act="clear">Clear this session</button>' : ''}`)}</div>`;
}
const ids = () => { const { prog, day } = current(); return [prog.id, day.id]; };
const row = (eid) => (draftOf(...ids())[eid] ||= {});
function begin() { const [p, d] = ids(), x = (draftOf(p, d)._session ||= {}); if (!x.startedAt) x.startedAt = Date.now(); ui.dayId = d; return x; }

onInput({
  set: (el) => {
    const { eid, k } = el.dataset, i = Number(el.dataset.i), x = begin(), dr = row(eid);
    dr.sets ||= [];
    for (let j = 0; j <= i; j++) dr.sets[j] ||= {};
    dr.sets[i][k] = el.value;
    saveDrafts();
    const [p, d] = ids(), { ex } = findExercise(S(), app.drafts, p, d, eid);
    // A finished set starts the rest clock once. Supersets and single-rep techniques go straight on.
    if (ex && Session.setReady(dr.sets[i], logMode(ex)) && !dr.sets[i].wu && !(dr.rested ||= {})[i]) {
      el.addEventListener('blur', () => { if (dr.rested[i] || !Session.setReady(dr.sets[i], logMode(ex))) return; dr.rested[i] = true; if (!ex.ss && logMode(ex) !== 'singles') startRest(eid); else saveDrafts(); }, { once: true });
    }
    const say = el.closest('.ex')?.querySelector('.record'), text = ex ? beaten(ex, dr) : '';
    if (say && say.textContent !== text) say.textContent = text;
    el.closest('.ex')?.querySelector('.plate')?.classList.toggle('hot', !!text);
    if (x) tick();
  },
  'ex-note': (el) => { begin(); row(el.dataset.eid).note = el.value; saveDrafts(); },
  'sess-note': (el) => { begin().note = el.value; saveDrafts(); },
});
onChange({ day: (el) => { ui.dayId = el.value; render(); } });

// ---- rest and session clocks
let loop = null, sound = null, lock = null;
function startRest(eid) {
  const [p, d] = ids(), { ex } = findExercise(S(), app.drafts, p, d, eid);
  if (!ex) return;
  const x = begin();
  x.restEnd = Session.restEndsAt(Date.now(), restSeconds(S(), shownName(ex, app.drafts[draftKey(p, d)]?.[eid]), ex.rest));
  x.restAlerted = false;
  saveDrafts(); tick();
  navigator.wakeLock?.request('screen').then((l) => { lock = l; }, () => {});
}
function beep() {
  try {
    sound ||= new (window.AudioContext || window.webkitAudioContext)();
    const o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime;
    o.frequency.value = 880; o.connect(g); g.connect(sound.destination);
    g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.start(t); o.stop(t + 0.5);
  } catch { /* no sound here */ }
  navigator.vibrate?.([180, 80, 220]);
}
export function tick() {
  if (!$('clockbar')) { clearInterval(loop); loop = null; return; }
  loop ||= setInterval(tick, 250);
  const [p, d] = ids(), x = app.drafts[draftKey(p, d)]?._session || {}, now = Date.now();
  $('clock').textContent = x.startedAt ? Session.formatClock(Session.elapsedSec(x.startedAt, now)) : '0:00';
  const left = x.restEnd ? Session.restLeft(x.restEnd, now) : null;
  $('rest-clock').textContent = left === null ? '—' : left ? Session.formatClock(left) : 'Go';
  $('rest-clock').classList.toggle('ready', left === 0);
  $('rest-stop').hidden = !left;
  if (x.restEnd && Session.shouldRestAlert(x.restEnd, now, x.restAlerted)) { x.restAlerted = true; saveDrafts(); beep(); }
}
on({
  'rest-pick': (el) => {
    const [p, d] = ids(), sec = Number(el.dataset.v);
    if (!setRest(S(), app.drafts, p, d, el.dataset.eid, sec)) return;
    const x = app.drafts[draftKey(p, d)]?._session;
    if (x?.restEnd && Session.restLeft(x.restEnd, Date.now())) { x.restEnd = Session.restEndsAt(Date.now(), sec); x.restAlerted = false; saveDrafts(); }
    save(); render();
  },
  'rest-go': (el) => startRest(el.dataset.eid),
  'rest-stop': () => { const x = begin(); delete x.restEnd; saveDrafts(); tick(); },
  warm: (el) => { begin(); const dr = row(el.dataset.eid), i = Number(el.dataset.i); dr.sets ||= []; for (let j = 0; j <= i; j++) dr.sets[j] ||= {}; dr.sets[i].wu = !dr.sets[i].wu; saveDrafts(); render(); },
  'set-more': (el) => { begin(); const r = row(el.dataset.eid); r.extra = (r.extra || 0) + 1; saveDrafts(); render(); },
  'set-less': (el) => {
    const r = row(el.dataset.eid), [p, d] = ids(), { ex } = findExercise(S(), app.drafts, p, d, el.dataset.eid);
    const n = Math.max(1, logMode(ex) === 'singles' ? techOf(ex).sets : 1, Number(ex.sets) || 1) + r.extra - 1;
    r.extra -= 1; if (r.sets) r.sets.length = Math.min(r.sets.length, n); saveDrafts(); render();
  },
  same: (el) => {
    const [p, d] = ids(), eid = el.dataset.eid, { ex } = findExercise(S(), app.drafts, p, d, eid);
    begin();
    const dr = row(eid), last = lastShown(shownName(ex, dr), liftFor(ex, dr)), n = Math.max(1, Number(ex.sets) || 1) + (dr.extra || 0);
    dr.sets ||= [];
    last.sets.slice(0, n).forEach((x, i) => { const now = (dr.sets[i] ||= {}); for (const k of ['kg', 'reps', 'hold']) if (x[k] != null && !String(now[k] ?? '').trim()) now[k] = String(x[k]); });
    saveDrafts(); render();
  },
  lift: (el) => {
    const [p, d] = ids(), eid = el.dataset.eid, { ex } = findExercise(S(), app.drafts, p, d, eid);
    begin();
    const dr = row(eid), lift = liftFor(ex, dr), n = Math.max(1, Number(ex.sets) || 1) + (dr.extra || 0);
    dr.sets ||= [];
    for (let i = 0; i < n; i++) { const now = (dr.sets[i] ||= {}); if (!now.wu && !String(now.kg ?? '').trim()) now.kg = fmt(nextKg(lift, i)); }
    saveDrafts(); render();
  },
  planned: (el) => {
    const [p, d] = ids(), eid = el.dataset.eid, { ex } = findExercise(S(), app.drafts, p, d, eid);
    begin();
    const dr = row(eid), one = logMode(ex) === 'singles';
    dr.sets ||= [];
    (dr.swap ? withoutKg(ex) : ex.plan).forEach((x, i) => { const now = (dr.sets[i] ||= {}), f = fillable(x); for (const k of one ? ['kg'] : ['kg', 'reps']) if (f[k] && !String(now[k] ?? '').trim()) now[k] = f[k]; });
    saveDrafts(); render();
  },
  feel: (el) => { const x = begin(), v = Number(el.dataset.v); x.feel = x.feel === v ? 0 : v; saveDrafts(); render(); },
  clear: () => ask('Clear everything typed for this session?', 'Clear', () => { delete app.drafts[draftKey(...ids())]; saveDrafts(); render(); }, true),
  'once-del': (el) => { const d = draftOf(...ids()); d._once = (d._once || []).filter((e) => e.id !== el.dataset.eid); delete d[el.dataset.eid]; saveDrafts(); render(); },
});

// ---- swap and add, with search and your own exercises
let picking = null; // { eid } for a swap, {} to add, { program: true } to add to the programme
export async function openPicker(p) {
  picking = p;
  const title = p.eid ? 'Swap exercise' : 'Add an exercise';
  drawPicker(title, true);
  if (lib) return;
  try { await library(); } catch { return; } // offline the first time: your own exercises still work
  if (picking === p && document.querySelector('#sheet-wrap')?.dataset.title === title) drawPicker(title);
}
const ownForm = (name) => `<details id="own" ${name ? 'open' : ''}><summary>Add your own exercise</summary><form data-form="own" class="form">${field('Name', 'name="name" required maxlength="80" autocomplete="off"', name)}<label class="field">Muscle group<select name="muscle" required><option value="">Pick one</option>${Library.MUSCLES.map((m) => `<option value="${m}">${m[0].toUpperCase()}${m.slice(1)}</option>`).join('')}</select></label><button class="primary">Save and use it</button></form></details>`;
function drawPicker(title, first = false) {
  const [pid, did] = ids(), p = picking, { day } = current(), draft = draftOf(pid, did), here = todaysList(day, draft).map((e) => shownName(e, draft[e.id]));
  let top = '', group = '';
  if (p.eid) {
    const { ex, once } = findExercise(S(), app.drafts, pid, did, p.eid), dr = draft[p.eid] || {}, name = shownName(ex, dr);
    group = groupFor(S(), name);
    p.alts = lib ? alternatives(S(), lib.items, { ...ex, name, libId: dr.swap ? dr.swap.libId : ex.libId }, here) : [];
    const done = readSets({ sets: dr.sets }, logMode(ex)).length, left = todaysList(day, draft).at(-1)?.id !== p.eid;
    top = `<p>Instead of <b>${esc(name)}</b>:</p>${done ? `<p class="note">${plural(done, 'set')} already logged. They stay under ${esc(name)}; the new exercise takes the sets that are left.</p>` : ''}
      ${p.alts.map((a, i) => `<button class="alt" data-act="pick-alt" data-v="${i}"><b>${esc(a.name)}</b><span class="muted">${a.mine ? 'Your exercise' : esc(a.equipment || '')}${a.why ? `<br>${esc(a.why)}` : ''}</span></button>`).join('')}
      ${left ? '<button data-act="later">Machine busy? Do this one last</button>' : ''}
      ${dr.swap && !done ? `<button class="quiet" data-act="swap-back">Back to ${esc(ex.name)}</button>` : ''}
      ${once ? '' : `<label class="check"><input type="checkbox" id="keep" ${$('keep')?.checked ? 'checked' : ''}> Change my programme too</label>`}`;
  }
  sheet(title, `${top}${pickBox(p.eid ? 'Or something else' : 'Find an exercise', 'pick-name', here, lib, first ? group : undefined)}${ownForm('')}`);
}
// Lands on the exercise just added or swapped in, so there's no hunting for it.
function goTo(eid) { document.querySelector(`.ex [data-eid="${CSS.escape(eid)}"]`)?.closest('.ex')?.scrollIntoView({ block: 'center' }); }
function use(pick) {
  const [pid, did] = ids(), p = picking, prog = S().programs[pid], day = prog.days.find((d) => d.id === did);
  if (p.program) { day.exercises.push(newExercise(S(), pick)); prog.edited = true; save(); closeSheet(); render(); drawDay(); return; }
  const key = draftKey(pid, did), was = clone(app.drafts[key] || {}), list = clone(day.exercises), edited = prog.edited;
  const undo = () => { app.drafts[key] = was; const q = app.S.programs[pid], d = q?.days.find((x) => x.id === did); if (d) { d.exercises = list; if (edited === undefined) delete q.edited; else q.edited = edited; } saveDrafts(); save(); render(); };
  let eid, say;
  ui.dayId = did;
  if (p.eid) {
    const keep = !!$('keep')?.checked, before = new Set((app.drafts[key]?._once || []).map((e) => e.id));
    swapExercise(S(), app.drafts, pid, did, p.eid, pick, keep);
    eid = (app.drafts[key]?._once || []).find((e) => !before.has(e.id))?.id || p.eid; say = keep ? `${pick.name} is now in your programme` : `${pick.name}, today only`;
  } else if (pid === MINE) { const e = newExercise(S(), pick); day.exercises.push(e); eid = e.id; say = `${pick.name} added`; } // your own workout keeps what you add
  else { eid = addOnce(app.drafts, pid, did, pick).id; say = `${pick.name} added to this workout`; }
  saveDrafts(); save(); closeSheet(); render(); goTo(eid); toast(say, undo);
}
on({
  swap: (el) => openPicker({ eid: el.dataset.eid }),
  'add-ex': () => openPicker({}),
  'pick-alt': (el) => use(picking.alts[Number(el.dataset.v)]),
  'pick-name': (el) => {
    const { name, id, own } = el.dataset, muscle = own && Library.guess(name)?.primary;
    if (muscle && Library.MUSCLES.includes(muscle)) { const c = addCustom(S(), name, muscle); if (c) { lib = null; use(c); return; } }
    use({ name, id });
  },
  later: () => {
    const d = draftOf(...ids()), eid = picking.eid, was = [...(d._later || [])], key = draftKey(...ids());
    d._later = [...was.filter((x) => x !== eid), eid]; saveDrafts(); closeSheet(); render();
    toast('Moved to the end', () => { (app.drafts[key] ||= {})._later = was; saveDrafts(); render(); });
  },
  'swap-back': () => { delete row(picking.eid).swap; saveDrafts(); closeSheet(); render(); },
});
onSubmit({ own: (f) => { const c = addCustom(S(), f.get('name'), f.get('muscle')); if (!c) { toast('Give it a name and a muscle group'); return; } lib = null; save(); use(c); } });

// ---- complete
on({ complete: () => {
  const [pid, did] = ids(), before = best();
  const w = completeSession(S(), app.drafts, pid, did);
  if (!w) { toast('Log at least one set first'); return; }
  S().settings.needBackup = w.id;
  save(); saveDrafts();
  lock?.release?.().catch(() => {}); lock = null;
  ui.dayId = null; ui.tab = 'today';
  const after = best(), up = w.entries.filter((e) => { const k = historyKey(S(), e.name); return before[k] && after[k] > before[k] + 0.01; }).map((e) => e.name);
  render(); window.scrollTo(0, 0);
  toast(up.length ? `Session saved. New best: ${up.join(', ')}` : 'Session saved');
  if (Drive.status().enabled) Drive.uploadNow(); // the bar at the top says how it went
} });
const best = () => Object.fromEntries(Object.entries(maximums(S())).map(([k, r]) => [k, r.bestE1]));

// ---- programmes
on({
  'edit-day': () => drawDay(),
  'day-add': () => openPicker({ program: true }),
});
function drawDay() {
  const { prog, day } = current(), mine = prog.id === MINE;
  ui.dayId = day.id;
  sheet('Edit this day', `${mine ? `<label class="field">Name<input data-ch="wk-rename" maxlength="60" value="${esc(day.name)}"></label>` : `<p><b>${esc(day.name)}</b></p>`}<p class="muted">${mine ? '' : `${esc(prog.name)}. `}Changes here are kept for next time.</p>
    ${planCards(day.exercises, (redraw) => { prog.edited = true; save(); if (redraw) drawDay(); })}<button data-act="day-add">+ Add an exercise</button>${mine ? '<button class="danger" data-act="wk-del">Delete this workout</button>' : ''}<button class="primary" data-act="close">Done</button>`, render);
}

// ---- history
function viewHistory() {
  const s = S(), list = [...s.workouts].sort((a, b) => b.at.localeCompare(a.at)), n = ui.histN || 20;
  const recs = Cut.personalRecords(lifted(s), s.exAliases), prs = recordSessions(s);
  const lift = recs.some((r) => historyKey(s, r.name) === ui.lift) ? ui.lift : recs.length ? historyKey(s, (list.flatMap((w) => w.entries || []).find((e) => recs.some((r) => historyKey(s, r.name) === historyKey(s, e.name))) || recs[0]).name) : '';
  const pts = [];
  for (const w of lifted(s).sort((a, b) => a.at.localeCompare(b.at))) for (const e of w.entries || []) if (historyKey(s, e.name) === lift) {
    const top = (e.sets || []).filter((x) => x && !x.wu && x.kg > 0 && x.reps > 0).map((x) => ({ v: x.kg * (1 + x.reps / 30), text: setText(x) })).sort((a, b) => b.v - a.v)[0];
    if (top) pts.push({ d: w.date, ...top });
  }
  const rec = recs.find((r) => historyKey(s, r.name) === lift);
  return `${namesCard()}${evenCard()}${balanceCard()}${recs.length ? card('Progress', `<label class="field">Exercise<select data-ch="lift">${recs.map((r) => { const k = historyKey(s, r.name); return `<option value="${esc(k)}" ${k === lift ? 'selected' : ''}>${esc(r.name)}</option>`; }).join('')}</select></label>${liftChart(pts)}<p>Heaviest <b>${fmt(rec.bestKg)} kg × ${rec.bestKgReps}</b> <span class="muted">${fmtDate(rec.bestKgDate)}. The line is the estimated one-rep max.</span></p>`) : ''}
  ${card('Personal bests', recs.length ? `<div>${recs.map((r) => `<button class="line" data-act="max" data-v="${esc(historyKey(s, r.name))}"><span class="grow"><b>${esc(r.name)}</b><br><span class="soft">${fmt(r.bestKg)} kg × ${fmt(r.bestKgReps)}, ${fmtDate(r.bestKgDate)} ${r.bestKgDate.slice(0, 4)}</span></span><span class="e1"><b>${fmt(r.bestE1)} kg</b><br><span class="muted">est. max</span></span></button>`).join('')}</div><p class="muted">Heaviest set, and the estimated one-rep max: weight × (1 + reps ÷ 30). Tap one to see its chart.</p>` : '<p class="muted">Log weight and reps, and your best for each exercise shows here.</p>')}
  ${card('Sessions', list.length ? `${list.slice(0, n).map((w) => `<details class="session"><summary><b>${fmtDate(w.date)} ${w.date.slice(0, 4)}</b>${prs[w.id] ? pr : ''}<span class="muted">${esc(w.dayName || w.programName || '')}${w.sec ? ` · ${Math.round(w.sec / 60)} min` : ''}</span></summary><ul class="rows">${(w.entries || []).map((e) => `<li><span class="grow"><b>${esc(e.name)}</b>${prs[w.id]?.has(e.name) ? ` ${pr}` : ''}<br>${(e.sets || []).filter(Boolean).map((x) => `${x.wu ? 'warm-up ' : ''}${setText(x)}`).join(', ')}${e.note ? `<br><span class="muted">${esc(e.note)}</span>` : ''}</span></li>`).join('')}</ul>${w.note ? `<p>${esc(w.note)}</p>` : ''}<button data-act="session-copy" data-id="${esc(w.id)}">Do this workout again</button><button class="danger" data-act="session-del" data-id="${esc(w.id)}">Delete session</button></details>`).join('')}${list.length > n ? '<button data-act="hist-more">Show more</button>' : ''}` : '<p class="muted">No sessions yet.</p>', plural(list.length, 'session'))}`;
}
onChange({ lift: (el) => { ui.lift = el.value; render(); } });
on({
  max: (el) => { ui.lift = el.dataset.v; ui.train = 'history'; render(); window.scrollTo(0, 0); },
  'session-copy': (el) => {
    const made = fromSession(S().workouts.find((w) => w.id === el.dataset.id));
    if (!made.exercises.length) { toast('No sets in that session to copy'); return; }
    ui.dayId = addWorkouts(S(), [made], '').id; ui.train = 'log'; save(); render(); window.scrollTo(0, 0); toast('Saved in My workouts. Tap As planned to fill in the same sets');
  },
  'hist-more': () => { ui.histN = (ui.histN || 20) + 40; render(); },
  'session-del': (el) => ask('Delete this session from your history?', 'Delete', () => { S().workouts = S().workouts.filter((w) => w.id !== el.dataset.id); save(); render(); }, true),
  'train-tab': (el) => { ui.train = el.dataset.v; render(); },
});
export const viewTrain = () => `${seg('train-tab', [['log', 'Workout'], ['browse', 'Browse'], ['history', 'History'], ['videos', 'Videos']], ui.train, 'Train')}${{ log: viewWorkout, browse: viewBrowse, history: viewHistory, videos: viewVideos }[ui.train]()}`;

// ---- on Today
export function workoutCard() {
  const d = today(), done = S().workouts.filter((w) => w.date === d), { prog, day } = current();
  if (done.length && !(day && started(prog.id, day.id))) return card('Workout', done.map((w) => `<p><b>✓ ${esc(w.dayName || w.programName)}</b><br><span class="muted">${plural((w.entries || []).length, 'exercise')}${w.sec ? `, ${Math.round(w.sec / 60)} min` : ''}</span></p>`).join(''), 'Done');
  if (!day) return card('Workout', '<button data-act="go" data-v="train">Choose a programme</button>');
  const on_ = started(prog.id, day.id);
  return card('Workout', `<p><b>${esc(day.name)}</b><br><span class="muted">${plural(day.exercises.length, 'exercise')} · ${esc(prog.name)}</span></p>${balanceLine()}<button class="primary" data-act="go" data-v="train">${on_ ? 'Carry on' : 'Open workout'}</button>`, on_ ? 'In progress' : 'Next');
}
