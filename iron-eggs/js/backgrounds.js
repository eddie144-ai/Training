// Your own photos behind the app, a different one each time you open it or change tab. They stay on this phone, in
// their own database: never in the site, a backup or Drive, so the public code holds no pictures.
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

let pics = []; // [{ id, url }], oldest first
const turn = () => { try { return Number(localStorage.getItem(TURN)) || 0; } catch { return 0; } };
function show(n) {
  const el = document.getElementById('backdrop'), pic = pics.length ? pics[n % pics.length] : null;
  document.documentElement.toggleAttribute('data-photo', !!pic);
  if (!pic) { el.replaceChildren(); return; }
  try { localStorage.setItem(TURN, String(n % pics.length)); } catch { /* it starts from the first next time */ }
  if (el.lastElementChild?.src === pic.url) return;
  const img = new Image();
  img.alt = ''; img.src = pic.url;
  el.append(img);
  while (el.children.length > 2) el.firstElementChild.remove(); // the last one stays under the new one while it fades in
}
export const Backgrounds = {
  list: () => pics,
  next: () => show(turn() + 1),
  async load(step = 0) {
    let recs = [];
    try { recs = await run('readonly', (s) => s.getAll()); } catch { /* no photos, plain background */ }
    for (const p of pics) if (!recs.some((r) => r.id === p.id)) URL.revokeObjectURL(p.url);
    const had = new Map(pics.map((p) => [p.id, p]));
    pics = recs.sort((a, b) => a.id.localeCompare(b.id)).map((r) => had.get(r.id) || { id: r.id, url: URL.createObjectURL(r.blob) });
    show(turn() + step);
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
  async remove(id) { await run('readwrite', (s) => s.delete(id)); await this.load(); },
};
