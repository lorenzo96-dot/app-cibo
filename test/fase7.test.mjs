// Fase 7 (D1300): criteri in work/app-cibo-fase7-20261201/CRITERI.md della Control Room.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TIPOLOGIE, TUTTI, cercaClassifica, clausolaTesto } from '../classifiche.js';
import { costruisciScheda } from '../motore.js';

const regole = JSON.parse(readFileSync(new URL('../regole_fodmap.json', import.meta.url))).regole;
const hit = (code, ingr, ns, nova, extra = {}) => ({ code, product_name: 'P' + code, ingredients_text_it: ingr, lang: 'it', nutriscore_grade: ns, nova_group: nova, categories: ['en:biscuits'], countries: ['en:italy'], stores: ['Conad'], brands: ['Barilla'], ...extra });
const finto = risposte => { const chiamate = []; const f = async url => { chiamate.push(decodeURIComponent(String(url))); const r = risposte.shift() ?? []; return { ok: true, json: async () => ({ hits: r }) }; }; f.chiamate = chiamate; return f; };
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');

// G
test('G1 Tutti i prodotti: nessun filtro di categoria, solo Italia', async () => {
  assert.equal(TUTTI.tag, null);
  const f = finto([[hit('1', 'riso', 'a', 1, { categories: ['en:pastas'] }), hit('2', 'riso', 'a', 1, { categories: ['en:biscuits'] })]]);
  const r = await cercaClassifica(TUTTI, '', regole, f, { pausa: 0 });
  assert.deepEqual(r.righe.map(x => x.codice).sort(), ['1', '2']);
  assert.ok(!f.chiamate[0].includes('categories:')); assert.ok(f.chiamate[0].includes('countries:"en:italy"'));
});
test('G2 testo ripulito e al massimo 6 parole', () => {
  assert.equal(clausolaTesto('biscotti con cioccolato'), ' AND (biscotti cioccolato)');
  assert.equal(clausolaTesto('  '), ''); assert.equal(clausolaTesto(undefined), '');
  const s = clausolaTesto('a" OR stores:"x" ) (b'); assert.ok(!/["():]/.test(s.replace(/^ AND \(/, '').replace(/\)$/, '')));
  assert.ok(!clausolaTesto('uno due tre quattro cinque sei sette otto').includes('sette'));
});
test('G3 testo e tipologia combinati (AND)', async () => {
  const f = finto([[hit('1', 'riso', 'a', 1)]]);
  const bis = TIPOLOGIE.find(t => t.id === 'biscotti');
  await cercaClassifica(bis, 'conad', regole, f, { pausa: 0, testo: 'cioccolato' });
  const q = f.chiamate[0]; assert.ok(q.includes('categories:"en:biscuits"') && q.includes('(cioccolato)') && q.includes('stores:"conad"'));
});
test('G4 con testo valgono gli scarti', async () => {
  const f = finto([[hit('1', '', 'a', 1), hit('2', 'riso', 'a', undefined), hit('3', 'riso', 'a', 1, { countries: ['en:france'] }), hit('4', 'riso', 'a', 1)]]);
  const r = await cercaClassifica(TUTTI, '', regole, f, { pausa: 0, testo: 'biscotti con cioccolato' });
  assert.deepEqual(r.righe.map(x => x.codice), ['4']);
});
test('G6 ordine voto poi nome, anche in Tutti', async () => {
  const r = await cercaClassifica(TUTTI, '', regole, finto([[hit('2', 'riso', 'c', 3), hit('3', 'riso', 'a', 1)]]), { pausa: 0 });
  assert.deepEqual(r.righe.map(x => x.codice), ['3', '2']);
});
// N7
test('N7a filtro catena vale per qualunque marca', async () => {
  const f = finto([[hit('1', 'riso', 'a', 1, { brands: ['Barilla'], stores: ['Conad'] }), hit('2', 'riso', 'a', 1, { brands: ['Conad'], stores: ['Lidl'] })]]);
  const r = await cercaClassifica(TUTTI, 'conad', regole, f, { pausa: 0 });
  assert.deepEqual(r.righe.map(x => x.codice), ['1']); assert.equal(r.righe[0].marca, 'Barilla');
});
test('N7b avviso di completezza nell\'app con numero di prodotti', () => { assert.ok(/solo quelli segnalati|segnalat/i.test(app)); });
// U
test('U1 nessuna tendina aperta nella pagina', () => { assert.ok(/<details/.test(html)); assert.ok(!/<details[^>]*\bopen\b/.test(html)); });
test('U1b il codice non apre tendine all\'avvio', () => { for (const m of app.matchAll(/\.open\s*=\s*true/g)) { const prima = app.slice(Math.max(0, m.index - 120), m.index); assert.ok(/addEventListener/.test(prima), 'apertura fuori da un clic'); } });
test('U2 sezioni secondarie in tendine', () => { for (const id of ['tit-foto-sempre', 'tit-offline', 'tit-archivio']) assert.ok(new RegExp(`<details[^>]*>\s*<summary[^>]*id="${id}"`).test(html), id); });
test('U3 percorso supermercato in cima', () => {
  const iSuper = html.indexOf('id="classifiche"'), iCerca = html.indexOf('id="tit-cerca"'); assert.ok(iSuper > 0 && iSuper < iCerca);
  for (const id of ['negozio', 'testo-classifica', 'apri-classifica', 'tipologia']) assert.ok(html.includes(`id="${id}"`), id);
  assert.ok(/Sono al supermercato/.test(html));
});
test('U5 elementi toccabili alti almeno 44 px', () => { assert.ok(/min-height:\s*(44px|2\.8rem|3rem)/.test(css)); });
test('U6 niente scorrimento orizzontale', () => { assert.ok(/overflow-x:\s*hidden|max-width:100%/.test(css)); });
test('P4 service worker nuova versione', () => { const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8'); assert.ok(/v2[0-9]/.test(sw)); });

test('G2b parole vuote tolte (con, di, per...)', () => { assert.equal(clausolaTesto('biscotti con cioccolato'), ' AND (biscotti cioccolato)'); assert.equal(clausolaTesto('con di per'), ''); });
test('N7e se la catena non dà risultati: pulsante per cercare senza filtro', () => { assert.ok(html.includes('id="classifica-senza-negozio"')); assert.ok(app.includes('classifica-senza-negozio')); });
