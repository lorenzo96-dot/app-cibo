// Criteri P4 (falsi allarmi), scritti PRIMA del codice (30/11/2026 sera). Non modificare dopo il risultato.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { analizzaIngredienti } from '../motore.js';
const regole = JSON.parse(fs.readFileSync(new URL('../regole_fodmap.json', import.meta.url), 'utf8')).regole;
const st = t => analizzaIngredienti(t, regole).stato;

test('G1 lecitina di soia da sola non fa scattare la soia (Monash 20/08/2024: grassi, non carboidrati)', () => {
  assert.equal(st('zucchero, cacao, emulsionante: lecitina di soia, vanillina'), 'grigio');
  assert.equal(st('sugar, cocoa, soy lecithin'), 'grigio');
  assert.equal(st('olio, LECITINA DI SOIA'), 'grigio');
});
test('G2 la soia vera resta segnalata anche con la lecitina presente', () => {
  assert.equal(st('lecitina di soia, farina di soia'), 'arancione');
  assert.equal(st('soia, lecitina di soia'), 'arancione');
  assert.equal(st('latte di soia, acqua'), 'arancione'); // fase 11: la fonte Monash lo dà «dipende dal tipo di soia»
});
test('G3 il motivo di ogni regola con frasi neutre è scritto', () => {
  for (const r of regole.filter(r => r.frasi_neutre)) assert.ok(/Monash/.test(r.note) && r.note.length > 60, r.id);
});

// G4 (aggiunto prima della correzione, stesso giorno): ingredienti in lingua non coperta = mai grigio.
import { costruisciScheda } from '../motore.js';
const off = p => ({ status: 1, product: { code: '1', product_name: 'x', ...p } });
// Fase 3 (30/11/2026): il francese ora è analizzato davvero (multilingua.test.mjs); l'avviso resta per le lingue non coperte, qui l'olandese.
test('G4 ingredienti solo in olandese: arancione con avviso sulla lingua, non grigio', () => {
  const s = costruisciScheda(off({ ingredients_text: 'Suiker, palmolie, cacao', lang: 'nl' }), regole);
  assert.equal(s.fodmap.stato, 'arancione');
  assert.ok(/lingua/i.test(s.fodmap.messaggio));
});
test('G5 italiano e inglese restano controllati normalmente', () => {
  assert.equal(costruisciScheda(off({ ingredients_text_it: 'zucchero, cacao', lang: 'fr' }), regole).fodmap.stato, 'grigio');
  // Corretto dopo dati veri (Nutella fr su Open Food Facts: il testo _en era una lettura automatica sbagliata): _en vale solo se lang = en.
  assert.equal(costruisciScheda(off({ ingredients_text_en: 'UARE ALLE CAD', ingredients_text: 'sucre, lait', lang: 'fr' }), regole).fodmap.stato, 'arancione');
  assert.equal(costruisciScheda(off({ ingredients_text_en: 'sugar, cocoa', lang: 'en' }), regole).fodmap.stato, 'grigio');
  assert.equal(costruisciScheda(off({ ingredients_text: 'latte, zucchero', lang: 'it' }), regole).fodmap.stato, 'arancione');
});
test('G6 la lingua non coperta non nasconde un rosso già trovato', () => {
  assert.equal(costruisciScheda(off({ ingredients_text: 'sorbitol, eau', lang: 'fr' }), regole).fodmap.stato, 'rosso');
});
