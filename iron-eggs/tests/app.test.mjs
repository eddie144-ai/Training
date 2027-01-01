// Iron & Eggs 2027 in a real browser, next to the current app. Google Drive is faked at the network.
//   npm i --no-save playwright   then, from the repo root:  node iron-eggs/tests/app.test.mjs [screenshot folder]
import { chromium } from 'playwright';
import http from 'node:http';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = process.argv[2] || '';
const TYPES = { js: 'text/javascript', html: 'text/html', json: 'application/json', css: 'text/css', png: 'image/png', jpg: 'image/jpeg' };
const server = http.createServer((req, res) => {
  let f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (f.endsWith('/')) f += 'index.html';
  fs.readFile(f, (err, body) => { res.writeHead(err ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); res.end(err ? '' : body); });
});
await new Promise((r) => server.listen(0, r));
const BASE = `http://localhost:${server.address().port}`, NEW = `${BASE}/iron-eggs/`, OLD = `${BASE}/gym-fuel/`;
const browser = await chromium.launch();
const assert = (c, m) => { if (!c) throw new Error(m); };
const eq = (a, b, m = '') => assert(JSON.stringify(a) === JSON.stringify(b), `${m} got ${JSON.stringify(a)}, wanted ${JSON.stringify(b)}`);
const JPG = fs.readFileSync(path.join(ROOT, 'gym-fuel/icons/logo-mark.png'));

