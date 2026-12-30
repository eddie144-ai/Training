// Ready-made workouts to pick from. They stay out of your data until you do one or use its programme. No page code.
// Exercise lists follow each routine as it is commonly published; anything "in the style of" was put together for this app.
import { ensurePrograms } from './training.js';
import { MINE } from './custom.js';
import { planBalance } from './balance.js';
import { planOf } from './plan.js';

const day = (name, rest, ...list) => ({ name, exercises: list.map(([n, sets, reps, note = '', more = {}]) => ({ name: n, sets, reps, note, tech: '', ss: false, rest, ...more })) });
const P = (id, kind, name, source, about, ...days) => ({ id: `r-${id}`, family: 'ready', kind, name, source, about, days });

export const READY = [
  P('heavy', 'strength', 'Heavy Fours', 'Written for this app', 'Four days, one big lift a day in sets of 3 to 5, then lighter work to back it up. Stop each heavy set with a rep left in you.',
    day('Squat day', 180, ['Barbell Squat', 4, '3–5'], ['Romanian Deadlift', 3, '6–8'], ['Leg Press', 2, '8–10'], ['Standing Calf Raise', 3, '10–15'], ['Hanging Knee Raise', 3, '10–15']),
    day('Bench day', 180, ['Bench Press', 4, '3–5'], ['Barbell Bent-Over Row', 4, '6–8'], ['Incline Dumbbell Press', 3, '8–10'], ['Lateral Raise', 3, '12–15'], ['Lying Triceps Extension', 2, '10–12']),
    day('Deadlift day', 180, ['Barbell Deadlift', 3, '3–5'], ['Leg Press', 3, '6–8'], ['Lying Leg Curl', 3, '8–12'], ['Lat Pulldown', 3, '8–10'], ['Plank', 3, '30–60 s']),
    day('Press day', 180, ['Overhead Press', 4, '3–5'], ['Chin-Up', 4, '5–8', 'Use the assisted machine if you need it'], ['Flat-Bench Dumbbell Press', 3, '8–10'], ['One-Arm Dumbbell Row', 3, '8–10'], ['Barbell Curl', 2, '8–12'])),
  P('phul', 'strength', 'PHUL: Power and Size', 'Commonly published as Power Hypertrophy Upper Lower', 'Four days. Two heavy, two for size, so everything is trained twice a week.',
    day('Upper power', 180, ['Bench Press', 3, '3–5'], ['Incline Dumbbell Press', 3, '6–10'], ['Barbell Bent-Over Row', 3, '3–5'], ['Lat Pulldown', 3, '6–10'], ['Overhead Press', 2, '5–8'], ['Barbell Curl', 2, '6–10'], ['Lying Triceps Extension', 2, '6–10']),
    day('Lower power', 180, ['Barbell Squat', 3, '3–5'], ['Barbell Deadlift', 3, '3–5'], ['Leg Press', 3, '10–15'], ['Lying Leg Curl', 3, '6–10'], ['Standing Calf Raise', 4, '6–10']),
    day('Upper size', 90, ['Incline Barbell Press', 3, '8–12'], ['Dumbbell Flye', 3, '8–12'], ['Seated Cable Row', 3, '8–12'], ['One-Arm Dumbbell Row', 3, '8–12'], ['Lateral Raise', 3, '8–12'], ['Incline Dumbbell Curl', 3, '8–12'], ['Cable Tricep Pressdown', 3, '8–12']),
    day('Lower size', 90, ['Front Squat', 3, '8–12'], ['Barbell Lunge', 3, '8–12'], ['Leg Extension', 3, '10–15'], ['Lying Leg Curl', 3, '10–15'], ['Seated Calf Raise', 3, '8–12'], ['Leg Press Calf Raise', 3, '8–12'])),
  P('park', 'strength', 'Reg Park 5 × 5', 'Phase One, from his 1960 manual as commonly reported', 'One session, three times a week with a day off between. Two lighter sets, then three at the same weight. Hard on the back: start light.',
    day('5 × 5 full body', 180, ['45 Degree Back Extension', 3, '10'], ['Barbell Squat', 5, '5', 'First 2 sets lighter'], ['Bench Press', 5, '5', 'First 2 sets lighter'], ['Barbell Deadlift', 5, '5', 'First 2 sets lighter'])),
  P('golden', 'size', 'Arnold\'s Golden Six', 'As commonly published', 'Six exercises, the whole body, three times a week. When you reach 13 reps on the first set, add 2.5 kg.',
    day('Golden Six', 90, ['Barbell Squat', 4, '10', '', { rest: 120 }], ['Bench Press', 3, '10', 'Wide grip'], ['Chin-Up', 3, 'to failure'], ['Overhead Press', 4, '10', 'His was behind the neck. In front is easier on the shoulders'], ['Barbell Curl', 3, '10'], ['Bent-Knee Sit-Up', 3, 'to failure'])),
  P('gironda', 'size', 'Gironda 8 × 8', 'In the style of Vince Gironda', 'Eight sets of eight with very short rests. He used about 30 seconds; build down to that from 60. Go much lighter than usual. Not for your first weeks back.',
    day('Chest and triceps', 60, ['Weighted Dip', 8, '8', 'Lean forward. Bodyweight is enough at first'], ['Incline Dumbbell Press', 8, '8'], ['Lying Triceps Extension', 8, '8']),
    day('Back and biceps', 60, ['Lat Pulldown', 8, '8', 'Pull to the chest'], ['Seated Cable Row', 8, '8'], ['Drag Curls', 8, '8']),
    day('Legs', 60, ['Hack Squat', 8, '8'], ['Lying Leg Curl', 8, '8'], ['Standing Calf Raise', 8, '15–20']),
    day('Shoulders', 60, ['Lateral Raise', 8, '8'], ['Bent-Over Lateral Raise', 8, '8'], ['Overhead Dumbbell Press', 8, '8'])),
  P('ppl', 'size', 'Push, Pull, Legs', 'A standard three-way split', 'Three sessions that don\'t overlap. Do each once a week, or go round again on a fourth day.',
    day('Push', 120, ['Bench Press', 4, '6–8'], ['Overhead Dumbbell Press', 3, '8–10'], ['Incline Dumbbell Press', 3, '8–12'], ['Lateral Raise', 3, '12–15'], ['Cable Tricep Pressdown', 3, '10–12']),
    day('Pull', 120, ['Barbell Bent-Over Row', 4, '6–8'], ['Lat Pulldown', 3, '8–10'], ['Seated Cable Row', 3, '8–12'], ['Face Pull', 3, '12–15'], ['Hammer Curl', 3, '10–12']),
    day('Legs', 120, ['Barbell Squat', 4, '6–8'], ['Romanian Deadlift', 3, '8–10'], ['Leg Press', 3, '10–12'], ['Lying Leg Curl', 3, '10–12'], ['Standing Calf Raise', 4, '12–15'])),
  P('yates', 'hard', 'Blood and Guts', 'In the style of Dorian Yates', 'Two or three warm-up sets, then one all-out set of each exercise. Use a machine or a spotter for anything that could pin you.',
    day('Shoulders and triceps', 120, ['Smith Machine Overhead Press', 1, '6–8'], ['Lateral Raise', 1, '8–10'], ['Cable Lateral Raise', 1, '8–10'], ['Dumbbell Shrug', 1, '10–12'], ['Cable Tricep Pressdown', 1, '8–10'], ['Lying Triceps Extension', 1, '6–8']),
    day('Back', 120, ['Dumbbell Pullover', 1, '8–10'], ['Close-Grip Lat Pulldown', 1, '6–8'], ['Barbell Bent-Over Row', 1, '6–8'], ['Seated Cable Row', 1, '6–8'], ['Reverse Pec-Deck Flye', 1, '8–10'], ['Barbell Deadlift', 1, '6–8', 'Stop before your back rounds']),
    day('Chest and biceps', 120, ['Incline Barbell Press', 1, '6–8'], ['Machine Chest Press', 1, '6–8'], ['Dumbbell Flye', 1, '8–10'], ['Cable Crossover', 1, '10–12'], ['Incline Dumbbell Curl', 1, '6–8'], ['Barbell Curl', 1, '6–8']),
    day('Legs', 120, ['Leg Extension', 1, '10–15'], ['Leg Press', 1, '10–12'], ['Hack Squat', 1, '8–12'], ['Lying Leg Curl', 1, '8–10'], ['Romanian Deadlift', 1, '8–10'], ['Standing Calf Raise', 1, '10–12'])),
  P('swings', 'kettle', 'Swings and Get-Ups', 'In the style of Pavel Tsatsouline\'s Simple & Sinister', 'A hundred one-arm swings and ten get-ups. Learn both slowly before you go heavier: 16 to 24 kg is plenty to start the swings, and lighter for the get-ups.',
    day('Swings and get-ups', 60, ['Goblet Squat', 3, '5', 'Warm-up. Light, and sit deep'], ['One-Arm Kettlebell Swings', 10, '10', 'Change hands each set. Snap the hips, flat back'], ['Kettlebell Turkish Get-Up', 10, '1', 'Change sides each set. Slow, eyes on the bell'])),
  P('armor', 'kettle', 'Armor Building', 'Dan John\'s complex, as commonly published', 'Two kettlebells. One round is 2 cleans, 1 press and 3 front squats without putting them down. Rest as you need, then go again. Add a round when all five feel easy.',
    day('Armor building complex', 120, ['Two-Arm Kettlebell Clean', 5, '2', '', { ss: true }], ['Two-Arm Kettlebell Military Press', 5, '1', '', { ss: true }], ['Front Squats With Two Kettlebells', 5, '3', 'Then rest'])),
  P('onebell', 'kettle', 'One Kettlebell', 'Written for this app', 'The whole body with a single kettlebell, at home or in a corner of the gym. Do A and B on different days.',
    day('Kettlebell A', 90, ['Goblet Squat', 4, '8–12'], ['One-Arm Kettlebell Press', 4, '5–8/side'], ['One-Arm Kettlebell Row', 4, '8–12/side'], ['Kettlebell Swing', 5, '15'], ['Suitcase Carry', 3, '30 m/side', 'Stand tall. Don\'t lean']),
    day('Kettlebell B', 90, ['Kettlebell Romanian Deadlift', 4, '10–12'], ['One-Arm Kettlebell Floor Press', 4, '8–12/side'], ['Kettlebell Reverse Lunge', 3, '8/side'], ['One-Arm Kettlebell Clean', 4, '6/side'], ['Kettlebell Halo', 2, '8 each way'])),
  P('bellfinish', 'kettle', 'Kettlebell Finishers', 'Written for this app', 'Ten to twenty minutes after weights, or on a day off. Skip the swings the day before deadlifts.',
    day('Swing finisher', 60, ['Kettlebell Swing', 8, '15', 'Stop if your back starts doing the work']),
    day('Bell and core', 60, ['Kettlebell Turkish Get-Up', 4, '1/side'], ['Kettlebell Windmill', 3, '5/side', 'Light'], ['Suitcase Carry', 3, '30 m/side'])),
  P('short', 'quick', 'Half an Hour', 'Written for this app', 'For days when it\'s this or nothing. Pairs marked superset go back to back.',
    day('Upper body', 60, ['Bench Press', 3, '6–10', '', { ss: true }], ['Seated Cable Row', 3, '8–12'], ['Overhead Dumbbell Press', 2, '8–12', '', { ss: true }], ['Lat Pulldown', 2, '8–12']),
    day('Lower body', 60, ['Leg Press', 3, '8–12'], ['Romanian Deadlift', 3, '8–10'], ['Standing Calf Raise', 2, '12–15', '', { ss: true }], ['Hanging Knee Raise', 2, '10–15']),
    day('Full body machines', 60, ['Leg Press', 3, '10–12'], ['Machine Chest Press', 3, '8–12', '', { ss: true }], ['Seated Cable Row', 3, '8–12'], ['Lying Leg Curl', 2, '10–12'])),
  P('dumbbell', 'quick', 'Dumbbells Only', 'Written for this app', 'A pair of dumbbells and a bench. Good for a hotel gym or a packed one.',
    day('Dumbbell A', 90, ['Goblet Squat', 4, '8–12'], ['Flat-Bench Dumbbell Press', 4, '8–12'], ['One-Arm Dumbbell Row', 4, '8–12'], ['Lateral Raise', 3, '12–15'], ['Hammer Curl', 2, '10–12']),
    day('Dumbbell B', 90, ['Dumbbell Romanian Deadlift', 4, '8–12'], ['Overhead Dumbbell Press', 4, '8–10'], ['Dumbbell Lunge', 3, '10/side'], ['Dumbbell Pullover', 3, '10–12'], ['Dumbbell Triceps Extension', 2, '10–12'])),
  P('nokit', 'quick', 'No Equipment', 'Written for this app', 'A floor and a sturdy chair. Leave a rep or two in hand on every set.',
    day('Hotel room', 60, ['Push-Up', 4, '8–20'], ['Bodyweight Squat', 4, '15–25'], ['Glute Bridge', 3, '15–20'], ['Reverse Lunge', 3, '10/side'], ['Plank', 3, '30–60 s'])),
  P('extras', 'quick', 'Short Extras', 'Written for this app', 'Ten to twenty minutes on something that gets missed. Do one after a main workout.',
    day('Back catch-up', 90, ['Lat Pulldown', 3, '8–12'], ['Seated Cable Row', 3, '8–12'], ['Face Pull', 2, '12–15']),
    day('Core', 60, ['Hanging Knee Raise', 3, '10–15'], ['Cable Crunch', 3, '10–15'], ['Side Plank', 2, '30–45 s/side']),
    day('Calves', 60, ['Standing Calf Raise', 4, '10–15'], ['Seated Calf Raise', 3, '12–20'])),
];
export const KINDS = { mine: 'Mine', strength: 'Strength', size: 'Size', hard: 'One hard set', kettle: 'Kettlebell', quick: 'Quick or away' };
export const kindOf = (p) => p.kind || (p.id === MINE ? 'mine' : p.family === 'hit' ? 'hard' : 'size');

