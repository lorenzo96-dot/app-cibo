import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calcolaVoto } from '../voto.js';
import { analizzaIngredienti } from '../motore.js';

const regole = JSON.parse(readFileSync(new URL('../regole_fodmap.json', import.meta.url))).regole;
const S = (stato, nutriscore, nova) => ({ fodmap: { stato }, nutriscore, nova, ingredienti: 'farina, acqua' });
const V = (...a) => calcolaVoto(S(...a)).voto;
const st = t => analizzaIngredienti(t, regole).stato;
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const motore = readFileSync(new URL('../motore.js', import.meta.url), 'utf8');

// V: voto senza porzione (CRITERI fase 10)
test('V3 esempi della tabella', () => {
  const att = [['grigio', 'A', 1, 95], ['grigio', 'A', 3, 86], ['grigio', 'A', 4, 77], ['grigio', 'B', 1, 89], ['grigio', 'B', 3, 80], ['grigio', 'C', 3, 74], ['grigio', 'C', 4, 65], ['grigio', 'D', 4, 49], ['arancione', 'A', 1, 49], ['rosso', 'A', 1, 39]];
  for (const [s, n, v, x] of att) assert.equal(V(s, n, v), x, `${s}${n}${v}`);
});
test('V4 nessun tetto 74 per nessun rischio trovato: Eccellente raggiungibile', () => {
  assert.equal(calcolaVoto(S('grigio', 'A', 1)).fascia.nome, 'Eccellente');
  assert.equal(calcolaVoto(S('grigio', 'B', 3)).fascia.nome, 'Eccellente');
  assert.equal(calcolaVoto(S('grigio', 'C', 3)).fascia.nome, 'Buono');
});
test('V5 (fase 12) dato mancante: nessun voto, mai un numero', () => {
  for (const n of ['A', 'B', 'C', 'D', 'E', 'non determinabile']) for (const v of [1, 2, 3, 4, 'non determinabile']) {
    const r = calcolaVoto(S('grigio', n, v));
    if (r.mancanti.length > 0) { assert.equal(r.voto, null, `${n}${v}`); assert.equal(r.fascia, null); } else assert.ok(Number.isInteger(r.voto));
  }
});
test('V1 stato verde non esiste più', () => {
  assert.notEqual(analizzaIngredienti('riso', regole, { verde: { fonte: 'x', porzione: '30 g' } }).stato, 'verde');
  assert.ok(!motore.includes('opzioni?.verde') && !/verde/.test(motore));
  assert.ok(calcolaVoto(S('verde', 'A', 1)).voto <= 49, 'uno stato sconosciuto vale arancione');
});
// U: interfaccia
test('U1 nessun testo sulla porzione registrata', () => {
  for (const [nome, t] of [['app', app], ['html', html]]) { assert.ok(!/porzione registrata/i.test(t), nome); assert.ok(!/registra(re)? (la|una) porzione/i.test(t), nome); assert.ok(!/Conta anche la porzione/.test(t), nome); assert.ok(!/non è una garanzia/.test(t), nome); assert.ok(!/non verificato (fino a|al massimo) 74/.test(t), nome); }
});
test('U2 avviso breve FODMAP stimato', () => {
  assert.ok(app.includes('FODMAP stimato dagli ingredienti, non verificato sulla porzione'));
});
test('U3 etichette basso medio alto', () => {
  assert.ok(app.includes('FODMAP basso (stimato)') && app.includes('FODMAP medio') && app.includes('FODMAP alto'));
  assert.ok(!/Verde<\/strong>: si usa solo/.test(html));
});
// L: livelli per alimento
test('L4 esempi di combinazione', () => {
  assert.equal(st('farina di farro, acqua, sale'), 'arancione'); // fase 11: nessuna fonte pubblica, medio
  assert.equal(st('acqua, sale, farro'), 'arancione');
  assert.equal(st('acqua, sale, zucchero, farro'), 'arancione');
  assert.equal(st('riso, acqua, sale'), 'grigio');
  assert.equal(st('farina di frumento, zucchero, burro'), 'arancione'); // fase 11: grano medio
  assert.equal(st('zucchero, olio, sale, acqua, farina di frumento'), 'arancione');
  assert.equal(st('riso, mais dolce, sale'), 'arancione');
  assert.equal(st('riso, acqua, sale, olio, aceto, zucchero, mais dolce'), 'grigio');
  assert.equal(st('farina di mais, farina di riso, acqua'), 'grigio');
  assert.equal(st('riso, aglio in polvere'), 'rosso');
});
test('L1 lacune della fase 6 coperte', () => {
  for (const t of ['kamut', 'cous cous', 'semolino', 'scalogno', 'asparagi', 'carciofi', 'cavolfiore', 'datteri', 'anacardi', 'pistacchi', 'agave', 'kefir', 'latticello', 'uvetta', 'susine', 'more', 'fave', 'taccole', 'falafel', 'tortellini']) assert.notEqual(st(`${t}, acqua`), 'grigio', t);
});
test('L1b regole nuove: ogni regola dice la sua fonte (fase 11: nessuna «stima dal video»)', () => {
  const nuove = regole.filter(r => /^R(1[3-9]|2\d)/.test(r.id));
  assert.ok(nuove.length >= 5);
  for (const r of nuove) assert.ok(r.fonte && !/video/i.test(r.fonte), r.id);
});
test('L2 il grano pesa per posizione', () => {
  assert.equal(st('semola di grano duro, acqua'), 'arancione'); // fase 11: il grano non pesa più per posizione
  assert.equal(st('acqua, sale, olio, zucchero, semola di grano duro'), 'arancione');
});
test('L7 ingrediente generico «vegetale» o «verdura» fra i primi: incerto (medio), non basso', () => {
  assert.equal(st('Vegetale 100%'), 'arancione');
  assert.equal(st('verdure, acqua'), 'arancione');
  assert.equal(st('riso, olio vegetale, sale'), 'grigio');
  assert.equal(st('riso, acqua, sale, olio, aceto, zucchero, verdura'), 'grigio');
});
test('L1c varianti e singolari (trovato in prova sul sito: «Noci di acagiù»)', () => {
  for (const t of ['noci di acagiù', 'anacardo', 'dattero', 'pistacchio', 'susina', 'mora', 'fava', 'carciofo', 'asparago', 'fagiolo', 'noce di anacardo']) assert.notEqual(st(`${t}, acqua`), 'grigio', t);
});
