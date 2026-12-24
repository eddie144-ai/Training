// Planned sets. An exercise can hold `plan`, one { kg, reps } a set, so a weight or a rep count can change from set to
// set. `sets` and `reps` are kept in step, so anything that only knows those two still works. No page code in here.
import { fmt, num } from './util.js';

const MOST = 20;
const count = (e) => Math.max(1, Math.min(MOST, Number(e.sets) || 1));
const same = (list) => list.every((x) => x === list[0]);
const clean = (x) => { const kg = num(x?.kg); return { kg: kg != null && kg >= 0 ? kg : null, reps: String(x?.reps ?? '').trim().slice(0, 12) }; };

// The sets of any exercise, including ones that only say "3" and "8–12", or "3" and "12/10/8".
export function planOf(e) {
  if (e.plan?.length) return e.plan;
  const n = count(e), each = String(e.reps ?? '').split(/[,/]/).map((r) => r.trim());
  return Array.from({ length: n }, (_, i) => ({ kg: null, reps: each.length === n ? each[i] : String(e.reps ?? '') }));
}
export function setPlan(e, plan) {
  e.plan = (plan.length ? plan : [{}]).slice(0, MOST).map(clean);
  e.sets = e.plan.length;
  const reps = e.plan.map((x) => x.reps);
  e.reps = same(reps) ? reps[0] : reps.map((r) => r || '–').join(', ');
  return e;
}
// The same sets with the weights taken off: they belong to the exercise they were written for.
export const withoutKg = (e) => (e.plan ? e.plan.map((x) => ({ ...x, kg: null })) : undefined);

// "3 × 8 at 60 kg", "12, 10, 8 at 60 kg", or "60 kg × 12, 70 kg × 8".
export function planText(e) {
  if (!e.plan?.length) return e.reps ? `${e.sets} × ${e.reps}` : `${e.sets} ${Number(e.sets) === 1 ? 'set' : 'sets'}`;
  const kgs = e.plan.map((x) => x.kg), reps = e.plan.map((x) => x.reps);
  if (!same(kgs)) return e.plan.map((x) => [x.kg != null ? `${fmt(x.kg)} kg` : '', x.reps].filter(Boolean).join(' × ') || '–').join(', ');
  const what = !same(reps) ? reps.map((r) => r || '–').join(', ') : reps[0] ? `${reps.length} × ${reps[0]}` : `${reps.length} ${reps.length === 1 ? 'set' : 'sets'}`;
  return kgs[0] != null ? `${what} at ${fmt(kgs[0])} kg` : what;
}
// What a planned set can fill in on the log: only plain numbers, never a range or "failure".
export const fillable = (x) => ({ kg: x?.kg != null ? fmt(x.kg) : null, reps: /^\d+$/.test(x?.reps || '') ? x.reps : null });
