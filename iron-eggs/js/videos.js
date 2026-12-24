// Saved workout videos: links only, never the video itself. The list comes from a file or a pasted or shared link, and
// is kept in the log on the phone, not in this repo. No page code in here.
export const GROUPS = ['Arms', 'Shoulders', 'Back', 'Chest', 'Legs', 'Core', 'Full body', 'Not sorted'];
export const KIT = ['Kettlebell', 'Dumbbell', 'Barbell', 'Cable', 'Machine', 'Bodyweight'];
const clip = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const texts = (v, n, size) => (Array.isArray(v) ? v : []).map((x) => clip(x, size)).filter(Boolean).slice(0, n);

export function groupOf(muscle) {
  const m = String(muscle || '').toLowerCase();
  const hit = [[/bicep|tricep|arm/, 'Arms'], [/should|delt/, 'Shoulders'], [/back|lat|trap/, 'Back'], [/chest|pec/, 'Chest'], [/leg|glute|ham|quad|hip|cal[fv]/, 'Legs'], [/core|abs|abdom|oblique/, 'Core'], [/full/, 'Full body']].find(([re]) => re.test(m));
  return hit ? hit[1] : 'Not sorted';
}
const KITS = [[/kettle/, 'Kettlebell'], [/dumb/, 'Dumbbell'], [/barbell|ez-?bar/, 'Barbell'], [/cable/, 'Cable'], [/smith|machine/, 'Machine'], [/body/, 'Bodyweight']];
const kitOf = (list) => { const t = (Array.isArray(list) ? list : [list]).join(' ').toLowerCase(); return KITS.filter(([re]) => re.test(t)).map(([, k]) => k); };

// The first web address in some text, tidied. Only https, so nothing else can end up behind a button.
export function linkIn(text) {
  const raw = /https?:\/\/[^\s"'<>]+/i.exec(String(text || ''))?.[0];
  if (!raw) return '';
  try { const u = new URL(raw.replace(/[),.]+$/, '')); u.protocol = 'https:'; u.hash = ''; return u.href.slice(0, 500); } catch { return ''; }
}
export function videoId(url) {
  const m = /\/(?:reel|videos|watch)\/(?:[^?]*\/)?(\d{6,})/.exec(url) || /facebook\.com\/.*[?&]v=(\d{6,})/.exec(url);
  return m ? `fb-${m[1]}` : url.replace(/^https:\/\/(www\.|m\.)?/, '').replace(/\/$/, '');
}

