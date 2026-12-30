// Looks a barcode up in Open Food Facts: what's in 100 g, and whether it has milk. Only the barcode is sent.
/* global Scan */
import { milkIn } from './dairy.js';

const API = 'https://world.openfoodfacts.org/api/v2/product/';
const FIELDS = 'product_name,brands,nutriments,serving_quantity,allergens_tags,traces_tags,labels_tags,ingredients_text,ingredients_text_en';
// { ok, food } where food has `milk`, and `blank` when no calories are listed; or { ok: false, error, gone }.
export async function lookUp(code) {
  let res, j;
  try { res = await fetch(`${API}${encodeURIComponent(code)}.json?fields=${FIELDS}`, { headers: { Accept: 'application/json' } }); } catch { return { ok: false, error: 'No connection to the food list. Read the pack, or try again with signal.' }; }
  if (res.status !== 404 && !res.ok) return { ok: false, error: `The food list didn't answer (error ${res.status}). Try again in a minute.` };
  try { j = await res.json(); } catch { j = null; }
  if (res.status === 404 || !j || j.status === 0 || !j.product) return { ok: false, gone: true, error: 'That one isn\'t in the food list. Read the pack, or type it in.' };
  const p = j.product, food = Scan.parse(code, p), milk = milkIn(p);
  if (food) return { ok: true, food: { ...food, milk } };
  const name = [p.product_name, p.brands].filter((x) => typeof x === 'string' && x.trim()).join(' · ').slice(0, 80) || `Product ${code}`;
  return { ok: true, food: { code, name, milk, blank: true } };
}

// What it would do to the day: { kcal, p, c, left } for some grams, `left` being the calories after it.
export function inTheDay(x, grams, room) {
  const k = grams / 100, r = (v) => Math.round((v || 0) * k * 10) / 10;
  return { kcal: Math.round(x.kcal * k), p: r(x.p), c: r(x.c), f: r(x.f), left: Math.round(room - x.kcal * k) };
}
