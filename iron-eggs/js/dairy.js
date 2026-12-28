// No dairy: when it applies, which foods count, what goes in their place, and reading it off a packet. No page code.
// Eggs aren't dairy. `settings.noDairy` holds the first day, so it can be set ahead of time.
import { NEW_YEAR } from './chains.js';
import { shortDate } from './util.js';

export const noDairyOn = (s, date) => !!s.settings.noDairy && date >= s.settings.noDairy;
const isChain = (c) => /\b(dairy|milk)\b/i.test(c.name);
// Turning it on adds a No dairy chain too, unless there's one already: then its start date is used.
export function setNoDairy(s, on, date) {
  if (!on) { delete s.settings.noDairy; return null; }
  const own = s.chains.find((c) => isChain(c) && !c.archived), since = own ? (own.since > date ? own.since : date) : date > NEW_YEAR ? date : NEW_YEAR;
  s.settings.noDairy = since;
  if (own) return null;
  const c = { id: 'dairy', name: 'No dairy', since, type: 'tap' };
  s.chains = [...s.chains.filter((x) => x.id !== 'dairy'), c];
  return c;
}
export const noDairyText = (s, date) => (!s.settings.noDairy ? '' : noDairyOn(s, date) ? 'On' : `Starts ${shortDate(s.settings.noDairy)}`);

// ---- in the app's own recipes, by ingredient
const FOODS = new Set(['butter', 'milk', 'semi', 'cream', 'yogurt', 'plainyogurt', 'cheese', 'mozzarella', 'feta', 'cottage', 'whey']);
export const dairyParts = (parts) => parts.some(([id]) => FOODS.has(id));
const INSTEAD = { butter: 'dripping', milk: 'almondmilk', semi: 'almondmilk' }; // everything else is left out or rules the recipe out
// Recipes that still work with the cheese gone, and what to say instead.
const WITHOUT = {
  'g-mushroom': { name: 'Steak and mushrooms in dripping' },
  'g-omelette': { name: 'Ham omelette', drop: ['cheese'], steps: ['Beat the eggs and pour them into the melted dripping.', 'When nearly set, add the ham and fold.'] },
  'dolce-wraps': { name: 'Egg white and avocado wraps', drop: ['feta'], add: [['avocado', 40]], steps: ['Soften the pepper and onion in the oil.', 'Add the tomato and spinach, then the egg whites, and stir until set.', 'Add the avocado and roll it up in two wraps.'] },
  'dolce-cereal': { name: 'Cereal, berries and almond milk' },
  chickpea_salad: { drop: ['feta'] },
  omelette: { drop: ['cheese'], steps: ['Slice the pepper, onion and mushrooms; sauté until soft, then wilt in the spinach.', 'Beat the eggs with the almond milk and pour into a second hot, oiled pan. Don\'t stir.', 'When almost set, flip, add the veg to one half and fold.', 'Serve with the avocado on toast.'] },
  egg_scramble: { drop: ['cheese'], steps: ['Sauté the pepper and onion for 2 minutes.', 'Add the mushrooms, then the spinach until it wilts.', 'Pour in the beaten eggs and stir gently until just set.', 'Serve with avocado toast.'] },
  pasta_salad: { drop: ['mozzarella'], steps: ['Cook the pasta, drain and rinse under cold water.', 'Steam the broccoli for 4 minutes and let it cool.', 'Mince the garlic and chop the tomato.', 'Toss everything with the chickpeas and chill. Dress just before eating.'] },
  spinach_pasta: { drop: ['mozzarella'], steps: ['Cook the pasta.', 'Blend the spinach and basil.', 'Sauté the garlic in the oil, add the almond milk and greens and simmer until thick.', 'Toss with the pasta.'] },
};
const words = (t) => t.replace(/(?<!(?:almond|peanut|nut) )\bbutter\b/g, 'dripping').replace(/(?<!(?:almond|oat|soya|coconut) )\bmilk\b/g, 'almond milk').replace(' or yogurt', '');
// The same recipe without dairy, or null when dairy is the point of it.
export function withoutDairy(r) {
  const note = words(r.note || '');
  if (!dairyParts(r.parts)) return note === (r.note || '') ? r : { ...r, note };
  const w = WITHOUT[r.id] || {};
  const parts = [...r.parts.filter(([id]) => !w.drop?.includes(id)).map(([id, n]) => [INSTEAD[id] || id, n]), ...(w.add || [])];
  return dairyParts(parts) ? null : { ...r, name: w.name || r.name, parts, steps: w.steps || r.steps.map(words), note };
}

// ---- in words: a meal's name, or a packet's ingredients
const PLANT = /\b(?:almond|coconut|oat|soya?|rice|cashew|hazelnut|hemp|pea|plant)(?:[- ]based)?[- ]?(?:milk|cream|yogh?urt|drink|butter)\b|\b(?:cocoa|cacao|shea|peanut|nut|apple|body) ?butter\b|\bbutter ?(?:beans?|nut|scotch flavou?ring|head|flies)\b|\bbutternut\b|\bcream(?:ed)? (?:of tartar|crackers?|coconut)\b|\bcreamed coconut\b|\b(?:dairy|milk|lactose)[- ]free\b|\b(?:vegan|non-dairy) [a-z]+\b|\bmilk thistle\b/gi;
const DAIRY = /\b(?:milks?|buttermilk|butter|butterfat|ghee|cream|cr[eè]me|cheeses?|cheddar|mozzarella|parmesan|feta|halloumi|ricotta|mascarpone|brie|quark|skyr|kefir|yogh?urts?|custard|whey|casein(?:ates?)?|lactose|milkfat|lait|beurre|fromage|milch|sahne|leche|queso|latte|formaggio)\b/i;
export const dairyWord = (text) => (String(text || '').replace(PLANT, ' ').match(DAIRY) || [''])[0].toLowerCase();
// From the warning to the end of its sentence. What comes before it is still an ingredient.
const MAY = /\b(?:may (?:also )?contain|traces? of|made in a (?:factory|facility)|not suitable for)\b[^.;]*/gi;
// 'yes', 'traces', 'no' or 'unknown', from an Open Food Facts product. Anyone can edit that list, so a gap is never read as a no.
export function milkIn(p) {
  const tags = (k) => (Array.isArray(p?.[k]) ? p[k] : []).map(String), milk = (k) => tags(k).some((t) => /(^|:)(milk|lait|milch|leche)$/i.test(t));
  const text = String(p?.ingredients_text_en || p?.ingredients_text || '').trim();
  if (milk('allergens_tags') || dairyWord(text.replace(MAY, ' '))) return 'yes';
  const vegan = tags('labels_tags').includes('en:vegan');
  if (!text && !vegan) return 'unknown';
  return milk('traces_tags') || (text.match(MAY) || []).some((t) => dairyWord(t)) ? 'traces' : 'no';
}
