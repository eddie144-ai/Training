// Gironda meals and Dolce-style recipes, each worked out from the grams of every ingredient. No page code in here.
// Figures are estimates per 100 g from standard UK/USDA food tables. Methods are written for this app, not copied.
/* global Meals, RECIPES, PREP */
import { round1 } from './util.js';
import { withoutDairy } from './dairy.js';

// [name, kcal, protein, carbs, fat] per 100 g. Anything not here comes from Meals.INGREDIENTS (gym-fuel/meals.js).
const FOODS = {
  oatbran: ['Oat bran', 246, 17.3, 66, 7], blueberry: ['Blueberries', 57, 0.7, 14.5, 0.3], strawberry: ['Strawberries', 32, 0.7, 7.7, 0.3], raisins: ['Raisins', 299, 3.1, 79, 0.5], cranberry: ['Dried cranberries', 308, 0.2, 83, 1.1], orange: ['Orange', 47, 0.9, 12, 0.1], grapes: ['Grapes', 69, 0.7, 18, 0.2], pineapple: ['Pineapple', 60, 0.4, 15.6, 0.1], lemon: ['Lemon or lime juice', 24, 0.4, 7, 0.2], applesauce: ['Apple sauce, unsweetened', 42, 0.2, 11, 0.1],
  peanutbutter: ['Peanut butter', 597, 22, 22, 51], almondbutter: ['Almond butter', 614, 21, 19, 56], walnuts: ['Walnuts', 654, 15, 14, 65], flax: ['Ground flax seeds', 534, 18, 29, 42], chia: ['Chia seeds', 486, 17, 42, 31], sesame: ['Sesame seeds', 573, 18, 23, 50],
  pancakemix: ['Pancake mix', 360, 8, 74, 3], bread: ['Wholemeal bread', 247, 13, 41, 3.4], wrap: ['Wholemeal wrap', 295, 9, 47, 7], cereal: ['Wheat biscuit cereal', 336, 11, 80, 1.9], pasta: ['Pasta, dry', 352, 14, 72, 2.2], pastacooked: ['Pasta, cooked', 150, 5.8, 30, 0.9], quinoadry: ['Quinoa, dry', 368, 14, 64, 6], rice: ['Rice, cooked', 130, 2.7, 28, 0.3], whitepotato: ['Potato, boiled', 86, 1.8, 20, 0.1],
  honey: ['Honey', 304, 0.3, 82, 0], agave: ['Agave syrup', 310, 0, 76, 0.5], relish: ['Pickle relish', 60, 0.4, 15, 0.3], mustard: ['Mustard', 60, 3.7, 5.8, 3.3], soy: ['Soy sauce', 53, 8, 5, 0.6], balsamic: ['Balsamic vinegar', 88, 0.5, 17, 0], tomsauce: ['Tomato pasta sauce', 45, 1.5, 7, 1.2],
  cookingoil: ['Cooking oil', 884, 0, 0, 100], dripping: ['Dripping or lard', 900, 0, 0, 100], butter: ['Butter', 717, 0.9, 0.1, 81], almondmilk: ['Almond milk, unsweetened', 15, 0.6, 0.3, 1.2], semi: ['Semi-skimmed milk', 47, 3.5, 4.7, 1.7], plainyogurt: ['Plain yogurt', 61, 3.5, 4.7, 3.3], cheese: ['Hard cheese', 400, 25, 2, 32], mozzarella: ['Mozzarella', 280, 22, 2.5, 20], feta: ['Feta', 265, 14, 4, 21], whey: ['Whey protein', 380, 80, 7, 5],
  avocado: ['Avocado', 160, 2, 8.5, 14.7], olives: ['Black olives', 116, 0.8, 6, 10.9], celery: ['Celery', 14, 0.7, 3, 0.2], cucumber: ['Cucumber', 15, 0.7, 3.6, 0.1], kale: ['Kale', 35, 2.9, 4.4, 1.5], leaves: ['Salad leaves', 17, 1.3, 2.8, 0.3], asparagus: ['Asparagus', 20, 2.2, 3.9, 0.1], greenbeans: ['Green beans', 31, 1.8, 7, 0.2], beansprouts: ['Bean sprouts', 30, 3, 6, 0.2], aubergine: ['Aubergine', 25, 1, 6, 0.2], garlic: ['Garlic', 149, 6.4, 33, 0.5], basil: ['Basil', 23, 3.2, 2.7, 0.6],
  blackbeans: ['Black beans, drained', 91, 6, 16.6, 0.3], kidneybeans: ['Kidney beans, drained', 100, 7, 17, 0.6], chickenraw: ['Chicken breast, raw', 120, 22.5, 0, 2.6], turkeymince: ['Lean turkey mince, raw', 150, 19, 0, 8], turkeybacon: ['Turkey bacon', 218, 16, 3, 16], salmonraw: ['Wild salmon, raw', 142, 19.8, 0, 6.3], codraw: ['White fish, raw', 82, 18, 0, 0.7],
  steak: ['Steak, raw', 180.4, 22.88, 0, 10.6], porkpatty: ['Pork patties', 168, 13.0667, 0.6333, 12.5], lamb: ['Lamb chop meat, grilled', 230, 27, 0, 13], ham: ['Ham', 110, 19, 1, 3.4],
  applejuice: ['Apple, juiced', 46, 0.1, 11.3, 0.1], vegjuice: ['Vegetables, juiced', 25, 0.9, 5.5, 0.1], fruitjuice: ['Fruit, juiced', 40, 0.6, 9, 0.2],
};
const food = (id) => { const x = FOODS[id]; if (x) return { name: x[0], kcal: x[1], p: x[2], c: x[3], f: x[4] }; return Meals.INGREDIENTS.find((i) => i.id === id) || null; };
// `porkpatty` is counted in patties, everything else in grams.
const UNIT = { porkpatty: 1 };
export function lineOf(id, amount) {
  const x = food(id);
  if (!x) throw new Error(`No food called ${id}`);
  const k = amount / (UNIT[id] || 100);
  return { id, n: amount, name: x.name, amount: UNIT[id] ? `${amount}` : id === 'egg' ? `${round1(amount / 50)}` : `${amount} g`, kcal: x.kcal * k, p: x.p * k, c: x.c * k, f: x.f * k };
}
function build({ parts, serves = 1, ...r }) {
  const lines = parts.map(([id, n]) => lineOf(id, n)), per = (k) => lines.reduce((a, l) => a + l[k], 0) / serves;
  return { ...r, serves, lines, kcal: Math.round(per('kcal')), p: round1(per('p')), c: round1(per('c')), f: round1(per('f')) };
}
// Share of the calories from protein, carbs and fat. Adds up to 100.
export function split({ p, c, f }) {
  const cal = [p * 4, c * 4, f * 9], all = cal[0] + cal[1] + cal[2];
  if (!all) return { p: 0, c: 0, f: 0 };
  const a = Math.round((cal[0] / all) * 100), b = Math.round((cal[1] / all) * 100);
  return { p: a, c: b, f: 100 - a - b };
}