const day = (n, from = '2026-12-31') => { const d = new Date(`${from}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const seed = () => ({
  v: 1,
  settings: { kcalGoal: 1900, proteinGoal: 170, carbGoal: 80, fatGoal: 90, target: 75, setupDone: true, chainsSeeded: true, girondaChainSeeded: true, cycleStart: '2026-12-28', family: 'cycle', active: { cycle: 'my4week', hit: 'mentzer_ab', custom: null }, installDismissed: true },
  weights: Array.from({ length: 50 }, (_, i) => ({ date: day(i + 1), kg: Math.round((92 + i * 0.09 + Math.sin(i) * 0.6) * 10) / 10 })),
  measurements: [0, 1, 2, 3, 4].map((i) => ({ date: day(9 + i * 9), waist: 97 + i * 0.8, neck: 41 })),
  meals: [{ id: 'm1', date: day(0), at: `${day(0)}T09:00:00.000Z`, name: 'Porridge', kcal: 400, p: 20, c: 50, f: 10, servings: 1 }, { id: 'm2', date: day(0), at: `${day(0)}T18:00:00.000Z`, name: 'Chicken', kcal: 600, p: 60, c: 40, f: 15, servings: 1 }],
  workouts: [7, 5, 3].map((n, i) => ({ id: `w${i}`, date: day(n), at: `${day(n)}T18:00:00.000Z`, programId: 'my4week', programName: 'My 4-Week Program', family: 'cycle', dayId: `my4week-d${i}`, dayName: `Day ${i + 1}`, sec: 3300, entries: [{ exId: 'a', name: 'Reverse Grip Bench Press', tech: '', note: '', sets: [{ kg: 60 + i * 2.5, reps: 8 }, { kg: 60 + i * 2.5, reps: 7 }] }] })),
  chains: [{ id: 'weed', name: 'No weed', since: '2026-07-07' }, { id: 'energy', name: 'No energy drinks', since: '2026-07-15' }, { id: 'coffee', name: 'No coffee', since: '2026-11-02' }, { id: 'gironda-eating', name: 'Vince Gironda eating', since: '2026-11-08' }],
});
async function open({ data = null, time = '2027-01-01T19:00:00', url = NEW, drive = null, sw = 'block' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, serviceWorkers: sw, acceptDownloads: true, timezoneId: 'Europe/London' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  if (drive) await fakeDrive(ctx, drive);
  if (time) await ctx.clock.setFixedTime(new Date(`${time}Z`));
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (data) { await page.goto(`${NEW}manifest.json`); await page.evaluate((d) => localStorage.setItem('gymfuel.v1', JSON.stringify(d)), data); }
  await page.goto(url);
  return { ctx, page, errors };
}
const state = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ironeggs.v2')));
const btn = (page, name, exact = false) => page.getByRole('button', { name, exact });
const tab = (page, name) => page.locator('#nav').getByRole('button', { name }).click();
async function moved(opts = {}) {
  const x = await open({ data: seed(), ...opts });
  await Promise.all([x.page.waitForEvent('download'), btn(x.page, 'Save the backup').click()]);
  await btn(x.page, 'Import my history').click();
  await btn(x.page, 'Done', true).click();
  return x;
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: !name.startsWith('sheet') }); };

// A tiny Google: sign-in, upload, update, list and download.
async function fakeDrive(ctx, g) {
  g.files ||= new Map(); g.fail ||= false; g.auth ||= [];
  const sum = (id) => createHash('md5').update(g.files.get(id).data).digest('hex');
  await ctx.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.google={accounts:{oauth2:{initTokenClient:(o)=>({requestAccessToken:()=>setTimeout(()=>o.callback({access_token:"SECRET-TOKEN",expires_in:3600}),5)})}}};' }));
  await ctx.route(/^https:\/\/www\.googleapis\.com\//, async (r) => {
    const q = r.request(), u = new URL(q.url()), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    g.auth.push(q.headers().authorization);
    if (g.fail) return r.fulfill({ status: 503, headers: cors, body: '{}' });
    const body = q.postDataBuffer(), id = u.pathname.split('/files/')[1];
    if (q.method() === 'POST') {
      const b = /boundary=(\S+)/.exec(q.headers()['content-type'])[1], text = body.toString('latin1');
      const meta = JSON.parse(text.split('\r\n\r\n')[1].split(`\r\n--${b}`)[0]);
      const start = text.indexOf('\r\n\r\n', text.indexOf(`--${b}`, 5)) + 4, nid = `f${g.files.size + 1}`;
      g.files.set(nid, { ...meta, data: body.subarray(start, text.lastIndexOf(`\r\n--${b}--`)) });
      return r.fulfill({ headers: cors, json: { id: nid, md5Checksum: sum(nid) } });
    }
    if (q.method() === 'PATCH') { g.files.get(id).data = body; return r.fulfill({ headers: cors, json: { id, md5Checksum: sum(id) } }); }
    if (id && u.searchParams.get('fields')) return g.files.has(id) ? r.fulfill({ headers: cors, json: { md5Checksum: sum(id) } }) : r.fulfill({ status: 404, headers: cors, body: '{}' });
    if (id) return g.files.has(id) ? r.fulfill({ headers: { ...cors, 'content-type': g.files.get(id).mimeType }, body: g.files.get(id).data }) : r.fulfill({ status: 404, headers: cors, body: '' });
    return r.fulfill({ headers: cors, json: { files: [...g.files].filter(([, f]) => f.mimeType === 'application/json').map(([i, f]) => ({ id: i, name: f.name, modifiedTime: '2027-01-01T19:00:00Z' })) } });
  });
}
const addPhoto = async (page) => { await page.locator('input[data-pose="front"]').first().setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: JPG }); await page.getByText('Front photo saved').waitFor(); };
const photoBytes = (page) => page.evaluate(async () => { const out = []; for (const p of await Photos.all()) out.push([p.id, p.pose, p.blob.size, [...new Uint8Array(await crypto.subtle.digest('SHA-256', await p.blob.arrayBuffer()))].join()]); return out; });
async function logSession(page) {
  await tab(page, 'Train');
  await page.getByLabel('set 1, kg', { exact: false }).first().fill('70');
  await page.getByLabel('set 1, reps', { exact: false }).first().fill('8');
  await btn(page, 'Complete session').click();
}

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('history from the real current app imports cleanly, after a backup, and stays in step', async () => {
  const { ctx, page, errors } = await open({ data: seed(), url: OLD, time: '2026-12-31T19:00:00' });
  await page.locator('nav').getByRole('button', { name: 'Body' }).click();
  await page.locator('#weight-form [name="kg"]').fill('91.7');
  await btn(page, 'Save weigh-in').click();
  const old = await page.evaluate(() => localStorage.getItem('gymfuel.v1'));
  await page.goto(NEW);
  assert(await btn(page, 'Import my history').isDisabled(), 'import waits for the backup');
  await shot(page, 'first-run');
  const [dl] = await Promise.all([page.waitForEvent('download'), btn(page, 'Save the backup').click()]);
  const file = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
  eq(file.kind, 'gym-fuel-backup'); eq(file.state, JSON.parse(old), 'the backup is the whole of the old data');
  await btn(page, 'Import my history').click();
  await page.getByText('Every record matches').waitFor();
  await shot(page, 'sheet-import');
  await btn(page, 'Done', true).click();
  let s = await state(page);
  eq([s.workouts.length, s.weights.length, s.meals.length], [3, 51, 2]);
  eq(await page.evaluate(() => localStorage.getItem('gymfuel.v1')), old, 'old data unchanged');
  await tab(page, 'Train'); await btn(page, 'History').click();
  assert(await page.getByText('3 sessions').isVisible(), 'history shows');
  await page.locator('details.session summary').first().click();
  assert(await page.getByText('65 kg × 8, 65 kg × 7').isVisible(), 'the sets show');
  await page.goto(OLD);
  await page.getByText('for looking only').waitFor(); await shot(page, 'old-look');
  await page.locator('nav').getByRole('button', { name: 'Fuel' }).click(); await page.locator('[data-act="preset-log"]').first().click(); await page.getByText('Nothing here was saved').waitFor();
  await page.locator('nav').getByRole('button', { name: 'Body' }).click(); await page.locator('#weight-form [name="kg"]').fill('80'); await btn(page, 'Save weigh-in').click();
  eq(await page.evaluate(() => localStorage.getItem('gymfuel.v1')), old, 'looking changes nothing');
  await btn(page, 'Log here again').click(); await btn(page, 'Log here again').last().click(); await page.waitForFunction(() => document.getElementById('look-bar')?.hidden);
  await page.locator('nav').getByRole('button', { name: 'Fuel' }).click();
  await page.locator('[data-act="preset-log"]').first().click();
  const n = await page.evaluate(() => JSON.parse(localStorage.getItem('gymfuel.v1')).meals.length);
  await page.goto(NEW);
  s = await state(page);
  eq(s.meals.length, n, 'later meals follow'); assert(n > 2, 'a meal was logged in the current app');
  eq(errors, []); await ctx.close();
});

test('a normal day is a few taps: weight, chains, two meals, scores and clean eating', async () => {
  const { ctx, page, errors } = await moved();
  await shot(page, 'today');
  const t0 = Date.now();
  await page.locator('#kg').fill('91.4');
  eq((await state(page)).weights.find((w) => w.date === '2027-01-01'), { date: '2027-01-01', kg: 91.4 }, 'saved as typed');
  for (const c of ['No weed', 'No energy drinks', 'No coffee']) await btn(page, `${c} today`).click();
  await btn(page, /^250 g steak \+ 6 eggs/).click();
  await btn(page, /^3 pork patties \+ 6 eggs/).click();
  await btn(page, /energy 4 of 5/).click(); await btn(page, /digestion 3 of 5/).click();
  await btn(page, 'Clean eating: yes').click();
  const ms = Date.now() - t0, s = await state(page);
  assert(ms < 20000, `took ${ms} ms`);
  eq(s.meals.filter((m) => m.date === '2027-01-01').map((m) => m.kcal), [880, 933]);
  eq(s.scores['2027-01-01'], { energy: 4, digestion: 3 }); eq(s.chainLog.clean, { '2027-01-01': 'y' });
  const row = (n) => page.locator('.chains li', { hasText: n }).locator('.count').innerText();
  eq((await row('No weed')).replace(/\s+/g, ' '), '179 days'); eq((await row('No coffee')).replace(/\s+/g, ' '), '1 day');
  assert(await page.getByText('0 of 2 sessions this week').isVisible(), 'gym week');
  await page.reload(); eq(await page.locator('#kg').inputValue(), '91.4');
  await shot(page, 'today-done');
  eq(errors, []); await ctx.close();
});

test('straight talk names one problem, opens the skipped workout, and stays away until Monday', async () => {
  const { ctx, page, errors } = await moved();
  const talk = page.locator('.talk');
  assert(await talk.getByText('You logged food on 1 of the last 7 days.').isVisible(), 'the biggest problem shows');
  assert(await page.getByText('of 2 sessions this week').isVisible(), 'the part week needs 2');
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ironeggs.v2')), w = s.workouts[0];
    s.workouts = [0, 1, 2, 0, 1, 2].map((d, i) => ({ ...w, id: `x${i}`, dayId: `my4week-d${d}`, date: `2026-12-${20 + i * 2}`, at: `2026-12-${20 + i * 2}T18:00:00.000Z` }));
    s.settings.followOld = false; s.chains.find((c) => c.id === 'gym').target = 5; delete s.settings.gymFour;
    localStorage.setItem('ironeggs.v2', JSON.stringify(s));
  });
  await page.reload();
  assert(await talk.getByText('You keep skipping Back, Biceps & Abs').isVisible(), 'the skipped day shows');
  eq((await state(page)).chains.find((c) => c.id === 'gym').target, 4, 'a saved target of 5 moves to 4');
  await shot(page, 'talk');
  await btn(page, 'Open that workout').click();
  assert((await page.locator('[data-ch="day"] option:checked').innerText()).startsWith('Day 4'), 'Day 4 opens');
  await tab(page, 'Today'); await btn(page, 'Got it').click();
  eq(await talk.count(), 0);
  await page.reload(); eq(await talk.count(), 0, 'still away after a reload');
  await ctx.clock.setFixedTime(new Date('2027-01-04T09:00:00Z')); await page.reload();
  eq(await talk.count(), 1, 'back on Monday');
  eq(errors, []); await ctx.close();
});

test('each screen has its own background photo: they stay on the phone, survive a reload and can be removed', async () => {
  const { ctx, page, errors } = await moved();
  assert(await page.locator('#logo').isVisible(), 'Today has the full logo');
  await tab(page, 'More');
  assert(!await page.locator('#logo').isVisible() && await page.locator('#top').isVisible(), 'other tabs have the small bar');
  const src = () => page.evaluate(() => document.querySelector('#backdrop').lastElementChild?.src || '');
  assert(/\/(gym-fuel\/bg|photos\/\d+)\.jpg$/.test(await src()), 'a photo is there from the start');
  eq(await page.locator('.pics button').count(), 12);
  await page.waitForFunction(() => [...document.querySelectorAll('.pics img')].every((i) => i.complete && i.naturalWidth > 0));
  const pics = await page.evaluate(() => ['#fff', '#c33', '#33c'].map((c) => { const x = Object.assign(document.createElement('canvas'), { width: 60, height: 90 }), g = x.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 60, 90); return x.toDataURL('image/png').split(',')[1]; }));
  await page.locator('[data-ch="bg-add"]').setInputFiles([...pics.map((p, i) => ({ name: `${i}.png`, mimeType: 'image/png', buffer: Buffer.from(p, 'base64') })), { name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') }]);
  await page.getByText('3 of 4 photos added').waitFor();
  eq(await page.locator('.pics button').count(), 15);
  const seen = new Set(), today_ = [];
  for (const t of ['Today', 'Train', 'Food', 'Body', 'More', 'Today']) { await tab(page, t); seen.add(await src()); if (t === 'Today') today_.push(await src()); }
  await tab(page, 'Train'); for (const t of ['History', 'Videos']) { await btn(page, t, true).click(); seen.add(await src()); }
  eq(seen.size, 7, 'seven screens, seven photos'); eq(today_[0], today_[1], 'a screen keeps its photo');
  const [dl] = await (async () => { await tab(page, 'More'); return Promise.all([page.waitForEvent('download'), btn(page, 'Save a backup file').click()]); })();
  const file = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
  eq(file.photos.length, 0, 'no background goes into a backup'); assert(!/backdrop|background/i.test(JSON.stringify(file.state)), 'nor into the log');
  await page.reload(); await page.locator('#backdrop img').first().waitFor();
  await tab(page, 'More');
  for (let n = 15; n > 0; n--) { await page.locator('.pics button').first().click(); await btn(page, 'Remove', true).click(); await page.waitForFunction((k) => document.querySelectorAll('.pics button').length === k, n - 1); }
  eq(await page.locator('#backdrop img').count(), 0, 'back to the plain background');
  await btn(page, 'Put the app\'s photos back').click(); await page.waitForFunction(() => document.querySelectorAll('.pics button').length === 12);
  eq(errors, []); await ctx.close();
});

test('clearing weigh-ins saves a backup, touches nothing else, can be undone, and starts again', async () => {
  const { ctx, page, errors } = await moved({ time: '2026-12-26T09:00:00' }), was = await state(page);
  const clear = async () => { await tab(page, 'Body'); await page.getByText(/^Weigh-ins \(/).click(); await btn(page, 'Clear all weigh-ins').click(); const [dl] = await Promise.all([page.waitForEvent('download'), btn(page, 'Save a backup and clear').click()]); await page.getByText('Weigh-ins cleared').waitFor(); return JSON.parse(fs.readFileSync(await dl.path(), 'utf8')); };
  assert(was.weights.length > 40); eq((await clear()).state.weights, was.weights, 'the backup has them'); eq((await state(page)).weights, []);
  await btn(page, 'Undo').click(); eq((await state(page)).weights, was.weights); await clear();
  await page.clock.setFixedTime(new Date('2027-01-01T08:00:00Z')); await page.reload(); const now = await state(page);
  for (const k of ['weights', 'workouts', 'meals', 'measurements']) eq(now[k], k === 'weights' ? [] : was[k], k);
  eq(await page.locator('#kg').getAttribute('placeholder'), 'kg'); await page.locator('#kg').fill('108'); eq((await state(page)).weights, [{ date: '2027-01-01', kg: 108 }]);
  eq(errors, []); await ctx.close();
});

test('programme short on back: shows the swaps, makes them, and undoes them', async () => {
  const { ctx, page, errors } = await moved(), names = async () => (await state(page)).programs.my4week.days[3].exercises.map((e) => e.name), was = await names();
  await tab(page, 'Train'); await btn(page, 'History').click(); await page.getByText('Your programme is short on back').waitFor(); await shot(page, 'even'); await btn(page, 'See the changes').click(); await shot(page, 'sheet-even');
  eq(await names(), was); await btn(page, 'Make these changes').click(); assert((await names()).includes('Wide-Grip Lat Pulldown')); eq(await page.getByText('Your programme is short on back').count(), 0);
  await btn(page, 'Undo').click(); eq(await names(), was); await btn(page, 'Leave it').click(); await page.reload(); await tab(page, 'Train'); await btn(page, 'History').click(); eq(await page.getByText('Your programme is short on back').count(), 0);
  eq(errors, []); await ctx.close();
});

test('real burn: offers a new target on Today, applies it to the block, and waits', async () => {
  const data = seed(); data.settings.kcalGoal = 2400; data.weights = data.weights.map((w) => ({ ...w, kg: 92 })); data.meals = Array.from({ length: 30 }, (_, i) => ({ id: `d${i}`, date: day(i), at: `${day(i)}T09:00:00.000Z`, name: 'All day', kcal: 2400, p: 180, c: 100, f: 100, servings: 1 }));
  const { ctx, page, errors } = await moved({ data }); await page.getByText('Time to adjust your calories').waitFor(); await shot(page, 'burn');
  await btn(page, 'Use 2200 kcal').click(); let s = await state(page); eq([s.settings.kcalGoal, s.blocks[0].targets.kcal], [2200, 2200]);
  await btn(page, 'Undo').click(); s = await state(page); eq([s.settings.kcalGoal, s.blocks[0].targets.kcal], [2400, 2400]);
  await tab(page, 'Body'); await btn(page, 'Use 2200 kcal').click(); await page.getByText('next check is in 14 days').waitFor(); await shot(page, 'burn-body'); await tab(page, 'Today'); eq(await page.getByText('Time to adjust your calories').count(), 0);
  eq(errors, []); await ctx.close();
});

test('start fresh needs a backup, keeps the best lifts, survives a reload and can be undone', async () => {
  const { ctx, page, errors } = await moved({ time: '2026-12-24T19:00:00' });
  const before = await state(page);
  await tab(page, 'More'); await btn(page, 'Start fresh').click();
  assert(await btn(page, '2. Clear the log').isDisabled(), 'the backup comes first');
  const [dl] = await Promise.all([page.waitForEvent('download'), btn(page, '1. Save a backup').click()]);
  eq(JSON.parse(fs.readFileSync(await dl.path(), 'utf8')).state.workouts.length, 3, 'the backup has the whole log');
  await shot(page, 'sheet-fresh');
  const clear = async () => { await btn(page, '2. Clear the log').click(); await btn(page, 'Clear the log', true).click(); await page.getByText('Fresh start').waitFor(); };
  await clear();
  await btn(page, 'Undo').click();
  eq((await state(page)).workouts, before.workouts, 'undo brings it all back');
  await tab(page, 'More'); await btn(page, 'Start fresh').click();
  await page.getByLabel('Weight today (kg)').fill('1055'); await page.getByLabel('Calories a day').fill('2400');
  await Promise.all([page.waitForEvent('download'), btn(page, '1. Save a backup').click()]);
  await btn(page, '2. Clear the log').click(); await page.getByText('Enter weights between').waitFor(); eq((await state(page)).workouts.length, 3, 'a wrong weight clears nothing');
  await page.getByLabel('Weight today (kg)').fill('105.5'); await page.getByLabel('Goal weight (kg)').fill('95'); await shot(page, 'sheet-fresh2');
  await clear(); await page.reload();
  const s = await state(page);
  eq([s.workouts.length, s.weights, s.meals.length], [0, [{ date: '2026-12-24', kg: 105.5 }], 0], 'still clear after a reload with the current app next door');
  eq([s.settings.target, s.blocks[0].start, s.blocks[0].targets.kcal], [95, '2026-12-24', 2400]); eq(await page.locator('#kg').inputValue(), '105.5');
  await tab(page, 'Train'); await page.locator('[data-ch="day"]').selectOption('my4week-d0');
  const ex = page.locator('.ex').first();
  eq(await ex.locator('.plate').getAttribute('aria-label'), 'Reverse Grip Bench Press: personal best 65 kg × 8. See the chart');
  await ex.getByLabel('set 1, kg').fill('80'); await ex.getByLabel('set 1, reps').fill('3');
  assert(await ex.locator('.plate.hot').count() === 1, 'beating the old best lights the plate');
  await shot(page, 'fresh-train');
  await btn(page, 'History').click(); assert(await page.getByText('65 kg × 8, ').first().isVisible(), 'personal bests still listed');
  eq(errors, []); await ctx.close();
});

test('a new workout from a photo or typed text is checked, saved, logged, renamed and deleted', async () => {
  const { ctx, page, errors } = await moved(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  let sent = null, found = true;
  await ctx.route(/generativelanguage\.googleapis\.com/, (r) => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); sent = r.request().postDataJSON(); return r.fulfill({ headers: cors, json: { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ found, text: found ? 'Goblet squat 3x12\nPlank 3x45 sec' : '' }) }] } }] } }); });
  await tab(page, 'Train'); await btn(page, '+ New workout').click(); await btn(page, 'Type or photo').click();
  await page.getByText('Read a photo or screenshot').click();
  await page.getByLabel('Gemini API key').fill('test-key'); await btn(page, 'Save the key').click();
  const pick = () => page.locator('[data-ch="wk-photo"]').setInputFiles({ name: 'w.png', mimeType: 'image/png', buffer: JPG });
  await pick(); await page.getByText('Check it against the picture').waitFor();
  assert(/handwritten/.test(sent.systemInstruction.parts[0].text) && sent.contents[0].parts[0].inlineData.data.length > 20, 'the picture and the workout prompt go out');
  const box = page.locator('[data-in="wk-text"]');
  eq(await box.inputValue(), 'Goblet squat 3x12\nPlank 3x45 sec');
  await box.fill('Goblet squat 3x12\nPlank 3x45 sec\nDips 4x8 10kg'); await page.locator('[data-in="wk-name"]').fill('Hotel <gym>');
  await shot(page, 'sheet-workout');
  found = false; await pick(); await page.getByText('No workout found').waitFor();
  eq((await box.inputValue()).split('\n').length, 3, 'a failed read keeps what was typed');
  await btn(page, 'Save this workout').click();
  const day = page.locator('[data-ch="day"] option:checked');
  eq(await day.innerText(), 'Hotel <gym>'); eq(await page.locator('.exname b').allInnerTexts(), ['Goblet squat', 'Plank', 'Dips']);
  let s = await state(page); eq([s.settings.family, s.settings.active.cycle], ['cycle', 'my4week'], 'the programme in use has not changed'); assert(!JSON.stringify(s).includes('test-key'), 'the key stays out of the log');
  await page.getByLabel('set 1, kg').first().fill('20'); await page.getByLabel('set 1, reps').first().fill('12');
  await page.reload(); await tab(page, 'Train'); eq(await day.innerText(), 'Hotel <gym>', 'a half-done one reopens');
  await btn(page, 'Complete session').click();
  s = await state(page); eq([s.workouts.at(-1).dayName, s.workouts.at(-1).programId], ['Hotel <gym>', 'my-workouts']);
  await tab(page, 'Train'); assert((await day.innerText()).startsWith('Day '), 'back to the programme');
  await page.locator('[data-ch="day"]').selectOption({ label: 'Hotel <gym>' }); await btn(page, 'Edit this day').click();
  await page.locator('[data-ch="wk-rename"]').fill('Hotel'); await page.locator('[data-ch="wk-rename"]').blur();
  await btn(page, 'Delete this workout').click(); await btn(page, 'Delete', true).click();
  s = await state(page); eq([!!s.programs['my-workouts'], s.workouts.length], [false, 4], 'the workout goes, its session stays');
  eq(errors, []); await ctx.close();
});

test('build a workout: different weights and reps each set, kept if the app closes, then logged as planned', async () => {
  const { ctx, page, errors } = await moved();
  const set = (name, n, unit) => page.getByLabel(`${name}, set ${n}, ${unit}`, { exact: true }), find = page.locator('[data-in="wk-find"]'), hit = (t) => page.locator('#wk-hits .line', { hasText: t }).first();
  await tab(page, 'Train'); await btn(page, '+ New workout').click();
  await page.locator('[data-in="wk-title"]').fill('Back <day>');
  await find.fill('lat pulldown'); const name = (await page.locator('#wk-hits .line span').first().innerText()); await hit(name).click();
  await set(name, 1, 'kg').fill('50'); await set(name, 1, 'reps').fill('12');
  await btn(page, `Add a set to ${name}`).click(); eq([await set(name, 2, 'kg').inputValue(), await set(name, 2, 'reps').inputValue()], ['50', '12'], 'a new set copies the one above');
  await set(name, 2, 'kg').fill('57,5'); await set(name, 2, 'reps').fill('10'); await btn(page, `Add a set to ${name}`).click(); await set(name, 3, 'kg').fill('60'); await set(name, 3, 'reps').fill('8');
  await page.reload(); await tab(page, 'Train'); await btn(page, '+ New workout').click(); eq(await set(name, 2, 'kg').inputValue(), '57.5', 'still there after closing the app');
  await find.fill('My odd <lift>'); await hit('Add “My odd <lift>”').click(); await set('My odd <lift>', 1, 'reps').fill('15');
  await btn(page, 'Move My odd <lift> up').click(); await btn(page, 'Move My odd <lift> down').click();
  await btn(page, `Add a set to ${name}`).click(); await btn(page, `Remove set 4 of ${name}`).click(); await shot(page, 'sheet-builder');
  await btn(page, 'Save this workout').click();
  eq(await page.locator('[data-ch="day"] option:checked').innerText(), 'Back <day>'); eq(await page.locator('.exname b').allInnerTexts(), [name, 'My odd <lift>']);
  await page.getByText('50 kg × 12, 57.5 kg × 10, 60 kg × 8').first().waitFor(); eq(await set(name, 3, 'reps').getAttribute('placeholder'), '8');
  await set(name, 1, 'reps').fill('11'); await btn(page, 'As planned').first().click(); await shot(page, 'planned');
  await btn(page, 'Complete session').click();
  const s = await state(page); eq(s.workouts.at(-1).entries[0].sets.map((x) => [x.kg, x.reps]), [[50, 11], [57.5, 10], [60, 8]], 'what was typed wins over the plan'); eq(await page.evaluate(() => '_new' in JSON.parse(localStorage.getItem('ironeggs.drafts'))), false);
  // The same editor changes a saved day, and a typed workout can be moved into the builder.
  await tab(page, 'Train'); await page.locator('[data-ch="day"]').selectOption({ label: 'Back <day>' }); await btn(page, 'Edit this day').click();
  await page.locator('#sheet-wrap').getByLabel(`${name}, set 1, reps`).fill('14'); await btn(page, 'Done', true).click(); await page.getByText('50 kg × 14, 57.5 kg × 10, 60 kg × 8').first().waitFor();
  await btn(page, '+ New workout').click(); await btn(page, 'Type or photo').click(); await page.locator('[data-in="wk-text"]').fill('Leg press 12, 10, 8 @ 100, 110, 120 kg'); await btn(page, 'Change sets, weights or reps first').click();
  await set('Leg press', 3, 'kg').waitFor(); eq([await set('Leg press', 3, 'kg').inputValue(), await set('Leg press', 3, 'reps').inputValue()], ['120', '8']);
  await btn(page, 'Clear it').click(); eq(await page.locator('#sheet-wrap .plan.shot').count(), 0); await page.locator('#toast').getByRole('button', { name: 'Undo' }).click(); eq(await page.locator('#sheet-wrap .plan.shot').count(), 1);
  eq(errors, []); await ctx.close();
});

test('next weight: shown on the log, filled in, and moves up after a full session', async () => {
  const { ctx, page, errors } = await moved({ time: '2027-01-04T18:00:00' });
  await tab(page, 'Train'); await btn(page, '+ New workout').click(); await page.locator('[data-in="wk-find"]').fill('Test press'); await page.locator('#wk-hits .line', { hasText: 'Add “Test press”' }).click();
  await page.getByLabel('Test press, set 1, reps').fill('8'); await btn(page, 'Add a set to Test press').click(); await btn(page, 'Save this workout').click();
  eq(await page.locator('.next').count(), 0, 'nothing to go on yet');
  for (const n of [1, 2]) { await page.getByLabel(`Test press, set ${n}, kg`).fill('50'); await page.getByLabel(`Test press, set ${n}, reps`).fill('8'); }
  await btn(page, 'Complete session').click(); await tab(page, 'Train'); await page.locator('[data-ch="day"]').selectOption({ label: 'Workout 4 Jan' });
  await page.locator('.next.up').getByText('52.5 kg').waitFor(); eq(await page.getByLabel('Test press, set 1, kg').getAttribute('placeholder'), '52.5');
  eq([await page.getByLabel('Test press, set 1, reps').getAttribute('placeholder'), (await page.locator('.targets').innerText()).replace(/\s+/g, ' ')], ['8', 'Today’s targets ↑ Go up Test press 52.5 kg']);
  await page.getByLabel('Test press, set 2, kg').fill('51'); await btn(page, 'Use 52.5 kg').click(); await shot(page, 'next');
  eq([await page.getByLabel('Test press, set 1, kg').inputValue(), await page.getByLabel('Test press, set 2, kg').inputValue()], ['52.5', '51'], 'a typed weight stays');
  eq(errors, []); await ctx.close();
});

test('next time: a lift done on two days of a routine shows and fills that day’s own last session', async () => {
  const { ctx, page, errors } = await moved({ time: '2027-01-11T18:00:00' });
  await tab(page, 'Train'); await btn(page, 'Browse', true).click(); const h = page.locator('.prog', { hasText: 'Heavy Fours' }); await h.locator('.proghead').click(); await btn(h, 'Use this programme').click();
  await page.evaluate(() => { const s = JSON.parse(localStorage['ironeggs.v2']), p = s.programs['r-heavy'], log = (day, date, kg, reps) => { const d = p.days.find((x) => x.name === day), e = d.exercises.find((x) => x.name === 'Leg Press'); s.workouts.push({ id: date, date, at: `${date}T18:00:00Z`, programId: p.id, programName: p.name, dayId: d.id, dayName: d.name, entries: [{ exId: e.id, name: e.name, sets: [{ kg, reps }, { kg, reps }] }] }); }; log('Squat day', '2027-01-04', 150, 10); log('Deadlift day', '2027-01-07', 170, 8); localStorage['ironeggs.v2'] = JSON.stringify(s); });
  await page.reload(); await tab(page, 'Train'); await page.locator('[data-ch="day"]').selectOption(await page.locator('[data-ch="day"] option', { hasText: 'Squat day' }).getAttribute('value'));
  const ex = page.locator('.ex', { hasText: 'Leg Press' }); await ex.getByText('Last time on this day').waitFor(); await ex.locator('.next.up').getByText('152.5 kg').waitFor();
  await btn(ex, 'Same as last time').click(); eq([await page.getByLabel('Leg Press, set 1, kg').inputValue(), await page.getByLabel('Leg Press, set 1, reps').inputValue()], ['150', '10']);
  eq(errors, []); await ctx.close();
});

test('ticks: a second tap unticks cardio, from Today, the plan and the chain, with Undo', async () => {
  const { ctx, page, errors } = await moved({ time: '2027-01-06T07:00:00' }), n = async () => (await state(page)).cardio.map((x) => [x.date, x.mins]);
  const row = page.locator('.chains li', { hasText: 'Fasted cardio' }), plan = page.locator('.planrow', { hasText: 'Fasted cardio' });
  await row.locator('.tick').click(); eq(await row.locator('.tick').getAttribute('aria-pressed'), 'true'); await shot(page, 'ticked');
  await row.locator('.tick').click(); eq([await n(), await page.locator('#sheet-wrap .form').count()], [[], 0]); await page.getByText('Unticked. 30 min walk removed').waitFor(); await btn(page, 'Undo').click(); eq(await n(), [['2027-01-06', 30]]);
  await plan.click({ position: { x: 60, y: 20 } }); eq([await n(), await plan.getAttribute('aria-pressed')], [[], 'false']); await shot(page, 'unticked'); await plan.click({ position: { x: 60, y: 20 } }); eq((await n()).length, 1);
  await page.evaluate(() => { const s = JSON.parse(localStorage['ironeggs.v2']); s.chains.find((c) => c.type === 'cardio').since = '2027-01-01'; localStorage['ironeggs.v2'] = JSON.stringify(s); }); await page.reload();
  await row.locator('.chainname').click(); const day = (d) => page.locator(`.strip [data-d="${d}"]`); eq(await page.locator('.strip [data-act="cardio-tick"]').count(), 3); await day('2027-01-04').click(); eq(await day('2027-01-04').getAttribute('aria-pressed'), 'true'); await shot(page, 'sheet-cardio-chain');
  await btn(page, 'Undo').click(); eq(await day('2027-01-04').getAttribute('aria-pressed'), 'false'); await day('2027-01-06').click(); eq([await n(), await day('2027-01-06').getAttribute('aria-pressed')], [[], 'false']);
  eq(errors, []); await ctx.close();
});

test('saved videos: a linked list fills in the old one, marks guesses, and they can be confirmed', async () => {
  const { ctx, page, errors } = await moved(), url = (n) => `https://facebook.com/reel/200000${n}/`, load = (x) => page.locator('[data-ch="vid-file"]').setInputFiles({ name: 'v.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(x)) });
  await tab(page, 'Train'); await btn(page, 'Videos', true).click();
  await load([{ source_url: url(1), source_title: 'Old title', status: 'unidentified' }]); await btn(page, 'Done', true).click();
  const sv = (id, summary, x) => ({ id, url: url(id), summary, creator: 'Made <Up>', source_type: 'multi-exercise workout', ...x }), ex = (slug, name) => ({ slug, name, primary_muscle: 'back', equipment: ['kettlebell'], how_to: `Do the ${name}.` });
  const list = { source_videos: [sv(1, 'Two moves'), sv(2, 'One move', { needs_review: true, review_reason: 'Grip unclear' }), sv(3, 'Pep talk', { source_type: 'motivational' })], exercises: [ex('a', 'Bell Row'), ex('b', 'Bell Swing')],
    video_exercises: [{ source_video_id: 1, exercise_slug: 'b', order: 2, confidence: 'high', protocol: '10 reps; 4 rounds' }, { source_video_id: 1, exercise_slug: 'a', order: 1, confidence: 'medium', protocol: '10 reps; 4 rounds' }, { source_video_id: 2, exercise_slug: 'b', order: 1, confidence: 'low' }] };
  await load(list); await page.getByText('Added 2 videos.').waitFor(); await page.getByText('more about 1 video').waitFor(); await btn(page, 'Done', true).click();
  await btn(page, 'Needs checking', true).click(); eq(await page.locator('.vid').count(), 2);
  await page.locator('.vid', { hasText: 'One move' }).click(); await page.getByText('Grip unclear').waitFor(); eq(await btn(page, 'Add to today').count(), 0, 'a guess can\'t be logged'); await shot(page, 'sheet-video-check');
  await btn(page, 'that\'s right').click(); await btn(page, 'Add to today').waitFor(); await btn(page, 'Close').click();
  await btn(page, 'All', true).click(); await page.locator('.vid', { hasText: 'Old title' }).click(); eq((await page.locator('#sheet-wrap .rows summary').allInnerTexts()).map((t) => t.replace(/^\W+/, '')), ['Bell Row', 'Bell Swing']); await shot(page, 'sheet-video-moves');
  await btn(page, 'Make this a workout').click(); eq(await page.locator('[data-in="wk-text"]').inputValue(), 'Bell Row 4x10\nBell Swing 4x10'); await btn(page, 'Close').click();
  await load(list); await page.getByText('already here').waitFor(); eq((await state(page)).videos.find((v) => v.id === 'fb-2000002').exercise, 'Bell Swing', 'loading again keeps what you confirmed');
  eq(errors, []); await ctx.close();
});

