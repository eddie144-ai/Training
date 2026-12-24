// First run, backups, restore and settings.
/* global Meals, Photos, FoodAI */
import { KEY, OLD_DRAFTS, adopt, app, follow, oldState, save, saveDrafts } from './store.js';
import { $, S, ask, card, closeSheet, download, field, on, onChange, onInput, onSubmit, render, sheet, toast, ui } from './ui.js';
import { esc, fmt, fmtDate, plural, today } from './util.js';
import { OLD_KIND, makeBackup, readBackup } from './backup.js';
import { LABELS, addMissing, checkImport, fresh, importLegacy, seenFrom } from './importer.js';
import { Drive } from './drive.js';
import { checkYou, startFresh, keptBests } from './reset.js';
import { Backgrounds } from './backgrounds.js';

const photosAll = async () => { try { return await Photos.all(); } catch { return []; } };
const table = (rows) => `<table><thead><tr><th>What</th><th>Current app</th><th>Here</th></tr></thead><tbody>${rows.map((r) => `<tr class="${r.ok === r.total ? '' : 'bad'}"><td>${esc(r.label)}</td><td>${r.total}</td><td>${r.ok === r.total ? '✓ ' : ''}${r.ok}</td></tr>`).join('')}</tbody></table>`;

// ---- first run: back up the current app, then import
const first = { saved: false };
export function viewFirst() {
  if (app.unreadable) return card('Your data couldn\'t be read', '<p>The saved data on this phone is damaged. Nothing has been changed or deleted. Save a copy of it, then restore a backup.</p><button data-act="raw-save">Save a copy of the damaged data</button><label class="btn primary">Restore a backup file<input class="sr" type="file" accept=".json,application/json" data-ch="restore"></label><button data-act="drive-restore">Restore from Google Drive</button>');
  const old = oldState();
  if (!old) return card('Welcome to Iron & Eggs 2027', '<p>There is nothing from the current app in this browser. Bring your log with a backup, or start empty.</p><label class="btn primary">Restore a backup file<input class="sr" type="file" accept=".json,application/json" data-ch="restore"></label><button data-act="drive-restore">Restore from Google Drive</button><button data-act="start-empty">Start empty</button>');
  const n = (k) => (Array.isArray(old[k]) ? old[k].length : 0);
  let busy = false;
  try { busy = Object.values(JSON.parse(localStorage.getItem(OLD_DRAFTS) || '{}')).some((d) => Object.values(d || {}).some((x) => x?.sets?.some?.((y) => y && (y.kg || y.reps)))); } catch { /* no half-typed session */ }
  return card('Move to Iron & Eggs 2027', `<p>Found in the current app: <b>${plural(n('workouts'), 'session')}</b>, ${plural(n('weights'), 'weigh-in')}, ${plural(n('meals'), 'meal')} and ${plural(n('measurements'), 'measurement')}.</p>
    ${busy ? '<p class="note">There is a half-typed workout in the current app. Finish it there and it will come across when you next open this.</p>' : ''}
    <h3>1. Back up the current app</h3><p>Saves everything, photos included, in one file. Diary clips stay on the phone.</p><button class="${first.saved ? '' : 'primary'}" data-act="old-backup">${first.saved ? '✓ Backup saved. Save again' : 'Save the backup'}</button>
    <h3>2. Bring everything across</h3><p>Copies the log here. The current app isn't changed and keeps working.</p><button class="${first.saved ? 'primary' : ''}" data-act="import" ${first.saved ? '' : 'disabled'}>Import my history</button>`);
}
on({
  'old-backup': async () => {
    const old = oldState();
    download(`iron-and-eggs-before-2027-${today()}.json`, await makeBackup(old, await photosAll(), OLD_KIND));
    first.saved = true; render();
  },
  import: () => {
    const old = oldState(), s = importLegacy(old, today(), Meals), check = checkImport(old, s);
    if (!check.clean) { sheet('Import stopped', `<p>Some records didn't come across, so nothing was saved. The current app is unchanged.</p>${table(check.rows)}`); return; }
    adopt(s);
    if (!save()) { app.S = null; try { localStorage.removeItem(KEY); } catch { /* nothing was stored */ } render(); toast('Not enough storage on this phone for a second copy. Nothing was changed.'); return; }
    render(); sheet('History imported', `<p>Every record matches the current app.</p>${table(check.rows)}<p>Until you switch, anything you log in the current app or Daily is added here each time you open this.</p><button class="primary" data-act="close">Done</button>`);
  },
  'start-empty': () => { adopt(fresh(today(), Meals)); save(); render(); },
  'raw-save': () => download(`iron-and-eggs-damaged-${today()}.json`, new Blob([localStorage.getItem(KEY) || ''], { type: 'application/json' })),
});