// ---- Vince Gironda style: eggs with meat or fish, almost no carbs
const G = (id, name, meal, parts, mins, steps, note = '') => ({ id, name, meal, parts, mins, steps, note, style: 'gironda' });
const plateParts = (id) => Meals.GIRONDA.find((x) => x.id === id).lines.map((l) => [l.id, l.grams]);
const GIRONDA = () => [
  G('gironda2', '6 eggs and 250 g steak', 'Main', [['egg', 300], ['steak', 250]], 15, ['Pat the steak dry and salt it.', 'Sear it in a very hot pan, 2 to 4 minutes a side, then rest it for 5 minutes.', 'Fry or scramble the eggs in the same pan.'], 'The classic steak and eggs.'),
  G('gironda1', '6 eggs and 3 pork patties', 'Main', [['egg', 300], ['porkpatty', 3]], 17, ['Fry the patties for 4 to 5 minutes a side, until cooked through.', 'Move them to a plate and cook the eggs in the fat they leave.']),
  G('g-hormone', '6 eggs and 250 g lean beef', 'Main', plateParts('g-hormone'), 15, ['Cook the beef in a hot pan.', 'Scramble the eggs in the same pan and eat them together.']),
  G('g-steak4', 'Steak and 4 eggs', 'Main', plateParts('g-steak4'), 12, ['Sear the steak and rest it.', 'Fry the eggs while it rests.']),
  G('g-mince', 'Beef mince scramble', 'Main', plateParts('g-mince'), 10, ['Brown the mince and pour off the extra fat.', 'Crack in the eggs and stir until just set.']),
  G('g-lamb', 'Lamb chops and 3 eggs', 'Main', [['lamb', 200], ['egg', 150]], 15, ['Grill the chops for 4 to 5 minutes a side. The weight is the meat you eat, without bone.', 'Fry the eggs to go with them.']),
  G('g-mushroom', 'Steak, mushrooms and butter', 'Main', [['steak', 300], ['mushroom', 150], ['butter', 15]], 15, ['Sear the steak and rest it.', 'Fry the sliced mushrooms in the butter and pour them over.']),
  G('g-chicken', 'Chicken and 3 eggs', 'Main', plateParts('g-chicken'), 20, ['Slice the chicken and fry until no pink is left.', 'Add the eggs and scramble.']),
  G('g-salmon', 'Salmon and 3 eggs', 'Main', plateParts('g-salmon'), 12, ['Cook the salmon skin side down for most of the time, then turn it.', 'Scramble the eggs softly beside it.']),
  G('g-fish', 'White fish and 4 eggs', 'Main', plateParts('g-fish'), 15, ['Pan-fry or bake the fish until it flakes.', 'Cook the eggs how you like them.']),
  G('g-liver', 'Liver and onions', 'Main', plateParts('g-liver'), 15, ['Soften the sliced onion in the beef fat.', 'Add the liver and cook 2 minutes a side.'], 'Liver is very high in vitamin A. Once a week is plenty.'),
  G('g-beefliver', 'Beef and liver', 'Main', plateParts('g-beefliver'), 12, ['Sear the beef, then the liver for 2 minutes a side.'], 'Liver is very high in vitamin A. Once a week is plenty.'),
  G('g-omelette', 'Ham and cheese omelette', 'Light', [['egg', 200], ['ham', 60], ['cheese', 30], ['butter', 10]], 8, ['Beat the eggs and pour them into the melted butter.', 'When nearly set, add the ham and cheese and fold.']),
  G('g-tuna', 'Tuna and 4 eggs', 'Light', plateParts('g-tuna'), 12, ['Boil the eggs for 8 to 10 minutes, then peel and chop them.', 'Mix with the drained tuna.']),
  G('g-sardine', 'Sardines and 2 eggs', 'Light', plateParts('g-sardine'), 10, ['Boil or fry the eggs.', 'Serve with the drained sardines.']),
  G('g-cottage', 'Cottage cheese and 2 eggs', 'Light', plateParts('g-cottage'), 10, ['Boil the eggs, chop them and stir through the cottage cheese.']),
  G('g-shake', 'Cream and egg shake', 'Light', plateParts('g-shake'), 3, ['Blend the eggs and cream with ice.'], 'The eggs are raw: use British Lion stamped or pasteurised ones.'),
  G('g-carb', 'Carb day: steak, potatoes and fruit', 'Carb day', [['steak', 200], ['whitepotato', 350], ['banana', 120], ['berries', 100], ['butter', 10]], 25, ['Boil the potatoes until soft and toss them in the butter.', 'Sear the steak and rest it.', 'Finish with the banana and berries.'], 'For the carb meal every fifth day.'),
  G('g-carb-rice', 'Carb day: chicken, rice and pineapple', 'Carb day', [['chicken', 200], ['rice', 300], ['pineapple', 120], ['cookingoil', 5]], 25, ['Cook the rice.', 'Fry the sliced chicken, then warm the pineapple in the same pan.', 'Serve over the rice.'], 'For the carb meal every fifth day.'),
];

