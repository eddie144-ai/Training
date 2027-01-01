// Today's plan, the week, and logging cardio.
import { app, save } from './store.js';
import { S, card, closeSheet, field, on, onChange, onInput, onSubmit, render, sheet, toast, ui } from './ui.js';
import { addDays, clone, esc, fmtDate, num, shortDate, today, uid, weekStart } from './util.js';
import { CARDIO_KINDS, DAYS, cardioDone, cardioLeft, cardioOn, dayNo, isDone, isOneOff, itemsOn, leastMins, logCardio, resetDay, saveDay, tickOther, untickCardio, usualCardio, weekView } from './week.js';

const what = (x) => `${esc(x.name)}${x.type === 'cardio' ? ` <span class="muted">${x.mins} min</span>` : ''}`;
const undoable = (text) => { const s = S(), was = clone({ cardio: s.cardio, week: s.week, planDays: s.planDays, planDone: s.planDone, last: s.settings.cardioLast || null }); return (now = text) => toast(now, () => { const { last, ...x } = was; Object.assign(app.S, x); if (last) app.S.settings.cardioLast = last; else delete app.S.settings.cardioLast; save(); render(); if (document.querySelector('#sheet-wrap [data-sheet]')) redrawChain(); }); };

// ---- today
export function planCard(d) {
  const s = S(), items = itemsOn(s, d), left = cardioLeft(s, d);
  const row = (x) => {
    const done = isDone(s, d, x), at = `data-id="${esc(x.id)}" data-d="${d}"`;
    if (x.type !== 'gym') return `<li class="${done ? 'done' : ''}"><button class="planrow" data-act="plan-tick" ${at} aria-pressed="${done}" aria-label="${esc(x.name)} done"><span class="when">${esc(x.time || '')}</span><span class="grow">${what(x)}</span><span class="tick ${done ? 'on' : ''}">✓</span></button></li>`;
    return `<li class="${done ? 'done' : ''}"><span class="when">${esc(x.time || '')}</span><span class="grow">${what(x)}</span>${done ? '<span class="tick on" aria-label="Done">✓</span>' : '<button data-act="go" data-v="train">Open</button>'}</li>`;
  };
  const say = !left || !left.need ? '' : left.need > left.days ? `<p class="muted">This week's cardio target can't be reached now. Do what's left and start again on Monday.</p>` : left.need === left.days ? `<p class="note"><b>Cardio every day from here</b> to reach this week's target.</p>` : '';
  return card('Today\'s plan', `${items.length ? `<ul class="plan-today">${items.map(row).join('')}</ul>` : '<p>Rest day. Nothing planned.</p>'}${say}<div class="grid2"><button data-act="cardio">Log cardio</button><button data-act="plan-edit" data-d="${d}">Edit today</button></div>`, fmtDate(d));
}

// ---- the week
export function viewWeek() {
  const s = S(), now = today(), at = addDays(now, (ui.week || 0) * 7), w = weekView(s, ui.week ? weekStart(at) : now);
  const bar = (name, x) => (x ? `<div class="macro"><span>${name}</span><b>${x.done}<small> of ${x.need}</small></b><div class="meter"><i style="width:${Math.min(100, (x.done / x.need) * 100)}%"></i></div></div>` : '');
  const short = w.monday >= weekStart(now) ? [['cardio', w.cardio], ['gym', w.gym]].filter(([, x]) => x && x.planned < x.need) : [];
  return `<div class="datenav"><button class="icon" data-act="week-go" data-v="-1" aria-label="Week before">‹</button><h2>${ui.week ? `${shortDate(w.monday)} to ${shortDate(addDays(w.monday, 6))}` : 'This week'}</h2><button class="icon" data-act="week-go" data-v="1" aria-label="Next week">›</button></div>
  ${card('Targets', `${w.cardio || w.gym ? `<div class="macros">${bar('Cardio days', w.cardio)}${bar('Gym days', w.gym)}</div>` : '<p>Your cardio and gym chains start later.</p>'}${short.map(([k, x]) => `<p class="note">Only ${x.planned} ${k} ${x.planned === 1 ? 'day' : 'days'} done or planned. You need ${x.need}.</p>`).join('')}<p class="muted">Tap a day below to change it.</p>`)}
  ${w.days.map((d) => `<button class="weekday ${d.date === now ? 'now' : ''}" data-act="plan-edit" data-d="${d.date}" aria-label="Edit ${d.name}"><span class="dayname"><b>${d.name.slice(0, 3)}</b><small>${shortDate(d.date)}</small></span><span class="grow">${d.items.map((x) => `<span class="${x.done ? 'did' : d.date < now ? 'gone' : ''}">${x.done ? '✓ ' : ''}${x.time ? `<small>${esc(x.time)}</small> ` : ''}${what(x)}</span>`).join('') || '<span class="muted">Rest</span>'}${d.oneOff ? '<small class="muted">Changed for this week only</small>' : ''}</span></button>`).join('')}`;
}