test('recipes: pick a style, filter, see the breakdown, change servings and log it', async () => {
  const { ctx, page, errors } = await moved();
  await tab(page, 'Food'); await btn(page, 'Recipes', true).click();
  await btn(page, 'Vince Gironda', true).click(); await page.locator('.recipe', { hasText: '6 eggs and 3 pork patties' }).waitFor();
  await shot(page, 'recipes');
  await btn(page, 'Mike Dolce style', true).click(); eq(await page.locator('section.recipes h3').allInnerTexts(), ['Breakfast 13', 'Lunch 19', 'Dinner 21', 'Snacks 13', 'Extras 6']); await shot(page, 'recipes-dolce');
  await btn(page, 'See all 13: Snacks').click(); eq(await page.locator('.recipe').count(), 13);
  await page.reload(); await tab(page, 'Food'); await btn(page, 'Recipes', true).click(); eq(await btn(page, 'Mike Dolce style', true).getAttribute('aria-pressed'), 'true', 'opens on the one you last picked');
  await btn(page, 'Dinner', true).click(); eq(await page.locator('.recipe').count(), 21); await page.getByLabel('High protein only').check(); await page.locator('[data-in="rec-q"]').fill('chicken asparagus');
  await page.locator('.recipe', { hasText: 'Stir Fry' }).first().click();
  const kcal = async () => Number((await page.locator('.kcal b').innerText())), one = await kcal();
  assert(one > 300 && one < 400, one); eq(await page.locator('#sheet-wrap .balance li').count(), 3); await shot(page, 'sheet-recipe');
  await btn(page, 'More servings').click(); assert(Math.abs((await kcal()) - one * 1.5) <= 1);
  const before = (await state(page)).meals.length; await btn(page, 'Add to the log').click();
  const s = await state(page), m = s.meals.at(-1); eq(s.meals.length, before + 1); assert(/1\.5 servings$/.test(m.name) && Math.abs(m.kcal - one * 1.5) <= 1, JSON.stringify(m));
  await page.getByText(m.name).first().waitFor();
  eq(errors, []); await ctx.close();
});

