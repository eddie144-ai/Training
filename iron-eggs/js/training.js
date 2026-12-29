// Programmes, the workout draft, swaps and completing a session. Uses the current app's Library, Cut, Session and
// TECHNIQUES (loaded as plain scripts from gym-fuel/). No page code in here.
/* global Library, Cut, Session, TECHNIQUES */
import { setPlan, withoutKg } from './plan.js';
import { clone, daysBetween, fmt, num, today, uid } from './util.js';

export const draftKey = (pid, did) => `${pid}|${did}`;
export const historyKey = (s, name) => Cut.resolveKey(name, s.exAliases);
export const techOf = (e) => TECHNIQUES.find((t) => t.id === e?.tech) || null;
export const logMode = (e) => techOf(e)?.log || 'normal';
export const hasData = (x) => !!x && (x.kg != null || x.reps != null || x.hold != null);
const typed = (x) => !!x && ['kg', 'reps', 'hold'].some((k) => String(x[k] ?? '').trim() !== '');

// Two names in the built-in programmes were written unevenly. The lookup key is the same, so history isn't affected.
const TIDY = { 'Leg-Extensions': 'Leg Extensions', 'Sit-ups': 'Sit-Ups' };
export function ensurePrograms(s, templates) {
  for (const t of templates) {
    const had = s.programs[t.id];
    if (had) {
      // A programme that has gained days since it was copied gets them, unless you've changed it yourself.
      if (t.version > (had.version || 1) && !had.edited && had.days.length < t.days.length) {
        had.days.push(...t.days.slice(had.days.length).map((d, i) => { const n = had.days.length + i; return { ...clone(d), id: `${t.id}-d${n}`, exercises: d.exercises.map((e, j) => ({ ...e, id: `${t.id}-d${n}-e${j}` })) }; }));
        had.version = t.version; had.about = t.about;
      }
      continue;
    }
    const p = clone(t);
    p.days = p.days.map((d, i) => ({ ...d, id: `${t.id}-d${i}`, exercises: d.exercises.map((e, j) => ({ ...e, id: `${t.id}-d${i}-e${j}` })) }));
    p.template = t.id;
    s.programs[t.id] = p;
  }
  for (const p of Object.values(s.programs)) for (const d of p.days || []) for (const e of d.exercises || []) if (TIDY[e.name]) e.name = TIDY[e.name];
}
export function activeProgram(s) {
  const all = Object.values(s.programs), st = s.settings, fam = st.family;
  const of = (f) => all.filter((p) => p.family === f);
  const p = s.programs[st.active?.[fam]];
  if (p && (fam !== 'hit' || (p.tier || 'intermediate') === st.tier)) return p;
  if (fam === 'hit') return of('hit').find((x) => (x.tier || 'intermediate') === st.tier) || p || of('hit')[0] || all[0];
  if (fam === 'custom') return of('custom')[0] || s.programs[st.active?.cycle] || of('cycle')[0] || all[0];
  return p || of(fam)[0] || all[0];
}
const sessionsOf = (s, pid) => s.workouts.filter((w) => w.programId === pid).sort((a, b) => a.at.localeCompare(b.at));
// The days on offer this week: a 4-week programme has different ones in each half.
export function dayPool(s, prog, date = today()) {
  if (prog.family === 'cycle' || prog.days.some((d) => d.weeks?.length)) {
    const n = Math.floor(daysBetween(s.settings.cycleStart || date, date) / 7);
    const inWeek = prog.days.filter((d) => d.weeks?.includes(((n % 4) + 4) % 4 + 1));
    if (inWeek.length) return inWeek;
  }
  return prog.days;
}
export function nextDay(s, prog, date = today()) {
  if (!prog?.days.length) return null;
  const pool = dayPool(s, prog, date);
  const last = sessionsOf(s, prog.id).pop();
  if (!last) return pool[0];
  const i = pool.findIndex((d) => d.id === last.dayId);
  if (i >= 0) return pool[(i + 1) % pool.length];
  const n = prog.days.findIndex((d) => d.id === last.dayId);
  return n >= 0 ? pool[((n % pool.length) + 1) % pool.length] : pool[0];
}