// ---- editing a day. Nothing changes until one of the two save buttons is tapped.
let edit = null; // { date, items }
function drawEdit() {
  const { date, items } = edit, n = dayNo(date), name = DAYS[n - 1];
  sheet('Edit the plan', `<p><b>${fmtDate(date)}</b></p>
    ${items.map((x, i) => `<fieldset class="shot planitem"><legend class="row"><input data-in="pe" data-i="${i}" data-k="name" maxlength="60" aria-label="What, item ${i + 1}" value="${esc(x.name)}"><button class="icon" data-act="pe-del" data-v="${i}" aria-label="Remove ${esc(x.name)}">✕</button></legend>
      ${x.type === 'cardio' ? `<div class="stepper"><span>Minutes</span><button class="icon" data-act="pe-min" data-i="${i}" data-v="-5" aria-label="5 minutes less">−</button><b>${x.mins}</b><button class="icon" data-act="pe-min" data-i="${i}" data-v="5" aria-label="5 minutes more">+</button></div>${x.mins < leastMins(S()) ? `<p class="bad">Under ${leastMins(S())} minutes doesn't count for the chain.</p>` : ''}` : ''}
      <div class="grid2"><label class="field">Time (optional)<input type="time" data-in="pe" data-i="${i}" data-k="time" value="${esc(x.time || '')}"></label><label class="field">Day<select data-ch="pe-to" data-i="${i}">${DAYS.map((d, j) => `<option value="${j + 1}" ${j + 1 === (x.to || n) ? 'selected' : ''}>${d}</option>`).join('')}</select></label></div></fieldset>`).join('') || '<p class="muted">Rest day.</p>'}
    <div class="grid3"><button data-act="pe-add" data-v="cardio">+ Cardio</button><button data-act="pe-add" data-v="gym">+ Gym</button><button data-act="pe-add" data-v="other">+ Other</button></div>
    <button class="primary" data-act="pe-save" data-v="one">Save for ${shortDate(date)} only</button><button data-act="pe-save" data-v="all">Save for every ${name}</button>
    ${isOneOff(S(), date) ? `<button class="quiet" data-act="pe-reset">Go back to my usual ${name}</button>` : ''}
    ${date <= today() ? `<button class="quiet" data-act="cardio" data-d="${date}">Log cardio for this day</button>` : ''}`, () => { edit = null; });
}
on({
  'today-tab': (el) => { ui.today = el.dataset.v; ui.week = 0; render(); },
  'week-go': (el) => { ui.week = (ui.week || 0) + Number(el.dataset.v); render(); },
  'plan-edit': (el) => { closeSheet(); edit = { date: el.dataset.d, items: clone(itemsOn(S(), el.dataset.d)) }; drawEdit(); },
  'plan-tick': (el) => {
    const { id, d } = el.dataset, x = itemsOn(S(), d).find((i) => i.id === id);
    if (!x) return;
    if (x.type === 'cardio') { flip(d, isDone(S(), d, x), x.mins); return; }
    tickOther(S(), d, id); save(); render();
  },
  'pe-del': (el) => { edit.items.splice(Number(el.dataset.v), 1); drawEdit(); },
  'pe-min': (el) => { const x = edit.items[Number(el.dataset.i)]; x.mins = Math.max(5, Math.min(180, x.mins + Number(el.dataset.v))); drawEdit(); },
  'pe-add': (el) => {
    const type = el.dataset.v;
    edit.items.push({ id: uid(), type, name: { cardio: 'Fasted cardio', gym: 'Gym', other: '' }[type], ...(type === 'cardio' ? { mins: leastMins(S()) } : {}) });
    drawEdit();
    if (type === 'other') [...document.querySelectorAll('#sheet-wrap [data-k="name"]')].pop()?.focus();
  },
  'pe-save': (el) => {
    const all = el.dataset.v === 'all', { date, items } = edit, say = undoable(all ? `Every ${DAYS[dayNo(date) - 1]} changed` : `${fmtDate(date)} changed`);
    saveDay(S(), date, items, all); save(); closeSheet(); render(); say();
  },
  'pe-reset': () => { const say = undoable('Back to your usual day'); resetDay(S(), edit.date); save(); closeSheet(); render(); say(); },
});
onInput({ pe: (el) => { edit.items[Number(el.dataset.i)][el.dataset.k] = el.value; } });
onChange({ 'pe-to': (el) => { edit.items[Number(el.dataset.i)].to = Number(el.value); } });

// ---- cardio
let redrawChain = () => {}; // the chain's sheet, set by view-today.js, which imports this file
export const onCardioTick = (fn) => { redrawChain = fn; };
let form = null; // { date, mins, kind, fasted }
function quick(d, mins = 0) {
  const u = usualCardio(S()), say = undoable(`${Math.max(u.mins, mins)} min ${u.kind.toLowerCase()} logged`);
  logCardio(S(), d, { ...u, mins: Math.max(u.mins, mins) }); save(); render(); say();
}
// A tick is on or off. Off takes the session away again, with Undo in case that was the slip.
function flip(d, done, mins = 0) {
  if (!done) { quick(d, mins); return; }
  const say = undoable('Unticked'), off = untickCardio(S(), d, Math.min(mins || Infinity, leastMins(S())));
  save(); render(); say(`Unticked. ${off.map((x) => `${x.mins} min ${x.kind.toLowerCase()}`).join(' and ')} removed`);
}
// Monday to today, for the chain's own sheet.
export function cardioStrip(since) {
  const d = today(), days = Array.from({ length: 7 }, (_, i) => addDays(weekStart(d), i)).filter((x) => x <= d && x >= since);
  return days.length ? `<p class="muted">This week. Tap a day to tick or untick it.</p><div class="strip">${days.map((x) => { const y = cardioDone(S(), x); return `<button data-act="cardio-tick" data-d="${x}" data-sheet="1" class="${y ? 'y' : ''}" aria-pressed="${y}" aria-label="Fasted cardio, ${fmtDate(x)}"><small>${DAYS[dayNo(x) - 1].slice(0, 1)}</small>${y ? '✓' : '·'}</button>`; }).join('')}</div>` : '';
}
export function openCardio(d = today(), set = {}) { closeSheet(); form = { date: d, ...usualCardio(S()), fasted: true, ...set }; drawCardio(); }
function drawCardio() {
  const s = S(), f = form, had = cardioOn(s, f.date), least = leastMins(s);
  sheet('Log cardio', `<form data-form="cardio" class="form">
    <div class="seg" role="group" aria-label="What you did">${CARDIO_KINDS.map((k) => `<button type="button" data-act="cd-kind" data-v="${k}" aria-pressed="${k === f.kind}">${k}</button>`).join('')}</div>
    <div class="seg" role="group" aria-label="Minutes">${[30, 40, 45, 60].map((m) => `<button type="button" data-act="cd-min" data-v="${m}" aria-pressed="${m === f.mins}">${m} min</button>`).join('')}</div>
    <div class="grid2">${field('Minutes', 'name="mins" data-in="cd-mins" inputmode="numeric" required', f.mins)}${field('Day', `name="date" type="date" data-ch="cd-date" required max="${today()}"`, f.date)}</div>
    <label class="check"><input type="checkbox" name="fasted" data-ch="cd-fast" ${f.fasted ? 'checked' : ''}> Fasted: no food before it</label>
    <p class="muted">Counts for the chain when it's fasted and ${least} minutes or more in one go.</p><button class="primary">Save</button></form>
    ${had.length ? `<h3>Logged that day</h3><ul class="rows">${had.map((x) => `<li><span class="grow">${esc(x.kind)}, ${x.mins} min${x.fasted ? '' : ' <span class="muted">not fasted</span>'}</span><button class="icon" data-act="cd-del" data-id="${esc(x.id)}" aria-label="Delete ${esc(x.kind)}, ${x.mins} min">✕</button></li>`).join('')}</ul>` : ''}`, () => { form = null; });
}
on({
  cardio: (el) => openCardio(el.dataset.d || today(), el.dataset.mins ? { kind: el.dataset.kind, mins: Number(el.dataset.mins), fasted: false } : {}), // a walk after lifting isn't fasted
  'cardio-tick': (el) => { flip(el.dataset.d, cardioDone(S(), el.dataset.d)); if (el.dataset.sheet) redrawChain(); },
  'cd-kind': (el) => { form.kind = el.dataset.v; drawCardio(); },
  'cd-min': (el) => { form.mins = Number(el.dataset.v); drawCardio(); },
  'cd-del': (el) => { const say = undoable('Cardio deleted'); S().cardio = S().cardio.filter((x) => x.id !== el.dataset.id); save(); render(); drawCardio(); say(); },
});
onInput({ 'cd-mins': (el) => { form.mins = num(el.value) ?? ''; } });
onChange({ 'cd-date': (el) => { if (el.value && el.value <= today()) { form.date = el.value; drawCardio(); } }, 'cd-fast': (el) => { form.fasted = el.checked; } });
onSubmit({ cardio: () => {
  const { date, mins, kind, fasted } = form;
  if (!(mins >= 1 && mins <= 600)) { toast('Enter the minutes, from 1 to 600'); return; }
  const say = undoable(!fasted ? 'Saved. Not fasted, so it doesn\'t count for the chain' : mins < leastMins(S()) ? `Saved. Under ${leastMins(S())} minutes, so it doesn't count for the chain` : `${mins} min ${kind.toLowerCase()} logged`);
  logCardio(S(), date, { mins, kind, fasted }); save(); closeSheet(); render(); say();
} });
export const cardioTick = (d) => `<button class="tick" data-act="cardio-tick" data-d="${d}" aria-pressed="${cardioDone(S(), d)}" aria-label="Fasted cardio today">✓</button>`;