test('day plan: make one, swap, eat, undo by deleting, and see it on Today', async () => {
  const { ctx, page, errors } = await moved({ time: '2027-01-02T12:00:00' }), plan = async (d = '2027-01-02') => (await state(page)).dayPlans[d];
  await tab(page, 'Food'); await btn(page, 'Plan', true).click(); await btn(page, '4 meals').click(); await btn(page, 'Plan my day').click();
  const rows = page.locator('.dayplan li'); eq(await rows.count(), 4); await shot(page, 'day');
  await page.getByText('What you need').click(); assert(await page.locator('details[open] .rows li').count() > 3);
  const was = await plan(); await btn(page, 'Swap').first().click(); await shot(page, 'sheet-day-swap'); await page.locator('[data-act="day-pick"]').first().click();
  const now = await plan(); assert(now.meals[0].recipe !== was.meals[0].recipe); eq(now.meals.slice(1), was.meals.slice(1)); await btn(page, 'Undo').click(); eq(await plan(), was);
  await rows.first().locator('.line').click(); const k = was.meals[0].k; await btn(page, k >= 2 ? 'Fewer servings' : 'More servings').click(); await btn(page, 'Close').click(); assert((await plan()).meals[0].k !== k, 'a changed portion is kept');
  await btn(page, 'Ate it').first().click(); let s = await state(page); eq([s.meals.at(-1).date, s.meals.at(-1).planId], ['2027-01-02', was.meals[0].id]); eq(await page.getByText('Eaten ✓').count(), 1);
  await btn(page, 'Change the rest').click(); eq((await plan()).meals[0].id, was.meals[0].id); eq(await rows.count(), 4);
  await tab(page, 'Today'); eq(await page.locator('.dayplan li').count(), 3); await shot(page, 'day-today'); await btn(page, 'Ate it').first().click(); eq(await page.locator('.dayplan li').count(), 2);
  await tab(page, 'Food'); await btn(page, 'Log', true).click(); await page.locator('[data-act="meal-open"]').first().click(); await btn(page, 'Delete', true).click(); await tab(page, 'Today'); eq(await page.locator('.dayplan li').count(), 3, 'back on the plan');
  await tab(page, 'Food'); await btn(page, 'Plan', true).click(); await btn(page, 'Tomorrow').click(); await btn(page, 'Mike Dolce style', true).click(); await btn(page, '5 meals').click(); await btn(page, 'Plan my day').click();
  eq((await plan('2027-01-03')).meals.length, 5); eq(await btn(page, 'Ate it').count(), 0, 'not yet'); await page.setViewportSize({ width: 340, height: 844 }); await shot(page, 'day-dolce');
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'fits a narrow phone');
  eq(errors, []); await ctx.close();
});

