import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate, profileProblems, savedCalculationBody, profileOfSaved, searchFoods, mealTotals } from './calorieEngine.js';
import { parseNumber } from './format.js';

const base = { sex: 'male', age: '30', height: '180', weight: '80', bodyFat: '', activity: '1.55', goal: '0' };

test('same numbers as the website calculator', () => {
  const r = calculate(base);
  // 10*80 + 6.25*180 - 5*30 + 5 = 1780; ×1.55 = 2759
  assert.equal(Math.round(r.bmr), 1780);
  assert.equal(Math.round(r.calories), 2759);
  assert.equal(Math.round(r.protein), 176);
  assert.equal(Math.round(r.fat), 72);
  assert.equal(Math.round(r.carbs), Math.round((2759 - 176 * 4 - 72 * 9) / 4));
});

test('Arabic digits and a comma are read as numbers', () => {
  assert.equal(parseNumber('٧٢٫٥'), 72.5);
  assert.equal(parseNumber('72,5'), 72.5);
  assert.equal(parseNumber('۸۰'), 80);
  assert.equal(parseNumber('abc', 7), 7);
  const r = calculate({ ...base, age: '٣٠', height: '١٨٠', weight: '٨٠' });
  assert.equal(Math.round(r.calories), 2759);
});

test('missing and out-of-range fields are named', () => {
  assert.deepEqual(profileProblems({ ...base, age: '', goal: '' }).map(p => p.key), ['age', 'goal']);
  assert.deepEqual(profileProblems({ ...base, weight: '900' }), [{ key: 'weight', min: 25, max: 350, range: true }]);
  assert.deepEqual(profileProblems({ ...base, bodyFat: '80' }).map(p => p.key), ['bodyFat']);
  assert.deepEqual(profileProblems(base), []);
});

test('saved calculation has the website shape and comes back to the form', () => {
  const body = savedCalculationBody({ ...base, bodyFat: '٢٠' }, '');
  assert.equal(body.name, '80 kg');
  assert.equal(body.bodyFat, 20);
  assert.equal(body.targets.activityLevel, 'moderate');
  assert.equal(body.targets.FiberTarget, Math.round(body.targets.caloriesTarget / 80));
  assert.deepEqual(profileOfSaved({ ...body, height: '180.00', weight: '80.00' }), { ...base, bodyFat: '20' });
  assert.equal(savedCalculationBody({ ...base, age: '' }), null);
  assert.equal(savedCalculationBody({ ...base, weight: '760' }), null);
});

test('food search finds Arabic without hamza and every word', () => {
  const foods = [{ id: 'a', name: 'أرز أبيض', name_en: 'White Rice' }, { id: 'b', name: 'رز بني', name_en: 'Brown rice' }, { id: 'c', name: 'بيض', name_en: 'Egg' }];
  assert.deepEqual(searchFoods(foods, 'ارز').map(f => f.id), ['a']);
  assert.deepEqual(searchFoods(foods, 'rice').map(f => f.id), ['a', 'b']);
  assert.deepEqual(searchFoods(foods, 'white rice').map(f => f.id), ['a']);
  const t = mealTotals([{ id: 'x', qty: '٢٠٠' }], () => ({ per: 100, kcal: 130, p: 2, c: 28, f: 0.3 }));
  assert.equal(Math.round(t.kcal), 260);
});
