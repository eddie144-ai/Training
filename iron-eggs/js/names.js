// Spell check for exercise names, and a check on names wrongly counted as one exercise. It only suggests: fixNames
// makes the changes you accept, everywhere the name is used, so history and best lifts stay together. No page code.
/* global Library */
import { historyKey } from './training.js';

// Mistakes too short or too odd to spot by their letters.
const KNOWN = { dec: 'deck', pres: 'press', sqat: 'squat', squt: 'squat', rais: 'raise', crul: 'curl', culr: 'curl', benchpress: 'bench press', pulldwon: 'pulldown', excercise: 'exercise', bycep: 'bicep', bycept: 'bicep', bicept: 'bicep', tricept: 'tricep', hammy: 'hamstring', dumbell: 'dumbbell', barbel: 'barbell', shoulde: 'shoulder' };
const WORDS = new Set(`press bench incline decline chest dumbbell dumbbells barbell barbells kettlebell cable machine smith curl curls bicep biceps tricep triceps pushdown pushdowns pulldown pulldowns pressdown pressdowns pullover pullovers
 pulley squat squats deadlift deadlifts romanian lunge lunges extension extensions hyperextension hyperextensions raise raises lateral laterals front rear delt delts deltoid deltoids shoulder shoulders shrug shrugs upright seated standing lying bent leaning
 kneeling hanging reverse close wide narrow neutral grip hammer preacher concentration spider zottman drag cross crossover crossovers body rope straight single double alternate alternating arnold military overhead behind neck crunch crunches plank planks
 oblique obliques twist twists russian abduction adduction abductor adductor glute glutes bridge thrust thrusts calf calves donkey hamstring hamstrings quad quads leg legs hack sissy pistol split bulgarian step-up plate plates pause
 forearm forearms wrist wrists reverse inner outer upper lower back chest chin chins pull pulls push pushups pullup pullups pushup dips weighted assisted floor flye flyes flies butterfly skull crusher crushers french kickback kickbacks face
 swing swings halo clean snatch jerk thruster thrusters windmill turkish carry farmer walk trap band bands ball medicine rack pin deficit sumo stiff conventional elbow elbows palms pinkie inwards facing perfect pendulum belt rowing rower rows
 lever plate side sides knee knees sit-up machine lateral military landmine pallof woodchop rollout hollow raise bar angle supported concentration supinated pronated underhand overhand exercise
 ankle ankles chair sprints circle circles chain chains bend bends bridges slide slides windmills kettlebells adductions abductions level inward angled heel heels thigh thighs range tempo pushing towel
 stretch stretches walks sprint hold holds partial partials`.split(/\s+/));
const SMALL = new Set(['a', 'against', 'and', 'at', 'for', 'from', 'in', 'into', 'of', 'on', 'or', 'over', 'the', 'then', 'to', 'with']);

