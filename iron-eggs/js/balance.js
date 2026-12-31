// Which muscles a week trained: hard sets by muscle group, and a warning when it leans too far one way.
// An exercise counts once, for the group it mainly trains. No page code in here.
/* global Library */
import { addDays, uid, weekStart } from './util.js';

export const MUSCLE_GROUPS = ['Chest', 'Back', 'Shoulders', 'Legs', 'Arms', 'Core'];
const OF = { chest: 'Chest', lats: 'Back', 'middle back': 'Back', 'lower back': 'Back', traps: 'Back', shoulders: 'Shoulders', quadriceps: 'Legs', hamstrings: 'Legs', glutes: 'Legs', calves: 'Legs', abductors: 'Legs', adductors: 'Legs', biceps: 'Arms', triceps: 'Arms', forearms: 'Arms', abdominals: 'Core' };
export const groupOfMuscle = (m) => OF[m] || '';
// First match wins, so the narrower names come first. What none of them match is left for you to set, not guessed.
const RULES = [
  [/^(?!.*(reverse|rear|back)).*\b(fly|flys|flye|flyes|flies)\b|butterfly|floor press|dips? chest|flat bench cable/, 'Chest'],
  [/copenhagen|step ?up/, 'Legs'],
  [/leg raise|knee raise|crunch|curl up|leg pull in|sit ?up|plank|\babs?\b|\babdominal|oblique|twist|russian|woodchop|wood chop|pallof|dead ?bug|hollow|roll ?out|side bend|toe touch|flutter|jackknife|core\b/, 'Core'],
  [/leg curl|hamstring curl|leg press|leg ext|squat|lunge|calf|calves|hip (thrust|ab|ad|ext)|glute|abduct|adduct|romanian|\brdl\b|stiff leg|nordic|good morning|\bswings?\b|thigh/, 'Legs'],
  [/upright.*row|face pull|high pull\b|pull apart|halo|front .*raise|kettlebell.* press$|rear delt|reverse (pec|fly|flye|machine fl)|delt|shoulder|lateral|military|overhead (dumbbell |barbell |machine )?press|\bohp\b|arnold|front raise|side raise|t raise|push press|landmine press/, 'Shoulders'],
  [/tricep|triceo|push ?down|press ?down|skull|close grip.*(bench|press)|french press|kickback|\bdips?\b/, 'Arms'],
  [/pull ?over.*press/, 'Chest'],
  [/pull ?down.*curl|curl|bicep|forearm|wrist|zottman|preacher/, 'Arms'],
  [/deadlift|rack pulls?\b|\brows?\b|rowing|pull ?down|pull ?ups?\b|chin ?ups?\b|shrug|\blats?\b|pull ?over|back ext|hyperext/, 'Back'],
  [/turkish|\bget ?ups?\b|snatch|thruster|\bjerks?\b/, 'Shoulders'],
  [/kettlebell.*\bcleans?$/, 'Legs'],
  [/windmill|suitcase/, 'Core'],
  [/bench|chest|\bpecs?\b|\bfl(y|ye|ys|yes|ies)\b|push ?ups?\b|press up|floor press|incline.*press|decline.*press|cable cross/, 'Chest'],
];
const plain = (name) => String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\biso lateral\b/, '').trim();
export function groupFor(s, name) {
  const key = Library.exKey(name), set = s.muscleGroups?.[key];
  if (MUSCLE_GROUPS.includes(set)) return set;
  const mine = (s.customExercises || []).find((c) => Library.exKey(c.name) === key), own = OF[mine?.primary?.[0]];
  if (own) return own;
  const n = plain(name);
  return RULES.find(([re]) => re.test(n))?.[1] || '';
}
const hard = (e) => (e.sets || []).filter((x) => x && !x.wu && (x.reps > 0 || x.hold > 0 || x.kg > 0)).length;
function tally(s, list) {
  const sets = Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, 0])), unknown = new Set();
  for (const [name, n] of list) {
    if (!n) continue;
    const g = groupFor(s, name);
    if (g) sets[g] += n; else unknown.add(Library.exKey(name));
  }
  const total = Object.values(sets).reduce((a, b) => a + b, 0);
  return { sets, total, unknown: [...unknown], armShare: total ? sets.Arms / total : 0 };
}
const inWeek = (s, date) => { const from = weekStart(date), to = addDays(from, 6); return { from, to, ws: s.workouts.filter((w) => w.date >= from && w.date <= to) }; };
// Hard sets only: warm-ups and empty rows don't count.
export function weekBalance(s, date) {
  const { from, to, ws } = inWeek(s, date);
  return { ...tally(s, ws.flatMap((w) => (w.entries || []).map((e) => [e.name, hard(e)]))), from, to, sessions: ws.length };
}
export const planBalance = (s, days) => tally(s, days.flatMap((d) => (d.exercises || []).map((e) => [e.name, Number(e.sets) || 1])));
// Every exercise behind a week's numbers, the unsorted ones first.
export function countedIn(s, date) {
  const out = new Map();
  for (const w of inWeek(s, date).ws) for (const e of w.entries || []) {
    const n = hard(e), key = Library.exKey(e.name);
    if (n) out.set(key, { key, name: e.name, group: groupFor(s, e.name), sets: (out.get(key)?.sets || 0) + n });
  }
  const at = (x) => MUSCLE_GROUPS.indexOf(x.group);
  return [...out.values()].sort((a, b) => at(a) - at(b) || b.sets - a.sets);
}