// Today's list: the programme's exercises with one-workout extras in their place, and any put off until later at the end.
export function todaysList(day, draft) {
  const out = [...(day?.exercises || [])];
  for (const e of draft?._once || []) {
    const i = e.afterId ? out.findIndex((x) => x.id === e.afterId) : -1;
    if (i >= 0) out.splice(i + 1, 0, e); else out.push(e);
  }
  const later = draft?._later || [];
  return later.length ? [...out.filter((e) => !later.includes(e.id)), ...later.map((id) => out.find((e) => e.id === id)).filter(Boolean)] : out;
}
// Finds an exercise on the programme or among the one-workout extras. The rest buttons use this, so they work on both.
export function findExercise(s, drafts, pid, did, eid) {
  const prog = s.programs[pid] || null;
  const day = prog?.days.find((d) => d.id === did) || null;
  const own = day?.exercises.find((e) => e.id === eid) || null;
  const once = own ? null : (drafts[draftKey(pid, did)]?._once || []).find((e) => e.id === eid) || null;
  return { prog, day, ex: own || once, once: !!once };
}
// Every session, plus the best lifts kept when the log was last cleared (reset.js), each on the day it was done.
export const lifted = (s) => [...Object.values(s.bests || {}).flatMap((b) => b.sets.map((x) => ({ id: '', date: x.date, at: `${x.date}T00:00:00.000Z`, entries: [{ name: b.name, sets: [{ kg: x.kg, reps: x.reps }] }] }))), ...s.workouts];
// Your maximums: the heaviest set and the best estimated one-rep max (weight × (1 + reps ÷ 30)) for each exercise.
// Warm-ups don't count, and a renamed exercise keeps one history.
export const maximums = (s) => Object.fromEntries(Cut.personalRecords(lifted(s), s.exAliases).map((r) => [historyKey(s, r.name), r]));
// The heaviest set of a list, more reps winning a tie: what goes on the plate.
export const topSet = (sets) => (sets || []).filter((x) => x && !x.wu && x.kg > 0).reduce((a, x) => (!a || x.kg > a.kg || (x.kg === a.kg && (x.reps || 0) > (a.reps || 0)) ? x : a), null);
// Which exercises beat their best estimated max in each session, oldest first: { sessionId: Set of names }.
// A first time isn't a record. A starting point brought into the current app counts as the best to beat.
export function recordSessions(s) {
  const e1 = (sets) => Math.max(0, ...(sets || []).filter((x) => x && !x.wu && x.kg > 0 && x.reps > 0).map((x) => x.kg * (1 + x.reps / 30)));
  const best = {}, out = {};
  for (const w of lifted(s).sort((a, b) => a.at.localeCompare(b.at))) for (const e of w.entries || []) {
    const v = e1(e.sets), k = historyKey(s, e.name);
    if (!v) continue;
    const prior = best[k] ?? e1(s.baselines?.[k]?.sets);
    if (prior && v > prior + 0.01) (out[w.id] ||= new Set()).add(e.name);
    best[k] = Math.max(prior, v);
  }
  return out;
}
const RECORD = { weight: 'heavier than your best', reps: 'more reps at that weight', e1rm: 'a better estimated max' };
// What the sets typed so far beat, against saved sessions. Empty when nothing is beaten or there is no history.
export function recordText(s, name, sets) {
  const prior = Cut.priorSets(lifted(s), name, s.exAliases);
  const hit = new Set((sets || []).filter((x) => x && !x.wu).flatMap((x) => Cut.prFlags(x, prior)));
  return hit.size ? `New personal best: ${Object.keys(RECORD).filter((k) => hit.has(k)).map((k) => RECORD[k]).join(', ')}` : '';
}
export const shownName = (e, dr) => String(dr?.swap?.name || '').trim() || e.name;

// Your own choice for an exercise first, then what the workout asks for, then your usual.
export function restSeconds(s, name, asked) {
  const v = Number(s.settings.restByName?.[historyKey(s, name)]);
  if (Session.REST_CHOICES.includes(v)) return v;
  if (Session.REST_CHOICES.includes(asked)) return asked;
  const d = Number(s.settings.restSec);
  return Session.REST_CHOICES.includes(d) ? d : Session.DEFAULT_REST;
}
export function setRest(s, drafts, pid, did, eid, sec) {
  const { ex } = findExercise(s, drafts, pid, did, eid);
  if (!ex || !Session.REST_CHOICES.includes(sec)) return false;
  (s.settings.restByName ||= {})[historyKey(s, shownName(ex, drafts[draftKey(pid, did)]?.[eid]))] = sec;
  return true;
}

