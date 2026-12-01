// Prove scritte PRIMA del codice (criteri C1-C8 di PIANO.md). Non modificare dopo il risultato.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { analizzaIngredienti, costruisciScheda } from '../motore.js';
import { esportaArchivio, importaArchivio } from '../archivio_dati.js';

const dati = JSON.parse(fs.readFileSync(new URL('../regole_fodmap.json', import.meta.url), 'utf8'));
const regole = dati.regole;

test('C1 ogni regola ha fonte, data (o dichiarazione) e livello', () => {
  assert.ok(regole.length >= 10);
  for (const r of regole) {
    assert.ok(r.fonte && r.fonte.length > 10, r.id);
    assert.ok(['rosso', 'arancione'].includes(r.livello), r.id);
    assert.ok(r.termini.length > 0, r.id);
    assert.equal(typeof r.fonte_diretta, 'boolean', r.id);
    if (r.fonte_diretta) assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(r.data_fonte), r.id);
  }
});

// C2: ingredienti a rischio -> rosso o arancione, mai grigio/verde
const rischio = [
  'farina di grano tenero, acqua, sale, cipolla in polvere',
  'pomodoro, aglio, olio, basilico',
  'yogurt, inulina, zucchero',
  'zucchero, sciroppo di glucosio-fruttosio, acqua',
  'miele, farina di avena',
  'sorbitolo, aroma, acqua',
  'maltitolo (E965), cacao',
  'xilitolo, mentolo',
  'E420, acqua',
  'estratto di cipolla, sale',
  'radice di cicoria, avena',
  'fruttooligosaccaridi, latte',
  'mannitolo',
  'glucose-fructose syrup, water',
  'honey, oats',
  'Ingredients: wheat flour, garlic powder, salt',
  'galattooligosaccaridi, acqua',
  'succo concentrato di mela, acqua',
  'pasta di frumento, sale',
  'latte intero, zucchero',
  'topinambur, olio',
  'lupini, acqua, sale',
  'funghi champignon, olio',
  'fichi secchi, mandorle',
  'ISOMALTO, aromi',
  'FRUTTOSIO, acqua',
  'farina di soia, acqua',
  'brodo con verdure disidratate',
  'Cipolla (15%), carote',
  'fos, acqua',
];
test('C2 nessun grigio/verde con ingredienti a rischio', () => {
  for (const t of rischio) {
    const a = analizzaIngredienti(t, regole);
    assert.ok(['rosso', 'arancione'].includes(a.stato), `${t} -> ${a.stato}`);
    assert.ok(a.motivi.length > 0, t);
  }
});

test('C2b gli ingredienti da rosso danno rosso', () => {
  for (const t of ['aglio, sale', 'sciroppo di fruttosio', 'inulina', 'sorbitolo', 'E421']) {
    assert.equal(analizzaIngredienti(t, regole).stato, 'rosso', t);
  }
});

test('C2c niente falsi positivi da pezzi di parola', () => {
  // "fos" dentro fosfato, "mela" dentro melanzane
  const a = analizzaIngredienti('melanzane, fosfato di calcio, sale marino, riso', regole);
  assert.equal(a.stato, 'grigio');
  assert.equal(a.motivi.length, 0);
});

test('C2d nessun rischio trovato = grigio, mai verde', () => {
  const a = analizzaIngredienti('riso, acqua, sale', regole);
  assert.equal(a.stato, 'grigio');
  assert.match(a.messaggio, /non verificat/i);
});

test('C3 verde solo con fonte e porzione registrate', () => {
  const base = analizzaIngredienti('riso, acqua, sale', regole);
  assert.notEqual(base.stato, 'verde');
  assert.notEqual(analizzaIngredienti('riso', regole, { verde: { fonte: 'dietista' } }).stato, 'verde');
  assert.notEqual(analizzaIngredienti('riso', regole, { verde: { porzione: '30 g' } }).stato, 'verde');
  assert.notEqual(analizzaIngredienti('riso', regole, { verde: { fonte: '', porzione: '30 g' } }).stato, 'verde');
  assert.equal(analizzaIngredienti('riso', regole, { verde: { fonte: 'dietista', porzione: '30 g' } }).stato, 'verde');
  // un ingrediente a rischio batte il verde
  assert.notEqual(analizzaIngredienti('aglio', regole, { verde: { fonte: 'x', porzione: '1 g' } }).stato, 'verde');
});