test('weekly balance shows sets against the plan, takes a correction, and warns on Today', async () => {
  const data = seed(), sets = (n) => Array(n).fill({ kg: 40, reps: 8 });
  data.workouts[2].entries = [{ name: 'Curl', tech: '', sets: sets(14) }, { name: 'Leg press', tech: '', sets: sets(9) }, { name: 'Mystery move', tech: '', sets: sets(3) }];
  const { ctx, page, errors } = await moved({ data });
  await tab(page, 'Train'); await btn(page, 'History', true).click();
  const row = (g) => page.locator('.balance li', { hasText: g }).innerText();
  assert((await row('Arms')).replace(/\s+/g, ' ').startsWith('Arms 14'), await row('Arms'));
  await page.getByText('Arm-heavy: 61%').waitFor(); await page.getByText('1 exercise not sorted yet').waitFor();
  await shot(page, 'balance');
  await btn(page, 'See or change what counted').click();
  const over = await page.locator('#sheet-wrap .rows li').evaluateAll((ls) => ls.some((l) => { const n = l.querySelector('label'), x = l.querySelector('select').getBoundingClientRect(); return n.scrollWidth > n.clientWidth + 1 || n.getBoundingClientRect().width < 120 || n.getBoundingClientRect().right > x.left; }));
  assert(!over, 'the dropdown leaves room for the name');
  await page.locator('#sheet-wrap').getByLabel('Mystery move').selectOption('Back'); await btn(page, 'Done', true).click();
  assert((await row('Back')).replace(/\s+/g, ' ').startsWith('Back 3'), 'the correction counts');
  await btn(page, 'Week before').click(); await page.getByText('Last week', { exact: true }).waitFor();
  await tab(page, 'Today'); await page.getByText('Arm-heavy: 54%').waitFor();
  eq(errors, []); await ctx.close();
});

