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
// { videos, skipped } or { error }. Anything that isn't a video link, such as a saved product, is skipped and counted.
export function readVideos(text) {
  let d;
  try { d = JSON.parse(text); } catch { return { error: 'That file can\'t be read. Pick the JSON one.' }; }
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
// Adds the ones not here yet. Anything already here, with your changes, is left alone.
export function addVideos(s, videos) {
  const have = new Set(s.videos.map((v) => v.id)), more = videos.filter((v) => !have.has(v.id));
  s.videos.push(...more);
  return more.length;
}
export function videoFrom(text, { title = '', exercise = '', group = '' } = {}) {
  const url = linkIn(text);
  if (!url) return null;
  return { id: videoId(url), url, title: clip(title, 200) || clip(exercise, 80) || 'Saved video', exercise: clip(exercise, 80), group: GROUPS.includes(group) ? group : 'Not sorted', muscle: '', kit: [], moves: [], says: [], how: '' };
}
export const usable = (v) => !!(v.exercise || v.moves?.length);
export function findVideos(list, { q = '', group = '', kit = '', ready = false } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const rank = (v) => (v.star ? 0 : usable(v) ? 1 : v.group !== 'Not sorted' ? 2 : 3);
  return list.filter((v) => {
    if ((group && v.group !== group) || (kit && !v.kit?.includes(kit)) || (ready && !usable(v))) return false;
    const t = [v.title, v.exercise, v.group, v.muscle, v.note, ...(v.kit || []), ...(v.moves || []).map((m) => m.name)].join(' ').toLowerCase();
    return words.every((w) => t.includes(w));
  }).map((v, i) => [v, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([v]) => v);
}
// The listed exercises as text for the New workout screen. Sets and reps only where the description gives one of each.
export function workoutText(v) {
  const one = (re) => { const hits = (v.says || []).map((t) => re.exec(t)?.[1]).filter(Boolean); return hits.length === 1 ? hits[0] : ''; };
  const sets = one(/^(\d+) sets?$/i), reps = one(/^(\d+) reps?$/i);
  return v.moves.map((m) => { const r = m.reps || reps; return `${m.name}${sets && r ? ` ${sets}x${r}` : sets ? ` ${sets} sets` : r ? ` ${r} reps` : ''}`; }).join('\n');
}
