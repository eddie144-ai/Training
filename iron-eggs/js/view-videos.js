// Train > Videos: the saved workout videos, searchable, with links back to where they came from.
import { app, save, saveDrafts } from './store.js';
import { $, S, ask, card, closeSheet, field, on, onChange, onInput, onSubmit, render, sheet, toast, ui } from './ui.js';
import { esc, plural } from './util.js';
import { addOnce } from './training.js';
import { GROUPS, KIT, addVideos, findVideos, linkIn, readVideos, usable, videoFrom, workoutText } from './videos.js';
import { openWith } from './view-custom.js';
import { current } from './view-train.js';

const PAGE = 25, SHEET = 'Saved video';
const look = { q: '', group: '', kit: '', ready: false, n: PAGE };
const byId = (id) => S().videos.find((v) => v.id === id);
const site = (v) => (/facebook|fb\./.test(v.url) ? 'Facebook' : /instagram/.test(v.url) ? 'Instagram' : /youtu/.test(v.url) ? 'YouTube' : 'the site');
const pick = (label, key, items) => `<label class="field">${label}<select data-ch="vid-pick" data-k="${key}"><option value="">Any</option>${items.map((x) => `<option ${look[key] === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>`;

function list() {
  const all = findVideos(S().videos, look);
  if (!all.length) return '<p class="muted">Nothing matches. Try fewer words or another filter.</p>';
  return `<p class="muted" role="status">${plural(all.length, 'video')}</p>${all.slice(0, look.n).map((v) => `<button class="alt vid" data-act="vid" data-id="${esc(v.id)}"><b>${v.star ? '★ ' : ''}${esc(v.exercise || v.title)}</b><span class="muted">${esc([v.group, ...(v.kit || [])].join(' · '))}${v.moves?.length ? ` · ${plural(v.moves.length, 'exercise')} listed` : ''}${v.exercise ? `<br>${esc(v.title)}` : ''}</span></button>`).join('')}${all.length > look.n ? '<button data-act="vid-more">Show more</button>' : ''}`;
}
const paint = () => { if ($('vid-list')) $('vid-list').innerHTML = list(); };
const addForm = (url = '', title = '') => `<form data-form="vid-link" class="form">${field('Link', 'name="url" required autocomplete="off" inputmode="url" placeholder="https://www.facebook.com/reel/..."', url)}${field('What is it?', 'name="title" maxlength="200" autocomplete="off" placeholder="Cable row tip"', title)}<label class="field">Muscle group<select name="group">${GROUPS.map((g) => `<option ${g === 'Not sorted' ? 'selected' : ''}>${g}</option>`).join('')}</select></label>${field('Exercise name, if you know it', 'name="exercise" maxlength="80" autocomplete="off"')}<button class="primary">Save video</button></form>`;
const importBtn = '<label class="btn">Load a list from a file<input class="sr" type="file" accept=".json,application/json" data-ch="vid-file"></label>';

export function viewVideos() {
  if (!S().videos.length) return card('Saved videos', `<p>Keep the workout videos you save in one searchable place. The app stores links, not the videos.</p>${importBtn}<button data-act="vid-add">Add one link</button>`);
  return card('Saved videos', `<label class="field">Search<input type="search" data-in="vid-q" autocomplete="off" placeholder="triceps, cable, Arnold" value="${esc(look.q)}"></label>
    <div class="grid2">${pick('Muscle group', 'group', GROUPS)}${pick('Kit', 'kit', KIT)}</div>
    <label class="check"><input type="checkbox" data-ch="vid-ready" ${look.ready ? 'checked' : ''}> Only ones with a named exercise</label>
    <div id="vid-list" class="form">${list()}</div>
    <div class="grid2"><button data-act="vid-add">Add a link</button>${importBtn}</div>`);
}
function draw(v) {
  sheet(SHEET, `<p><b>${esc(v.title)}</b><br><span class="muted">${esc([v.group, ...(v.kit || [])].join(' · '))}</span></p>
    <a class="btn primary" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">Watch on ${site(v)}</a>
    ${v.exercise ? `<h3>${esc(v.exercise)}</h3>${v.how ? `<p>${esc(v.how)}</p><p class="muted">General form guidance, not what the video says.</p>` : ''}<button data-act="vid-today" data-id="${esc(v.id)}">Add to today's workout</button>` : ''}
    ${v.moves?.length ? `<h3>Listed in the description</h3><ul class="rows">${v.moves.map((m) => `<li><span>${esc(m.name)}</span>${m.reps ? `<b>${esc(m.reps)} reps</b>` : ''}</li>`).join('')}</ul><button data-act="vid-workout" data-id="${esc(v.id)}">Make this a workout</button>` : ''}
    ${v.says?.length ? `<p class="muted">Numbers in the description: ${esc(v.says.join(', '))}.</p>` : ''}
    ${usable(v) ? '' : '<p class="note">The description doesn\'t name the exercise. Watch it, then fill it in below to use it.</p>'}
    <button data-act="vid-star" data-id="${esc(v.id)}" aria-pressed="${!!v.star}">${v.star ? '★ Favourite' : '☆ Make it a favourite'}</button>
    <details ${usable(v) ? '' : 'open'}><summary>Edit</summary><form data-form="vid-edit" class="form"><input type="hidden" name="id" value="${esc(v.id)}">${field('Exercise name', 'name="exercise" maxlength="80" autocomplete="off"', v.exercise)}<label class="field">Muscle group<select name="group">${GROUPS.map((g) => `<option ${g === v.group ? 'selected' : ''}>${g}</option>`).join('')}</select></label>${field('Your note', 'name="note" maxlength="300" autocomplete="off"', v.note)}<button>Save</button></form><button class="danger" data-act="vid-del" data-id="${esc(v.id)}">Remove from the list</button></details>`);
}

onInput({ 'vid-q': (el) => { look.q = el.value; look.n = PAGE; paint(); } });
onChange({
  'vid-pick': (el) => { look[el.dataset.k] = el.value; look.n = PAGE; paint(); },
  'vid-ready': (el) => { look.ready = el.checked; look.n = PAGE; paint(); },
  'vid-file': async (el) => {
    const file = el.files[0];
    if (!file) return;
    const r = readVideos(await file.text());
    el.value = '';
    if (r.error) { toast(r.error); return; }
    const was = S().videos.length, n = addVideos(S(), r.videos);
    if (!save()) { S().videos.length = was; save(); render(); toast('Not enough storage on this phone. Nothing was added.'); return; }
    render();
    const named = r.videos.filter(usable).length;
    sheet('Videos loaded', `<p>${n ? `Added <b>${plural(n, 'video')}</b>.` : 'Every video in that file was already here.'} ${named} of the ${r.videos.length} name an exercise. For the rest, watch the video and fill it in.</p>${r.skipped.length ? `<p class="muted">Left out, not a video: ${esc(r.skipped.join(', '))}.</p>` : ''}<button class="primary" data-act="close">Done</button>`);
  },
});
onSubmit({
  'vid-link': (f) => {
    const v = videoFrom(f.get('url'), { title: f.get('title'), exercise: f.get('exercise'), group: f.get('group') });
    if (!v) { toast('That isn\'t a web link'); return; }
    const n = addVideos(S(), [v]);
    save(); ui.tab = 'train'; ui.train = 'videos'; closeSheet(); render(); toast(n ? 'Video saved' : 'You already have that one');
  },
  'vid-edit': (f) => {
    const v = byId(f.get('id')), name = String(f.get('exercise')).trim();
    if (!v) return;
    if (name !== v.exercise) v.how = ''; // the guidance was for the old name
    Object.assign(v, { exercise: name, group: f.get('group'), note: String(f.get('note')).trim() });
    save(); render(); draw(v); toast('Saved');
  },
});
on({
  vid: (el) => draw(byId(el.dataset.id)),
  'vid-more': () => { look.n += PAGE; paint(); },
  'vid-add': () => sheet('Add a video', addForm()),
  'vid-star': (el) => { const v = byId(el.dataset.id); v.star = !v.star; save(); render(); draw(v); },
  'vid-del': (el) => ask('Remove this video from your list?', 'Remove', () => { S().videos = S().videos.filter((v) => v.id !== el.dataset.id); save(); closeSheet(); render(); }, true),
  'vid-today': (el) => {
    const v = byId(el.dataset.id), { prog, day } = current();
    addOnce(app.drafts, prog.id, day.id, { name: v.exercise });
    saveDrafts(); ui.dayId = day.id; ui.train = 'log'; closeSheet(); render(); toast(`${v.exercise} added to ${day.name}`);
  },
  'vid-workout': (el) => { const v = byId(el.dataset.id); openWith(workoutText(v), v.title.slice(0, 60)); },
});

// Shared to the app from Facebook or another app (Android, once installed). Opens the form, filled in.
export function takeShared() {
  const p = new URLSearchParams(location.search), all = ['url', 'text', 'title'].map((k) => p.get(k) || ''), url = all.map(linkIn).find(Boolean);
  if (!p.has('share')) return;
  history.replaceState(null, '', location.pathname);
  if (!S()) return;
  if (!url) { toast('No link came with that. Copy the video\'s link and use Add a link.'); return; }
  sheet('Add a video', addForm(url, all.slice(1).map((t) => t.replace(/https?:\/\/\S+/g, '').trim()).find(Boolean) || ''));
}