test('saved videos: load a list, search, use one, make a workout, and add a shared link', async () => {
  const { ctx, page, errors } = await moved();
  const row = (n, x) => ({ name: 'Arm Exercise (see source video)', status: 'partially identified', primary_muscle: 'biceps', equipment: ['varies'], how_to_perform: 'General.', protocol_from_description: [], listed_movements: [], source_url: `https://facebook.com/reel/10000${n}/`, source_title: `Video ${n} <b>`, ...x });
  const many = Array.from({ length: 30 }, (_, i) => row(100 + i)).concat(row(200, { name: 'Cable Row', status: 'identified', primary_muscle: 'back', equipment: ['cable'] }), row(201, { listed_movements: ['1. KB Curl', '2. KB Clean'], protocol_from_description: ['10 reps', '4 sets'], source_title: 'Bell arms' }));
  await tab(page, 'Train'); await btn(page, 'Videos', true).click();
  await page.locator('[data-ch="vid-file"]').setInputFiles({ name: 'v.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(many)) });
  await page.getByText('Added 32 videos.').waitFor(); await btn(page, 'Done', true).click();
  eq(await page.locator('.vid').count(), 25); await btn(page, 'Show more').click(); eq(await page.locator('.vid').count(), 32);
  await shot(page, 'videos');
  await page.locator('[data-in="vid-q"]').fill('cable'); eq(await page.locator('.vid').count(), 1);
  await page.locator('.vid').click();
  const link = page.getByRole('link', { name: 'Watch on Facebook' });
  eq([await link.getAttribute('href'), await link.getAttribute('rel')], ['https://facebook.com/reel/10000200/', 'noopener noreferrer']);
  await shot(page, 'sheet-video');
  await btn(page, 'Add to today').click(); await page.locator('.exname b', { hasText: 'Cable Row' }).waitFor();
  await btn(page, 'Videos', true).click(); await page.locator('[data-in="vid-q"]').fill('bell'); await page.locator('.vid').click();
  await btn(page, 'Make this a workout').click();
  eq(await page.locator('[data-in="wk-text"]').inputValue(), 'KB Curl 4x10\nKB Clean 4x10');
  await btn(page, 'Save this workout').click(); eq(await page.locator('[data-ch="day"] option:checked').innerText(), 'Bell arms');
  await btn(page, 'Videos', true).click(); await page.locator('[data-in="vid-q"]').fill('video 105'); await page.locator('.vid').click();
  await page.getByText('doesn\'t name the exercise').waitFor();
  await page.locator('[data-form="vid-edit"] [name="exercise"]').fill('Hammer curl'); await btn(page, 'Save', true).click();
  await btn(page, 'Add to today').waitFor();
  await page.goto(`${NEW}?share=1&title=&text=${encodeURIComponent('Lat tip https://www.facebook.com/reel/99999999/?a=1')}`);
  eq(await page.locator('[data-form="vid-link"] [name="title"]').inputValue(), 'Lat tip');
  await btn(page, 'Save video').click();
  const s = await state(page); eq([s.videos.length, s.videos.at(-1).id, s.videos.find((v) => v.id === 'fb-10000105').exercise], [33, 'fb-99999999', 'Hammer curl']);
  assert(!page.url().includes('share'), 'a reload does not ask again');
  eq(errors, []); await ctx.close();
});

test('plates adjust by meat and eggs, undo works, and yesterday repeats', async () => {
  const { ctx, page } = await moved();
  await btn(page, /Change amounts: 250 g steak/).click();
  await btn(page, 'Less meat').click(); await btn(page, 'More eggs').click();
  await shot(page, 'sheet-plate');
  await btn(page, 'Add to the log').click();
  let s = await state(page);
  eq(s.meals.at(-1).name, '225 g steak + 7 eggs'); eq(s.meals.at(-1).kcal, 906);
  await btn(page, 'Undo').click(); eq((await state(page)).meals.length, 2);
  await btn(page, 'Repeat yesterday (2)').click();
  s = await state(page); eq(s.meals.filter((m) => m.date === '2027-01-01').map((m) => m.name), ['Porridge', 'Chicken']);
  await tab(page, 'Food'); await btn(page, 'Saved meals').click();
  await page.getByLabel('Search saved meals').fill('salmon');
  assert(await page.locator('#saved-list button').count() > 0, 'finds saved meals');
  await page.keyboard.press('Escape');
  await btn(page, 'Queue the next block').click(); await page.getByText('Mike Dolce style').click(); await btn(page, 'Add block').click();
  s = await state(page); eq(s.blocks.map((b) => [b.style, b.start]), [['gironda', '2027-01-01'], ['dolce', '2027-01-29']]);
  await shot(page, 'food');
  await ctx.close();
});

test('a carb day counts as on plan, and yesterday can still be answered', async () => {
  const { ctx, page } = await moved({ time: '2027-01-05T19:00:00' });
  assert(await page.getByText('Carb meal today.').isVisible(), 'carb note');
  assert(await page.getByText('Carb meal counts as on plan').isVisible(), 'chain note');
  await page.locator('.note', { hasText: 'Yesterday' }).getByRole('button', { name: 'Yes' }).click();
  eq((await state(page)).chainLog.clean, { '2027-01-04': 'y' });
  await btn(page, /^No weed/).first().click(); await btn(page, 'I slipped today').click();
  assert(await page.getByText('Slipped today. Day 1 is tomorrow').isVisible(), 'slip');
  await btn(page, 'Undo').click();
  assert(await page.getByText('Since 7 Jul').isVisible(), 'undone');
  await ctx.close();
});

test('workout: three alternatives, today-only swap, own exercise, and rest buttons on a one-off exercise', async () => {
  const { ctx, page, errors } = await moved();
  await tab(page, 'Train');
  const before = (await state(page)).programs.my4week, first = page.locator('.ex').first(), name = await first.locator('.exname b').innerText();
  await shot(page, 'train');
  await first.locator('.exname').click();
  await page.locator('.alt').first().waitFor();
  eq(await page.locator('.alt').count(), 3);
  await shot(page, 'sheet-swap');
  const alt = await page.locator('.alt b').first().innerText();
  await page.locator('.alt').first().click();
  eq(await first.locator('.exname b').innerText(), alt);
  eq((await state(page)).programs.my4week, before, 'programme unchanged');
  await btn(page, '+ Add an exercise').click();
  await page.getByText('Add your own exercise').click();
  await page.locator('#own [name="name"]').fill('Belt squat'); await page.locator('#own select').selectOption('quadriceps');
  await btn(page, 'Save and use it').click();
  const mine = page.locator('.ex', { hasText: 'Belt squat' });
  await mine.getByRole('button', { name: '180', exact: true }).click();
  eq(await mine.getByRole('button', { name: '180', exact: true }).getAttribute('aria-pressed'), 'true', 'rest choice sticks');
  await mine.getByRole('button', { name: 'Start' }).click();
  eq(await page.locator('#rest-clock').innerText(), '3:00');
  await mine.getByLabel(/set 1, kg/).fill('80'); await mine.getByLabel(/set 1, reps/).fill('10');
  await page.reload(); await tab(page, 'Train');
  eq(await page.locator('.ex', { hasText: 'Belt squat' }).getByLabel(/set 1, kg/).inputValue(), '80', 'typed sets survive a reload');
  await btn(page, 'Complete session').click();
  const s = await state(page);
  eq(s.workouts.at(-1).entries.map((e) => [e.name, e.sets]), [['Belt squat', [{ kg: 80, reps: 10 }]]]);
  assert(await page.getByText('1 of 2 sessions this week').isVisible(), 'gym chain ticks itself');
  assert(await page.getByText('Your last session isn\'t backed up.').isVisible(), 'warns when backup is off');
  await shot(page, 'today-warning');
  assert(name !== alt, 'swapped'); eq(errors, []); await ctx.close();
});

test('mid-workout: swap to a past exercise with undo, put one off, start now, repeat a session, and fix names', async () => {
  const { ctx, page, errors } = await moved();
  await tab(page, 'Train');
  const names = () => page.locator('.exname b').allInnerTexts(), was = await names();
  await page.locator('.exname').first().click();
  const row = page.locator('#wk-hits .line').first(); await row.waitFor();
  await page.waitForFunction(() => document.querySelectorAll('.alt').length === 3); await shot(page, 'sheet-swap-new');
  assert(await page.locator('.alt').evaluateAll((l) => l.every((b) => b.scrollHeight <= b.clientHeight + 1)), 'no cut-off text on the suggestions');
  const other = await row.locator('span').first().innerText(); await row.click();
  eq((await names())[0], other); await btn(page, 'Undo').click(); eq(await names(), was, 'undo puts it back');
  await page.locator('.exname').first().click(); await btn(page, /Do this one last/).click(); eq(await names(), [...was.slice(1), was[0]], 'moved to the end');
  await btn(page, 'Undo').click(); eq(await names(), was);
  await btn(page, '+ New workout').click(); await btn(page, /^Start now/).click();
  await page.locator('[data-act="pick-group"][data-v="Chest"]').click(); await shot(page, 'sheet-add-group');
  await page.locator('[data-in="wk-find"]').fill('Dumbell bench thing'); await page.locator('#wk-hits .line', { hasText: 'Your own' }).click();
  eq(await names(), ['Dumbell bench thing']);
  await page.getByLabel(/set 1, kg/).fill('20'); await page.getByLabel(/set 1, reps/).fill('9'); await btn(page, 'Complete session').click();
  await tab(page, 'Train'); await btn(page, 'History').click();
  await btn(page, 'See and fix').click(); await shot(page, 'sheet-names'); await btn(page, 'Fix the ticked ones').click();
  eq((await state(page)).workouts.at(-1).entries[0].name, 'Dumbbell Bench Thing');
  await page.locator('.session summary').first().click(); await btn(page, 'Do this workout again').first().click();
  eq(await names(), ['Dumbbell Bench Thing']); await btn(page, 'As planned').click(); eq(await page.getByLabel(/set 1, reps/).inputValue(), '9'); await shot(page, 'again');
  eq(errors, []); await ctx.close();
});

test('no dairy: set ahead, changes recipes from its first day, and a barcode says yes, no or not known', async () => {
  const { ctx, page, errors } = await moved({ time: '2026-12-30T12:00:00' }), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  const nut = { 'energy-kcal_100g': 250, proteins_100g: 30, fat_100g: 12, carbohydrates_100g: 25 }; let asked = 0, up = true;
  const list = { 50111111: { product_name: 'Jerky <hot>', nutriments: nut, serving_quantity: 40, ingredients_text: 'Beef, salt', allergens_tags: [] }, 50222222: { product_name: 'Cheese puffs', nutriments: nut, ingredients_text: 'Maize, whey powder', allergens_tags: ['en:milk'] }, 50333333: { product_name: 'Mystery bar', nutriments: nut }, 50444444: { product_name: 'No numbers', ingredients_text: 'Water' } };
  await ctx.route(/openfoodfacts\.org/, (r) => { asked += 1; const p = list[r.request().url().match(/product\/(\d+)/)[1]]; return !up ? r.abort() : p ? r.fulfill({ headers: cors, json: { status: 1, product: p } }) : r.fulfill({ status: 404, headers: cors, json: { status: 0 } }); });
  await tab(page, 'Food'); await btn(page, 'Recipes').click(); await page.locator('[data-ch="no-dairy"]').check();
  await page.getByText('No dairy starts 1 Jan, and its chain is on Today').waitFor(); await page.locator('[data-in="rec-q"]').fill('omelette'); await page.getByText('Ham and cheese omelette').waitFor();
  await ctx.clock.setFixedTime(new Date('2027-01-01T12:00:00Z')); await page.reload();
  await page.getByText('No dairy').first().waitFor(); eq((await state(page)).chains.filter((c) => /dairy/i.test(c.name)).map((c) => c.since), ['2027-01-01']);
  await tab(page, 'Food'); await btn(page, 'Recipes').click(); await page.locator('[data-in="rec-q"]').fill('omelette'); await page.getByText('Ham omelette').waitFor(); eq(await page.getByText('Ham and cheese omelette').count(), 0); await shot(page, 'nodairy');
  await tab(page, 'Today'); await btn(page, 'Scan a barcode').click();
  const look = async (c) => { await page.locator('[data-form="code"] input').fill(c); await btn(page, 'Look up').click(); }, says = () => page.locator('.verdict > b').innerText();
  await look('50222222'); await page.locator('.verdict').waitFor(); eq(await says(), '✕ Has dairy'); await shot(page, 'sheet-scan-bad'); await btn(page, 'Scan another').click();
  await look('50333333'); await page.locator('.verdict').waitFor(); eq(await says(), '? Dairy not known'); await btn(page, 'Scan another').click();
  await look('50444444'); await page.getByText('No calories are listed').waitFor(); await btn(page, 'Scan another').click();
  await look('50999999'); await page.getByText('isn\'t in the food list').waitFor(); await page.getByRole('dialog').getByRole('button', { name: 'Type it in' }).waitFor();
  await look('50111111'); await page.locator('.verdict').waitFor(); eq(await says(), '✓ No dairy listed'); eq(await page.getByLabel('Grams eaten').inputValue(), '40'); assert(await page.getByText('100 kcal').isVisible()); await shot(page, 'sheet-scan-ok');
  await page.getByLabel('Grams eaten').fill('100'); await page.getByText('More carbs than your 20 g').waitFor(); await btn(page, 'Close').click(); eq((await state(page)).meals.filter((m) => /Jerky/.test(m.name)).length, 0, 'checking logs nothing');
  const n = asked; up = false; await page.goto(`${NEW}?scan=1`); await look('50111111'); await page.locator('.verdict').waitFor(); eq(asked, n, 'known foods work with no signal');
  await btn(page, 'Add to the log').click(); eq((await state(page)).meals.at(-1).kcal, 100);
  await btn(page, /^Change amounts: 250 g steak/).first().click(); for (let i = 0; i < 3; i++) await btn(page, 'More dripping or lard').click(); await shot(page, 'sheet-dripping'); await btn(page, 'Add to the log').click();
  eq([(await state(page)).meals.at(-1).name, (await state(page)).meals.at(-1).kcal], ['250 g steak + 6 eggs + 15 g dripping', 1015]);
  eq(errors, []); await ctx.close();
});

test('browse: each programme on its own card, one workout for today, and a new programme to follow', async () => {
  const { ctx, page, errors } = await moved({ time: '2027-01-05T12:00:00' }), prog = (n) => page.getByRole('region', { name: n });
  await tab(page, 'Train'); await btn(page, 'Browse', true).click(); assert(await page.locator('.prog').count() >= 20); eq(await page.locator('.progbody').count(), 1, 'only the one in use starts open'); await shot(page, 'browse'); 
  await btn(page, 'Size', true).click(); await prog('90s Mass Monster').locator('.proghead').click(); await shot(page, 'browse-monster'); await prog('90s Mass Monster').getByRole('button', { name: 'Chest and calves' }).click(); await page.getByText('15 min treadmill walk, 3.0 mph, incline 8').waitFor(); await shot(page, 'sheet-monster');
  await btn(page, 'Copy to My workouts').click(); await btn(page, 'Log the walk').click(); eq([await page.getByLabel('Fasted: no food before it').isChecked(), await page.getByRole('dialog').getByLabel('Minutes', { exact: true }).last().inputValue()], [false, '15']); await btn(page, 'Close').click();
  await btn(page, 'Browse', true).click(); eq(Object.keys((await state(page)).programs).some((k) => k.startsWith('r-')), false);
  await btn(page, 'Kettlebell', true).click(); eq(await page.locator('.prog').count(), 4); await prog('Swings and Get-Ups').locator('.proghead').click(); await shot(page, 'browse-bells');
  await btn(page, 'Quick or away', true).click(); await prog('Half an Hour').locator('.proghead').click(); await shot(page, 'browse-quick'); eq(Object.keys((await state(page)).programs).some((k) => k.startsWith('r-')), false, 'looking saves nothing');
  await prog('Half an Hour').getByRole('button', { name: 'Upper body' }).click(); await shot(page, 'sheet-workout'); await btn(page, 'Do this workout').click();
  await page.getByRole('heading', { name: 'Upper body' }).waitFor(); eq(await page.locator('.exno').first().innerText(), '1 of 4');
  await page.locator('.ex').first().locator('[data-k="kg"]').first().fill('60'); await page.locator('.ex').first().locator('[data-k="reps"]').first().fill('8'); await shot(page, 'browse-doing');
  await page.reload(); await tab(page, 'Train'); await page.getByRole('heading', { name: 'Upper body' }).waitFor(); await btn(page, 'Complete session').click();
  let s = await state(page); eq([s.workouts.at(-1).programName, s.workouts.at(-1).entries.length, s.settings.family], ['Half an Hour', 1, 'cycle']);
  await tab(page, 'Train'); await page.getByText('My 4-Week Program').first().waitFor();
  await btn(page, 'Browse workouts').click(); await btn(page, 'Strength', true).click(); await prog('PHUL').locator('.proghead').click(); await btn(page, 'Use this programme').click(); await page.getByRole('heading', { name: 'Upper power' }).waitFor();
  s = await state(page); eq([s.settings.family, s.settings.active.ready, s.settings.active.cycle], ['ready', 'r-phul', 'my4week']);
  await btn(page, 'Browse workouts').click(); await btn(page, 'All', true).click(); await prog('Short Extras').locator('.proghead').click(); await prog('Short Extras').getByRole('button', { name: 'Core' }).click(); await btn(page, 'Copy to My workouts').click();
  s = await state(page); eq(Object.values(s.programs).find((p) => p.name === 'My workouts').days.at(-1).name, 'Core'); eq(errors, []); await ctx.close();
});

test('cardio and the week: one tap logs it, a day is edited once or for good, and the week shows it', async () => {
  const { ctx, page, errors } = await moved({ time: '2027-01-04T07:00:00' }), dlg = page.getByRole('dialog');
  const row = page.locator('.chains li', { hasText: 'Fasted cardio' }); await row.getByText('0 of 5 days this week').waitFor(); await shot(page, 'plan-today');
  await row.locator('.tick').click(); await row.getByText('1 of 5 days this week').waitFor(); eq((await state(page)).cardio.map((x) => [x.date, x.mins, x.kind]), [['2027-01-04', 30, 'Walk']]); eq(await page.locator('.plan-today .done').count(), 1);
  await btn(page, 'Undo').click(); eq((await state(page)).cardio.length, 0);
  await btn(page, 'Log cardio').click(); await dlg.getByRole('button', { name: 'Bike' }).click(); await dlg.getByRole('button', { name: '45 min' }).click(); await shot(page, 'sheet-cardio'); await dlg.getByRole('button', { name: 'Save' }).click(); await row.getByText('1 of 5').waitFor();
  await btn(page, 'Edit today').click(); await btn(page, '+ Other').click(); await dlg.getByLabel('What, item 3').fill('Meal <prep>'); await dlg.getByLabel('Time (optional)').nth(0).fill('06:30'); await shot(page, 'sheet-plan'); await btn(page, /^Save for 4 Jan only/).click();
  await page.locator('.plan-today li', { hasText: 'Meal <prep>' }).locator('.tick').click(); eq(await page.locator('.plan-today .done').count(), 2);
  await page.locator('[data-act="today-tab"][data-v="week"]').click(); await page.getByText('Changed for this week only').waitFor(); await shot(page, 'week');
  await btn(page, 'Edit Saturday').click(); await dlg.locator('.planitem select').selectOption({ label: 'Sunday' }); await btn(page, 'Save for every Saturday').click(); await btn(page, 'Next week').click();
  await btn(page, 'Edit Sunday').getByText('Fasted cardio').waitFor(); eq(await page.getByText('Meal <prep>').count(), 0);
  await btn(page, 'Edit Sunday').click(); await dlg.locator('[data-act="pe-del"]').click(); await btn(page, 'Save for every Sunday').click(); await page.getByText('Only 4 cardio days done or planned. You need 5.').waitFor();
  await tab(page, 'Today'); await row.locator('.chainname').click(); await dlg.getByLabel('Days a week').fill('4'); await dlg.getByLabel('Minutes at least').fill('50'); await dlg.getByRole('button', { name: 'Save' }).click(); await row.getByText('0 of 4 days this week').waitFor();
  await page.reload(); eq((await state(page)).chains.filter((c) => c.type === 'cardio').length, 1); eq(errors, []); await ctx.close();
});

test('garmin: a screenshot is read on the phone, checked, saved, corrected and undone, and typing works offline', async () => {
  const { ctx, page, errors } = await moved(); let asked = 0, up = true;
  // Stands in for the reader: the same words and boxes the real one gives for a two-column screen.
  const words = [['Yesterday', 440, 120, 40], ['Steps', 70, 570, 40], ['Sleep', 590, 570, 40], ['12,846', 70, 640, 60], ['5h', 590, 640, 60], ['48m', 680, 640, 60], ['Resting', 70, 880, 40], ['53', 70, 950, 60]].map(([text, x0, y0, h]) => ({ text, confidence: 90, bbox: { x0, y0, x1: x0 + text.length * h * 0.55, y1: y0 + h } }));
  await ctx.route(/cdn\.jsdelivr\.net\/npm\/tesseract/, (r) => { asked += 1; return up ? r.fulfill({ contentType: 'text/javascript', body: `window.Tesseract={createWorker:async()=>({setParameters:async()=>{},recognize:async(c)=>({data:{words:c.width?${JSON.stringify(words)}:[]}})})}` }) : r.abort(); });
  const pic = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 800; c.getContext('2d').fillRect(0, 0, 400, 800); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  const add = () => page.locator('[data-ch="gm-file"]').first().setInputFiles({ name: 'g.png', mimeType: 'image/png', buffer: pic }), box = (n) => page.locator(`[data-form="gm"] [name="${n}"]`);
  up = false; await add(); await page.getByText('needs internet the first time').waitFor(); await btn(page, 'Close').click();
  up = true; await add(); await box('steps').waitFor(); eq(asked, 2);
  eq([await box('date').inputValue(), await box('h').inputValue(), await box('m').inputValue(), await box('rhr').inputValue(), await box('steps').inputValue()], ['2026-12-31', '5', '48', '53', '12846']);
  eq((await state(page)).garmin.length, 0, 'nothing saved before the check'); await page.getByText('See the picture').click(); assert(await page.getByAltText('Your Garmin screenshot').isVisible(), 'the picture to check against'); await shot(page, 'sheet-garmin');
  await box('date').fill('2027-01-01'); await box('steps').fill('13,000'); await btn(page, 'Save', true).click();
  const g = (await state(page)).garmin; eq(g.map((x) => [x.date, x.steps, x.sleepMin, x.rhr]), [['2027-01-01', 13000, 348, 53]]);
  assert(await page.getByText('Under 6 hours of sleep').isVisible(), 'advice on Today'); await shot(page, 'garmin-today');
  await btn(page, 'Undo').click(); eq((await state(page)).garmin, []);
  await btn(page, 'Type it in').click(); await box('rhr').fill('530'); await btn(page, 'Save', true).click(); await page.getByText('between 30 and 120').waitFor(); await box('rhr').fill('53'); await btn(page, 'Save', true).click();
  await tab(page, 'Body'); await page.getByText('Averages for the last 7 days').waitFor(); await shot(page, 'garmin-body'); await page.getByText('Every day (1)').click(); await page.getByLabel(/^Delete Garmin/).click(); eq((await state(page)).garmin, []);
  eq(errors, []); await ctx.close();
});

test('maximums show on each exercise and in History, and a record is called as you type', async () => {
  const { ctx, page, errors } = await moved();
  await tab(page, 'Train');
  const ex = page.locator('.ex').first(), name = await ex.locator('.exname b').innerText();
  eq(await ex.locator('.plate').count(), 0, 'nothing logged yet, no plate');
  const log = async (kg, reps) => { await ex.getByLabel(/set 1, kg/).fill(kg); await ex.getByLabel(/set 1, reps/).fill(reps); };
  await log('60', '10'); assert(!await ex.locator('.record').isVisible(), 'a first time is not a record');
  await btn(page, 'Complete session').click();
  await tab(page, 'Train');
  await page.locator('[data-ch="day"]').selectOption((await state(page)).workouts.at(-1).dayId);
  eq(await ex.locator('.exname b').innerText(), name);
  eq(await ex.locator('.plate').getAttribute('aria-label'), `${name}: personal best 60 kg × 10, last lift 60 kg × 10. See the chart`);
  assert(await ex.getByText('Last time 60 kg × 10').isVisible(), 'last time shows too');
  await log('60', '9'); assert(!await ex.locator('.record').isVisible(), 'below the best');
  await log('62.5', '10');
  eq(await ex.locator('.record').innerText(), 'New personal best: heavier than your best, a better estimated max');
  assert(await ex.locator('.plate.hot').count() === 1, 'the plate lights up');
  await shot(page, 'train-max');
  await ex.locator('.plate').click();
  eq(await page.locator('[data-ch="lift"] option:checked').innerText(), name, 'the plate opens its chart');
  const line = page.locator('[data-act="max"]', { hasText: name });
  assert(/60 kg × 10/.test(await line.innerText()) && /80 kg/.test(await line.innerText()), 'listed');
  await line.click(); eq(await page.locator('[data-ch="lift"] option:checked').innerText(), name, 'opens its chart');
  await page.setViewportSize({ width: 340, height: 640 });
  eq(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'fits a small phone');
  await shot(page, 'history-max');
  eq(errors, []); await ctx.close();
});

test('an older backup fills the gaps without removing anything, and past records wear a PR badge', async () => {
  const { ctx, page, errors } = await moved();
  await logSession(page);
  const mine = await state(page), full = seed(), lift = (id, date, kg) => ({ ...full.workouts[0], id, date, at: `${date}T18:00:00.000Z`, entries: [{ exId: 'a', name: 'Belt squat', tech: '', sets: [{ kg, reps: 8 }], note: '' }] });
  full.workouts.push(lift('lost1', '2026-12-10', 80), lift('lost2', '2026-12-12', 90));
  full.programs = { my4week: { ...mine.programs.my4week, name: 'My newer plan' } };
  await tab(page, 'More');
  const put = () => page.locator('input[data-ch="restore"]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ kind: 'gym-fuel-backup', at: '2026-12-13T10:00:00Z', state: full })) });
  await put();
  await page.getByText('Training sessions').waitFor(); await shot(page, 'sheet-add');
  await page.locator('#take-programmes').check(); await btn(page, 'Add what\'s missing').click();
  await page.getByText('Added 2 sessions').waitFor();
  let s = await state(page);
  eq(s.workouts.map((w) => w.id).sort(), [...mine.workouts.map((w) => w.id), 'lost1', 'lost2'].sort(), 'both logs together');
  eq([s.programs.my4week.name, s.weights, s.chains], ['My newer plan', mine.weights, mine.chains]);
  await page.reload();
  eq((await state(page)).programs.my4week.name, 'My newer plan', 'the current app does not put the older plan back');
  await tab(page, 'Train'); await btn(page, 'History').click();
  const badge = (d) => page.locator('details.session', { hasText: d }).locator('summary .pr').count();
  eq([await badge('10 Dec'), await badge('12 Dec')], [0, 1]);
  await tab(page, 'More'); await put(); await page.getByText('already has every entry').waitFor();
  eq(errors, []); await ctx.close();
});

test('Drive: a completed session is sent at once, a failure is shown, and a clean browser restores it with photos', async () => {
  const g = {}, { ctx, page, errors } = await moved({ drive: g });
  await tab(page, 'Body'); await addPhoto(page); await shot(page, 'body');
  const photos = await photoBytes(page);
  await tab(page, 'More'); await shot(page, 'more');
  await btn(page, 'Turn on Drive backup').click(); await page.getByText('Drive backup is on').waitFor();
  eq([...g.files.values()].map((f) => f.name.replace(/photo-.*/, 'photo')), ['iron-and-eggs-2027-photo', 'iron-and-eggs-2027-latest.json', 'iron-and-eggs-2027-2027-01-01.json']);
  g.fail = true;
  await logSession(page);
  await page.getByText('Your last session isn\'t backed up.').waitFor();
  g.fail = false;
  await btn(page, 'Try now').click();
  await page.getByText('Your last session isn\'t backed up.').waitFor({ state: 'detached' });
  await page.getByText('Backing up your session').waitFor({ state: 'detached' });
  const latest = JSON.parse([...g.files.values()].find((f) => /latest/.test(f.name)).data);
  eq(latest.state.workouts.length, 4, 'the new session is in the backup');
  assert(g.auth.every((a) => a === 'Bearer SECRET-TOKEN'), 'signed requests');
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  assert(!stored.includes('SECRET-TOKEN') && !JSON.stringify(latest).includes('SECRET-TOKEN'), 'the token is never stored');
  const want = await state(page);
  eq(errors, []); await ctx.close();

  const b = await open({ drive: g });
  await btn(b.page, 'Restore from Google Drive').click();
  await b.page.getByText('Latest').click();
  await btn(b.page, 'Restore', true).click();
  await b.page.getByText('Restored 4 sessions and 1 photo').waitFor();
  const got = await state(b.page);
  for (const k of ['workouts', 'weights', 'meals', 'measurements', 'chains', 'chainLog', 'blocks', 'photos', 'programs']) eq(got[k], want[k], k);
  eq(await photoBytes(b.page), photos, 'photos match byte for byte');
  await tab(b.page, 'Body'); await b.page.locator('#photos img').first().waitFor();
  eq(b.errors, []); await b.ctx.close();
});

test('Drive: a log that lacks sessions never replaces a fuller backup, and can add them', async () => {
  const g = {}, { ctx, page, errors } = await moved({ drive: g });
  await tab(page, 'More'); await btn(page, 'Turn on Drive backup').click(); await page.getByText('Drive backup is on').waitFor();
  const file = [...g.files.values()].find((f) => /latest/.test(f.name)), full = JSON.parse(file.data);
  full.state.workouts.push({ ...full.state.workouts[0], id: 'other-phone', date: '2026-12-30', at: '2026-12-30T18:00:00.000Z' });
  file.data = Buffer.from(JSON.stringify(full)); // another phone wrote it
  await btn(page, 'Back up now').click();
  await page.getByText('Your Drive backup has 1 session that this log doesn').waitFor();
  eq(JSON.parse(file.data).state.workouts.length, 4, 'not replaced');
  await shot(page, 'drive-ahead');
  await page.reload(); await page.getByText('Backup paused.').waitFor();
  await btn(page, 'Look').click(); await btn(page, 'See what\'s missing here').click();
  await btn(page, 'Add what\'s missing').click();
  await page.getByText('Backup paused.').waitFor({ state: 'detached' });
  assert((await state(page)).workouts.some((w) => w.id === 'other-phone'), 'added here');
  eq(JSON.parse(file.data).state.workouts.length, 4);
  eq(errors, []); await ctx.close();
});

test('a backup file with photos restores onto a clean browser, and a broken one changes nothing', async () => {
  const { ctx, page } = await moved();
  await tab(page, 'Body'); await addPhoto(page); const photos = await photoBytes(page);
  await tab(page, 'More');
  const [dl] = await Promise.all([page.waitForEvent('download'), btn(page, 'Save a backup file, with photos').click()]);
  const file = await dl.path(), want = await state(page);
  const b = await open();
  const put = (buffer) => b.page.locator('input[data-ch="restore"]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer });
  await put(fs.readFileSync(file).subarray(0, 900));
  await b.page.getByText('can\'t be read').waitFor(); eq(await state(b.page), null);
  await put(fs.readFileSync(file)); await btn(b.page, 'Restore', true).click();
  await b.page.getByText('Restored 3 sessions and 1 photo').waitFor();
  const got = await state(b.page);
  eq(got.workouts, want.workouts); eq(got.blocks, want.blocks); eq(await photoBytes(b.page), photos);
  await ctx.close(); await b.ctx.close();
});

test('a camera that fails late leaves the barcode being typed alone', async () => {
  const { ctx, page, errors } = await moved();
  await page.evaluate(() => { Scan.canScan = () => true; Scan.start = () => new Promise((ok, no) => { window.failCamera = no; }); });
  await tab(page, 'Food'); await btn(page, 'Barcode').click();
  await page.locator('[data-form="code"] input').fill('50123');
  await page.evaluate(() => window.failCamera(new Error('no camera')));
  await page.getByText('The camera isn\'t available').waitFor();
  eq(await page.locator('[data-form="code"] input').inputValue(), '50123'); eq(await page.locator('#cam').count(), 0);
  eq(errors, []); await ctx.close();
});

test('barcode and photo entry add new food, and a cancelled photo is not kept', async () => {
  const { ctx, page, errors } = await moved(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await ctx.route(/openfoodfacts\.org/, (r) => r.fulfill({ headers: cors, json: { status: 1, product: { product_name: 'Skyr', nutriments: { 'energy-kcal_100g': 60, proteins_100g: 11, fat_100g: 0.2, carbohydrates_100g: 4 } } } }));
  let sent = '';
  await ctx.route(/generativelanguage\.googleapis\.com/, (r) => { sent = r.request().headers()['x-goog-api-key'] || sent; return r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: cors }) : r.fulfill({ headers: cors, json: { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ kind: 'meal', notes: '', items: [{ name: 'Rice', grams: 200, kcal: 260, protein_g: 5, carbs_g: 56, fat_g: 1, confidence: 'medium' }] }) }] } }] } }); });
  await tab(page, 'More'); await btn(page, 'Gemini', true).click();
  await page.locator('[data-form="ai-key"] input').fill('test-key'); await page.locator('[data-form="ai-key"] button').click();
  assert(!JSON.stringify(await state(page)).includes('test-key'), 'the key stays out of the data');
  await tab(page, 'Food'); await btn(page, 'Barcode').click();
  await page.locator('[data-form="code"] input').fill('5012345678900'); await btn(page, 'Look up').click();
  await page.getByLabel('Grams eaten').fill('150'); await btn(page, 'Add to the log').click();
  let s = await state(page); eq([s.meals.at(-1).name, s.meals.at(-1).kcal, s.meals.at(-1).p], ['Skyr, 150 g', 90, 16.5]);
  const pick = () => page.locator('input[data-ch="meal-photo"]').setInputFiles({ name: 'f.png', mimeType: 'image/png', buffer: JPG });
  await pick(); await btn(page, 'Work it out with Gemini').click();
  await page.locator('[data-k="grams"]').fill('100'); await btn(page, 'Add 1 food').click();
  s = await state(page); eq([s.meals.at(-1).name, s.meals.at(-1).kcal, s.meals.at(-1).c], ['Rice, 100 g', 130, 28]); eq(sent, 'test-key');
  await page.getByText('Added 1 food').waitFor(); eq((await photoBytes(page)).length, 1);
  await ctx.clock.setFixedTime(new Date('2027-01-01T19:05:00Z'));
  await pick(); await page.getByRole('dialog').waitFor(); await btn(page, 'Close').click(); await page.waitForTimeout(200);
  eq((await photoBytes(page)).length, 1, 'cancelled photo removed');
  eq(errors, []); await ctx.close();
});

