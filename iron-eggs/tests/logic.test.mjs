// Import, chains, food blocks, swaps and the rest buttons, and backup files. No browser needed:
//   node --test iron-eggs/tests/logic.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// The shared gym-fuel scripts are plain scripts: run them and lift their names onto the global object.
const shared = (f) => fs.readFileSync(new URL(`../../gym-fuel/${f}`, import.meta.url), 'utf8');
for (const [f, names] of [['data.js', 'PROGRAM_TEMPLATES, TECHNIQUES, STAPLES, RECIPES, PREP'], ['session.js', 'Session'], ['cut.js', 'Cut'], ['library.js', 'Library'], ['meals.js', 'Meals']]) {
  vm.runInThisContext(`(() => { ${shared(f)}\nObject.assign(globalThis, { ${names} }); })()`);
}
const { importLegacy, checkImport, followOld, normalise } = await import('../js/importer.js');
const C = await import('../js/chains.js');
const B = await import('../js/blocks.js');
const T = await import('../js/training.js');
const K = await import('../js/backup.js');
const { addDays } = await import('../js/util.js');

const w = (id, date, name = 'Barbell Squat', kg = 100, reps = 5) => ({ id, date, at: `${date}T18:00:00.000Z`, programId: 'my4week', programName: 'My 4-Week Program', family: 'cycle', dayId: 'my4week-d1', dayName: 'Day 2', entries: [{ exId: 'x', name, tech: '', sets: [{ kg, reps }], note: '' }] });
const OLD = () => ({
  v: 1,
  settings: { kcalGoal: 1900, proteinGoal: 170, carbGoal: 80, fatGoal: 90, target: 75, family: 'cycle', cycleStart: '2026-12-07', driveAuto: true, driveLatestId: 'OLD-FILE', driveDailyId: 'OLD-DAY', lastDriveCount: 9, active: { cycle: 'my4week' } },
  workouts: [w('w1', '2026-12-01'), w('w2', '2026-12-03', 'Leg Press', 180, 8)],
  meals: [{ id: 'm1', date: '2026-12-22', at: '2026-12-22T09:00:00.000Z', name: 'Eggs + steak', kcal: 880, p: 95, c: 1, f: 55, servings: 1, ref: 'gironda2', photoId: 'p9' }],
  weights: [{ date: '2026-12-21', kg: 90.2 }, { date: '2026-12-22', kg: 90 }], measurements: [{ date: '2026-12-20', waist: 98 }],
  photos: [{ id: 'p1', date: '2026-12-01', pose: 'front', at: '2026-12-01T08:00:00.000Z' }],
  chains: [{ id: 'weed', name: 'No weed', since: '2026-07-07' }, { id: 'energy', name: 'No energy drinks', since: '2026-07-15' }, { id: 'coffee', name: 'No coffee', since: '2026-11-02' }, { id: 'gironda-eating', name: 'Vince Gironda eating', since: '2026-11-08' }],
  programs: { mine: { id: 'mine', family: 'custom', name: 'Mine', days: [{ id: 'd1', name: 'A', exercises: [] }] } },
  baselines: { curl: { name: 'Curl', date: '2026-01-01', sets: [{ kg: 20, reps: 10 }] } }, garmin: [{ id: 'g', date: '2026-12-22', steps: 9000 }], diary: [{ id: 'dd', note: 'hi' }],
  somethingNew: { keep: 'me' },
});
const NOW = '2026-12-23';

test('import: every record comes across unchanged and the old data is not touched', () => {
  const old = OLD(), before = JSON.stringify(old), s = importLegacy(old, NOW, Meals);
  assert.equal(JSON.stringify(old), before);
  const c = checkImport(old, s);
  assert.ok(c.clean);
  assert.deepEqual(c.rows.find((r) => r.key === 'workouts'), { key: 'workouts', label: 'Training sessions', total: 2, ok: 2 });
  assert.deepEqual(s.workouts, old.workouts);
  assert.deepEqual(s.somethingNew, { keep: 'me' }, 'fields this version does not know are kept');
});
test('import: the old Drive file ids are dropped, so its backups are never overwritten', () => {
  const s = importLegacy(OLD(), NOW, Meals);
  assert.deepEqual(Object.keys(s.settings).filter((k) => /drive/i.test(k)), []);
});
test('import: a missing or altered record is caught', () => {
  const s = importLegacy(OLD(), NOW, Meals);
  s.workouts.pop(); s.weights[0].kg = 1;
  const c = checkImport(OLD(), s);
  assert.equal(c.clean, false);
  assert.deepEqual(c.rows.filter((r) => r.ok !== r.total).map((r) => r.key), ['workouts', 'weights']);
});
test('import: records without an id still come across once', () => {
  const old = OLD(); old.workouts.forEach((x) => delete x.id);
  const s = importLegacy(old, NOW, Meals);
  assert.ok(checkImport(old, s).clean);
  assert.deepEqual(followOld(s, old), { added: 0, updated: 0 });
});
test('following the old app adds new entries once and respects edits and deletions here', () => {
  const s = importLegacy(OLD(), NOW, Meals), old = OLD();
  s.workouts = s.workouts.filter((x) => x.id !== 'w1');       // deleted here
  s.weights.find((x) => x.date === '2026-12-22').kg = 89.5;   // changed here
  s.weights.push({ date: '2026-12-23', kg: 89 });             // logged here
  old.workouts.push(w('w3', '2026-12-23'));
  old.weights[0].kg = 90.4; old.weights[1].kg = 95; old.weights.push({ date: '2026-12-23', kg: 99 });
  assert.deepEqual(followOld(s, old), { added: 1, updated: 1 });
  assert.deepEqual(s.workouts.map((x) => x.id), ['w2', 'w3']);
  assert.deepEqual(s.weights.map((x) => x.kg), [90.4, 89.5, 89]);
  assert.deepEqual(followOld(s, old), { added: 0, updated: 0 });
});

test('chains: weed and energy keep their streaks, coffee, gym and clean eating start on 1 January', () => {
  const s = importLegacy(OLD(), NOW, Meals), by = (id) => s.chains.find((c) => c.id === id);
  assert.equal(C.tapStatus(by('weed'), {}, NOW).days, 170);
  assert.equal(C.tapStatus(by('energy'), {}, NOW).days, 162);
  for (const id of ['coffee', 'gym', 'clean']) { assert.equal(by(id).since, '2027-01-01'); assert.ok(C.chainStatus(by(id), s, NOW).waiting); }
  assert.equal(C.tapStatus(by('coffee'), {}, '2027-01-01').days, 1);
  assert.equal(by('coffee').before2027, '2026-11-02');
  assert.ok(by('gironda-eating').archived);
});
test('chains: a missing No weed is added from the import day and flagged', () => {
  const c = C.setupChains([{ id: 'zz', name: 'No sugar', since: '2026-10-01' }], NOW);
  assert.deepEqual(c.map((x) => x.id), ['weed', 'energy', 'coffee', 'gym', 'clean', 'zz']);
  assert.equal(c[0].since, NOW); assert.ok(c[0].added);
});
test('chains: a forgotten tick does not break an abstinence chain, a slip does, and undoing it restores the count', () => {
  const c = { id: 'weed', since: '2027-01-01', type: 'tap' };
  assert.equal(C.tapStatus(c, { '2027-01-01': 'y' }, '2027-01-10').days, 10);
  const st = C.tapStatus(c, { '2027-01-06': 'n' }, '2027-01-10');
  assert.equal(st.days, 4); assert.equal(st.best, 5); assert.equal(st.from, '2027-01-07');
  assert.equal(C.tapStatus(c, { '2027-01-10': 'n' }, '2027-01-10').days, 0);
  const s = { chainLog: {} };
  C.mark(s, 'weed', '2027-01-06', 'n'); C.mark(s, 'weed', '2027-01-06', null);
  assert.equal(C.chainStatus(c, s, '2027-01-10').days, 10);
});
test('chains: gym counts weeks of 4 sessions, rest days do not break it, a missed week does', () => {
  const c = { id: 'gym', since: '2027-01-01', type: 'gym', target: C.GYM_TARGET };
  const on = (...ds) => ds.map((d, i) => w(`g${d}${i}`, d));
  const first = on('2027-01-01', '2027-01-03');
  assert.equal(C.weekTarget(c, '2026-12-28'), 2, 'Friday to Sunday is scaled down');
  assert.equal(C.weekTarget(c, '2027-01-04'), 4);
  const full = [...first, ...on('2027-01-04', '2027-01-05', '2027-01-07', '2027-01-09')];
  assert.deepEqual([C.gymStatus(c, full, '2027-01-10').weeks, C.gymStatus(c, full, '2027-01-13').weeks], [2, 2]);
  assert.equal(C.gymStatus(c, full, '2027-01-18').weeks, 0, 'the week of the 11th was missed');
  assert.equal(C.gymStatus(c, full, '2027-01-18').best, 2);
  assert.equal(C.gymStatus(c, on('2026-12-31', '2026-12-30'), '2027-01-01').done, 0, 'sessions before the start do not count');
  assert.equal(C.gymStatus(c, [{ date: '2027-01-01', entries: [] }], '2027-01-01').done, 0, 'an empty session does not count');
});
test('chains: a stored gym target of 5 becomes 4 once, and a 5 chosen later stays', () => {
  const s = importLegacy(OLD(), NOW, Meals), target = (x) => x.chains.find((c) => c.id === 'gym').target;
  assert.equal(target(s), 4);
  const stored = (n, extra = {}) => ({ settings: extra, chains: [{ id: 'gym', name: 'Gym', since: '2027-01-01', type: 'gym', target: n }] });
  const moved = normalise(stored(5));
  assert.deepEqual([target(moved), target(normalise(stored(3)))], [4, 3]);
  moved.chains[0].target = 5;
  assert.equal(target(normalise(moved)), 5);
});
test('chains: clean eating counts yes, breaks on no, ignores unanswered days', () => {
  const c = { id: 'clean', since: '2027-01-01', type: 'clean' };
  assert.equal(C.cleanStatus(c, { '2027-01-01': 'y', '2027-01-03': 'y' }, '2027-01-05').days, 2);
  assert.equal(C.cleanStatus(c, { '2027-01-01': 'y', '2027-01-02': 'n', '2027-01-03': 'y' }, '2027-01-05').days, 1);
});