// One slip apart: a letter wrong, missing, extra, or two swapped.
export function oneSlip(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
function spell(word) {
  const w = word.toLowerCase();
  if (Object.hasOwn(KNOWN, w)) return KNOWN[w];
  if (w.length < 5 || WORDS.has(w)) return word;
  const near = [...WORDS].filter((x) => x.length >= 5 && x[0] === w[0] && oneSlip(w, x));
  if (!near.length) return word;
  // When a singular and its plural both fit, the closer length wins. A real tie is left alone.
  near.sort((a, b) => Math.abs(a.length - w.length) - Math.abs(b.length - w.length));
  return near.length > 1 && near[0].length === near[1].length ? word : near[0];
}
const capital = (w) => (/[A-Z]/.test(w) ? w : w[0].toUpperCase() + w.slice(1));
// { name, spelt }: the tidy name, and whether a word was misspelt rather than only its capitals.
export function tidyName(name) {
  let spelt = false, first = true;
  const out = String(name || '').trim().replace(/\s+/g, ' ').replace(/[A-Za-z][A-Za-z']*/g, (w, at, all) => {
    if (/\d$/.test(all.slice(0, at))) return w; // "2x"
    const right = spell(w);
    if (right.toLowerCase() !== w.toLowerCase()) spelt = true;
    const low = right.toLowerCase(), start = first; first = false;
    return SMALL.has(low) && !start ? (/^[A-Z][a-z]*$/.test(right) ? right : low) : right.split(' ').map(capital).join(' ');
  });
  return { name: out, spelt };
}

// Every place a name is kept.
function* holders(s, drafts = {}) {
  for (const p of Object.values(s.programs || {})) for (const d of p.days || []) yield* d.exercises || [];
  for (const w of s.workouts || []) yield* w.entries || [];
  yield* s.customExercises || []; yield* Object.values(s.bests || {});
  for (const [k, d] of Object.entries(drafts)) {
    if (k === '_new') { yield* d?.exercises || []; continue; }
    yield* d?._once || [];
    for (const x of Object.values(d || {})) if (x?.swap?.name) yield x.swap;
  }
}
// [{ from, to, spelt, joins }], misspellings first. Names you've said are right are left out.
export function nameFixes(s, drafts) {
  const out = new Map(), all = new Set(), ok = new Set(s.settings.namesOk || []);
  for (const e of holders(s, drafts)) {
    if (typeof e.name !== 'string') continue;
    all.add(Library.exKey(e.name));
    if (out.has(e.name) || ok.has(e.name)) continue;
    const t = tidyName(e.name);
    if (t.name && t.name !== e.name) out.set(e.name, { from: e.name, to: t.name, spelt: t.spelt });
  }
  for (const f of out.values()) f.joins = all.has(Library.exKey(f.to)) && historyKey(s, f.from) !== historyKey(s, f.to); // two histories that would become one
  return [...out.values()].sort((a, b) => b.spelt - a.spelt || a.from.localeCompare(b.from));
}
// Two names sharing one history though they're opposite moves, such as a curl counted as a triceps pushdown.
const kind = (k) => (/tricep|pushdown|pressdown|skull|kickback/.test(k) ? 'triceps' : /curl|bicep/.test(k) ? 'biceps' : /squat|leg|calf|lunge/.test(k) ? 'legs' : /bench|chest|pec|fly/.test(k) ? 'chest' : /row|deadlift|pulldown|shrug/.test(k) ? 'back' : /raise|lateral|shoulder|delt/.test(k) ? 'shoulders' : '');
export function mixedUp(s, drafts) {
  const names = new Map(); for (const e of holders(s, drafts)) names.set(Library.exKey(e.name), e.name);
  return Object.entries(s.exAliases || {}).filter(([a, b]) => kind(a) && kind(b) && kind(a) !== kind(b) && !(s.settings.pairsOk || []).includes(a)).map(([a, b]) => ({ key: a, a: names.get(a) || a, b: names.get(b) || b }));
}
// Applies the accepted fixes. `split` lists alias keys to count on their own again.
export function fixNames(s, drafts, fixes, split = []) {
  const to = new Map(fixes.map((f) => [f.from, f.to])), keys = new Map();
  for (const k of split) delete s.exAliases[k];
  for (const f of fixes) { const a = Library.exKey(f.from), b = Library.exKey(f.to); if (a !== b) keys.set(a, b); }
  for (const e of holders(s, drafts)) if (to.has(e.name)) e.name = to.get(e.name);
  const now = (k) => keys.get(k) || k;
  s.exAliases = Object.fromEntries(Object.entries(s.exAliases || {}).map(([a, b]) => [now(a), now(b)]).filter(([a, b]) => a !== b));
  for (const map of [s.muscleGroups, s.exPhotos, s.baselines, s.settings.restByName]) for (const [a, b] of keys) if (map && a in map) { map[b] ??= map[a]; delete map[a]; }
  for (const [a, b] of keys) if (s.bests?.[a]) { s.bests[b] = s.bests[b] ? { ...s.bests[b], sets: [...s.bests[b].sets, ...s.bests[a].sets] } : s.bests[a]; delete s.bests[a]; }
}