// ---- Mike Dolce style. Grams for the recipes the app already lists by cups and handfuls (whole recipe, not a serving).
const GRAMS = {
  breakfast_bowl: [['oatbran', 47], ['blueberry', 148], ['strawberry', 75], ['raisins', 36], ['banana', 60], ['peanutbutter', 16], ['flax', 7]],
  pitbull_pancakes: [['pancakemix', 130], ['egg', 50], ['cookingoil', 14]],
  east_coast_toast: [['egg', 50], ['almondmilk', 60], ['bread', 72], ['cookingoil', 5]],
  berry_syrup: [['strawberry', 150], ['blueberry', 148], ['agave', 21]],
  oats_smoothie: [['blueberry', 148], ['strawberry', 150], ['orange', 140], ['banana', 118], ['oatbran', 47], ['almondmilk', 120], ['honey', 7]],
  salmon_salad: [['tin-salmon', 170], ['celery', 20], ['onion', 30], ['mustard', 10], ['relish', 30], ['olives', 25], ['avocado', 75], ['bread', 72]],
  chickpea_salad: [['chickpeas', 170], ['spinach', 30], ['kale', 30], ['cucumber', 150], ['onion', 28], ['tomato', 60], ['walnuts', 58], ['strawberry', 72], ['feta', 113], ['oil', 41], ['balsamic', 48]],
  egg_salad: [['egg', 200], ['onion', 28], ['avocado', 75], ['bread', 72]],
  tuna_salad: [['tin-tuna', 140], ['onion', 28], ['celery', 20], ['avocado', 75], ['mustard', 15], ['relish', 15], ['egg', 50]],
  supafly_chicken: [['chickenraw', 227], ['celery', 20], ['grapes', 150], ['chickpeas', 164], ['avocado', 150], ['cookingoil', 5]],
  omelette: [['egg', 150], ['pepper', 40], ['onion', 28], ['almondmilk', 60], ['mushroom', 70], ['spinach', 30], ['cheese', 25], ['avocado', 50], ['bread', 72], ['cookingoil', 5]],
  egg_scramble: [['egg', 150], ['pepper', 40], ['onion', 28], ['mushroom', 70], ['spinach', 30], ['cheese', 25], ['avocado', 50], ['bread', 72], ['cookingoil', 5]],
  strawberry_salad: [['spinach', 60], ['strawberry', 120], ['avocado', 75], ['walnuts', 117], ['oil', 7], ['balsamic', 10]],
  pasta_salad: [['pastacooked', 280], ['broccoli', 90], ['chickpeas', 164], ['mozzarella', 40], ['garlic', 3], ['tomato', 60], ['oil', 9], ['balsamic', 15]],
  spinach_salad: [['spinach', 30], ['pepper', 60], ['strawberry', 80], ['oil', 5]],
  waldorf_salad: [['walnuts', 58], ['plainyogurt', 120], ['avocado', 30], ['honey', 7], ['apple', 440], ['celery', 80], ['raisins', 36], ['leaves', 400]],
  oil_vinegar: [['oil', 13.5], ['balsamic', 16]],
  natures_dressing: [['oil', 13.5]],
  grapeseed_pesto: [['basil', 35], ['cookingoil', 109]],
  strawberry_vinaigrette: [['oil', 108], ['strawberry', 170], ['balsamic', 32]],
  chicken_asparagus: [['chickenraw', 400], ['asparagus', 320], ['garlic', 6], ['onion', 30], ['soy', 36], ['cookingoil', 10]],
  string_beans: [['greenbeans', 907], ['mushroom', 170], ['garlic', 14], ['cookingoil', 14]],
  turkey_burgers: [['turkeymince', 227], ['oatbran', 24], ['egg', 50], ['garlic', 6], ['cookingoil', 5]],
  fighter_fajitas: [['chickenraw', 454], ['blackbeans', 300], ['wrap', 400], ['avocado', 150], ['tomato', 120], ['leaves', 80], ['cookingoil', 10]],
  honey_salmon: [['salmonraw', 227], ['cookingoil', 5], ['honey', 14]],
  power_pasta: [['pasta', 454], ['tinned-tom', 1600], ['pepper', 240], ['onion', 150], ['garlic', 33], ['turkeymince', 454], ['oil', 27], ['cookingoil', 14]],
  portabella_chicken: [['chickenraw', 100], ['mushroom', 30], ['spinach', 30], ['garlic', 9], ['asparagus', 110], ['cookingoil', 7]],
  sumo_stir_fry: [['chickenraw', 200], ['broccoli', 180], ['mushroom', 70], ['soy', 18], ['onion', 40], ['beansprouts', 40], ['cookingoil', 7]],
  baked_chicken: [['chickenraw', 200], ['cookingoil', 5]],
  spinach_pasta: [['pasta', 454], ['spinach', 30], ['basil', 24], ['garlic', 9], ['cookingoil', 14], ['almondmilk', 80], ['mozzarella', 56]],
  champion_chilli: [['turkeymince', 227], ['tinned-tom', 800], ['kidneybeans', 240], ['pepper', 240], ['onion', 150], ['garlic', 12], ['cookingoil', 7]],
  cod_tilapia: [['codraw', 170], ['lemon', 20], ['cookingoil', 5]],
  breaded_chicken: [['chickenraw', 200], ['oatbran', 47], ['egg', 25], ['almondmilk', 40], ['flax', 4], ['cookingoil', 14]],
  pineapple_quinoa: [['quinoadry', 170], ['chickenraw', 200], ['pineapple', 180], ['egg', 100], ['mushroom', 55], ['soy', 54], ['onion', 30], ['carrot', 128], ['cookingoil', 10]],
  yogurt_bowl: [['yogurt', 245], ['berries', 145], ['honey', 21]],
  nut_toast: [['bread', 36], ['peanutbutter', 16]],
  classic_cereal: [['cereal', 54], ['almondmilk', 240]],
  fruit_nuts: [['apple', 180], ['almonds', 28]],
  the_avocado: [['avocado', 150], ['orange', 140]],
  green_schmear: [['avocado', 75], ['bread', 36]],
  guacamole: [['avocado', 300], ['tomato', 30], ['lemon', 37], ['onion', 53]],
  bapple_juice: [['vegjuice', 100], ['applejuice', 480], ['chia', 24]],
  kitchen_sink: [['vegjuice', 380], ['applejuice', 480], ['fruitjuice', 340], ['oil', 27]],
};
const NOTES = { breaded_chicken: 'Counts about half the coating, which is what sticks.', bapple_juice: 'Counted as juice, without the pulp.', kitchen_sink: 'Counted as juice, without the pulp.', strawberry_salad: 'Very high in fat. Use a quarter of the walnuts when cutting.', chickpea_salad: 'High in fat. Halve the oil and walnuts when cutting.', breakfast_bowl: 'High in carbs. Best on a training day.', oats_smoothie: 'High in carbs. Best after training.' };
// From the day of eating he writes down in "3 Weeks to Shredded", with plainer portions. The weight-cut weeks are left out.
const D = (id, name, meal, parts, mins, steps, note = '') => ({ id, name, meal, parts, mins, steps, note, style: 'dolce' });
const DAY = [
  D('dolce-wraps', 'Egg white and feta wraps', 'Breakfast', [['eggwhite', 165], ['pepper', 60], ['onion', 28], ['tomato', 60], ['spinach', 30], ['feta', 28], ['wrap', 120], ['cookingoil', 7]], 12, ['Soften the pepper and onion in the oil.', 'Add the tomato and spinach, then the egg whites, and stir until set.', 'Crumble in the feta and roll it up in two wraps.']),
  D('dolce-turkey-eggs', 'Egg whites, turkey bacon and fruit', 'Breakfast', [['eggwhite', 132], ['turkeybacon', 40], ['spinach', 30], ['tomato', 60], ['onion', 28], ['cookingoil', 5], ['apple', 180]], 12, ['Grill the turkey bacon.', 'Soften the onion and tomato, wilt the spinach and scramble the egg whites through.', 'Eat the apple alongside.']),
  D('dolce-oats', 'Oats with berries and cinnamon', 'Breakfast', [['oats', 60], ['berries', 210]], 5, ['Cook the oats in water.', 'Stir in the berries and a pinch of cinnamon.'], 'Low in protein. Add egg whites or yogurt.'),
  D('dolce-field-salad', 'Big field salad with cranberries', 'Lunch', [['leaves', 80], ['pepper', 60], ['onion', 28], ['tomato', 60], ['broccoli', 45], ['olives', 40], ['cranberry', 30], ['almonds', 20], ['sesame', 9], ['oil', 14]], 10, ['Chop everything and toss it together.', 'Dress with the oil and some cider vinegar.'], 'Low in protein. Add chicken, tuna or eggs.'),
  D('dolce-chicken-salad', 'Chicken, spinach and berry plate', 'Lunch', [['chicken', 150], ['spinach', 60], ['tomato', 60], ['oil', 14], ['berries', 145]], 12, ['Grill the chicken and slice it.', 'Lay it over the spinach and tomato and dress with the oil.', 'Finish with the berries.']),
  D('dolce-spaghetti', 'Wholegrain spaghetti with aubergine', 'Dinner', [['pasta', 100], ['tomsauce', 200], ['tomato', 60], ['pepper', 60], ['onion', 28], ['aubergine', 150], ['garlic', 3], ['leaves', 40], ['oil', 7]], 25, ['Cook the spaghetti.', 'Soften the onion, garlic, pepper and aubergine in the oil.', 'Add the sauce and tomato, simmer for 10 minutes and serve with the leaves.']),
  D('dolce-toast', 'Almond butter toast and apple sauce', 'Snack', [['bread', 36], ['almondbutter', 16], ['applesauce', 120]], 4, ['Toast the bread and spread it with the almond butter.', 'Eat with the apple sauce.']),
  D('dolce-after', 'Whey, apple and cranberries', 'Snack', [['whey', 30], ['apple', 180], ['cranberry', 25]], 2, ['Shake the whey with water.', 'Eat the apple and cranberries with it.'], 'For after training.'),
  D('dolce-cereal', 'Cereal, berries and milk', 'Snack', [['cereal', 30], ['berries', 145], ['semi', 240]], 2, ['Pour the milk over the cereal and top with the berries.']),
];
const MEAL = { Dressing: 'Extras', Juice: 'Extras' };
const fromBook = () => RECIPES.filter((r) => GRAMS[r.id]).map((r) => ({ id: r.id, name: r.name, meal: MEAL[r.meal] || r.meal, parts: GRAMS[r.id], serves: r.serves, mins: (PREP[r.id]?.[0] || 0) + (PREP[r.id]?.[1] || 0), steps: PREP[r.id]?.[2] || [r.method], note: NOTES[r.id] || '', style: 'dolce' }));
const MEAL_OF = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };
const quick = () => Meals.DOLCE_RECIPES.map((r) => ({ id: r.id, name: r.name, meal: MEAL_OF[r.meal], parts: r.lines.map((l) => [l.id, l.grams]), serves: r.serves, mins: r.minutes, steps: r.steps, note: '', quick: true, style: 'dolce' }));