test('blocks: block 1 is Gironda, 1 to 28 January, with the five carb days', () => {
  const [b] = importLegacy(OLD(), NOW, Meals).blocks;
  assert.deepEqual([b.style, b.start, b.end], ['gironda', '2027-01-01', '2027-01-28']);
  assert.deepEqual(b.carbDays, ['05', '10', '15', '20', '25'].map((d) => `2027-01-${d}`));
  assert.deepEqual(b.targets, { kcal: 1900, p: 170, c: 20, f: 127 });
  assert.equal(B.blockOn([b], '2027-01-28'), b); assert.equal(B.blockOn([b], '2027-01-29'), null);
});
test('blocks: the default plates match the current app, and scale with meat and eggs', () => {
  assert.equal(B.plate({ meat: 'steak', amount: 250, eggs: 6 }).kcal, 880);
  assert.deepEqual(B.plate({ meat: 'patties', amount: 3, eggs: 6 }), { kcal: 933, p: 77, c: 4, f: 66 });
  assert.equal(B.plate({ meat: 'steak', amount: 0, eggs: 2 }).kcal, 143);
  assert.equal(B.plateName({ meat: 'steak', amount: 200, eggs: 1 }), '200 g steak + 1 egg');
});
test('blocks: the next one queues straight after, overlaps are refused, each keeps its own targets and meals', () => {
  const s = importLegacy(OLD(), NOW, Meals);
  const start = B.nextStart(s.blocks, NOW);
  assert.equal(start, '2027-01-29');
  assert.equal(B.queueBlock(s, 'dolce', start, Meals), '');
  assert.match(B.queueBlock(s, 'bodybuilding', '2027-02-20', Meals), /overlaps/);
  assert.equal(B.queueBlock(s, 'bodybuilding', B.nextStart(s.blocks, NOW), Meals), '');
  assert.equal(s.blocks.length, 3);
  for (const b of s.blocks) assert.ok(b.meals.length >= 3 && b.targets.kcal === 1900);
  assert.notDeepEqual(s.blocks[0].targets, s.blocks[1].targets);
  assert.deepEqual(s.blocks[1].carbDays, []);
});
test('blocks: repeating a day copies its meals with new ids and leaves the photo behind', () => {
  const out = B.repeatDay(OLD().meals, '2026-12-22', '2026-12-23', '2026-12-23T12:00:00.000Z');
  assert.equal(out.length, 1); assert.equal(out[0].kcal, 880); assert.notEqual(out[0].id, 'm1'); assert.equal(out[0].photoId, undefined);
});
test('blocks: the review adds up weight, waist, sessions and days on plan inside the block only', () => {
  const s = importLegacy(OLD(), NOW, Meals), [b] = s.blocks;
  for (let i = 0; i < 28; i++) s.weights.push({ date: addDays('2027-01-01', i), kg: 90 - i * 0.1 });
  s.measurements.push({ date: '2027-01-02', waist: 98 }, { date: '2027-01-27', waist: 95.5 });
  s.workouts.push(w('r1', '2027-01-04'), w('r2', '2027-01-29'));
  s.chainLog.clean = { '2027-01-01': 'y', '2027-01-05': 'y', '2027-01-06': 'n', '2027-01-30': 'y' };
  s.scores = { '2027-01-01': { energy: 2, digestion: 4 }, '2027-01-02': { energy: 4 } };
  const r = B.blockReview(b, s, '2027-02-01');
  assert.deepEqual([r.done, r.days, r.sessions, r.onPlan, r.offPlan, r.energy, r.digestion], [true, 28, 1, 2, 1, 3, 4]);
  assert.deepEqual(r.weight, { from: 89.7, to: 87.6, change: -2.1 });
  assert.equal(r.waist.change, -2.5);
});

// ---- training
const lib = () => T.buildLibrary(JSON.parse(shared('exercises.json')), []);
function gym() { const s = normalise(OLD()); T.ensurePrograms(s, PROGRAM_TEMPLATES); return s; }
const P = 'my4week', D = 'my4week-d1', E = 'my4week-d1-e0';
test('rest buttons work on an exercise added for one workout only', () => {
  const s = gym(), drafts = {}, e = T.addOnce(drafts, P, D, { name: 'Cable Crunch' });
  assert.ok(T.setRest(s, drafts, P, D, e.id, 180));
  assert.equal(T.restSeconds(s, 'Cable Crunch'), 180);
  assert.ok(T.setRest(s, drafts, P, D, E, 60)); assert.equal(T.restSeconds(s, 'Barbell Squat'), 60);
  assert.equal(T.setRest(s, drafts, P, D, 'nope', 60), false);
});
test('a swap is for today only, unless the programme is changed on purpose', () => {
  const s = gym(), drafts = {};
  const before = JSON.stringify(s.programs[P]);
  T.swapExercise(s, drafts, P, D, E, { id: 'x', name: 'Hack Squat' }, false);
  assert.equal(JSON.stringify(s.programs[P]), before);
  drafts[T.draftKey(P, D)][E].sets = [{ kg: '120', reps: '6' }];
  assert.equal(T.completeSession(s, drafts, P, D).entries[0].name, 'Hack Squat');
  T.swapExercise(s, drafts, P, D, E, { id: 'x', name: 'Hack Squat' }, true);
  assert.equal(s.programs[P].days[1].exercises[0].name, 'Hack Squat');
});
test('swapping half way keeps logged sets under the exercise they were done on', () => {
  for (const keep of [false, true]) {
    const s = gym(), drafts = { [T.draftKey(P, D)]: { [E]: { sets: [{ kg: '100', reps: '5' }] } } };
    T.swapExercise(s, drafts, P, D, E, { id: 'x', name: 'Hack Squat' }, keep);
    const list = T.todaysList(s.programs[P].days[1], drafts[T.draftKey(P, D)]);
    assert.equal(list[1].name, 'Hack Squat'); assert.equal(list[1].sets, 2);
    drafts[T.draftKey(P, D)][list[1].id] = { sets: [{ kg: '120', reps: '6' }] };
    assert.deepEqual(T.completeSession(s, drafts, P, D).entries.map((e) => [e.name, e.sets[0].kg]), [['Barbell Squat', 100], ['Hack Squat', 120]]);
  }
});
test('every programme exercise gets three alternatives, none already in the workout', () => {
  const s = gym(), { items } = lib(), short = [];
  for (const p of Object.values(s.programs)) for (const d of p.days) {
    const names = d.exercises.map((e) => e.name);
    for (const e of d.exercises) {
      const a = T.alternatives(s, items, e, names);
      if (a.length !== 3) short.push(e.name);
      assert.ok(a.every((x) => !names.includes(x.name)));
      assert.equal(new Set(a.map((x) => x.name)).size, a.length);
    }
  }
  assert.deepEqual([...new Set(short)], []);
});
test('your own exercise needs a name and muscle, and is suggested straight away', () => {
  const s = gym();
  assert.equal(T.addCustom(s, '', 'quadriceps'), null); assert.equal(T.addCustom(s, 'Belt squat', ''), null);
  T.addCustom(s, 'Belt squat', 'quadriceps');
  const items = T.buildLibrary(JSON.parse(shared('exercises.json')), s.customExercises).items;
  assert.equal(T.alternatives(s, items, { name: 'Leg Press' })[0].name, 'Belt squat');
});

test('maximums: heaviest set and best estimate, without warm-ups, following a rename', () => {
  const s = gym();
  s.exAliases = { 'back squat': 'barbell squat' };
  s.workouts = [w('a', '2026-12-01', 'Barbell Squat', 100, 5), w('b', '2026-12-03', 'Back Squat', 90, 12), w('c', '2026-12-05', 'Barbell Squat', 140, 5)];
  s.workouts[2].entries[0].sets[0].wu = true;
  const all = T.maximums(s), r = all[T.historyKey(s, 'Back Squat')];
  assert.equal(Object.keys(all).length, 1);
  assert.deepEqual([r.bestKg, r.bestKgReps, Math.round(r.bestE1)], [100, 5, 126]);
  assert.equal(T.recordText(s, 'Back Squat', [{ kg: 100, reps: 5 }]), '');
  assert.equal(T.recordText(s, 'Back Squat', [{ kg: 100, reps: 6 }]), 'New personal best: more reps at that weight');
  assert.equal(T.recordText(s, 'Back Squat', [{ kg: 105, reps: 1, wu: true }]), '');
  assert.equal(T.recordText(s, 'Never Done', [{ kg: 50, reps: 5 }]), '');
});

