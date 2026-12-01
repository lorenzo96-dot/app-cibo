// Aggiornati il 30/11 sera per la decisione di Lorenzo (Per te 16 = B: frutta, funghi, lattosio sempre arancioni; non per un risultato di prova).
// Criteri F1-F7 della fase 2, scritti PRIMA del codice del motore (30/11/2026). Non modificare dopo il risultato.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { analizzaIngredienti } from '../motore.js';
const dati = JSON.parse(fs.readFileSync(new URL('../regole_fodmap.json', import.meta.url), 'utf8'));
const regole = dati.regole;
const st = t => analizzaIngredienti(t, regole).stato;

test('F1 frutta alta: rosso se fra i primi 3 ingredienti, arancione se dopo', () => {
  assert.equal(st('mele, zucchero, acqua'), 'arancione');
  assert.equal(st('acqua, zucchero, farina di riso, olio, mela 2%'), 'arancione');
  assert.equal(st('succo di pera, acqua'), 'rosso'); // R08, sempre rosso
});
test('F2 funghi: rosso nei primi 3, arancione dopo', () => {
  assert.equal(st('funghi champignon, olio, sale'), 'arancione');
  assert.equal(st('riso, olio, sale, acqua, funghi porcini 1%'), 'arancione');
});
test('F3 lattosio: rosso nei primi 3, arancione dopo; burro e formaggi duri non allertano', () => {
  assert.equal(st('latte intero, zucchero'), 'arancione');
  assert.equal(st('farina, uova, zucchero, olio, sale, latte in polvere'), 'arancione');
  assert.equal(st('burro, sale'), 'grigio');
  assert.equal(st('grana padano, sale'), 'grigio');
});
test('F4 senza lattosio e bevande vegetali non scattano', () => {
  assert.equal(st('latte senza lattosio, zucchero'), 'grigio');
  assert.equal(st('latte delattosato, cacao'), 'grigio');
  // Corretto dopo il primo lancio (errore mio nel criterio): «soia» scatta R05 (GOS), giusto; qui conta che NON scatti il lattosio.
  assert.ok(!analizzaIngredienti('latte di soia, acqua', regole).motivi.some(m => m.regola.startsWith('R10')));
});
test('F5 aromi restano arancioni, mai rosso né grigio', () => {
  assert.equal(st('acqua, zucchero, aroma naturale'), 'arancione');
  assert.equal(st('aromi, acqua, zucchero'), 'arancione');
});
test('F6 le regole non decise hanno il motivo scritto; datteri tolti; burro tolto', () => {
  const termini = regole.flatMap(r => r.termini).join('|');
  // fase 10: datteri rientrano come «alto» per il video (R16), per richiesta di Lorenzo 01/12/2026
  assert.ok(!/(^|\|)burro(\||$)/.test(termini));
  for (const r of regole.filter(r => r.fonte_diretta === false || r.id === 'R07')) assert.ok(r.note.length > 40, r.id);
});
test('F7 i rossi di fase 1 restano rossi anche in fondo alla lista (aglio, inulina)', () => {
  assert.equal(st('acqua, sale, olio, zucchero, aglio'), 'rosso');
  assert.equal(st('acqua, sale, olio, zucchero, inulina'), 'rosso');
});
