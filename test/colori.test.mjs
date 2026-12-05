// D1403: colori decisi da Lorenzo il 02/12/2026 (Per te 136 A, 138 A).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { livelloStandard, livelloPorzione, scheda, verificaCalcoli, perTe } from '../guida.js';
const guida = JSON.parse(fs.readFileSync(new URL('../data/fodmap.json', import.meta.url), 'utf8'));
const nome = n => guida.alimenti.find(a => a.nome === n);
const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const ui = fs.readFileSync(new URL('../guida_ui.js', import.meta.url), 'utf8');
const G = nome('Bacche di goji secche'), C = nome('Cavolfiore');

test('149 B: cavolfiore e goji tornano verdi, come dicono gli studi (supera la 138 A)', () => {
  for (const a of [G, C]) {
    assert.equal(livelloStandard(a), 'verde', a.nome);
    assert.equal(livelloPorzione(a, 0), 'verde', a.nome);
    assert.equal(a.prudenza, undefined, a.nome);
    assert.equal(scheda(guida, a).prudenza, undefined);
    assert.equal(perTe(a, {}).stato, 'ok');
  }
});
test('149 B: il motivo «per prudenza» non c’è più nella scheda, nei dati e nel codice', () => {
  assert.doesNotMatch(ui, /a\.prudenza|piuPrudente\(p\.livello/);
  assert.doesNotMatch(JSON.stringify(guida), /"prudenza"|Giallo per prudenza/);
  assert.deepEqual(verificaCalcoli(guida), []);
});
test('136 A: mozzarella (due) e yogurt greco restano verdi per il lattosio misurato, con fonte F5 e valori riletti (0,7 / 0,4 / 0,5 g per 100 g)', () => {
  const att = { 'Mozzarella di vacca': 0.7, 'Mozzarella di bufala': 0.4, 'Yogurt greco': 0.5 };
  for (const [n, v] of Object.entries(att)) { const a = nome(n); assert.equal(livelloStandard(a), 'verde', n); assert.equal(a.calcolo.contenuti.lattosio.v, v, n); assert.equal(a.calcolo.contenuti.lattosio.fonte, 'F5'); assert.equal(a.calcolo.completo, true); assert.match(a.confronto.discordanza, /Monash/); }
});
test('136 A: la regola vale solo per le voci riletta: ricotta e formaggi freschi molli restano rossi, la crema di formaggio resta dedotta', () => {
  assert.equal(livelloStandard(nome('Ricotta')), 'rosso'); assert.equal(livelloStandard(nome('Formaggi freschi molli')), 'rosso');
  assert.equal(nome('Crema di formaggio').tipo, 'dedotto');
});
test('service worker v48', () => assert.match(sw, /app-cibo-static-v48/));