// Exercises the description lists by name. Tips and muscle lists in the same field aren't exercises.
function movesOf(list) {
  const all = texts(list, 20, 160), out = [];
  for (const line of all) {
    const m = /^\d{1,2}[.)]\s+(.{3,})$/.exec(line), r = /^(\d{1,3}) reps (?!per\b)(.{3,})$/i.exec(line);
    if (m) out.push({ name: clip(m[1].split(/:\s/)[0].replace(/\.$/, ''), 80) }); else if (r) out.push({ name: clip(r[2], 80), reps: r[1] });
  }
  return out.slice(0, 12);
}
// The second kind of list: videos, exercises, and links between them in the order shown, each with how sure it is.
// A low-confidence name is a guess, so it's kept apart in `maybe` or marked `guess`, never used as the exercise.
function readLinked(d) {
  const ex = new Map(d.exercises.map((e) => [e?.slug, e])), by = new Map(), videos = [], skipped = [], seen = new Set();
  for (const l of d.video_exercises) if (ex.has(l?.exercise_slug)) by.set(l.source_video_id, [...(by.get(l.source_video_id) || []), l]);
  for (const x of d.source_videos) {
    const url = /^https?:/i.test(x?.url || '') ? linkIn(x.url) : '', id = url && videoId(url);
    if (!url) { skipped.push(clip(x?.summary, 80) || 'Unnamed entry'); continue; }
    if (seen.has(id)) continue;
    seen.add(id);
    const links = (by.get(x.id) || []).sort((a, b) => (a.order || 0) - (b.order || 0)).slice(0, 20), all = links.map((l) => ex.get(l.exercise_slug));
    const groups = all.map((e) => groupOf(e.primary_muscle)), group = groups.length ? groups.reduce((a, g) => (groups.filter((y) => y === g).length > groups.filter((y) => y === a).length ? g : a)) : 'Not sorted';
    const v = { id, url, title: clip(x.summary, 200) || 'Saved video', about: clip(x.summary, 200), by: clip(x.creator, 60), type: clip(x.source_type, 40), exercise: '', group, muscle: clip([...new Set(all.map((e) => e.primary_muscle))].join(', '), 80), kit: kitOf(all.flatMap((e) => e.equipment || [])), moves: [], says: [], how: '' };
    const shaky = x.needs_review || links.some((l) => l.confidence !== 'high');
    if (shaky) v.check = clip(x.review_reason, 240) || 'Some of this was worked out from the picture.';
    if (links.length === 1) {
      const name = clip(all[0].name, 80);
      if (links[0].confidence === 'low') v.maybe = name; else v.exercise = name;
      v.how = clip(all[0].how_to, 500); v.says = links[0].protocol ? [clip(links[0].protocol, 120)] : [];
    } else v.moves = links.map((l, i) => ({ name: clip(all[i].name, 80), said: clip(l.protocol, 120), how: clip(all[i].how_to, 500), ...(l.confidence === 'low' ? { guess: true } : {}) }));
    videos.push(v);
  }
  return { videos, skipped };
}
// { videos, skipped } or { error }. Anything that isn't a video link, such as a saved product, is skipped and counted.
export function readVideos(text) {
  let d;
  try { d = JSON.parse(text); } catch { return { error: 'That file can\'t be read. Pick the JSON one.' }; }
  if (Array.isArray(d?.source_videos) && Array.isArray(d.exercises) && Array.isArray(d.video_exercises)) return readLinked(d);
  const rows = Array.isArray(d) ? d : Array.isArray(d?.exercises) ? d.exercises : null;
  if (!rows?.some((x) => x?.source_url)) return { error: 'That isn\'t a list of saved videos.' };
  const seen = new Set(), videos = [], skipped = [];
  for (const x of rows) {
    const url = /^https?:/i.test(x?.source_url || '') ? linkIn(x.source_url) : '', id = url && videoId(url);
    if (!url || /not-an-exercise/i.test(x.status || '')) { skipped.push(clip(x?.source_title || x?.name, 80) || 'Unnamed entry'); continue; }
    if (seen.has(id)) continue;
    seen.add(id);
    const known = /^identified/i.test(x.status || '');
    videos.push({
      id, url, title: clip(x.source_title || x.name, 200), exercise: known ? clip(x.name, 80) : '', group: groupOf(x.primary_muscle), muscle: clip(x.primary_muscle, 40),
      kit: kitOf(x.equipment), moves: movesOf(x.listed_movements), says: texts(x.protocol_from_description, 6, 40), how: known ? clip(x.how_to_perform, 500) : '',
    });
  }
  return { videos, skipped };
}
// Adds the ones not here yet, and fills in what a better list now knows about the rest. Your own names, groups, notes and
// favourites stay. Returns { added, updated }.
export function addVideos(s, videos) {
  const have = new Map(s.videos.map((v) => [v.id, v]));
  let added = 0, updated = 0;
  for (const v of videos) {
    const old = have.get(v.id);
    if (!old) { s.videos.push(v); added += 1; continue; }
    if (!v.about) continue; // only the linked list knows more than what's here
    const was = JSON.stringify(old), typed = old.mine || (old.exercise && !old.how); // changing a name clears its guidance
    for (const k of ['about', 'by', 'type', 'kit']) old[k] = v[k];
    if (typed) { /* the name, group and exercises are yours */ } else {
      for (const k of ['exercise', 'maybe', 'check', 'how', 'says', 'moves', 'muscle']) if (v[k] === undefined) delete old[k]; else old[k] = v[k];
      if (v.group !== 'Not sorted') old.group = v.group;
    }
    if (JSON.stringify(old) !== was) updated += 1;
  }
  return { added, updated };
}
// You've watched it and it's right: the guesses become names.
export function confirmVideo(v) {
  if (v.maybe) { v.exercise = v.maybe; delete v.maybe; }
  for (const m of v.moves || []) delete m.guess;
  delete v.check; v.mine = true;
}
export function videoFrom(text, { title = '', exercise = '', group = '' } = {}) {
  const url = linkIn(text);
  if (!url) return null;
  return { id: videoId(url), url, title: clip(title, 200) || clip(exercise, 80) || 'Saved video', exercise: clip(exercise, 80), group: GROUPS.includes(group) ? group : 'Not sorted', muscle: '', kit: [], moves: [], says: [], how: '' };
}
export const usable = (v) => !!(v.exercise || v.moves?.some((m) => !m.guess));
// Worth watching to settle: not the motivational, food or product posts, which have no exercise to find.
export const needsCheck = (v) => (!!v.check || !usable(v)) && (usable(v) || !!v.maybe || !/motivat|nutrition|product|other/i.test(v.type || ''));
export function findVideos(list, { q = '', group = '', kit = '', show = '' } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const rank = (v) => (v.star ? 0 : usable(v) ? 1 : v.group !== 'Not sorted' ? 2 : 3);
  return list.filter((v) => {
    if ((group && v.group !== group) || (kit && !v.kit?.includes(kit)) || (show === 'ready' && !usable(v)) || (show === 'check' && !needsCheck(v))) return false;
    const t = [v.title, v.exercise, v.group, v.muscle, v.note, v.about, v.by, v.maybe, ...(v.kit || []), ...(v.moves || []).map((m) => m.name)].join(' ').toLowerCase();
    return words.every((w) => t.includes(w));
  }).map((v, i) => [v, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([v]) => v);
}
// The listed exercises as text for the New workout screen. Sets and reps only where the description gives one of each.
// "4 x 25 reps" or "8-12 reps; 5 rounds" as sets and reps. Anything with a choice in it is left for you to fill in.
export function setsReps(said) {
  const t = String(said || '').split(/;\s*or\b/i)[0], one = (re) => { const h = [...t.matchAll(re)]; return h.length === 1 ? h[0][1].replace(/\s/g, '') : ''; };
  if (/\bor\b|\bover\b|demonstrat|transcript|amrap|timer/i.test(t)) return { sets: '', reps: '' };
  const x = /\b(\d{1,2})\s*[x×]\s*(\d{1,3})\s*reps?\b/i.exec(t);
  return x ? { sets: x[1], reps: x[2] } : { sets: one(/\b(\d{1,2})(?:\s*-\s*\d{1,2})?\s*(?:sets|rounds)\b/gi), reps: one(/\b(\d{1,3}(?:\s*-\s*\d{1,3})?)\s*reps?\b/gi) };
}
export function workoutText(v) {
  const one = (re) => { const hits = (v.says || []).map((t) => re.exec(t)?.[1]).filter(Boolean); return hits.length === 1 ? hits[0] : ''; };
  const sets = one(/^(\d+) sets?$/i), reps = one(/^(\d+) reps?$/i);
  return v.moves.filter((m) => !m.guess).map((m) => { const own = setsReps(m.said); if (m.said !== undefined) return `${m.name}${own.sets && own.reps ? ` ${own.sets}x${own.reps}` : own.sets ? ` ${own.sets} sets` : own.reps ? ` ${own.reps} reps` : ''}`; const r = m.reps || reps; return `${m.name}${sets && r ? ` ${sets}x${r}` : sets ? ` ${sets} sets` : r ? ` ${r} reps` : ''}`; }).join('\n');
}