test('waist, the trend and the end-of-block review', async () => {
  const { ctx, page, errors } = await moved({ time: '2027-01-29T09:00:00' });
  await page.getByLabel('Waist at the navel (cm)').fill('94.5'); await page.locator('#kg').focus();
  eq((await state(page)).measurements.at(-1), { date: '2027-01-29', waist: 94.5 });
  await btn(page, 'See the review').click();
  assert(await page.getByRole('dialog', { name: 'Block review' }).getByText('0 of 28').isVisible(), 'days on plan');
  await shot(page, 'sheet-review'); await page.keyboard.press('Escape');
  await tab(page, 'Body');
  eq(await page.locator('#trend svg').count(), 2);
  await page.locator('#trend svg').first().click();
  assert(/kg/.test(await page.locator('#readout').innerText()), 'the chart reads out a day');
  eq(errors, []); await ctx.close();
});

test('every screen fits a small phone and the app opens offline', async () => {
  const { ctx, page, errors } = await moved({ sw: 'allow', time: null });
  await page.setViewportSize({ width: 340, height: 640 });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(async () => (await (await caches.open((await caches.keys()).find((k) => k.startsWith('ironeggs-v1')))).keys()).length > 25);
  await ctx.setOffline(true); server.closeAllConnections();
  await page.reload();
  for (const t of ['Today', 'Train', 'Food', 'Body', 'More']) {
    await tab(page, t);
    const over = await page.evaluate(() => [...document.querySelectorAll('main *, #bar *, #nav *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('.sr, svg')).map((e) => e.className || e.tagName));
    eq(over, [], `${t} overflows`);
  }
  await tab(page, 'Train'); await page.locator('.exname').first().click(); await page.locator('.alt').first().waitFor();
  eq(errors, []); await ctx.close();
});

const results = await Promise.all([0, 1, 2].map(async (lane) => {
  let ok = 0;
  for (const [i, [name, fn]] of tests.entries()) {
    if (i % 3 !== lane) continue;
    try { await fn(); ok++; console.log(`  ✓ ${name}`); } catch (e) { console.log(`  ✗ ${name}\n      ${e.message.split('\n').slice(0, 6).join('\n      ')}`); }
  }
  return ok;
}));
await browser.close(); server.close();
const passed = results.reduce((a, b) => a + b, 0);
console.log(`\n${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