let all = null, plain = null;
const source = () => [...GIRONDA(), ...DAY, ...fromBook(), ...quick()];
// With `noDairy`, dairy is swapped or left out where the recipe still works. The rest stay in the list marked `dairy`, so
// a plan made earlier can still show them, but they're never offered.
export const recipes = (noDairy = false) => (noDairy ? (plain ||= source().map((r) => { const x = withoutDairy(r); return x ? build(x) : { ...build(r), dairy: true }; })) : (all ||= source().map(build)));
export const COURSES = { gironda: ['Main', 'Light', 'Carb day'], dolce: ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Extras'] };
export const highProtein = (r) => r.p >= 20 && split(r).p >= 30;
export function findRecipes(list, { style, course = '', q = '', protein = false, under = 0 } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter((r) => !r.dairy && (!style || r.style === style) && (!course || r.meal === course) && (!protein || highProtein(r)) && (!under || r.kcal <= under)
    && words.every((w) => `${r.name} ${r.lines.map((l) => l.name).join(' ')}`.toLowerCase().includes(w)));
}

// What each author recommends, turned into grams for the calories you've set.
export function guides(kcal) {
  const g = (share, per) => Math.round((kcal * share) / per);
  return [
    { name: 'Vince Gironda', text: 'Steak and eggs, almost no carbs, and one carb meal every fifth day.', warn: 'Very low in fibre and short on some nutrients. Check it with a GP or dietitian first.' },
    { name: 'Mike Dolce', text: 'Whole foods, about six small meals a day, vegetables and fruit at most of them, and two free meals a week.', warn: 'His book also has the food diary from his own fight weight cut. He says not to copy it, so it isn\'t here.' },
    { name: 'Mike Mentzer', text: `60% carbs, 25% protein and 15% fat, from ordinary balanced food. At ${kcal} kcal that is ${g(0.6, 4)} g carbs, ${g(0.25, 4)} g protein and ${g(0.15, 9)} g fat.`, protein: g(0.25, 4) },
  ];
}