// Evens out a programme that is heavy on arms and short on back: on a back day with three or more arm lifts, all but the
// first two become back lifts with the same sets and reps. Returns { days, changes: [{ day, from, to }] }.
const BACK_LIFTS = ['Wide-Grip Lat Pulldown', 'Seated Cable Rows', 'One-Arm Dumbbell Row', 'Underhand Cable Pulldowns'];
export function evenOut(s, days) {
  const changes = [], out = days.map((d) => {
    const of = (e) => groupFor(s, e.name), arms = d.exercises.filter((e) => of(e) === 'Arms'), back = d.exercises.filter((e) => of(e) === 'Back');
    if (back.length < 2 || arms.length < 3) return d;
    const have = new Set(d.exercises.map((e) => Library.exKey(e.name))), free = BACK_LIFTS.filter((n) => !have.has(Library.exKey(n))), going = arms.slice(2).slice(0, free.length);
    const added = going.map((e, i) => { changes.push({ day: d.name, from: e.name, to: free[i] }); return { id: uid(), name: free[i], libId: '', sets: Number(e.sets) || 3, reps: e.reps, note: '', ss: false, tech: '' }; });
    const list = d.exercises.filter((e) => !going.includes(e)), at = list.findLastIndex((e) => of(e) === 'Back') + 1;
    return { ...d, exercises: [...list.slice(0, at), ...added, ...list.slice(at)] };
  });
  return { days: out, changes };
}

const ARM_LIMIT = 0.4, LOW = 6;
const listed = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`).toLowerCase();
// One plain sentence, or ''. Too many arm sets shows once there's enough to judge; too little of a big muscle only when
// the week is nearly over, because that session may still be coming.
export function balanceWarning(b, date, when = 'this week') {
  if (b.total < 20) return '';
  const big = ['Chest', 'Back', 'Legs'], none = big.filter((g) => !b.sets[g]);
  if (b.armShare > ARM_LIMIT) {
    const low = big.reduce((a, g) => (b.sets[g] < b.sets[a] ? g : a));
    return `Arm-heavy: ${Math.round(b.armShare * 100)}% of your sets ${when} were arms. ${none.length ? `There were none for ${listed(none)}` : `${low} had the least, with ${b.sets[low]}`}.`;
  }
  if (date < addDays(b.from, 5)) return '';
  if (none.length) return `No sets for ${listed(none)} ${when}.`;
  const few = b.total >= 40 ? big.filter((g) => b.sets[g] < LOW) : [];
  return few.length ? `Only ${few.map((g) => `${b.sets[g]} ${b.sets[g] === 1 ? 'set' : 'sets'} for ${g.toLowerCase()}`).join(' and ')} ${when}.` : '';
}
export function balanceNow(s, date) {
  const now = weekBalance(s, date);
  return now.total >= 20 ? balanceWarning(now, date) : balanceWarning(weekBalance(s, addDays(date, -7)), date, 'last week');
}
