// Criteri E1-E6 di fase3/CRITERI_ESCLUSIONI.md, scritti PRIMA del codice (30/11/2026). Non modificare dopo il risultato.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { analizzaIngredienti } from '../motore.js';
const regole = JSON.parse(fs.readFileSync(new URL('../regole_fodmap.json', import.meta.url), 'utf8')).regole;
const st = t => analizzaIngredienti(t, regole).stato;

test('E1 esclusione per singolo ingrediente (italiano e inglese)', () => {
  assert.equal(st('latte, yogurt senza lattosio'), 'arancione');
  assert.equal(st('yogurt senza lattosio, zucchero'), 'grigio');
  assert.equal(st('latte delattosato, zucchero'), 'grigio');
  assert.equal(st('lactose free milk, sugar'), 'grigio');
});
test('E2 fr, es, de', () => {
  assert.equal(st('lait sans lactose, crème'), 'arancione');
  assert.equal(st('Milch laktosefrei, Sahne'), 'arancione');
  assert.equal(st('leche sin lactosa, nata'), 'arancione');
  assert.equal(st('lait sans lactose, sucre'), 'grigio');
  assert.equal(st('Milch laktosefrei, Zucker'), 'grigio');
  assert.equal(st('leche sin lactosa, azúcar'), 'grigio');
});
test('E3 latte vegetale', () => {
  assert.equal(st('latte di mandorla, latte'), 'arancione');
  assert.equal(st('latte di mandorla, zucchero'), 'grigio');
});
test('E4 un claim a sé non spegne il lattosio di altre voci', () => {
  assert.equal(st('latte, senza lattosio'), 'arancione');
});
test('E5 formaggi freschi e siero', () => {
  assert.equal(st('ricotta delattosata, mascarpone'), 'arancione');
  assert.equal(st('siero di latte, ricotta senza lattosio'), 'arancione');
  assert.equal(st('ricotta senza lattosio, zucchero'), 'grigio');
});
test('E6 parentesi', () => {
  assert.equal(st('yogurt (senza lattosio), zucchero'), 'grigio');
});

// Aggiunti dopo la rilettura di ChatGPT (PARERE2.md), prima del codice (30/11/2026).
test('E9 virgole dentro parentesi non spezzano la voce', () => {
  assert.equal(st('latte (intero, senza lattosio), zucchero'), 'grigio');
  assert.equal(st('latte (intero), yogurt (senza lattosio, fermenti)'), 'arancione');
});
test('E10 «senza lattosio» spegne solo la parte che lo dichiara, non le altre dopo «e»', () => {
  assert.equal(st('latte senza lattosio e panna'), 'arancione');
  assert.equal(st('latte senza lattosio e zucchero'), 'grigio');
  assert.equal(st('Milch laktosefrei und Sahne'), 'arancione');
  assert.equal(st('lait sans lactose et crème'), 'arancione');
});
