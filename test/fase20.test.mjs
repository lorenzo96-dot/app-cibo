// D1431, correzione mirata dopo la revisione Codex del 05/12 (punti 1 e 2): mai 0 dolcificanti o 0 g per un dato non riconosciuto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { analizzaDolcificanti } from '../nutriscore.js';
import { estraiNutrienti } from '../nutrienti.js';

test('dichiarazione tedesca con ß: dolcificante senza nome, nessun voto', () => {
  assert.equal(analizzaDolcificanti('Wasser, Süßungsmittel').n, null);
  assert.equal(analizzaDolcificanti('Wasser, Süssungsmittel').n, null);
});
test('nome di dolcificante tagliato a fine testo: ingredienti incompleti', () => {
  for (const t of ['acqua, sucralo', 'acqua, aspart', 'acqua, acesulf', 'water, saccha']) assert.equal(analizzaDolcificanti(t).n, null, t);
  for (const t of ['acqua, zucchero', 'acqua, succo di mela', 'acqua, sale', 'acqua, aroma']) assert.equal(analizzaDolcificanti(t).n, 0, t);
  assert.equal(analizzaDolcificanti('acqua, sucralosio').n, 1);
});
test('lettura della banca dati: spazi, booleani e liste sono dato mancante, mai zero', () => {
  const p = estraiNutrienti({ nutriments: { 'energy-kcal_100g': ' ', sugars_100g: '  ', 'saturated-fat_100g': false, salt_100g: true, fat_100g: [], proteins_100g: '3,5', fiber_100g: '0', carbohydrates_100g: 2 } }).per100;
  for (const k of ['energia_kcal', 'zuccheri', 'saturi', 'sale', 'grassi']) assert.equal(p[k], null, k);
  assert.equal(p.proteine, 3.5); assert.equal(p.fibre, 0); assert.equal(p.carboidrati, 2);
  for (const quota of ['', true, [], 'abc']) {
    assert.equal(estraiNutrienti({ nutriments: { 'fruits-vegetables-legumes-estimate-from-ingredients_100g': quota } }).per100.frutta, null);
  }
  for (const quota of [0, 55, '55']) {
    assert.equal(estraiNutrienti({ nutriments: { 'fruits-vegetables-legumes-estimate-from-ingredients_100g': quota } }).per100.frutta, Number(quota));
  }
});