export function lastFor(s, name) {
  const k = historyKey(s, name);
  let own = null;
  for (const w of s.workouts) {
    const e = (w.entries || []).find((x) => historyKey(s, x.name) === k && x.sets?.some((y) => hasData(y) && !y.wu));
    if (e && (!own || w.at > own.at)) own = { sets: e.sets.filter((y) => hasData(y) && !y.wu), note: e.note, date: w.date, at: w.at };
  }
  const b = s.baselines[k] || s.baselines[Library.exKey(name)];
  return b?.sets?.length && (!own || b.date > own.date) ? { sets: b.sets.filter(hasData), date: b.date, start: true } : own;
}

// ---- the exercise library
export function buildLibrary(raw, custom) {
  const items = raw.items.map(([id, name, level, equipment, primary, secondary, category, mechanic, steps, images]) => Library.prepare({ id, name, level, equipment, primary, secondary, category, mechanic, steps, images, source: 'free' }));
  for (const p of Library.PACK) items.push(Library.prepare({ ...p, joints: { ...p.joints }, also: [...(p.also || [])] }));
  for (const c of custom || []) items.push(Library.prepare({ ...c, source: 'custom' }));
  return { items, images: raw.images };
}
export function libraryItem(items, e) {
  if (!e) return null;
  const k = Library.exKey(e.name);
  const exact = items.find((x) => (e.libId && x.id === e.libId)) || items.find((x) => x.key === k);
  if (exact) return exact;
  return Library.search(items.filter((x) => x.category !== 'stretching'), e.name.split(/\s+\/\s+|\s+or\s+|,|\(/i)[0].trim(), {})[0] || null;
}
const muscleOf = (items, e) => e.muscle || libraryItem(items, e)?.primary?.[0] || Library.guess(e.name)?.primary || '';

// Three stand-ins: same main muscle, nothing already in today's workout. Your own exercises come first, then the
// kinder options written for your joints, then moves you have logged, then similar ones from the library.
export function alternatives(s, items, e, inUse = [], n = 3) {
  const me = libraryItem(items, e), muscle = muscleOf(items, e);
  const taken = new Set([e.name, ...inUse].map((x) => Library.exKey(x)));
  const logged = {};
  for (const w of s.workouts) for (const x of w.entries || []) { const k = Library.exKey(x.name); logged[k] = (logged[k] || 0) + 1; }
  const kinder = Cut.swapsFor(e.name);
  const why = new Map(kinder.map((k) => [k.libId || Library.exKey(k.name), k.why]));
  const rank = (x) => {
    let r = 0;
    if (x.source === 'custom') r += 100;
    if (why.has(x.id) || why.has(x.key)) r += 60;
    r += Math.min(20, (logged[x.key] || 0) * 5);
    if (me && x.mechanic === me.mechanic) r += 8;
    if (me && x.equipment === me.equipment) r += 2;
    if (x.source === 'pack') r += 6;
    if (['barbell', 'dumbbell', 'cable', 'machine'].includes(x.equipment)) r += 5;
    if (x.level === 'beginner') r += 3; else if (x.level === 'expert') r -= 6;
    const shared = me ? x.toks.filter((t) => me.toks.includes(t)).length / Math.max(1, x.toks.length) : 0;
    return r + shared * 8 - Library.worst(x.joints) * 12;
  };
  const kind = (x) => ['strength', 'powerlifting', undefined, ''].includes(x.category) || x.source !== 'free';
  const newest = new Map((s.customExercises || []).map((c, i) => [c.id, i]));
  const out = [];
  const pool = items.filter((x) => kind(x) && !taken.has(x.key) && (x.primary[0] === muscle || why.has(x.id) || why.has(x.key)))
    .map((x) => ({ x, r: rank(x) + (newest.get(x.id) || 0) / 1000 })).sort((a, b) => b.r - a.r || a.x.name.localeCompare(b.x.name));
  for (const { x } of pool) {
    if (out.some((o) => o.key === x.key)) continue;
    out.push({ id: x.id, key: x.key, name: x.name, equipment: x.equipment, mine: x.source === 'custom', why: why.get(x.id) || why.get(x.key) || '' });
    if (out.length === n) break;
  }
  return out;
}
export function addCustom(s, name, muscle) {
  const clean = String(name || '').trim().slice(0, 80);
  if (!clean || !Library.MUSCLES.includes(muscle)) return null;
  const old = s.customExercises.find((c) => Library.exKey(c.name) === Library.exKey(clean));
  if (old) { old.primary = [muscle]; return old; }
  const c = Library.cleanCustom({ ...Library.guess(clean), id: `cx-${uid()}`, name: clean, primary: [muscle] });
  s.customExercises.push(c);
  return c;
}

// Swap an exercise. For today only, unless `keep` is set. Sets already logged stay under the name they were done as:
// the new exercise then takes over the sets that are left.
export function swapExercise(s, drafts, pid, did, eid, pick, keep) {
  const { prog, ex, once } = findExercise(s, drafts, pid, did, eid);
  if (!ex || !pick?.name) return false;
  const draft = (drafts[draftKey(pid, did)] ||= {});
  const dr = (draft[eid] ||= {});
  const done = (dr.sets || []).filter(typed).length;
  if (done) {
    const total = (Number(ex.sets) || 1) + (Number(dr.extra) || 0);
    (draft._once ||= []).push({ id: uid(), name: pick.name, libId: pick.id || '', sets: Math.max(1, total - done), reps: ex.reps, ...(ex.plan ? setPlan({}, withoutKg(ex).slice(done)) : {}), note: '', ss: false, tech: '', flash: true, afterId: eid, swappedFrom: shownName(ex, dr) });
    dr.sets = dr.sets.filter(typed);
    dr.only = done;
  } else if (once) { Object.assign(ex, { name: pick.name, libId: pick.id || '' }); if (ex.plan) ex.plan = withoutKg(ex); delete dr.rested; }
  else if (!keep) dr.swap = { name: pick.name, libId: pick.id || '' };
  if (keep && !once) {
    if (done && !dr.swap) dr.swap = { name: ex.name, libId: ex.libId || '' };
    else if (!done) delete dr.swap;
    ex.name = pick.name; ex.libId = pick.id || '';
    if (ex.plan) ex.plan = withoutKg(ex);
    prog.edited = true;
  }
  return true;
}
// A new exercise for a workout, starting from the sets you did last time. With no history, `blank` gives one empty set.
export function newExercise(s, pick, blank = false) {
  const e = { id: uid(), name: pick.name, libId: pick.id || '', sets: 3, reps: '8–12', note: '', ss: false, tech: '' }, last = lastFor(s, pick.name);
  if (last) return setPlan(e, last.sets.map((x) => ({ kg: x.kg, reps: x.reps != null ? fmt(x.reps) : x.hold != null ? `${fmt(x.hold)} s` : '' })));
  return blank ? setPlan(e, [{}]) : e;
}
export function addOnce(drafts, pid, did, pick) {
  const e = { id: uid(), name: pick.name, libId: pick.id || '', sets: 3, reps: '8–12', note: '', ss: false, tech: '', flash: true };
  ((drafts[draftKey(pid, did)] ||= {})._once ||= []).push(e);
  return e;
}

export function readSets(dr, mode) {
  const one = (x) => {
    const out = { kg: num(x?.kg), reps: mode === 'singles' ? (num(x?.kg) != null ? 1 : null) : mode === 'hold' ? null : num(x?.reps) };
    const hold = num(x?.hold);
    if (hold != null) out.hold = hold;
    if (x?.wu) out.wu = true;
    return out;
  };
  return [...(dr?.warmups || []).map((x) => ({ ...one(x), wu: true })), ...(dr?.sets || []).map(one)].filter(hasData);
}
export function completeSession(s, drafts, pid, did, now = new Date(), date = today()) {
  const prog = s.programs[pid], day = prog.days.find((d) => d.id === did), draft = drafts[draftKey(pid, did)] || {};
  const entries = todaysList(day, draft).map((e) => {
    const dr = draft[e.id] || {};
    return { exId: e.id, name: shownName(e, dr), tech: e.tech || '', sets: readSets(dr, logMode(e)), note: String(dr.note || '').trim() };
  }).filter((e) => e.sets.length || e.note);
  if (!entries.length) return null;
  const w = { id: uid(), date, at: now.toISOString(), programId: pid, programName: prog.name, family: prog.family, dayId: did, dayName: day.name, entries };
  const sess = draft._session || {};
  if (sess.startedAt) w.sec = Session.elapsedSec(sess.startedAt, now.getTime());
  if (sess.feel) w.feel = Number(sess.feel);
  if (String(sess.note || '').trim()) w.note = sess.note.trim();
  s.workouts.push(w);
  delete drafts[draftKey(pid, did)];
  return w;
}