// Everything on offer: the programme in use, then your own workouts, then the rest. A saved copy stands in for its original.
export function shelf(s, active) {
  const saved = Object.values(s.programs), rest = [...saved.filter((p) => p.family !== 'ready'), ...READY.map((r) => s.programs[r.id] || withIds(r))];
  const rank = (p) => (p.id === active?.id ? 0 : p.id === MINE ? 1 : 2);
  return rest.map((p, i) => [p, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([p]) => p);
}
const withIds = (r) => { const s = { programs: {} }; ensurePrograms(s, [r]); return s.programs[r.id]; };
// Copies a ready-made programme in the first time it's used.
export function keep(s, id) {
  const r = READY.find((x) => x.id === id);
  if (r && !s.programs[id]) ensurePrograms(s, [r]);
  return s.programs[id] || null;
}
// A colour for each programme, the same everywhere it's shown. Neighbours on the list always differ.
export const COLOURS = 8;
export function colourOf(s, id) {
  if (id === MINE) return 0;
  const i = [...Object.keys(s.programs).filter((k) => k !== MINE && !k.startsWith('r-')).sort(), ...READY.map((r) => r.id)].indexOf(id);
  return i < 0 ? 0 : 1 + (i % (COLOURS - 1));
}
// "Chest, Arms", how many sets, and about how long: 45 seconds a set, its rest, and a minute and a half to set up.
export function sizeUp(s, d) {
  const n = d.exercises.reduce((a, e) => a + planOf(e).length, 0), sec = d.exercises.reduce((a, e) => a + planOf(e).length * (45 + (e.ss ? 15 : e.rest || 90)) + 90, 0);
  const b = planBalance(s, [d]).sets, top = Object.entries(b).filter(([, x]) => x > 0 && x >= n * 0.15).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([g]) => g);
  return { exercises: d.exercises.length, sets: n, mins: Math.max(5, Math.round(sec / 300) * 5), groups: top };
}
