import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { calcolaVoto } from '../voto.js';
import { analizzaIngredienti } from '../motore.js';

const leggi = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const json = JSON.parse(leggi('regole_fodmap.json'));
const regole = json.regole;
const st = t => analizzaIngredienti(t, regole).stato;
const html = leggi('index.html'), app = leggi('app.js'), voto = leggi('voto.js'), sw = leggi('sw.js');

// A: audit (CRITERI fase 11)
test('A3 grano: arancione anche fra i primi 3 ingredienti', () => {
  assert.equal(st('semola di grano duro, acqua'), 'arancione');
  assert.equal(st('farina di frumento, zucchero, burro'), 'arancione');
  assert.equal(st('acqua, sale, olio, zucchero, semola di grano duro'), 'arancione');
});
test('A4 senza fonte pubblica letta: mai rosso', () => {
  for (const t of ['farro', 'kamut', 'cous cous', 'scalogno', 'cavolfiore', 'kefir', 'taccole', 'agave', 'melassa']) assert.equal(st(`${t}, acqua`), 'arancione', t);
});
test('A1 con fonte pubblica letta: rosso se fra i primi 3, arancione dopo', () => {
  for (const t of ['asparagi', 'carciofi', 'porro', 'anacardi', 'pistacchi', 'fagioli', 'falafel', 'datteri', 'uvetta']) {
    assert.equal(st(`${t}, acqua`), 'rosso', t);
    assert.equal(st(`acqua, sale, olio, zucchero, ${t}`), 'arancione', t);
  }
});
test('A2 rosso ovunque: aglio, cipolla, inulina', () => {
  for (const t of ['aglio', 'cipolla', 'inulina']) assert.equal(st(`acqua, sale, olio, zucchero, farina di riso, ${t}`), 'rosso', t);
});
test('A4b birra, vino, broccoli: nessuna fonte, nessuna penalità', () => {
  for (const t of ['birra', 'vino bianco', 'broccoli']) assert.equal(st(`${t}, acqua`), 'grigio', t);
});
test('A4c ogni rosso per posizione ha fonte pubblica letta; nessuna fonte «video»', () => {
  for (const r of regole) {
    assert.ok(!/video/i.test(JSON.stringify(r)), r.id);
    if (r.rosso_se_primi) assert.ok(r.fonte_diretta === true && /monashfodmap\.com/.test(r.fonte), r.id);
  }
});
test('A5 pesi e punti invariati', () => {
  assert.equal(calcolaVoto({ fodmap: { stato: 'grigio' }, nutriscore: 'A', nova: 1, ingredienti: 'farina' }).voto, 95);
  assert.equal(calcolaVoto({ fodmap: { stato: 'arancione' }, nutriscore: 'A', nova: 1, ingredienti: 'farina' }).voto, 49);
});

// B: niente provvisorio
test('B1 nessuna parola «provvisorio» e simili', () => {
  const vietate = /provvisori|bozza|da confermare|stima dal video|in attesa/i;
  for (const [n, t] of [['app', app], ['html', html], ['voto', voto], ['regole', JSON.stringify(json)]]) assert.ok(!vietate.test(t), n);
  const v = calcolaVoto({ fodmap: { stato: 'grigio' }, nutriscore: 'A', nova: 'non determinabile' });
  assert.ok(!('provvisorio' in v) && !/provvisori/i.test(v.motivo));
  assert.equal(v.voto, null);
});

// C: niente ripetizioni
test('C1 testo ripetuto e fonti per scheda', () => {
  const conta = (t, s) => t.split(s).length - 1;
  assert.ok(conta(app, 'non verificato sulla porzione') <= 1);
  assert.ok(!/Fonte:/.test(app));
});
test('C2 le fonti stanno in un solo riquadro', () => {
  assert.ok(html.includes('id="fonti"') && html.includes('id="fonti-elenco"'));
  assert.ok(!/monashfodmap\.com/.test(app) && json.fonti.length >= 3);
  assert.ok(app.includes("$('fonti-elenco')"));
});

// D: classifiche e supermercati tolti
test('D1 niente classifiche né supermercati', () => {
  assert.ok(!existsSync(new URL('../classifiche.js', import.meta.url)));
  for (const [n, t] of [['app', app], ['html', html], ['sw', sw]]) assert.ok(!/classific|supermerc|Negozi/.test(t) && !/classifiche\.js/.test(t), n);
});

// E: grafica
test('E2 un solo campo nome o codice', () => {
  assert.ok(html.includes('id="cerca"') && !html.includes('id="codice-form"') && !html.includes('id="nome-form"'));
});

test('A6 polioli: eritritolo medio, gli altri rossi', () => {
  assert.equal(st('acqua, eritritolo'), 'arancione');
  assert.equal(st('acqua, E968'), 'arancione');
  for (const p of ['sorbitolo', 'xilitolo', 'maltitolo', 'mannitolo', 'isomalto']) assert.equal(st(`acqua, ${p}`), 'rosso', p);
});
