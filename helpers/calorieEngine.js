// helpers/calorieEngine.js
//
// The calorie calculator's numbers. The same steps as the website's calculator
// (frontend/src/lib/calorie-engine.js), so a client gets the same target on the phone and on the web.
import { parseNumber } from './format.js';

export const ACTIVITY_IDS = ['1.2', '1.375', '1.55', '1.725', '1.9'];
const ACTIVITY_LEVELS = { '1.2': 'sedentary', '1.375': 'light', '1.55': 'moderate', '1.725': 'active', '1.9': 'athlete' };
export const GOAL_IDS = ['-20', '-10', '0', '+10', '+20'];

/** Allowed ranges: outside them the formula gives numbers that mean nothing (a child, a typo like 900 kg). */
export const LIMITS = { age: [13, 100], height: [100, 250], weight: [25, 350], bodyFat: [0, 70] };

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const round = (n, places = 0) => {
  const k = 10 ** places;
  return Math.round(n * k) / k;
};

export function bmrMifflin({ sex, weightKg, heightCm, age }) {
  if (!sex || !weightKg || !heightCm || !age) return 0;
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161);
}

/** Kilograms a month the goal moves the body by (7700 kcal ≈ 1 kg). */
export function goalKgPerMonth(tdee, goal) {
  const pct = parseFloat(goal || '0') / 100;
  if (!tdee || !pct) return 0;
  return (tdee * pct * 30) / 7700;
}

/** Fields still empty or out of range: [{ key, min?, max? }]. Empty means the profile can be calculated. */
export function profileProblems(profile = {}) {
  const missing = ['age', 'height', 'weight'].filter(k => !parseNumber(profile[k], 0));
  if (!ACTIVITY_IDS.includes(String(profile.activity))) missing.push('activity');
  if (!GOAL_IDS.includes(String(profile.goal))) missing.push('goal');
  if (missing.length) return missing.map(key => ({ key }));
  return ['age', 'height', 'weight', 'bodyFat']
    .filter(k => k !== 'bodyFat' || String(profile.bodyFat ?? '').trim() !== '')
    .filter(k => {
      const v = parseNumber(profile[k], NaN);
      return !(v >= LIMITS[k][0] && v <= LIMITS[k][1]);
    })
    .map(key => ({ key, min: LIMITS[key][0], max: LIMITS[key][1], range: true }));
}

/** Everything the result shows; null while the profile is incomplete. */
export function calculate(profile = {}) {
  const sex = profile.sex === 'female' ? 'female' : 'male';
  const age = parseNumber(profile.age, 0);
  const height = parseNumber(profile.height, 0);
  const weight = parseNumber(profile.weight, 0);
  const bodyFat = clamp(parseNumber(profile.bodyFat, 0), 0, 70);
  const activity = String(profile.activity);
  const goal = String(profile.goal);
  if (!age || !height || !weight || !ACTIVITY_IDS.includes(activity) || !GOAL_IDS.includes(goal)) return null;

  const bmr = bmrMifflin({ sex, weightKg: weight, heightCm: height, age });
  const tdee = bmr * parseFloat(activity);
  const calories = tdee * (1 + parseFloat(goal) / 100);
  const lean = bodyFat ? weight * (1 - bodyFat / 100) : weight;
  const protein = clamp(2.2 * lean, 80, 250);
  const fat = clamp(0.9 * lean, 40, 140);
  const carbs = Math.max(0, (calories - protein * 4 - fat * 9) / 4);
  return { bmr, tdee, calories, protein, fat, carbs, fiber: calories / 80, lean, bodyFat, kgPerMonth: goalKgPerMonth(tdee, goal) };
}

/** What the server keeps for a saved calculation (POST /calorie-calculations), the website's shape. */
export function savedCalculationBody(profile, name) {
  if (profileProblems(profile).length) return null;
  const r = calculate(profile);
  if (!r) return null;
  const body = {
    name: String(name || '').trim().slice(0, 120) || `${parseNumber(profile.weight, 0)} kg`,
    sex: profile.sex === 'female' ? 'female' : 'male',
    age: Math.round(parseNumber(profile.age, 0)),
    height: parseNumber(profile.height, 0),
    weight: parseNumber(profile.weight, 0),
    activity: String(profile.activity),
    goal: String(profile.goal),
    targets: {
      caloriesTarget: Math.round(r.calories),
      proteinPerDay: Math.round(r.protein),
      carbsPerDay: Math.round(r.carbs),
      fatsPerDay: Math.round(r.fat),
      FiberTarget: Math.round(r.fiber),
      activityLevel: ACTIVITY_LEVELS[String(profile.activity)] || 'moderate',
    },
  };
  if (String(profile.bodyFat ?? '').trim() !== '') body.bodyFat = parseNumber(profile.bodyFat, 0);
  return body;
}

/** A saved calculation from the server, back in the form's shape. */
export function profileOfSaved(saved = {}) {
  const text = v => (v == null || v === '' ? '' : String(Number(v)));
  return {
    sex: saved.sex === 'female' ? 'female' : 'male',
    age: text(saved.age),
    height: text(saved.height),
    weight: text(saved.weight),
    bodyFat: text(saved.bodyFat),
    activity: ACTIVITY_IDS.includes(String(saved.activity)) ? String(saved.activity) : '',
    goal: GOAL_IDS.includes(String(saved.goal)) ? String(saved.goal) : '',
  };
}

/** Calories and macros of `qty` of a food from the food list. */
export function foodTotals(food, qty) {
  const q = parseNumber(qty, 0);
  if (!food || !(q > 0)) return { kcal: 0, p: 0, c: 0, f: 0 };
  const k = q / food.per;
  return { kcal: food.kcal * k, p: food.p * k, c: food.c * k, f: food.f * k };
}

/** The meal's totals; items are { id, qty } and `findFood(id)` gives the food. */
export function mealTotals(items, findFood) {
  const sum = { kcal: 0, p: 0, c: 0, f: 0 };
  for (const item of items || []) {
    const t = foodTotals(findFood(item.id), item.qty);
    sum.kcal += t.kcal;
    sum.p += t.p;
    sum.c += t.c;
    sum.f += t.f;
  }
  return sum;
}

/** Foods whose Arabic or English name has every word typed, best matches (name starts with it) first. */
export function searchFoods(foods, query, limit = 60) {
  const norm = s => String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim();
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return foods.slice(0, limit);
  const hits = [];
  for (const f of foods) {
    const names = `${norm(f.name)} ${norm(f.name_en)}`;
    if (!words.every(w => names.includes(w))) continue;
    const starts = norm(f.name).startsWith(words[0]) || norm(f.name_en).startsWith(words[0]);
    hits.push([starts ? 0 : 1, f]);
  }
  return hits.sort((a, b) => a[0] - b[0]).slice(0, limit).map(([, f]) => f);
}