test('C4 ingredienti vuoti o assenti = arancione', () => {
  for (const t of ['', '   ', null, undefined]) {
    const a = analizzaIngredienti(t, regole);
    assert.equal(a.stato, 'arancione');
  }
});

const off = (extra = {}) => ({ status: 1, product: Object.assign({
  code: '123', product_name: 'Prova', ingredients_text: 'riso, acqua', nutriscore_grade: 'c', nova_group: 3,
  additives_tags: ['en:e330'], allergens_tags: ['en:milk'] }, extra) });

test('C5 allergeni mancanti = sconosciuti', () => {
  const s = costruisciScheda(off({ allergens_tags: undefined }), regole);
  assert.equal(s.allergeni.stato, 'sconosciuti');
  const s2 = costruisciScheda(off({ allergens_tags: [] }), regole);
  assert.equal(s2.allergeni.stato, 'sconosciuti'); // lista vuota non prova l'assenza
  const s3 = costruisciScheda(off(), regole);
  assert.deepEqual(s3.allergeni.elenco, ['latte']); // fase 4: allergeni in italiano (cambio dichiarato)
});

test('C6 nutriscore assente = non determinabile', () => {
  for (const g of [undefined, 'unknown', 'not-applicable', '']) {
    const s = costruisciScheda(off({ nutriscore_grade: g }), regole);
    assert.equal(s.nutriscore, 'non determinabile');
  }
  assert.equal(costruisciScheda(off(), regole).nutriscore, 'C');
  assert.equal(costruisciScheda(off({ nova_group: undefined }), regole).nova, 'non determinabile');
});

test('C6b scheda: FODMAP è il primo indicatore e non c\'è un voto unico', () => {
  const s = costruisciScheda(off(), regole);
  assert.equal(Object.keys(s)[0], 'fodmap');
  assert.equal(s.voto, undefined);
  assert.equal(s.punteggio, undefined);
  assert.ok(s.additivi.elenco.includes('E330'));
});

test('C6c prodotto non trovato', () => {
  const s = costruisciScheda({ status: 0 }, regole);
  assert.equal(s.trovato, false);
});

test('C7 esporta/importa archivio identico', () => {
  const arch = { prodotti: [{ codice: '1', nome: 'A', ingredienti: 'riso', fonte: 'foto', data_etichetta: '2026-11-30' }],
    osservazioni: [{ codice: '1', data: '2026-11-30', quantita: '30 g', sintomi: 'nessuno', livello: 'una volta' }],
    impostazioni: { fase: 'restrizione' } };
  const testo = esportaArchivio(arch);
  assert.deepEqual(importaArchivio(testo), arch);
  assert.throws(() => importaArchivio('non json'));
  assert.throws(() => importaArchivio(JSON.stringify({ x: 1 })));
});

test('C8 niente segreti e rete solo verso openfoodfacts', () => {
  const dir = new URL('../', import.meta.url);
  const files = fs.readdirSync(dir).filter(f => /\.(js|html|json|webmanifest|css|mjs)$/.test(f));
  assert.ok(files.length >= 5);
  for (const f of files) {
    const t = fs.readFileSync(new URL(f, dir), 'utf8');
    assert.ok(!/(api[_-]?key|apikey|secret|password|token)\s*[:=]\s*['"][^'"]{8,}/i.test(t), f);
    for (const m of t.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) {
      const h = m[1].toLowerCase();
      assert.ok(h.endsWith('openfoodfacts.org') || h === 'www.w3.org' || h.endsWith('monashfodmap.com') || h.endsWith('cuh.nhs.uk') || h.endsWith('nih.gov') || h === 'localhost', `${f}: ${h}`);
    }
  }
});
