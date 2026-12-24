// Photos behind the app, one for each screen. Ones you add stay on this phone, in their own database: never in the site,
// a backup or Drive.
const DB = 'ironeggs-backgrounds', TURN = 'ironeggs.background', LONG_SIDE = 1400;
const open = () => new Promise((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('pics', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((ok, no) => {
      const t = db.transaction('pics', mode), q = fn(t.objectStore('pics'));
      t.oncomplete = () => ok(q?.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error);
    });
  } finally { db.close(); }
}
export async function shrink(file, side = LONG_SIDE) {
  const bmp = await createImageBitmap(file), k = Math.min(1, side / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
  if (!blob) throw new Error('unreadable');
  return blob;
}

// The app's own photos: the original Iron & Eggs one, then photos/1.jpg onwards. sw.js keeps them for offline use.
const HIDDEN = 'ironeggs.background.hidden';
const BUILT_IN = ['../../gym-fuel/bg.jpg', ...Array.from({ length: 11 }, (_, i) => `../photos/${i + 1}.jpg`)].map((p, i) => ({ id: `app-${i}`, builtIn: true, url: new URL(p, import.meta.url).href }));
const SCREENS = ['today', 'train', 'food', 'body', 'more', 'history', 'videos', 'recipes'];
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* it starts from the first next time */ } };
const hidden = () => (read(HIDDEN) || '').split(',').filter(Boolean);
const builtIn = () => { const off = hidden(); return BUILT_IN.filter((p) => !off.includes(p.id)); };
let pics = builtIn(), screen = 0; // [{ id, url }], the app's own first, then yours, oldest first
// Each screen has its own photo, and they all move on by one each time the app is opened.
function show() {
  const el = document.getElementById('backdrop'), pic = pics.length ? pics[((Number(read(TURN)) || 0) + screen) % pics.length] : null;
  document.documentElement.toggleAttribute('data-photo', !!pic);
  if (!pic) { el.replaceChildren(); return; }
  if (el.lastElementChild?.src === pic.url) return;
  const img = new Image();
  img.alt = ''; img.onerror = () => img.remove(); img.src = pic.url;
  el.append(img);
  while (el.children.length > 2) el.firstElementChild.remove(); // the last one stays under the new one while it fades in
}
export const Backgrounds = {
  list: () => pics,
  someHidden: () => hidden().length > 0,
  on(name) { screen = Math.max(0, SCREENS.indexOf(name)); show(); },
  next() { write(TURN, String(((Number(read(TURN)) || 0) + 1) % (pics.length || 1))); show(); },
  async load() {
    let recs = [];
    try { recs = await run('readonly', (s) => s.getAll()); } catch { /* only the app's own */ }
    for (const p of pics) if (!p.builtIn && !recs.some((r) => r.id === p.id)) URL.revokeObjectURL(p.url);
    const had = new Map(pics.map((p) => [p.id, p]));
    pics = [...builtIn(), ...recs.sort((a, b) => a.id.localeCompare(b.id)).map((r) => had.get(r.id) || { id: r.id, url: URL.createObjectURL(r.blob) })];
    show();
  },
  // Returns how many were added. One that can't be read or stored is skipped.
  async add(files) {
    let n = 0;
    for (const f of files) {
      try { const blob = await shrink(f); await run('readwrite', (s) => s.put({ id: `${Date.now().toString(36)}-${String(n).padStart(3, '0')}`, blob })); n += 1; } catch { /* counted by the caller */ }
    }
    await this.load();
    return n;
  },
  async remove(id) { if (BUILT_IN.some((p) => p.id === id)) write(HIDDEN, [...hidden(), id].join()); else await run('readwrite', (s) => s.delete(id)); await this.load(); },
  async showAll() { write(HIDDEN, null); await this.load(); },
};