// ---- straight talk
const { straightTalk } = await import('../js/talk.js');
// A log with nothing wrong on Wed 27 January 2027: 4 sessions a week, daily weigh-ins and food.
const TALK_DAY = '2027-01-27';
const steady = () => {
  const s = gym(), at = (n) => addDays(TALK_DAY, -n), pool = T.dayPool(s, s.programs.my4week, TALK_DAY);
  s.settings = { ...s.settings, target: 75, proteinGoal: 170 }; s.blocks = [];
  s.chains = [{ id: 'gym', type: 'gym', since: '2027-01-01', target: 4 }];
  s.workouts = Array.from({ length: 28 }, (_, i) => i).filter((i) => [0, 2, 4, 5].includes(i % 7)).map((i, j) => ({ ...w(`t${i}`, at(i)), dayId: pool[j % 4].id }));
  s.weights = Array.from({ length: 30 }, (_, i) => ({ date: at(i), kg: 90 + i * 0.07 }));
  s.meals = Array.from({ length: 10 }, (_, i) => ({ id: `f${i}`, date: at(i), kcal: 1900, p: 170, servings: 1 }));
  return s;
};
test('straight talk: a good week is said to be good', () => {
  const t = straightTalk(steady(), TALK_DAY);
  assert.ok(t.good, t.say); assert.match(t.say, /^Good week: 4 sessions/);
});
test('straight talk: each problem gets its own numbers and one fix, the most important first', () => {
  const say = (change) => { const s = steady(); change(s); const t = straightTalk(s, TALK_DAY); assert.ok(!t.good, t.say); return t; };
  const back = steady().workouts[3].dayId, pool = T.dayPool(steady(), steady().programs.my4week, TALK_DAY);
  const skipped = (s) => { s.workouts = s.workouts.filter((x) => x.dayId !== back); };
  let t = say((s) => { skipped(s); s.meals = []; s.weights = []; });
  assert.match(t.say, /^You keep skipping Back, Biceps & Abs: 0 sessions in 4 weeks, against 4 for/); assert.equal(t.dayId, back);
  t = say((s) => { skipped(s); s.workouts = s.workouts.filter((x) => x.date < '2027-01-18'); });
  assert.match(t.say, /^\d+ days since your last session/); assert.equal(t.dayId, back); assert.match(t.fix, /ill or hurt/);
  assert.match(say((s) => { s.weights.forEach((x, i) => { x.kg = 90 + i * 0.2; }); }).say, /^You're losing 1.4 kg a week/);
  assert.match(say((s) => { s.chains[0].target = 6; }).say, /^You did 4 of 6 sessions last week/);
  assert.match(say((s) => { s.weights = s.weights.slice(9); }).say, /^No weigh-in for 9 days.*75 kg/);
  assert.match(say((s) => { s.meals = s.meals.slice(0, 3); }).say, /food on 2 of the last 7 days/);
  assert.match(say((s) => { s.meals.forEach((m) => { m.p = 110; }); }).fix, /about 60 g a day/);
  assert.match(say((s) => { s.weights.forEach((x) => { x.kg = 90; }); }).say, /hasn't dropped in 3 weeks/);
  assert.ok(pool.some((d) => d.id === back), 'it opens a day from this half of the 4 weeks');
});
test('straight talk: quiet with no history, and no gym target before it starts', () => {
  assert.equal(straightTalk({ ...gym(), workouts: [], meals: [], weights: [] }, TALK_DAY), null);
  const s = steady(); s.chains[0] = { ...s.chains[0], since: '2027-02-01', target: 9 };
  assert.ok(straightTalk(s, TALK_DAY).good);
});

test('a session is a record only when it beats an earlier estimated max', () => {
  const s = gym();
  s.workouts = [w('c', '2026-12-05', 'Barbell Squat', 105, 5), w('a', '2026-12-01', 'Barbell Squat', 100, 5), w('b', '2026-12-03', 'Barbell Squat', 100, 5), w('d', '2026-12-07', 'Barbell Squat', 200, 5)];
  s.workouts[3].entries[0].sets[0].wu = true;
  assert.deepEqual(Object.entries(T.recordSessions(s)).map(([k, v]) => [k, [...v]]), [['c', ['Barbell Squat']]]);
  s.baselines = { [T.historyKey(s, 'Barbell Squat')]: { sets: [{ kg: 90, reps: 5 }] } };
  assert.deepEqual(Object.keys(T.recordSessions(s)), ['a', 'c']);
  assert.deepEqual(T.topSet([{ kg: 50, reps: 5 }, { kg: 50, reps: 8 }, { kg: 80, reps: 1, wu: true }, { kg: null, reps: 9 }]), { kg: 50, reps: 8 });
  assert.equal(T.topSet([{ kg: 0, reps: 15 }]), null);
});

// ---- start fresh
const R = await import('../js/reset.js');
test('start fresh: the log goes, best lifts stay as the ones to beat, and the original is untouched', () => {
  const s = importLegacy(OLD(), NOW, Meals); T.ensurePrograms(s, PROGRAM_TEMPLATES);
  s.workouts = [w('a', '2026-12-01', 'Barbell Squat', 100, 10), w('b', '2026-12-08', 'Barbell Squat', 120, 2), w('c', '2026-12-08', 'Leg Press', 200, 8)];
  Object.assign(s.settings, { driveAuto: true, driveLatestId: 'x', driveDailyId: 'y', lastDriveCount: 90, needBackup: 'c', talkSeen: '2026-12-21', followOld: true });
  s.programs.my4week.name = 'My edit'; C.mark(s, 'weed', '2026-12-20', 'y');
  const before = JSON.stringify(s), f = R.startFresh(s, NOW, Meals, { old: OLD() });
  assert.equal(JSON.stringify(s), before);
  for (const k of ['workouts', 'meals', 'weights', 'measurements', 'photos', 'diary', 'garmin', 'scanned', 'myFoods']) assert.deepEqual(f[k], [], k);
  assert.deepEqual(T.maximums(f), T.maximums(s), 'every maximum is the same, dates included');
  assert.equal(T.lastFor(f, 'Barbell Squat'), null, 'no last time');
  assert.match(T.recordText(f, 'Barbell Squat', [{ kg: 125, reps: 1 }]), /heavier than your best/);
  assert.equal(T.recordText(f, 'Barbell Squat', [{ kg: 110, reps: 3 }]), '');
  f.workouts.push(w('n', '2026-12-26', 'Barbell Squat', 140, 3), w('m', '2026-12-26', 'Leg Press', 150, 8));
  assert.deepEqual(Object.keys(T.recordSessions(f)).filter(Boolean), ['n'], 'only the lift that beat an old best is a PR');
  assert.equal(f.programs.my4week.name, 'My edit'); assert.equal(f.settings.target, 75);
  assert.deepEqual(['driveLatestId', 'driveDailyId', 'lastDriveCount', 'needBackup', 'talkSeen'].filter((k) => k in f.settings), []);
  assert.ok(f.settings.driveAuto);
  assert.equal(C.tapStatus(f.chains.find((c) => c.id === 'weed'), f.chainLog.weed, NOW).days, 170, 'day counts kept');
  assert.deepEqual([f.blocks.length, f.blocks[0].start, f.settings.cycleStart], [1, '2027-01-01', '2026-12-28']);
  assert.deepEqual(followOld(f, OLD()), { added: 0, updated: 0 }, 'the current app cannot bring the old log back');
  const twice = R.startFresh(f, '2027-02-01', Meals);
  assert.equal(T.maximums(twice)[T.historyKey(twice, 'Barbell Squat')].bestKg, 140, 'a second reset keeps the newest best');
});
test('start fresh: a new weight, goal, targets and start date', () => {
  const { you } = R.checkYou({ kg: '105,5', target: '', kcal: '2400', p: 180 });
  assert.deepEqual(you, { kg: 105.5, target: null, kcal: 2400, p: 180 });
  const f = R.startFresh(importLegacy(OLD(), NOW, Meals), '2026-12-26', Meals, { from: '2026-12-26', you });
  assert.deepEqual([f.weights, f.settings.target, f.settings.kcalGoal, f.settings.proteinGoal], [[{ date: '2026-12-26', kg: 105.5 }], null, 2400, 180]);
  assert.deepEqual([f.blocks[0].start, f.blocks[0].end, f.blocks[0].targets.kcal, f.blocks[0].targets.p], ['2026-12-26', '2027-01-22', 2400, 180]);
  assert.ok(f.chains.filter((c) => c.type !== 'tap').every((c) => c.since === '2026-12-26'));
  assert.deepEqual(R.startFresh(f, '2026-12-26', Meals, { from: '2026-12-26', you: { ...you, kg: null } }).weights, []);
  for (const bad of [{ kg: '1055' }, { kg: 'x' }, { target: '7' }, { kcal: '' }, { kcal: '240' }, { p: '' }]) assert.ok(R.checkYou({ kg: '105', target: '90', kcal: '2400', p: '180', ...bad }).error, JSON.stringify(bad));
});
test('start fresh: day counts can go too', () => {
  const f = R.startFresh(importLegacy(OLD(), NOW, Meals), NOW, Meals, { keepDays: false });
  assert.ok(f.chains.every((c) => c.since === '2027-01-01')); assert.deepEqual(f.chainLog, {});
  assert.deepEqual(f.chains.map((c) => c.id), ['weed', 'energy', 'coffee', 'gym', 'clean', 'gironda-eating']);
});

// ---- your own workouts
const W = await import('../js/custom.js');
const short = (text) => W.parseWorkout(text).map((d) => [d.name, ...d.exercises.map((e) => `${e.name}|${e.sets}|${e.reps}|${e.note}${e.ss ? '|ss' : ''}`)]);
test('workout text: the usual ways of writing sets and reps', () => {
  assert.deepEqual(short('Bench press 4x8 60kg\n- Lateral raise: 3 sets of 12-15\n3) Push ups 3 x failure\nPlank 3x45 sec\n3x8 Bent-over row\nBack squat 5 × 5 @ 100 kg\nRow 60 kg x 8 x 3\nLeg press'),
    [['', 'Bench press|4|8|', 'Lateral raise|3|12–15|', 'Push ups|3|failure|', 'Plank|3|45 s|', 'Bent-over row|3|8|', 'Back squat|5|5|', 'Row|3|8|', 'Leg press|3|8–12|']]);
  assert.deepEqual(short('2x Dumbbell Pullover into Chest Press 4 x 8\n21s curl 3x21\n45 degree back extension 3x15 each side'), [['', '2x Dumbbell Pullover into Chest Press|4|8|', '21s curl|3|21|', '45 degree back extension|3|15|each side']]);
});
test('workout text: finished sets, supersets, titles, and lines that are not exercises', () => {
  assert.deepEqual(short('Bench 60x8, 60x8, 55x6'), [['', 'Bench|3|8, 8, 6|']]);
  assert.deepEqual(short('Bench press\n60x8\n60x8\n55 x 6'), [['', 'Bench press|3|8, 8, 6|']]);
  assert.deepEqual(short('A1 Curl 3x10\nA2 Pushdown 3x10\nB1. Dips 3x8'), [['', 'Curl|3|10||ss', 'Pushdown|3|10|', 'Dips|3|8|']]);
  assert.deepEqual(short('Push day:\nDips 3x8\nRest 90 sec\nLEGS\nLeg press 3x12\nWed 12 Nov'), [['Push day', 'Dips|3|8|'], ['LEGS', 'Leg press|3|12|']]);
  assert.deepEqual(short('Hotel gym\nGoblet squat 3x12\nChest press 3x10'), [['Hotel gym', 'Goblet squat|3|12|', 'Chest press|3|10|']]);
  assert.deepEqual(short(' \n---\n'), []);
});
const Plan = await import('../js/plan.js');
test('workout text: weights and reps that change from set to set', () => {
  const says = (text) => W.parseWorkout(text)[0].exercises.map((e) => `${e.name}: ${Plan.planText(e)}${e.note ? ` (${e.note})` : ''}`)[0];
  for (const [text, want] of [
    ['Bench press 4x8 60kg', 'Bench press: 4 × 8 at 60 kg'], ['Curl 3x10-12', 'Curl: 3 × 10–12'], ['Bench 60x8, 60x8, 55x6', 'Bench: 60 kg × 8, 60 kg × 8, 55 kg × 6'],
    ['Bench 60kg x 12, 70kg x 10, 80kg x 6', 'Bench: 60 kg × 12, 70 kg × 10, 80 kg × 6'], ['Lat pulldown 12, 10, 8 @ 50, 55, 60kg', 'Lat pulldown: 50 kg × 12, 55 kg × 10, 60 kg × 8'],
    ['Squat 3x12/10/8 100 kg', 'Squat: 12, 10, 8 at 100 kg'], ['Squat 4 sets 12, 10, 8, 6', 'Squat: 12, 10, 8, 6'], ['Row 60x10,8,6', 'Row: 10, 8, 6 at 60 kg'], ['Row 3x8 50/55/60 kg', 'Row: 50 kg × 8, 55 kg × 8, 60 kg × 8'],
    ['Bench 135 lb 3x5', 'Bench: 3 × 5 at 61 kg (135 lb)'], ['Press\n40 kg\n3x5', 'Press: 3 × 5 at 40 kg'], ['Lunge 3x10/10', 'Lunge: 3 × 10 (/10)'],
  ]) assert.equal(says(text), want);
});
test('planned sets: kept in step, carried onto the log, and weights dropped when the exercise changes', () => {
  const e = Plan.setPlan({ id: 'e1', name: 'Bench Press' }, [{ kg: '60,5', reps: ' 12 ' }, { kg: '', reps: '10' }, { kg: 'x', reps: 'failure' }]);
  assert.deepEqual([e.sets, e.reps, e.plan], [3, '12, 10, failure', [{ kg: 60.5, reps: '12' }, { kg: null, reps: '10' }, { kg: null, reps: 'failure' }]]);
  assert.deepEqual(Plan.planOf({ sets: 3, reps: '12/10/8' }).map((x) => x.reps), ['12', '10', '8']); assert.deepEqual(Plan.planOf({ sets: 2, reps: '8–12' }).map((x) => x.reps), ['8–12', '8–12']);
  assert.equal(Plan.planText({ sets: 3, reps: '8–12' }), '3 × 8–12'); assert.equal(Plan.planText(Plan.setPlan({}, [{}])), '1 set');
  assert.deepEqual(e.plan.map(Plan.fillable), [{ kg: '60.5', reps: '12' }, { kg: null, reps: '10' }, { kg: null, reps: null }]);
  const s = gym(), d = W.addWorkouts(s, [{ name: 'A', exercises: [e] }]), x = d.exercises[0], drafts = { [T.draftKey(W.MINE, d.id)]: { [x.id]: { sets: [{ kg: '60', reps: '12' }] } } };
  T.swapExercise(s, drafts, W.MINE, d.id, x.id, { name: 'Dips' }, false);
  assert.deepEqual(drafts[T.draftKey(W.MINE, d.id)]._once[0].plan, [{ kg: null, reps: '10' }, { kg: null, reps: 'failure' }]);
  T.swapExercise(s, {}, W.MINE, d.id, x.id, { name: 'Dips' }, true); assert.ok(x.plan.every((p) => p.kg === null));
  assert.deepEqual(T.newExercise(s, { name: 'Never done' }, true).plan, [{ kg: null, reps: '' }]);
  assert.equal(T.newExercise(s, { name: s.workouts[0].entries[0].name }, true).plan[0].kg, T.lastFor(s, s.workouts[0].entries[0].name).sets[0].kg);
});
test('your own workout is logged like any other and leaves the programme and its order alone', () => {
  const s = gym(), next = T.nextDay(s, T.activeProgram(s)).id, d = W.addWorkouts(s, W.parseWorkout('Barbell Squat 3x5\nDips 3x8'), 'Hotel');
  assert.equal(d.name, 'Hotel'); assert.equal(T.activeProgram(s).id, 'my4week');
  const drafts = { [T.draftKey(W.MINE, d.id)]: { [d.exercises[0].id]: { sets: [{ kg: '500', reps: '5' }] } } };
  assert.equal(T.completeSession(s, drafts, W.MINE, d.id).dayName, 'Hotel');
  assert.equal(T.maximums(s)[T.historyKey(s, 'Barbell Squat')].bestKg, 500);
  assert.equal(T.nextDay(s, T.activeProgram(s)).id, next);
  s.settings.family = 'custom'; s.settings.active.custom = W.MINE; W.removeWorkout(s, d.id);
  assert.ok(!s.programs[W.MINE]); assert.equal(T.activeProgram(s).id, 'my4week');
});

// ---- recipes
const Rec = await import('../js/recipes.js');
test('recipes: every one adds up from its ingredients, with a method and a course', () => {
  const list = Rec.recipes(); assert.equal(new Set(list.map((r) => r.id)).size, list.length);
  for (const r of list) {
    const sum = r.lines.reduce((a, l) => a + l.kcal, 0) / r.serves, macros = r.p * 4 + r.c * 4 + r.f * 9;
    assert.ok(Math.abs(sum - r.kcal) <= 1 && r.kcal > 0, r.id); assert.ok(macros / r.kcal > 0.93 && macros / r.kcal < 1.25, `${r.id} ${macros / r.kcal}`);
    assert.ok(r.steps.length && r.steps.every(Boolean) && Rec.COURSES[r.style].includes(r.meal), r.id);
    const s = Rec.split(r); assert.equal(s.p + s.c + s.f, 100);
  }
  for (const r of RECIPES) { const mine = list.find((x) => x.id === r.id); assert.ok(mine, r.id); assert.ok(Math.abs(mine.kcal / r.kcal - 1) < 0.25, r.id); }
  const usual = list.find((r) => r.id === 'gironda1'); assert.deepEqual([usual.kcal, usual.p], [933, 77]);
});
test('recipes: style, course, search, protein and room left', () => {
  const list = Rec.recipes(), find = (o) => Rec.findRecipes(list, o);
  assert.ok(find({ style: 'gironda', course: 'Main' }).every((r) => r.c < 20));
  assert.ok(find({ q: 'salmon broccoli' }).length > 0 && find({ q: 'zzz' }).length === 0);
  assert.ok(find({ protein: true }).every((r) => r.p >= 20)); assert.ok(find({ under: 300 }).every((r) => r.kcal <= 300));
  assert.match(Rec.guides(2000)[2].text, /300 g carbs, 125 g protein and 33 g fat/);
});
test('a programme that has gained days gets them, unless it was edited', () => {
  const t = { id: 'x', version: 2, about: 'new', days: [{ name: 'A', exercises: [] }, { name: 'B', exercises: [{ name: 'Squat', sets: 1 }] }] }, old = () => ({ id: 'x', about: 'old', days: [{ id: 'kept', name: 'A', exercises: [] }] });
  const s = { programs: { x: old() } }; T.ensurePrograms(s, [t]); T.ensurePrograms(s, [t]);
  assert.deepEqual(s.programs.x.days.map((d) => d.id), ['kept', 'x-d1']); assert.equal(s.programs.x.about, 'new');
  const mine = { programs: { x: { ...old(), edited: true } } }; T.ensurePrograms(mine, [t]); assert.equal(mine.programs.x.days.length, 1);
});

// ---- a day of eating
const { addMissing } = await import('../js/importer.js');
const Day = await import('../js/day.js');
test('day plan: lands on the calories and protein, for every style and number of meals', () => {
  const all = Rec.recipes(), on = '2027-01-05';
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const targets of [{ kcal: 1900, p: 170 }, { kcal: 2400, p: 180 }, { kcal: 3000, p: 200 }]) for (const style of ['gironda', 'dolce']) for (const n of Day.COUNTS[style]) {
    const s = normalise({}); s.dayPlans[on] = Day.planDay(s, on, { style, n, targets, all, rnd });
    const t = Day.planTotals(s, on, all), ids = s.dayPlans[on].meals.map((m) => m.recipe), what = `${style} ${n} ${targets.kcal}: ${t.kcal} kcal ${t.p} g`;
    assert.ok(Math.abs(t.kcal - targets.kcal) <= targets.kcal * 0.05 && t.p >= targets.p * 0.93, what); assert.equal(new Set(ids).size, n, what); assert.ok(!ids.includes('g-shake'), 'no raw eggs unasked');
  }
  assert.deepEqual(Day.slotsFor('gironda', 3, true), ['Main', 'Light', 'Carb day']);
});
test('day plan: works around what is eaten, swaps, and lists what to buy', () => {
  const all = Rec.recipes(), on = '2027-01-05', targets = { kcal: 2400, p: 180 }, o = { style: 'dolce', n: 4, targets, all, rnd: () => 0.4 }, s = normalise({}), byId = (id) => all.find((r) => r.id === id);
  s.dayPlans[on] = Day.planDay(s, on, o); const [first, ...rest] = s.dayPlans[on].meals, r = byId(first.recipe);
  s.meals = [{ id: 'a', date: on, planId: first.id, ref: r.id, kcal: r.kcal * first.k, p: r.p * first.k, c: 0, f: 0 }, { id: 'b', date: on, kcal: 500, p: 10, c: 60, f: 20 }];
  s.dayPlans[on] = Day.planDay(s, on, o);
  assert.equal(s.dayPlans[on].meals[0], first, 'an eaten meal stays'); assert.equal(s.dayPlans[on].meals.length, 3); assert.ok(!s.dayPlans[on].meals.slice(1).some((m) => rest.includes(m)));
  assert.ok(Math.abs(Day.planTotals(s, on, all).kcal - 2400) < 130);
  const m = s.dayPlans[on].meals[1], opts = Day.swaps(s, on, m.id, { targets, all });
  assert.ok(opts.length > 5 && opts.every((x) => x.r.meal === byId(m.recipe).meal && x.r.id !== m.recipe) && opts[0].off <= opts.at(-1).off);
  s.meals.push({ id: 'c', date: on, kcal: 2000, p: 0, c: 0, f: 0 }); assert.equal(Day.planDay(s, on, o), null, 'nothing left to plan');
  const buy = { meals: [], dayPlans: { [on]: { style: 'gironda', n: 2, meals: [{ id: 'x', recipe: 'gironda2', k: 1.5 }, { id: 'y', recipe: 'g-lamb', k: 1 }, { id: 'z', recipe: 'gone', k: 1 }] } } };
  assert.deepEqual(Day.shopping(buy, on, all).map((x) => x.amount).sort(), ['12', '200 g', '375 g']);
  assert.deepEqual(addMissing(normalise({}), { ...normalise({}), dayPlans: buy.dayPlans }).state.dayPlans, buy.dayPlans);
});

// ---- calories from your own numbers, and evening out the programme
const Burn = await import('../js/burn.js');
const Even = await import('../js/balance.js');
test('real burn: worked out from food and the weight trend, in small steps, never too soon', () => {
  const make = (perWeek, kcal, days = 40) => { const s = normalise({ settings: { kcalGoal: 2400, proteinGoal: 180, target: 100 } }); s.blocks = [{ id: 'b', style: 'gironda', start: '2027-01-01', end: '2027-01-28', targets: { kcal: 2400, p: 180, c: 20, f: 178 } }, { id: 'c', style: 'dolce', start: '2027-01-29', end: '2027-02-25', targets: { kcal: 2400, p: 180, c: 200, f: 80 } }];
    for (let i = 0; i < days; i++) { const date = addDays('2027-01-01', i); s.weights.push({ date, kg: 108 - (perWeek / 7) * i }); s.meals.push({ id: `m${i}`, date, kcal, p: 1, c: 1, f: 1 }); } return s; };
  const r = Burn.burnRate(make(0.5, 2400), '2027-02-10'); assert.equal(r.burn, 2950); assert.equal(Math.round(r.week * 10) / 10, -0.5); assert.ok(!Burn.worthChanging(r), 'losing at the right rate: leave it');
  const slow = Burn.burnRate(make(0, 2400), '2027-02-10'); assert.deepEqual([slow.burn, slow.suggest, Burn.worthChanging(slow)], [2400, 2200, true], 'one step at most');
  const fast = Burn.burnRate(make(1.5, 2400), '2027-02-10'); assert.equal(fast.suggest, 2600, 'too fast means eat more');
  assert.equal(Burn.burnRate(make(0, 1600), '2027-02-10').suggest, 2200); const low = make(0, 1600); low.settings.kcalGoal = 1550; low.blocks = []; assert.equal(Burn.burnRate(low, '2027-02-10').suggest, 1500, 'never under the floor');
  assert.equal(Burn.burnRate(make(0, 2400, 21), '2027-01-22').ready, false, 'the first week is water'); assert.equal(Burn.burnRate(make(0, 2400, 23), '2027-01-24').ready, true);
  assert.ok(Burn.burnRate(make(0, 500), '2027-02-10').odd); const none = make(0, 2400); none.settings.target = null; assert.ok(!Burn.worthChanging(Burn.burnRate(none, '2027-02-10')));
  const s = make(0, 2400); Burn.setCalories(s, 2200, '2027-02-10'); assert.deepEqual(s.blocks.map((b) => b.targets.kcal), [2400, 2200], 'a finished block keeps its own'); assert.equal(s.blocks[1].targets.p, 180); assert.equal(Burn.burnRate(s, '2027-02-11').wait, 13);
});
test('evening out: extra arm lifts on the back day become back lifts, and a balanced plan is left alone', () => {
  const s = normalise({}); T.ensurePrograms(s, PROGRAM_TEMPLATES); const p = s.programs.my4week, was = JSON.stringify(p), r = Even.evenOut(s, p.days);
  assert.equal(JSON.stringify(p), was, 'nothing changes yet'); assert.equal(r.changes.length, 6);
  const day = r.days[3]; assert.deepEqual(day.exercises.map((e) => e.name).slice(0, 4), ['Barbell Deadlift', 'Barbell Bent-Over Row', 'Wide-Grip Lat Pulldown', 'Seated Cable Rows']); assert.equal(day.exercises.length, p.days[3].exercises.length); assert.deepEqual([day.exercises[2].sets, day.exercises[2].reps], [3, '8–10']);
  const week = (days) => Even.planBalance(s, days.slice(0, 4)).sets; assert.ok(week(p.days).Arms > week(p.days).Back * 1.3); assert.equal(week(r.days).Back - week(p.days).Back, 6);
  assert.equal(Even.evenOut(s, r.days).changes.length, 0, 'once is enough'); assert.equal(Even.evenOut(s, s.programs.mentzer_ab.days).changes.length, 0);
});

// ---- what to lift next
const N = await import('../js/next.js');
test('next weight: up, stay, down, after a break, and from a best lift', () => {
  const s = gym(); s.workouts = []; s.baselines = {}; s.bests = {};
  const day = (date, ...sets) => s.workouts.push({ id: date, date, at: `${date}T18:00:00Z`, programId: 'x', entries: [{ name: 'Bench Press', sets: sets.map(([kg, reps, wu]) => ({ kg, reps, ...(wu ? { wu } : {}) })) }] });
  const e = { name: 'Bench Press', sets: 3, reps: '6–8' }, go = (d = '2027-01-10', x = e) => { const n = N.nextLift(s, x, 'Bench Press', d); return n && [n.move, n.kg]; };
  assert.equal(go(), null);
  s.bests = { [T.historyKey(s, 'Bench Press')]: { name: 'Bench Press', sets: [{ kg: 100, reps: 3, date: '2026-12-26' }] } }; assert.deepEqual(go(), ['start', 77.5]);
  day('2027-01-01', [40, 5, true], [60, 8], [70, 8], [70, 7]); assert.deepEqual(go(), ['same', 70]);
  day('2027-01-04', [60, 8], [70, 8], [70, 9]); assert.deepEqual(go(), ['up', 72.5]);
  const n = N.nextLift(s, e, 'Bench Press', '2027-01-10'); assert.deepEqual([0, 1, 2, 3].map((i) => N.nextKg(n, i)), [60, 72.5, 72.5, 72.5], 'the build-up set stays');
  assert.deepEqual(go('2027-02-10'), ['same', 70], 'not after a long break');
  day('2027-01-11', [72.5, 5], [72.5, 5]); assert.deepEqual(go('2027-01-15'), ['same', 72.5]);
  day('2027-01-18', [72.5, 5], [72.5, 5]); assert.deepEqual(go('2027-01-20'), ['down', 70]);
  day('2027-01-21', [100, 2]); assert.deepEqual(go('2027-01-22'), ['down', 87.5], 'a heavy single day turns into a working weight');
  day('2027-01-23', [12, 8]); assert.deepEqual(go('2027-01-24'), ['up', 13], 'small steps for light weights');
  for (const x of [{ reps: '12, 10, 8' }, { reps: '30 m' }, { tech: TECHNIQUES[0].id }, { plan: [{ kg: 50, reps: '8' }, { kg: 60, reps: '8' }], reps: '8' }]) assert.equal(go('2027-01-24', { ...e, ...x }), null, JSON.stringify(x));
  assert.deepEqual(N.repRange('15/side'), [15, 15]);
  const p = gym(); p.workouts = []; p.programs = { x: { days: [{ exercises: [{ id: 'low', reps: '6–8' }, { id: 'high', reps: '10–12' }] }] } };
  const did = (exId, kg, reps) => { p.workouts = [{ id: 'a', date: '2027-01-08', at: '2027-01-08T18:00:00Z', programId: 'x', entries: [{ exId, name: 'Row', sets: [{ kg, reps }] }] }]; }, ask = (reps) => { const r = N.nextLift(p, { sets: 1, reps }, 'Row', '2027-01-12'); return [r.move, r.kg]; };
  did('low', 70, 8); assert.deepEqual(ask('10–12'), ['down', 62.5], 'a phase with more reps starts lighter'); did('high', 50, 12); assert.deepEqual(ask('6–8'), ['up', 55]);
  did('low', 70, 5); assert.deepEqual(ask('6–8'), ['same', 70]);
});

test('next time: each day of a routine builds on itself, and reps or seconds climb when there is no weight', () => {
  const s = gym(); s.workouts = []; s.programs = { x: { days: [{ exercises: [{ id: 'a', reps: '8–10' }, { id: 'b', reps: '6–8' }] }] } };
  const log = (date, exId, name, ...sets) => s.workouts.push({ id: date + exId, date, at: `${date}T18:00:00Z`, programId: 'x', entries: [{ exId, name, sets: sets.map(([kg, reps]) => ({ kg, reps })) }] });
  const ask = (id, name, reps, date) => N.nextLift(s, { id, name, sets: 3, reps }, name, date);
  let a = 100, b = 120;
  for (let w = 0; w < 6; w++) { // Leg Press twice a week, every set reaching the top
    const d1 = `2027-01-${String(1 + w * 4).padStart(2, '0')}`, d2 = `2027-01-${String(3 + w * 4).padStart(2, '0')}`;
    if (w) { assert.equal(ask('a', 'Leg Press', '8–10', d1).kg, a += 2.5); assert.equal(ask('b', 'Leg Press', '6–8', d2).kg, b += 2.5); }
    log(d1, 'a', 'Leg Press', [a, 10], [a, 10]); log(d2, 'b', 'Leg Press', [b, 8], [b, 8]);
  }
  log('2027-02-01', 'c', 'Row', [60, 8], [60, 7], [60, 6]);
  let n = ask('c', 'Row', '6–8', '2027-02-04'); assert.deepEqual([n.move, n.kg, n.reps, N.aimFor(n, 3)], ['same', 60, [8, 7, 7], 6]);
  log('2027-02-04', 'c', 'Row', [60, 8], [60, 8], [60, 8]); n = ask('c', 'Row', '6–8', '2027-02-08'); assert.deepEqual([n.move, n.kg, N.aimFor(n, 0)], ['up', 62.5, 6]);
  const free = (reps, ...sets) => { s.workouts = []; log('2027-02-01', 'd', 'Hold', ...sets.map((r) => [null, r])); const r = ask('d', 'Hold', reps, '2027-02-04'); return [r.move, r.aim]; };
  assert.deepEqual(free('10–15', 12, 10, 10), ['more', '12, 11, 10']); assert.deepEqual(free('10–15', 15, 15), ['harder', '2 × 10']); assert.deepEqual(free('10–15', 9, 12), ['more', '10, 12']);
  assert.deepEqual(free('45 s', 45, 45), ['more', '50, 45 s']); assert.deepEqual(free('30–60 s', 60, 58), ['more', '2 × 60 s']); assert.deepEqual(free('to failure', 20, 14), ['more', '20, 15']);
  assert.equal(ask('d', 'Hold', '10–15', '2027-03-20').move, 'same', 'a long break'); assert.equal(ask('z', 'Never done', '10–15', '2027-02-04'), null);
  assert.deepEqual([N.timeRange('45 s'), N.timeRange('30–45 s/side'), N.timeRange('8'), N.repRange('8 each way')], [[45, 60], [30, 45], null, [8, 8]]);
});

test('cardio: unticking a day takes off only what the tick stood for', async () => {
  const W = await import('../js/week.js'), s = gym(), x = (id, date, mins, fasted = true) => ({ id, date, mins, fasted, kind: 'Walk' });
  s.cardio = [x('a', '2027-01-04', 30), x('b', '2027-01-04', 15), x('c', '2027-01-04', 40, false), x('d', '2027-01-05', 30)];
  assert.deepEqual(W.untickCardio(s, '2027-01-04', 30).map((i) => i.id), ['a']); assert.deepEqual(s.cardio.map((i) => i.id), ['b', 'c', 'd']);
});

// ---- weekly balance
const Bal = await import('../js/balance.js');
const week = (list, date = '2026-12-09') => ({ ...gym(), workouts: [{ id: 'b', date, at: `${date}T18:00:00.000Z`, entries: list.map(([name, n, wu = 0]) => ({ name, sets: [...Array(wu).fill({ kg: 20, reps: 10, wu: true }), ...Array(n).fill({ kg: 50, reps: 8 }), { kg: null, reps: null }] })) }] });
test('balance: exercises land in the right group, and an unknown one is not guessed', () => {
  const g = (n) => Bal.groupFor(gym(), n), want = {
    Chest: ['Reverse Grip Bench Press', 'Pec dec', 'Incline Dumbbell Flyes - With A Twist', '2x Dumbbell Pullover into Chest Press', 'Dips - Chest Version', 'Iso-lateral chest press'],
    Back: ['Barbell Deadlift', 'Seated row', 'Shrugs', 'Lat pulldown', 'Pull-ups', 'Iso-lateral row'], Shoulders: ['Barbell Upright Row', 'Arnold Press', 'Cable Face Pull', 'Seated Dumbbell Laterals', 'Reverse flyes'],
    Legs: ['Leg press', 'Lying Leg Curl', 'Hip adduction', 'Kettlebell Swing', 'Romanian Deadlift', 'Standing Calf Raise'], Arms: ['Close Grip Bench Press', 'Lat Machine Tricep Pulldown', 'Zottman Curl', 'Skull Crusher'], Core: ['Bench leg raises', 'Barbell plate side twists', 'Plank'], '': ['Atlas Stones', 'Mystery move'],
  };
  for (const [k, names] of Object.entries(want)) for (const n of names) assert.equal(g(n), k, n);
  const s = gym(); s.muscleGroups = { [Library.exKey('Mystery move')]: 'Back' }; assert.equal(Bal.groupFor(s, 'mystery Move'), 'Back');
});
test('balance: counts hard sets in the week only', () => {
  const s = week([['Seated row', 4, 2], ['Mystery move', 3]]); s.workouts.push({ ...s.workouts[0], id: 'z', date: '2026-12-14' });
  const b = Bal.weekBalance(s, '2026-12-13');
  assert.deepEqual([b.from, b.to, b.sessions, b.sets.Back, b.total, b.unknown.length], ['2026-12-07', '2026-12-13', 1, 4, 4, 1]);
  assert.deepEqual(Bal.countedIn(s, '2026-12-09').map((x) => [x.name, x.group, x.sets]), [['Mystery move', '', 3], ['Seated row', 'Back', 4]]);
});
test('balance: warns about too many arms or too little of a big muscle, and not too soon', () => {
  const say = (list, d) => Bal.balanceNow(week(list), d);
  assert.equal(say([['Curl', 12], ['Leg press', 10], ['Bench press', 3]], '2026-12-09'), 'Arm-heavy: 48% of your sets this week were arms. There were none for back.');
  assert.equal(say([['Curl', 19]], '2026-12-13'), '', 'too few sets to judge');
  const thin = [['Bench press', 12], ['Leg press', 15], ['Curl', 12], ['Shrugs', 3]];
  assert.equal(say(thin, '2026-12-09'), '', 'back day may still be coming');
  assert.equal(say(thin, '2026-12-13'), 'Only 3 sets for back this week.');
  assert.equal(say(thin, '2026-12-15'), 'Only 3 sets for back last week.');
  assert.equal(say([['Bench press', 12], ['Leg press', 15], ['Seated row', 12], ['Curl', 12]], '2026-12-13'), '');
});

// ---- saved videos
const V = await import('../js/videos.js');
const rows = [
  { name: 'Cable Row', status: 'identified', primary_muscle: 'back', equipment: ['cable rope / smith'], how_to_perform: 'Pull.', protocol_from_description: [], listed_movements: [], source_url: 'https://facebook.com/reel/1000001/', source_title: 'Rows!' },
  { name: 'Arm Workout (see source video)', status: 'partially identified', primary_muscle: 'arms (biceps/triceps)', equipment: ['varies'], how_to_perform: 'General.', protocol_from_description: ['10 reps', '4 sets'], listed_movements: ['1. KB Curl', '2. Crunches: slow', 'biceps', 'Sit tall'], source_url: 'https://facebook.com/reel/1000002/', source_title: 'Arms' },
  { name: 'x', status: 'unidentified', primary_muscle: null, equipment: [], source_url: 'https://facebook.com/watch/?ref=saved&v=1000003', source_title: 'Watch' },
  { name: 'Dumbbell for sale', status: 'not-an-exercise (product)', source_url: 'fb://marketplace/1', source_title: 'Dumbbell for sale' },
  { name: 'Bad', status: 'identified', source_url: 'javascript:alert(1)', source_title: 'Bad' },
];
test('videos: a list loads without guessing, skips what is not a video, and adds nothing twice', () => {
  const { videos, skipped } = V.readVideos(JSON.stringify([...rows, rows[0]]));
  assert.deepEqual(videos.map((v) => [v.id, v.exercise, v.group, v.kit.join()]), [['fb-1000001', 'Cable Row', 'Back', 'Cable,Machine'], ['fb-1000002', '', 'Arms', ''], ['fb-1000003', '', 'Not sorted', '']]);
  assert.deepEqual(skipped, ['Dumbbell for sale', 'Bad']);
  assert.equal(videos[1].how, '', 'no general advice passed off as the video\'s');
  assert.equal(V.workoutText(videos[1]), 'KB Curl 4x10\nCrunches 4x10');
  const s = gym(); assert.deepEqual(V.addVideos(s, videos), { added: 3, updated: 0 });
  s.videos[1].exercise = 'Mine'; assert.equal(V.addVideos(s, V.readVideos(JSON.stringify(rows)).videos).added, 0); assert.equal(s.videos[1].exercise, 'Mine');
  assert.ok(V.readVideos('{').error); assert.ok(V.readVideos('[]').error); assert.ok(V.readVideos('{"kind":"iron-eggs-backup"}').error);
});
test('videos: search, filters and order', () => {
  const { videos } = V.readVideos(JSON.stringify(rows)); videos[2].star = true;
  const ids = (o) => V.findVideos(videos, o).map((v) => v.id.slice(-1)).join('');
  assert.deepEqual([ids({}), ids({ q: 'cable row' }), ids({ q: 'curl' }), ids({ group: 'Arms' }), ids({ kit: 'Machine' }), ids({ show: 'ready' }), ids({ q: 'zzz' })], ['312', '1', '2', '2', '1', '12', '']);
});
const LINKED = { source_videos: [{ id: 1, url: 'https://facebook.com/reel/1000001/', creator: 'Made Up', source_type: 'multi-exercise workout', summary: 'Two moves', needs_review: true, review_reason: 'Second one unclear' }, { id: 2, url: 'https://facebook.com/reel/1000002/', summary: 'One guess', source_type: 'single-exercise' }, { id: 3, url: 'https://facebook.com/reel/1000003/', summary: 'A sure one', source_type: 'single-exercise' }, { id: 4, url: 'https://facebook.com/reel/1000009/', summary: 'Pep talk', source_type: 'motivational' }],
  exercises: [{ slug: 'a', name: 'Cable Row', primary_muscle: 'back', equipment: ['cable machine'], how_to: 'Row.' }, { slug: 'b', name: 'Odd Curl', primary_muscle: 'biceps', equipment: [] }],
  video_exercises: [{ source_video_id: 1, exercise_slug: 'b', order: 2, protocol: null, confidence: 'low' }, { source_video_id: 1, exercise_slug: 'a', order: 1, protocol: '8-12 reps; 5 rounds; rest 60 seconds', confidence: 'high' }, { source_video_id: 2, exercise_slug: 'b', order: 1, confidence: 'low' }, { source_video_id: 3, exercise_slug: 'a', order: 1, protocol: '3 sets', confidence: 'high' }, { source_video_id: 3, exercise_slug: 'gone', confidence: 'high' }] };
test('videos: linked lists keep the order, never pass a guess off as a name, and keep your changes', () => {
  const { videos: [a, b, c, d] } = V.readVideos(JSON.stringify(LINKED));
  assert.deepEqual(a.moves.map((m) => [m.name, !!m.guess]), [['Cable Row', false], ['Odd Curl', true]]); assert.equal(V.workoutText(a), 'Cable Row 5x8-12');
  assert.deepEqual([b.exercise, b.maybe, V.usable(b)], ['', 'Odd Curl', false]); assert.deepEqual([c.exercise, c.check, c.says], ['Cable Row', undefined, ['3 sets']]); assert.equal(d.type, 'motivational');
  const s = gym(); V.addVideos(s, V.readVideos(JSON.stringify(rows)).videos);
  s.videos[0].star = true; Object.assign(s.videos[1], { exercise: 'Mine', how: '', group: 'Chest' });
  assert.deepEqual(V.addVideos(s, [a, b, c, d]), { added: 1, updated: 3 });
  assert.ok(s.videos[0].star); assert.equal(s.videos[0].moves.length, 2); assert.deepEqual([s.videos[1].exercise, s.videos[1].group], ['Mine', 'Chest']);
  assert.deepEqual(V.addVideos(s, V.readVideos(JSON.stringify(LINKED)).videos), { added: 0, updated: 0 });
  V.confirmVideo(b); assert.deepEqual([b.exercise, b.check, V.usable(b)], ['Odd Curl', undefined, true]);
  for (const [said, want] of [['4 x 25 reps; 10 seconds recovery', '4,25'], ['3-4 sets of 8-12 reps, rest 60-90 seconds; or 3-4 circuit rounds', '3,8-12'], ['6, 8 or 10 reps per movement', ','], ['Heavy; 100 reps in the demonstration', ','], ['5 sets', '5,'], ['4 x 30-second sequence', ',']]) assert.equal(Object.values(V.setsReps(said)).join(), want, said);
});
test('videos: links from pasted or shared text', () => {
  assert.equal(V.linkIn('Look (http://m.facebook.com/reel/123456789/?x=1#a), ok'), 'https://m.facebook.com/reel/123456789/?x=1');
  for (const t of ['', 'no link', 'javascript:alert(1)', 'ftp://a.b/c']) assert.equal(V.linkIn(t), '');
  assert.equal(V.videoFrom('https://www.facebook.com/reel/123456789/?s=1').id, V.videoFrom('https://facebook.com/reel/123456789').id);
  assert.equal(V.videoFrom('nope'), null);
});
test('videos are kept by a backup and by Start fresh', () => {
  const s = gym(); V.addVideos(s, V.readVideos(JSON.stringify(rows)).videos);
  assert.equal(R.startFresh(s, '2026-12-26', Meals).videos.length, 3);
  assert.equal(addMissing(gym(), s).added.videos, 3);
});

// ---- backup files
test('a backup file brings back the log and the photos byte for byte', async () => {
  const s = importLegacy(OLD(), NOW, Meals), bytes = new Uint8Array(70000).map((_, i) => (i * 7) % 256);
  const rec = { id: 'p1', date: '2026-12-01', pose: 'front', at: 'x', type: 'image/jpeg', blob: new Blob([bytes], { type: 'image/jpeg' }) };
  const r = K.readBackup(await (await K.makeBackup(s, [rec])).text(), NOW, Meals);
  assert.deepEqual(r.state, JSON.parse(JSON.stringify(s)));
  assert.deepEqual(new Uint8Array(await r.photos[0].blob.arrayBuffer()), bytes);
  assert.equal(r.photos[0].pose, 'front');
});
test('a backup from the current app restores, and a bad file is refused', () => {
  const r = K.readBackup(JSON.stringify({ kind: 'gym-fuel-backup', at: '', state: OLD() }), NOW, Meals);
  assert.ok(r.old); assert.equal(r.state.workouts.length, 2); assert.equal(r.state.blocks.length, 1);
  assert.match(K.readBackup('{"kind"', NOW, Meals).error, /can't be read/);
  assert.match(K.readBackup('{"kind":"x"}', NOW, Meals).error, /isn't/);
  assert.match(K.readBackup(JSON.stringify({ kind: 'iron-eggs-backup', state: { v: 9, settings: {} } }), NOW, Meals).error, /newer/);
});
test('no secret or token is written in the code', () => {
  for (const f of fs.readdirSync(new URL('../js/', import.meta.url))) {
    const t = fs.readFileSync(new URL(`../js/${f}`, import.meta.url), 'utf8');
    assert.doesNotMatch(t, /sk-ant-[\w-]{8}|AIza[\w-]{20}|GOCSPX|ya29\.|client_secret/, f);
  }
});

const Names = await import('../js/names.js'), Pick = await import('../js/custom.js');
test('names: typos and capitals are found, and real words are left alone', () => {
  const tidy = (n) => Names.tidyName(n).name;
  assert.equal(tidy('Reverse grip lat Machine triceo'), 'Reverse Grip Lat Machine Tricep');
  assert.equal(tidy('Pec dec'), 'Pec Deck'); assert.equal(tidy('dumbell shoulder pres'), 'Dumbbell Shoulder Press'); assert.equal(tidy('Bicpe curls'), 'Bicep Curls');
  for (const n of ['Tricep Pressdown (Elbows 180°)', '2x Dumbbell Pullover into Chest Press', 'Leaning Against the Wall Curls', 'RDL', 'Pec Deck / Flyes']) assert.equal(tidy(n), n);
  const names = [...JSON.parse(shared('exercises.json')).items.map((x) => x[1]), ...PROGRAM_TEMPLATES.flatMap((p) => p.days.flatMap((d) => d.exercises.map((e) => e.name)))];
  assert.deepEqual(names.filter((n) => Names.tidyName(n).spelt), [], 'no library or programme name is called a typo');
});
test('names: fixing keeps every set and best lift, joins the same exercise, and splits opposite moves', () => {
  const s = normalise({ settings: {} }), day = (id, name, kg) => ({ id, date: `2026-11-0${id}`, at: `2026-11-0${id}T10:00:00.000Z`, entries: [{ name, sets: [{ kg, reps: 8 }] }] });
  s.workouts = [day('1', 'Machine triceo', 50), day('2', 'Machine Tricep', 60), day('3', 'Lat bicep curl', 40), day('4', 'Dumbbell tricep extension', 15)];
  s.exAliases = { 'machine tricep': 'machine triceo', 'dumbbell tricep extension': 'lat bicep curl' };
  s.bests = { 'machine triceo': { name: 'Machine triceo', sets: [{ kg: 70, reps: 3, date: '2026-10-01' }] } }; s.settings.restByName = { 'machine triceo': 120 };
  const drafts = { 'a|b': { x: { swap: { name: 'Machine triceo' } } } };
  assert.deepEqual(Names.mixedUp(s, drafts).map((p) => p.key), ['dumbbell tricep extension']);
  Names.fixNames(s, drafts, Names.nameFixes(s, drafts), ['dumbbell tricep extension']);
  const m = T.maximums(s);
  assert.deepEqual(Object.fromEntries(Object.entries(m).map(([k, r]) => [k, r.bestKg])), { 'machine tricep': 70, 'lat bicep curl': 40, 'dumbbell tricep extension': 15 });
  assert.equal(s.workouts.length, 4); assert.deepEqual(s.exAliases, {}); assert.equal(s.settings.restByName['machine tricep'], 120); assert.equal(drafts['a|b'].x.swap.name, 'Machine Tricep');
  assert.deepEqual(Names.nameFixes(s, drafts), []);
});
test('an exercise put off goes last, and a past session becomes a workout', () => {
  const d = { exercises: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] };
  assert.deepEqual(T.todaysList(d, { _later: ['a', 'gone'], _once: [{ id: 'z', afterId: 'b' }] }).map((e) => e.id), ['b', 'z', 'c', 'a']);
  const w = Pick.fromSession({ dayName: 'Legs', entries: [{ name: 'Squat', sets: [{ kg: 60, reps: 5, wu: true }, { kg: 100, reps: 8 }, { kg: 110, reps: 6 }] }, { name: 'Notes only', sets: [] }] });
  assert.equal(w.name, 'Legs'); assert.equal(w.exercises.length, 1); assert.deepEqual(w.exercises[0].plan.map((x) => [Number(x.kg), x.reps]), [[100, '8'], [110, '6']]);
});

const G = await import('../js/garmin.js');
// Words as the reader gives them: [text, left, top, height]. Widths follow the letters.
const screen = (...ws) => ws.map(([t, x0, y0, h = 40]) => ({ t, x0, y0, x1: x0 + t.length * h * 0.55, y1: y0 + h }));
const got = (...ws) => { const { date, steps, sleepMin, rhr } = G.readScreen(screen(...ws), '2026-12-26'); return [date, steps, sleepMin, rhr]; };
test('garmin: side-by-side cards give each number to its own title, and goals, averages and calories are left out', () => {
  assert.deepEqual(got(['Today', 460, 120],
    ['Steps', 70, 570], ['Sleep', 590, 570], ['12,846', 70, 640, 60], ['6h', 590, 640, 60], ['48m', 680, 640, 60], ['Goal:', 70, 740, 30], ['15,000', 170, 740, 30], ['Score', 590, 740, 30], ['78', 690, 740, 30],
    ['Resting', 70, 880], ['Heart', 240, 880], ['Rate', 360, 880], ['Stress', 590, 880], ['53', 70, 950, 60], ['bpm', 150, 950, 60], ['31', 590, 950, 60], ['7d', 70, 1050, 30], ['Avg', 115, 1050, 30], ['55', 175, 1050, 30], ['bpm', 215, 1050, 30],
    ['Calories', 70, 1200], ['4,682', 70, 1260, 60]), ['2026-12-26', 12846, 408, 53]);
  assert.deepEqual(got(['Calories', 70, 100], ['4,682', 70, 160, 60], ['Stress', 590, 100], ['31', 590, 160, 60]), [null, null, null, null], 'nothing is guessed');
  assert.deepEqual(got(['Steps', 70, 100], ['Calories', 70, 160], ['4,682', 70, 220, 60]), [null, null, null, null], 'a number under another title isn\'t taken');
});
test('garmin: detail pages, dates, and a letter read for a digit', () => {
  assert.deepEqual(got(['Tue,', 400, 60], ['Dec', 500, 60], ['22', 580, 60], ['16,859', 400, 300, 90], ['steps', 480, 410]), ['2026-12-22', 16859, null, null]);
  assert.deepEqual(got(['Sleep', 480, 60], ['Yesterday', 440, 130], ['Duration', 70, 500], ['7h', 70, 560, 60], ['31m', 160, 560, 60], ['Deep', 70, 800], ['1h', 70, 860, 60], ['12m', 160, 860, 60], ['REM', 590, 800], ['1h', 590, 860, 60], ['59m', 680, 860, 60], ['Need', 70, 1100], ['8h', 70, 1160, 60], ['10m', 160, 1160, 60]), ['2026-12-25', null, 451, null]);
  assert.deepEqual(got(['Sleep', 70, 100], ['Sh', 70, 160, 60], ['22m', 160, 160, 60]), [null, null, 322, null]);
  assert.deepEqual(got(['Sleep', 70, 100], ['Th', 70, 160, 60], ['22m', 160, 160, 60]), [null, null, null, null], '1 or 7: left to be typed');
  assert.equal(G.dateOn([{ s: '30 dec' }], '2027-01-02'), '2026-12-30'); assert.equal(G.dateOn([{ s: '31 feb 2026' }], '2027-01-02'), null);
});
test('garmin: a second picture adds to the day, other readings stay, and the advice needs a week of history', () => {
  const s = normalise({ settings: {}, garmin: [{ id: 'g', date: '2026-12-26', hrv: 48, steps: null, sleepMin: null, rhr: null }] });
  for (const r of G.joinDays([{ date: null, steps: 4000, sleepMin: 400, rhr: null }, { date: '2026-12-26', steps: 9000, sleepMin: null, rhr: 58 }], '2026-12-26')) G.saveDay(s, r.date, r);
  const g = s.garmin[0]; assert.deepEqual([s.garmin.length, g.hrv, g.steps, g.sleepMin, g.rhr], [1, 48, 9000, 400, 58]);
  assert.equal(G.recovery(s, '2026-12-26').easy, false, 'no usual yet');
  for (let i = 1; i <= 7; i++) G.saveDay(s, addDays('2026-12-26', -i), { rhr: 52 });
  assert.match(G.recovery(s, '2026-12-26').say, /^Resting heart rate 6 above/); G.saveDay(s, '2026-12-26', { sleepMin: 300 });
  assert.match(G.recovery(s, '2026-12-26').say, /^Under 6 hours of sleep, and resting heart rate 6/);
  G.saveDay(s, '2026-12-25', { steps: null, sleepMin: null, rhr: null }, true); assert.equal(G.dayRow(s, '2026-12-25'), null, 'an emptied day goes');
});

const Dy = await import('../js/dairy.js'), Pk = await import('../js/packet.js');
test('no dairy: words that only look like dairy pass, and a packet is never called clear without a list', () => {
  for (const x of ['Coconut milk', 'Peanut butter, cocoa butter', 'butter beans', 'cream of tartar', 'Butternut squash', 'Oat milk', '6 eggs and 250 g steak', 'dairy-free cheese style slices'.replace('cheese style ', '')]) assert.equal(Dy.dairyWord(x), '', x);
  for (const [x, w] of [['Skyr', 'skyr'], ['Milk chocolate', 'milk'], ['skimmed MILK powder', 'milk'], ['Buttermilk', 'buttermilk'], ['Greek yoghurt', 'yoghurt'], ['whey powder', 'whey']]) assert.equal(Dy.dairyWord(x), w);
  const m = (ingredients_text, more = {}) => Dy.milkIn({ ingredients_text, ...more });
  assert.equal(m('Wheat, sugar', { allergens_tags: ['en:gluten', 'en:milk'] }), 'yes'); assert.equal(m('Wheat flour, milk powder, salt, may contain nuts'), 'yes');
  assert.equal(m('Beef, salt. May contain milk and nuts.'), 'traces'); assert.equal(m('Beef, salt', { traces_tags: ['en:milk'] }), 'traces'); assert.equal(m('Beef, salt'), 'no');
  assert.equal(m(''), 'unknown'); assert.equal(m('', { allergens_tags: [] }), 'unknown'); assert.equal(m('', { labels_tags: ['en:vegan'] }), 'no'); assert.equal(Dy.milkIn(null), 'unknown');
});
test('no dairy: recipes are swapped or hidden, plans avoid them, and nothing changes before the first day', () => {
  const s = normalise({ settings: {}, chains: [{ id: 'weed', name: 'No weed', since: '2026-07-07', type: 'tap' }] }), made = Dy.setNoDairy(s, true, '2026-12-28');
  assert.deepEqual([made.since, s.chains.length, Dy.noDairyOn(s, '2026-12-31'), Dy.noDairyOn(s, '2027-01-01')], ['2027-01-01', 2, false, true]);
  const own = normalise({ settings: {}, chains: [{ id: 'x', name: 'No cows milk', since: '2027-01-03', type: 'tap' }] }); assert.equal(Dy.setNoDairy(own, true, '2026-12-28'), null); assert.deepEqual([own.settings.noDairy, own.chains.length], ['2027-01-03', 1], 'uses the chain already there');
  const all = Rec.recipes(true), offered = Rec.findRecipes(all), full = Rec.recipes();
  assert.equal(all.length, full.length, 'an old plan can still show what it holds'); assert.equal(offered.length, full.length - 9);
  for (const r of offered) assert.equal(Dy.dairyWord([r.name, r.note, ...r.steps, ...r.lines.map((l) => l.name)].join('. ')), '', r.name);
  assert.ok(full.some((r) => r.lines.some((l) => l.id === 'butter')), 'the usual list is untouched');
  const bad = new Set(all.filter((r) => r.dairy).map((r) => r.id));
  for (const style of ['gironda', 'dolce']) for (let i = 0; i < 12; i++) { const p = Day.planDay(normalise({ settings: {} }), '2027-01-05', { style, n: 4, targets: { kcal: 2400, p: 180 }, all }); assert.ok(p.meals.every((m) => !bad.has(m.recipe))); }
});
test('dripping on the plate counts, and a food is weighed against what is left of the day', () => {
  assert.equal(B.plate({ meat: 'steak', amount: 250, eggs: 6, fat: 15 }).kcal, 1015); assert.equal(B.plateName({ meat: 'steak', amount: 250, eggs: 6, fat: 15 }), '250 g steak + 6 eggs + 15 g dripping');
  assert.deepEqual(Pk.inTheDay({ kcal: 60, p: 11, c: 4, f: 0.2 }, 150, 80), { kcal: 90, p: 16.5, c: 6, f: 0.3, left: -10 });
});

const Wk = await import('../js/workouts.js');
test('ready-made workouts: every exercise is known, none is saved until used, and a one-off keeps your programme', () => {
  const s = normalise({ settings: {} }); T.ensurePrograms(s, PROGRAM_TEMPLATES);
  const before = Object.keys(s.programs).length, all = Wk.shelf(s, T.activeProgram(s)), ready = all.filter((p) => p.family === 'ready');
  assert.equal(Object.keys(s.programs).length, before); assert.equal(all[0].id, 'my4week'); assert.equal(new Set(all.map((p) => p.id)).size, all.length);
  assert.equal(ready.length, Wk.READY.length); const ids = ready.flatMap((p) => p.days.flatMap((d) => [d.id, ...d.exercises.map((e) => e.id)])); assert.equal(new Set(ids).size, ids.length);
  for (const p of ready) for (const d of p.days) {
    for (const e of d.exercises) { assert.ok(Bal.groupFor(s, e.name), `${e.name} has a muscle group`); assert.deepEqual(Names.tidyName(e.name), { name: e.name, spelt: false }); assert.ok([60, 90, 120, 180].includes(e.rest), e.name); }
    const z = Wk.sizeUp(s, d); assert.ok(z.sets > 0 && z.mins >= 10 && z.mins <= 90, `${p.name}, ${d.name}: ${z.mins} min`);
  }
  assert.ok(Wk.sizeUp(s, ready.find((p) => p.id === 'r-short').days[0]).mins <= 30);
  const sheet = Object.fromEntries(ready.map((p) => [p.id, p.days.map((d) => d.exercises.reduce((a, e) => a + e.sets, 0))]));
  assert.deepEqual([sheet['r-olympia'], sheet['r-monster'], sheet['r-shock'], sheet['r-shred']], [[29, 29, 29, 29], [25, 29, 26, 21, 28, 23], [28, 28, 25, 24, 27, 27, 16], [23, 24, 28, 28, 22, 20, 12]], 'sets as written on the pictures');
  assert.equal(ready.find((p) => p.id === 'r-shred').days[6].finish.mins, 30);
  Wk.keep(s, 'r-phul'); assert.equal(T.activeProgram(s).id, 'my4week', 'doing one workout changes nothing else');
  s.settings.family = 'ready'; s.settings.active.ready = 'r-phul'; const p = T.activeProgram(s); assert.equal(p.id, 'r-phul'); assert.equal(T.nextDay(s, p, '2027-01-04').name, 'Upper power');
  s.workouts.push({ id: 'w', date: '2027-01-04', at: '2027-01-04T10:00:00Z', programId: 'r-phul', dayId: p.days[3].id, entries: [] }); assert.equal(T.nextDay(s, p, '2027-01-05').name, 'Upper power');
  assert.equal(T.restSeconds(s, 'Bench Press', 180), 180); const list = Wk.shelf(s, p); list.slice(1).forEach((x, i) => { if (x.family === 'ready' && list[i].family === 'ready' && i > 0 && x.id !== 'r-park') assert.notEqual(Wk.colourOf(s, x.id), Wk.colourOf(s, list[i].id)); });
});

const Wq = await import('../js/week.js'), Imp = await import('../js/importer.js');
test('fasted cardio: whole weeks of 5 days, 30 minutes in one go, and a short first week', () => {
  const s = normalise({ settings: {}, chains: C.setupChains([], NOW) }); C.addCardioChain(s, '2026-12-30'); C.addCardioChain(s, '2026-12-30');
  const c = s.chains.filter((x) => x.type === 'cardio'); assert.deepEqual([c.length, c[0].since, s.chains.findIndex((x) => x.type === 'cardio')], [1, '2027-01-01', s.chains.findIndex((x) => x.type === 'gym') + 1]);
  const go = (d, mins = 30, fasted = true) => Wq.logCardio(s, d, { mins, kind: 'Walk', fasted }), st = (d) => C.chainStatus(c[0], s, d);
  go('2026-12-31'); go('2027-01-01'); assert.deepEqual([st('2027-01-01').done, st('2027-01-01').target], [1, 2], 'Fri to Sun of 5 a week is 2');
  go('2027-01-02'); assert.equal(st('2027-01-03').weeks, 1);
  go('2027-01-04'); go('2027-01-04'); go('2027-01-05', 20); go('2027-01-05', 15); go('2027-01-06', 60, false); assert.equal(st('2027-01-06').done, 1, 'twice in a day, too short and not fasted add nothing');
  for (const d of ['07', '08', '09', '10']) go(`2027-01-${d}`); assert.deepEqual([st('2027-01-10').weeks, st('2027-01-12').weeks, st('2027-01-18').weeks], [2, 2, 0]);
  assert.deepEqual(Wq.cardioLeft(s, '2027-01-12'), { need: 5, days: 6 });
  s.settings.cardioLast = { mins: 20, kind: 'Bike' }; assert.deepEqual(Wq.usualCardio(s), { kind: 'Bike', mins: 30 }, 'one tap never logs too little');
});
test('the plan: a day can change once or every week, move to another day, and survives a backup and a fresh start', () => {
  const s = normalise({ settings: {}, chains: C.setupChains([], NOW) }); C.addCardioChain(s, NOW); const names = (d) => Wq.itemsOn(s, d).map((x) => x.name);
  const w = Wq.weekView(s, '2027-01-04'); assert.deepEqual([w.cardio.planned, w.cardio.need, w.gym.planned, w.gym.need], [5, 5, 4, 4]); assert.deepEqual(s.week, {}, 'looking saves nothing');
  Wq.saveDay(s, '2027-01-04', [...Wq.itemsOn(s, '2027-01-04').map((x) => (x.type === 'gym' ? { ...x, to: 7 } : x)), { id: 'q', type: 'other', name: ' Meal prep ', time: '06:00' }, { id: 'e', type: 'other', name: ' ' }], false);
  assert.deepEqual([names('2027-01-04'), names('2027-01-10'), names('2027-01-11'), names('2027-01-17')], [['Meal prep', 'Fasted cardio'], ['Gym'], ['Fasted cardio', 'Gym'], []]);
  Wq.saveDay(s, '2027-01-13', [{ ...Wq.itemsOn(s, '2027-01-13')[0], mins: 45, to: 4 }], true); assert.deepEqual([names('2027-01-13'), names('2027-01-20'), names('2027-01-21')], [[], [], ['Gym', 'Fasted cardio']]);
  Wq.resetDay(s, '2027-01-04'); assert.deepEqual(names('2027-01-04'), ['Fasted cardio', 'Gym']);
  Wq.tickOther(s, '2027-01-04', 'q'); assert.ok(Wq.isDone(s, '2027-01-04', { id: 'q', type: 'other' })); Wq.logCardio(s, '2027-01-04', { mins: 30, kind: 'Walk', fasted: false }); assert.ok(!Wq.isDone(s, '2027-01-04', { type: 'cardio', mins: 30 }));
  const r = Imp.addMissing(normalise({ settings: {} }), s); assert.deepEqual([r.state.week, r.state.cardio.length, r.state.planDays], [s.week, 1, s.planDays]);
  const f = R.startFresh(s, '2027-01-04', Meals); assert.deepEqual([f.week, f.cardio, f.planDays, f.chains.some((c) => c.type === 'cardio')], [s.week, [], {}, true]);
});