// ---- backup state, shown on every screen when something needs doing
const aheadText = (a) => [a.sessions && plural(a.sessions, 'session'), a.other && `${a.other} other ${a.other === 1 ? 'entry' : 'entries'}`].filter(Boolean).join(' and ');
export function backupBar() {
  if (!app.saved) return '<div class="bar bad" role="alert"><b>Not saving.</b> This phone\'s storage is full or blocked. Save a backup file now, then free some space.<button data-act="save-file">Save backup file</button></div>';
  if (!S()) return '';
  const d = Drive.status(), need = S().settings.needBackup;
  if (d.busy && need) return '<div class="bar" role="status">Backing up your session…</div>';
  if (d.enabled && d.shrink) return '<div class="bar bad" role="alert"><b>Backup paused.</b> This log is much smaller than the last backup, so it wasn\'t sent.<button data-act="go" data-v="more">Look</button></div>';
  if (d.ahead) return `<div class="bar bad" role="alert"><b>Backup paused.</b> Your Drive backup has ${aheadText(d.ahead)} that this log doesn't, so it hasn't been replaced.<button data-act="drive-ahead">Look</button></div>`;
  const why = { offline: 'You\'re offline. It will retry when you\'re back.', reconnect: 'Google needs you to sign in again.', auth: 'Google sign-in didn\'t finish.', http: 'Google Drive didn\'t answer. It will retry.' }[d.error];
  if (d.enabled && (need || d.pending) && why) return `<div class="bar bad" role="alert"><b>${need ? 'Your last session isn\'t backed up.' : 'The last backup failed.'}</b> ${why}<span class="row"><button data-act="${['reconnect', 'auth'].includes(d.error) ? 'drive-reconnect' : 'drive-now'}">${['reconnect', 'auth'].includes(d.error) ? 'Sign in' : 'Try now'}</button><button data-act="save-file">Save a file</button></span></div>`;
  if (need && !d.enabled) return '<div class="bar bad" role="alert"><b>Your last session isn\'t backed up.</b> Automatic backup is off.<span class="row"><button data-act="drive-on">Turn on Drive backup</button><button data-act="save-file">Save a file</button></span></div>';
  return '';
}
function driveLine() {
  const d = Drive.status(), at = d.lastUpload && new Date(d.lastUpload);
  const last = at ? `Last backup ${at.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.` : 'No backup yet.';
  if (!d.enabled) return 'Off.';
  return `${d.busy ? 'Backing up…' : d.error === 'empty' ? 'Nothing to back up yet.' : d.error || d.pending ? 'Not up to date.' : 'On.'} ${last}`;
}
export function viewMore() {
  const s = S(), st = s.settings, d = Drive.status(), old = oldState(), ai = FoodAI.getProvider(), pics = Backgrounds.list();
  return `${card('Backup', `<p id="drive-line">${driveLine()}</p>
      ${d.enabled ? `<div class="grid2"><button class="primary" data-act="drive-now">Back up now</button><button data-act="drive-off">Turn off</button></div>${d.newSet ? `<p class="note">Your earlier backup file wasn't found in this Google account, so a new set was started on ${fmtDate(d.newSet)}. If you have more than one Google account, the older backups are in the other one.</p><button data-act="drive-newset">OK</button>` : ''}${d.shrink ? '<p class="bad">This log has over 30% fewer records than the last backup. Send it only if you meant to delete them.</p><button data-act="drive-shrink">Send the smaller log</button>' : ''}`
    : '<p>Backs up to your own Google Drive when you complete a session, and soon after other changes. Your progress and meal photos are included.</p><button class="primary" data-act="drive-on">Turn on Drive backup</button>'}
      <button data-act="save-file">Save a backup file, with photos</button>
      <div class="grid2"><label class="btn">Use a backup file<input class="sr" type="file" accept=".json,application/json" data-ch="restore"></label><button data-act="drive-restore">Restore from Drive</button></div>
      <p class="muted">Diary videos and voice notes are never in a backup.${st.lastFile ? ` Last file saved ${fmtDate(st.lastFile)}.` : ''}</p>`)}
  ${old ? card('The current app', `<label class="check"><input type="checkbox" data-ch="follow" ${st.followOld ? 'checked' : ''}> Keep adding what I log there</label><p class="muted">${st.followOld ? 'New entries come across each time you open this. Nothing goes back the other way, so log in one place.' : 'Off. This version stands on its own.'}</p><div class="grid2"><button data-act="recheck">Check the import</button><a class="btn" href="../gym-fuel/">Open it</a></div><p class="muted">The diary, YouTube, Garmin, fasting timer, gyms, tempo, label reader, recipe methods, share cards and Coach Mike are still there.</p>`) : ''}
  ${card('Chains', `${s.chains.filter((c) => c.archived).map((c) => `<button class="line" data-act="chain" data-id="${esc(c.id)}"><span>${esc(c.name)}</span><span class="muted">hidden</span></button>`).join('')}<button data-act="chain-new">Add a chain</button>`)}
  ${card('Photo food logging', `<div class="seg">${[...(FoodAI.getFreeUrl() ? [['free', 'Free']] : []), ['gemini', 'Gemini'], ['claude', 'Claude']].map(([v, t]) => `<button data-act="ai" data-v="${v}" aria-pressed="${ai === v}">${t}</button>`).join('')}</div>
      ${ai === 'free' ? '<p class="muted">No key needed.</p>' : `<form data-form="ai-key" class="row">${field(`${FoodAI.providerName()} API key`, 'name="key" type="password" autocomplete="off"')}<button>Save</button></form><p class="muted">${FoodAI.ready() ? '✓ A key is saved on this phone.' : 'No key on this phone yet.'} Keys stay in this browser and are never in a backup. The photo goes only to that company.</p>${FoodAI.ready() ? '<button class="quiet" data-act="ai-clear">Remove the key</button>' : ''}`}`)}
  ${card('Background photos', `<p>${pics.length > 1 ? 'Each screen has its own photo, and they change each time you open the app.' : pics.length ? 'This photo is behind every screen. Add more and each screen gets a different one.' : 'Put your own photos behind the app. Pick as many as you like at once.'}</p>
      ${pics.length ? `<div class="grid4 pics">${pics.map((p, i) => `<button data-act="bg-remove" data-id="${esc(p.id)}" aria-label="Remove background photo ${i + 1}"><img src="${p.url}" alt=""><span aria-hidden="true">✕</span></button>`).join('')}</div>` : ''}
      <label class="btn">Add photos<input class="sr" type="file" accept="image/*" multiple data-ch="bg-add"></label>
      ${Backgrounds.someHidden() ? '<button data-act="bg-all">Put the app\'s photos back</button>' : ''}
      <p class="muted">Photos you add stay on this phone and are never uploaded or put in a backup.${pics.length && st.highContrast ? ' High contrast hides them.' : ''}</p>`)}
  ${card('Display', `<label class="check"><input type="checkbox" data-ch="contrast" ${st.highContrast ? 'checked' : ''}> High contrast</label>`)}
  ${card('Start fresh', '<p>Clear the log and begin again. Your best lifts are kept.</p><button data-act="fresh">Start fresh</button>')}`;
}
onChange({ 'bg-add': async (el) => {
  const files = [...el.files];
  if (!files.length) return;
  toast('Adding photos…');
  const n = await Backgrounds.add(files);
  render(); toast(n === files.length ? `${plural(n, 'photo')} added` : `${n} of ${plural(files.length, 'photo')} added. The rest couldn't be read or stored.`);
} });
on({ 'bg-all': async () => { await Backgrounds.showAll(); render(); }, 'bg-remove': (el) => ask(el.dataset.id.startsWith('app-') ? 'Remove this photo from the background? You can put it back here.' : 'Remove this photo from the background? The copy in your gallery stays.', 'Remove', async () => { await Backgrounds.remove(el.dataset.id); closeSheet(); render(); }) });
export const paintDrive = () => { const l = $('drive-line'); if (l) l.textContent = driveLine(); };
on({
  'save-file': async () => {
    const photos = await photosAll();
    download(`iron-and-eggs-2027-${today()}.json`, await makeBackup(S(), photos));
    S().settings.lastFile = today(); delete S().settings.needBackup; save(); render(); toast(`Backup saved with ${plural(photos.length, 'photo')}`);
  },
  'drive-on': async () => { const r = await Drive.enable(); render(); if (r === 'ok') toast('Drive backup is on'); else if (r === 'empty') toast('Drive backup is on. It starts with your first entry.'); },
  'drive-off': () => { Drive.disable(); render(); },
  'drive-now': () => Drive.uploadNow(),
  'drive-reconnect': () => Drive.reconnect(),
  'drive-ahead': () => sheet('Two different logs', `<p>Your Drive backup has ${aheadText(Drive.status().ahead)} that this log doesn't. You may have logged in another browser or on another phone.</p><button class="primary" data-act="drive-pick" data-id="${esc(S().settings.driveLatestId)}">See what's missing here</button><button data-act="drive-separate">Keep both, in separate backups</button>`),
  'drive-separate': () => { closeSheet(); Drive.keepSeparate().then(() => render()); },
  'drive-newset': () => { delete S().settings.driveNewSet; save(); render(); },
  'drive-shrink': () => Drive.confirmShrink(),
  recheck: () => {
    const r = checkImport(oldState(), S()), odd = r.rows.filter((x) => x.ok !== x.total);
    sheet('Import check', `<p>${r.clean ? 'Every record in the current app is here, unchanged.' : `Differences are expected for anything you've edited or deleted here: ${odd.map((x) => (LABELS[x.key] || x.key).toLowerCase()).join(', ')}.`}</p>${table(r.rows)}`);
  },
  ai: (el) => { FoodAI.setProvider(el.dataset.v); render(); },
  'ai-clear': () => { if (FoodAI.getProvider() === 'gemini') FoodAI.setGeminiKey(''); else FoodAI.setKey(''); render(); },
});
onChange({
  follow: (el) => { S().settings.followOld = el.checked; save(); if (el.checked) follow(); render(); },
  contrast: (el) => { S().settings.highContrast = el.checked; save(); render(); },
});
onSubmit({ 'ai-key': (f) => { const k = String(f.get('key')).trim(); if (!k) return; if (FoodAI.getProvider() === 'gemini') FoodAI.setGeminiKey(k); else FoodAI.setKey(k); render(); toast('Key saved on this phone'); } });

// ---- start fresh: a backup first, then the log is cleared and the best lifts stay
let freshSaved = false, freshDays = true, you = {};
function drawFresh() {
  const s = S(), bests = Object.values(keptBests(s)), days = s.chains.filter((c) => c.type === 'tap' && !c.archived && c.since <= today());
  sheet('Start fresh', `<p><b>Best lifts kept: ${plural(bests.length, 'exercise')}</b>, from ${plural(s.workouts.length, 'session')}. If a session is missing, add your older backup before you do this.</p>
    <details><summary>See the best lifts</summary><ul class="rows">${bests.map((b) => `<li><span>${esc(b.name)}</span><b>${fmt(b.sets[0].kg)} kg × ${fmt(b.sets[0].reps)}</b></li>`).join('')}</ul></details>
    <p><b>Also kept:</b> your programmes, your exercises, and background photos.</p>
    <p><b>Cleared:</b> sessions, weigh-ins, measurements, meals, saved foods, scores, diary and Garmin entries.</p>
    ${days.length ? `<label class="check"><input type="checkbox" data-ch="fresh-days" ${freshDays ? 'checked' : ''}> Keep my day counts: ${esc(days.map((c) => c.name).join(', '))}</label>` : ''}
    <h3>Your new starting point</h3>
    <div class="grid2">${[['kg', 'Weight today (kg)'], ['target', 'Goal weight (kg)'], ['kcal', 'Calories a day'], ['p', 'Protein a day (g)']].map(([k, l]) => field(l, `data-in="fresh-you" data-k="${k}" inputmode="decimal" autocomplete="off"`, you[k])).join('')}</div>
    ${field('Gym, clean eating and steak and eggs start on', `type="date" data-in="fresh-you" data-k="from" min="${today()}"`, you.from)}
    <button class="${freshSaved ? '' : 'primary'}" data-act="fresh-save">${freshSaved ? '✓ Backup saved. Save again' : '1. Save a backup of everything'}</button>
    <button class="${freshSaved ? 'primary' : ''}" data-act="fresh-go" ${freshSaved ? '' : 'disabled'}>2. Clear the log</button>
    <p class="muted">${oldState() ? 'The current app isn\'t changed, and this version stops copying from it.' : 'The backup is the only way back, so keep that file.'}</p>`);
}
onChange({ 'fresh-days': (el) => { freshDays = el.checked; } });
onInput({ 'fresh-you': (el) => { you[el.dataset.k] = el.value; } });
on({
  fresh: () => { const st = S().settings; freshSaved = false; freshDays = true; you = { kg: '', target: st.target ?? '', kcal: st.kcalGoal, p: st.proteinGoal, from: today() }; drawFresh(); },
  'fresh-save': async () => { download(`iron-and-eggs-2027-before-reset-${today()}.json`, await makeBackup(S(), await photosAll())); freshSaved = true; drawFresh(); },
  'fresh-go': () => {
    const v = checkYou(you), from = you.from; if (v.error) { toast(v.error); return; }
    if (!(from >= today())) { toast('Pick a start date from today on'); return; }
    ask('Clear the log and start again? Your best lifts stay.', 'Clear the log', () => {
    const was = S(), drafts = app.drafts;
    const swap = (s, d) => { adopt(s); app.drafts = d; saveDrafts(); save(); ui.dayId = null; ui.date = null; ui.tab = 'today'; render(); window.scrollTo(0, 0); };
    swap(startFresh(was, today(), Meals, { keepDays: freshDays, old: oldState(), from, you: v.you }), {});
    toast('Fresh start. Your best lifts are still here.', () => swap(was, drafts));
    }, true);
  },
});

// ---- restore. Photos go in first: if one can't be stored, the log on this phone is left as it was.
async function putPhotos(photos) {
  if (!photos.length) return;
  const db = await new Promise((ok, no) => { const r = indexedDB.open('gymfuel-photos'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  try {
    await new Promise((ok, no) => {
      const t = db.transaction('photos', 'readwrite');
      for (const p of photos) t.objectStore('photos').put(p);
      t.oncomplete = ok; t.onerror = () => no(t.error); t.onabort = () => no(t.error);
    });
  } finally { db.close(); }
}
// With a log already here, a backup can fill the gaps instead of replacing it.
function offerAdd(r, missing = 0) {
  const plan = addMissing(S(), r.source), rows = Object.entries(plan.added).filter(([k]) => LABELS[k]);
  const when = r.at ? ` from ${new Date(r.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}` : '';
  offered = { r, missing };
  sheet('Use this backup', `${rows.length ? `<p>The backup${when} has entries this log doesn't:</p><ul class="rows">${rows.map(([k, n]) => `<li><span>${esc(LABELS[k])}</span><b>${n}</b></li>`).join('')}</ul>` : `<p>This log already has every entry in the backup${when}.</p>`}
    ${plan.differ.length ? `<label class="check"><input type="checkbox" id="take-programmes"> Use the backup's version of ${esc(plan.differ.join(', '))}</label>` : ''}
    ${rows.length || plan.differ.length || r.photos.length ? '<button class="primary" data-act="backup-add">Add what\'s missing</button><p class="muted">Nothing already here is removed.</p>' : ''}
    <button class="quiet" data-act="backup-replace">Replace this log with the backup</button>`);
}
let offered = null;
on({
  'backup-replace': () => confirmRestore(offered.r, offered.missing),
  'backup-add': async () => {
    const { r } = offered, plan = addMissing(S(), r.source, { programmes: !!$('take-programmes')?.checked }), was = S();
    try { const have = new Set((await photosAll()).map((p) => p.id)); await putPhotos(r.photos.filter((p) => !have.has(p.id))); } catch { toast('The photos couldn\'t be stored, so nothing was changed.'); return; }
    adopt(plan.state);
    if (!save()) { app.S = was; save(); render(); toast('Not enough storage for that backup. Nothing was changed.'); return; }
    const n = plan.added.workouts || 0;
    if (S().settings.driveAhead) Drive.uploadNow();
    closeSheet(); render(); toast(n ? `Added ${plural(n, 'session')} from the backup` : 'Added what was missing');
  },
});
function confirmRestore(r, missing = 0) {
  let s = r.state;
  // Keep the current app's older copy of a programme from replacing the backup's on the next open.
  const now = r.old && oldState();
  if (now) { s = addMissing(s, now).state; s.seen = seenFrom(now); }
  const go = async () => {
    try { await photosAll(); await putPhotos(r.photos); } catch { toast('The photos couldn\'t be stored, so nothing was changed.'); return; }
    const before = localStorage.getItem(KEY), was = app.S;
    delete s.settings.needBackup;
    adopt(s);
    if (!save()) { app.S = was; if (before !== null) { try { localStorage.setItem(KEY, before); } catch { /* the old copy is still in memory */ } } app.saved = true; render(); toast('Not enough storage for that backup. Nothing was changed.'); return; }
    app.unreadable = false; app.drafts = {}; saveDrafts();
    ui.tab = 'today'; closeSheet(); render(); toast(`Restored ${plural(s.workouts.length, 'session')} and ${plural(r.photos.length, 'photo')}`);
  };
  const text = `${r.at ? `Backup from ${new Date(r.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}: ` : ''}${plural(s.workouts.length, 'session')}, ${plural(s.weights.length, 'weigh-in')}, ${plural(s.meals.length, 'meal')}, ${plural(r.photos.length, 'photo')}.${missing ? ` ${plural(missing, 'photo')} could not be found.` : ''}${S() ? ' It replaces the log in this version.' : ''}`;
  ask(text, 'Restore', go);
}
onChange({ restore: async (el) => {
  const file = el.files[0];
  if (!file) return;
  const r = readBackup(await file.text(), today(), Meals);
  el.value = '';
  if (r.error) toast(r.error); else if (S()) offerAdd(r); else confirmRestore(r);
} });
on({
  'drive-restore': async () => {
    sheet('Restore from Drive', '<p role="status">Signing in to Google…</p>');
    let list;
    try { list = await Drive.listBackups(); } catch { if ($('sheet-wrap')) sheet('Restore from Drive', '<p>Google Drive didn\'t connect. Check your internet and try again.</p><button data-act="drive-restore">Try again</button>'); return; }
    if ($('sheet-wrap')?.dataset.title !== 'Restore from Drive') return;
    sheet('Restore from Drive', list.length ? list.map((f) => `<button class="line" data-act="drive-pick" data-id="${esc(f.id)}"><span>${/latest/.test(f.name) ? 'Latest' : 'Daily copy'}</span><span class="muted">${new Date(f.modifiedTime).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></button>`).join('') : '<p>No 2027 backups in this Google account.</p>');
  },
  'drive-pick': async (el) => {
    sheet('Restore from Drive', '<p role="status">Downloading the backup and its photos…</p>');
    try {
      const text = await Drive.download(el.dataset.id), r = readBackup(text, today(), Meals);
      if (r.error) { sheet('Restore from Drive', `<p>${esc(r.error)}</p>`); return; }
      const got = await Drive.downloadPhotos(JSON.parse(text).drivePhotos);
      if ($('sheet-wrap')?.dataset.title !== 'Restore from Drive') return;
      r.photos = got.photos;
      if (S()) offerAdd(r, got.missing); else confirmRestore(r, got.missing);
    } catch { sheet('Restore from Drive', '<p>The download didn\'t finish, so nothing was changed.</p><button data-act="drive-restore">Try again</button>'); }
  },
});
