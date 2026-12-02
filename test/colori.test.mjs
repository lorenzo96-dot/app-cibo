// D1403: colori decisi da Lorenzo il 02/12/2026 (Per te 136 A, 138 A).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { livelloStandard, livelloPorzione, scheda, verificaCalcoli, perTe } from '../guida.js';
const guida = JSON.parse(fs.readFileSync(new URL('../data/fodmap.json', import.meta.url), 'utf8'));
const nome = n => guida.alimenti.find(a => a.nome === n);
const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const ui = fs.readFileSync(new URL('../guida_ui.js', import.meta.url), 'utf8');
const G = nome('Bacche di goji secche'), C = nome('Cavolfiore');

test('138 A: cavolfiore e goji gialli per prudenza, con il motivo nella scheda', () => {
  for (const a of [G, C]) {
    assert.equal(livelloStandard(a), 'giallo', a.nome);
    assert.equal(livelloPorzione(a, 0), 'giallo', a.nome);
    assert.equal(a.prudenza.livello, 'giallo'); assert.ok(a.prudenza.motivo.length > 40);
    assert.equal(scheda(guida, a).prudenza.motivo, a.prudenza.motivo);
    assert.equal(perTe(a, {}).stato, 'attenzione');
  }
});
test('138 A: la scheda mostra il motivo e il chip della porzione non è verde', () => {
  assert.match(ui, /a\.prudenza/); assert.match(ui, /piuPrudente\(p\.livello, a\.prudenza/);
});
test('138 A: il controllo di coerenza accetta il giallo per prudenza e solo per queste due voci', () => {
  assert.deepEqual(verificaCalcoli(guida), []);
  assert.deepEqual(guida.alimenti.filter(a => a.prudenza).map(a => a.nome).sort(), ['Bacche di goji secche', 'Cavolfiore']);
});
test('136 A: mozzarella (due) e yogurt greco restano verdi per il lattosio misurato, con fonte F5 e valori riletti (0,7 / 0,4 / 0,5 g per 100 g)', () => {
  const att = { 'Mozzarella di vacca': 0.7, 'Mozzarella di bufala': 0.4, 'Yogurt greco': 0.5 };
  for (const [n, v] of Object.entries(att)) { const a = nome(n); assert.equal(livelloStandard(a), 'verde', n); assert.equal(a.calcolo.contenuti.lattosio.v, v, n); assert.equal(a.calcolo.contenuti.lattosio.fonte, 'F5'); assert.equal(a.calcolo.completo, true); assert.match(a.confronto.discordanza, /Monash/); }
});
test('136 A: la regola vale solo per le voci riletta: ricotta e formaggi freschi molli restano rossi, la crema di formaggio resta dedotta', () => {
  assert.equal(livelloStandard(nome('Ricotta')), 'rosso'); assert.equal(livelloStandard(nome('Formaggi freschi molli')), 'rosso');
  assert.equal(nome('Crema di formaggio').tipo, 'dedotto');
});
test('service worker v43', () => assert.match(sw, /app-cibo-static-v43/));
