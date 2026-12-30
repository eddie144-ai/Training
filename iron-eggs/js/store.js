// The live state, the half-typed workout, and saving. Everything is written to this phone the moment it changes.
/* global PROGRAM_TEMPLATES */
import { followOld, normalise } from './importer.js';
import { addCardioChain } from './chains.js';
import { today } from './util.js';
import { ensurePrograms } from './training.js';
import { Drive } from './drive.js';

export const KEY = 'ironeggs.v2', DRAFTS = 'ironeggs.drafts', OLD_KEY = 'gymfuel.v1', OLD_DRAFTS = 'gymfuel.drafts';
export const app = { S: null, drafts: {}, saved: true, unreadable: false };

const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
export function oldState() {
  try { const s = JSON.parse(read(OLD_KEY) || 'null'); return s?.settings ? s : null; } catch { return null; }
}
export function load() {
  app.S = null; app.unreadable = false;
  try { app.drafts = JSON.parse(read(DRAFTS) || '{}') || {}; } catch { app.drafts = {}; }
  const raw = read(KEY);
  if (!raw) return null;
  let s;
  try { s = JSON.parse(raw); } catch { app.unreadable = true; return null; } // left in place, never overwritten
  adopt(normalise(s));
  return app.S;
}
export function adopt(s) {
  ensurePrograms(s, PROGRAM_TEMPLATES);
  addCardioChain(s, today());
  app.S = s;
}
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(app.S)); app.saved = true; } catch { app.saved = false; }
  try { Drive.afterSave(); } catch { /* a backup problem must not stop a save */ }
  return app.saved;
}
export function saveDrafts() {
  try { localStorage.setItem(DRAFTS, JSON.stringify(app.drafts)); app.saved = true; } catch { app.saved = false; }
}
// Picks up anything logged in the current app, or by Daily, since last time.
export function follow() {
  if (!app.S?.settings.followOld) return null;
  const old = oldState();
  if (!old) return null;
  const r = followOld(app.S, old);
  if (r.added || r.updated) save();
  return r;
}
