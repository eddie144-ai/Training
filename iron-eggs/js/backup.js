// Backup files and restore. A file holds the whole state and, unless left out, every photo as base64, so one file
// can rebuild the app on a clean browser. Files from the current app restore here too.
import { importLegacy, isLegacy, normalise, VERSION } from './importer.js';

export const KIND = 'iron-eggs-backup';
export const OLD_KIND = 'gym-fuel-backup';

const toBase64 = async (blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
function fromBase64(text, type) {
  const s = atob(text);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return new Blob([bytes], { type });
}
export async function packPhotos(recs) {
  const out = [];
  for (const { blob, ...rest } of recs) if (blob) out.push({ ...rest, type: rest.type || blob.type || 'image/jpeg', data: await toBase64(blob) });
  return out;
}
export const unpackPhotos = (list) => (Array.isArray(list) ? list : []).filter((p) => p && typeof p.id === 'string' && typeof p.data === 'string')
  .map(({ data, ...rest }) => ({ ...rest, blob: fromBase64(data, /^image\/(jpeg|png|webp|gif)$/.test(rest.type) ? rest.type : 'image/jpeg') }));

export async function makeBackup(state, photos, kind = KIND) {
  return new Blob([JSON.stringify({ kind, at: new Date().toISOString(), state, photos: await packPhotos(photos) })], { type: 'application/json' });
}
// { state, photos, at, old } or { error }. Nothing is written until the whole file has been read and checked.
export function readBackup(text, date, Meals) {
  let d;
  try { d = JSON.parse(text); } catch { return { error: 'That file can\'t be read. It may be cut short.' }; }
  const s = d?.state;
  if (![KIND, OLD_KIND].includes(d?.kind) || !s?.settings) return { error: 'That isn\'t an Iron & Eggs backup.' };
  if ((s.v || 1) > VERSION) return { error: 'That backup is from a newer version. Update the app, then try again.' };
  let photos;
  try { photos = unpackPhotos(d.photos); } catch { return { error: 'A photo in that backup is damaged, so nothing was changed.' }; }
  const old = isLegacy(s);
  return { state: old ? importLegacy(s, date, Meals) : normalise(s), photos, at: d.at || '', old, source: s };
}
