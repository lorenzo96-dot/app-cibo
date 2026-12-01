import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calcolaVoto } from '../voto.js';
import { NEGOZI, negozioCorrisponde, clausolaNegozio, nomiNegozi } from '../negozi.js';
import { TIPOLOGIE, cercaClassifica, blocco } from '../classifiche.js';
import { cercaAlternative } from '../alternative.js';
import { costruisciScheda } from '../motore.js';
import { parametroScan, codiceValido, vibra } from '../scansione.js';

const regole = JSON.parse(readFileSync(new URL('../regole_fodmap.json', import.meta.url))).regole;
const S = (stato, nutriscore, nova) => ({ fodmap: { stato }, nutriscore, nova });
const STATI = ['rosso', 'arancione', 'grigio', 'verde'], NS = ['A', 'B', 'C', 'D', 'E', 'non determinabile'], NV = [1, 2, 3, 4, 'non determinabile'];
const V = (...a) => calcolaVoto(S(...a)).voto;

// O: osservazione personale tolta
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
test('O1 pagina senza osservazione personale', () => { assert.ok(!/osservazion/i.test(html)); assert.ok(!html.includes('osservazione-form')); });
test('O2 app.js senza riferimenti al form', () => { for (const k of ['osservazione-form', 'osservazioni-sezione', 'salvaOsservazione', "$('sintomi')", "$('quantita')", "$('livello')"]) assert.ok(!app.includes(k), k); });
test('O3 archivio ed esportazione tengono le osservazioni già salvate', () => {
  const arch = readFileSync(new URL('../archivio.js', import.meta.url), 'utf8');
  assert.ok(arch.includes("'osservazioni'") && arch.includes('esportaArchivio'));
});

// V: tetti proporzionali
test('V1-V4 tetti', () => {
  for (const n of NS) for (const v of NV) {
    assert.ok(V('rosso', n, v) <= 39); assert.ok(V('arancione', n, v) <= 49); assert.ok(V('grigio', n, v) <= 74);
    for (const s of STATI) if (n === 'D' || n === 'E') assert.ok(V(s, n, v) <= 49);
  }
});
test('V5 monotonia', () => {
  for (const s of STATI) for (const v of NV) for (let i = 0; i < 4; i++) assert.ok(V(s, 'ABCDE'[i], v) >= V(s, 'ABCDE'[i + 1], v));
  for (const s of STATI) for (const n of NS) for (let i = 1; i < 4; i++) assert.ok(V(s, n, i) >= V(s, n, i + 1));
});
test('V6 scala proporzionale: l’arancione non si schiaccia più sul tetto', () => {
  assert.equal(V('arancione', 'A', 1), 49);
  assert.equal(V('arancione', 'B', 2), Math.round((20 + 24 + 17) * 49 / 70)); // raw 61
  assert.ok(V('arancione', 'C', 3) < V('arancione', 'B', 2));
  assert.ok(V('arancione', 'B', 2) < V('arancione', 'A', 1));
  const diversi = new Set(['A', 'B', 'C'].flatMap(n => [1, 2, 3].map(v => V('arancione', n, v))));
  assert.ok(diversi.size >= 6, `voti diversi: ${diversi.size}`);
  assert.equal(V('rosso', 'A', 1), 39); assert.equal(V('grigio', 'A', 1), 74);
  assert.equal(V('verde', 'A', 1), 100);
});
test('V6b formule esatte', () => {
  assert.equal(V('rosso', 'C', 3), Math.round((18 + 11) * 39 / 50));
  assert.equal(V('grigio', 'B', 2), Math.round((35 + 24 + 17) * 74 / 85));
});
test('V8 casi noti', () => {
  assert.equal(calcolaVoto(S('verde', 'A', 1)).fascia.nome, 'Eccellente');
  assert.equal(calcolaVoto(S('grigio', 'A', 1)).fascia.nome, 'Buono');
  assert.equal(calcolaVoto(S('arancione', 'E', 4)).fascia.nome, 'Scarso');
  assert.equal(calcolaVoto(S('rosso', 'E', 4)).fascia.nome, 'Scarso');
});
test('V9 dato mancante = caso peggiore, provvisorio, intero 0-100', () => {
  for (const s of STATI) for (const n of NS) for (const v of NV) { const x = V(s, n, v); assert.ok(Number.isInteger(x) && x >= 0 && x <= 100); }
  assert.equal(calcolaVoto(S('verde', 'non determinabile', 'non determinabile')).provvisorio, true);
  for (const s of STATI) assert.ok(V(s, 'non determinabile', 1) <= V(s, 'B', 1));
});
test('V10 la spiegazione descrive la scala', () => {
  const m = calcolaVoto(S('arancione', 'B', 2)).motivo;
  assert.ok(/scala|proporzion/i.test(m));
  assert.ok(readFileSync(new URL('../index.html', import.meta.url), 'utf8').includes('proporzional'));
  assert.ok(!/help\.yuka\.io/.test(html + app + readFileSync(new URL('../voto.js', import.meta.url), 'utf8')));
});

// N: negozi
test('N0 elenco negozi', () => { assert.deepEqual(NEGOZI.map(n => n.id).slice(0, 3), ['eurospin', 'conad', 'esselunga']); assert.equal(NEGOZI.length, 12); });
test('N1 clausola query', () => { assert.equal(clausolaNegozio('conad'), ' AND stores:"conad"'); assert.equal(clausolaNegozio(''), ''); assert.equal(clausolaNegozio('xx; drop'), ''); });
test('N2 corrispondenza senza maiuscole e con liste', () => {
  assert.ok(negozioCorrisponde(['Conad', 'Coop'], 'conad')); assert.ok(negozioCorrisponde('CONAD City, Lidl', 'conad'));
  assert.ok(!negozioCorrisponde(['Coop'], 'conad')); assert.ok(!negozioCorrisponde(undefined, 'conad')); assert.ok(negozioCorrisponde(undefined, ''));
});
test('N2b nomi per la riga', () => assert.deepEqual(nomiNegozi(['Conad', ' lidl ', '']), ['Conad', 'lidl']));

const hit = (code, ingr, ns, nova, extra = {}) => ({ code, product_name: 'P' + code, ingredients_text_it: ingr, lang: 'it', nutriscore_grade: ns, nova_group: nova, categories: ['en:pastas', 'en:dry-pastas'], countries: ['en:italy'], stores: ['Conad'], brands: ['Marca'], ...extra });
const finto = risposte => { const chiamate = []; const f = async url => { chiamate.push(String(url)); const r = risposte.shift() ?? []; return { ok: true, json: async () => ({ hits: r }) }; }; f.chiamate = chiamate; return f; };
const base = costruisciScheda({ status: 1, product: { code: '1', ingredients_text_it: 'farina di grano, sale', lang: 'it', nutriscore_grade: 'c', nova_group: 3, categories_tags: ['en:foods', 'en:pastas', 'en:dry-pastas'] } }, regole);
const pasta = TIPOLOGIE.find(t => t.id === 'pasta');

// C: classifiche
test('C0 tipologie definite', () => { assert.ok(TIPOLOGIE.length >= 10); for (const t of TIPOLOGIE) assert.ok(/^en:[a-z0-9-]+$/.test(t.tag) && t.nome); });
test('C1 solo tag esatto', async () => {
  const r = await cercaClassifica(pasta, '', regole, finto([[hit('1', 'riso', 'a', 1, { categories: ['en:pastas'] }), hit('2', 'riso', 'a', 1, { categories: ['en:other', 'en:pastas-sauces'] })]]), { pausa: 0 });
  assert.deepEqual(r.righe.map(x => x.codice), ['1']);
});
test('C2 ordine per voto, poi nome', async () => {
  const r = await cercaClassifica(pasta, '', regole, finto([[hit('2', 'riso', 'c', 3), hit('3', 'riso', 'a', 1), hit('4', 'riso', 'a', 1, { product_name: 'AAA' })]]), { pausa: 0 });
  assert.deepEqual(r.righe.map(x => x.codice), ['4', '3', '2']);
  assert.ok(r.righe[0].voto >= r.righe[2].voto);
});
test('C3 scarta senza ingredienti e con voto provvisorio', async () => {
  const r = await cercaClassifica(pasta, '', regole, finto([[hit('5', '', 'a', 1), hit('6', 'riso', 'a', undefined), hit('7', 'riso', 'a', 1)]]), { pausa: 0 });
  assert.deepEqual(r.righe.map(x => x.codice), ['7']);
});
test('C4 dettagli riga', async () => {
  const r = await cercaClassifica(pasta, '', regole, finto([[hit('8', 'aglio, cipolla, miele, sale', 'b', 4, { stores: ['Conad', 'Lidl'] })]]), { pausa: 0 });
  const x = r.righe[0];
  assert.equal(x.fodmap.stato, 'rosso'); assert.ok(x.rischi.length >= 1 && x.rischi.length <= 3); assert.ok(x.rischi.includes('aglio'));
  assert.equal(x.nutriscore, 'B'); assert.equal(x.nova, 4); assert.deepEqual(x.negozi, ['Conad', 'Lidl']); assert.equal(x.marca, 'Marca');
});
test('C5 mostra altri a blocchi di 10', async () => {
  const hits = Array.from({ length: 25 }, (_, i) => hit(String(100 + i), 'riso', 'a', 1, { product_name: 'N' + String(i).padStart(2, '0') }));
  const r = await cercaClassifica(pasta, '', regole, finto([hits]), { pausa: 0 });
  assert.equal(r.righe.length, 25);
  const a = blocco(r.righe, 0), b = blocco(r.righe, 1), c = blocco(r.righe, 2);
  assert.deepEqual([a.righe.length, b.righe.length, c.righe.length], [10, 10, 5]);
  assert.deepEqual([a.ancora, b.ancora, c.ancora], [true, true, false]);
  assert.equal(new Set([...a.righe, ...b.righe, ...c.righe].map(x => x.codice)).size, 25);
});
test('C6 errore di rete: messaggio, nessuna riga, nessuna eccezione', async () => {
  const r = await cercaClassifica(pasta, '', regole, async () => { throw new Error('rete'); }, { pausa: 0 });
  assert.deepEqual(r.righe, []); assert.ok(r.errore);
});
test('C6b servizio ko', async () => {
  const r = await cercaClassifica(pasta, '', regole, async () => ({ ok: false, status: 503 }), { pausa: 0 });
  assert.deepEqual(r.righe, []); assert.ok(/503|servizio/.test(r.errore));
});
test('C7 negozio: query e filtro', async () => {
  const f = finto([[hit('1', 'riso', 'a', 1, { stores: ['Lidl'] }), hit('2', 'riso', 'a', 1, { stores: ['Conad'] }), hit('3', 'riso', 'a', 1, { stores: undefined })]]);
  const r = await cercaClassifica(pasta, 'conad', regole, f, { pausa: 0 });
  assert.ok(decodeURIComponent(f.chiamate[0]).includes('stores:"conad"')); assert.ok(decodeURIComponent(f.chiamate[0]).includes('en:italy'));
  assert.deepEqual(r.righe.map(x => x.codice), ['2']);
});
test('C8 solo Italia', async () => {
  const r = await cercaClassifica(pasta, '', regole, finto([[hit('1', 'riso', 'a', 1, { countries: ['en:france'] }), hit('2', 'riso', 'a', 1)]]), { pausa: 0 });
  assert.deepEqual(r.righe.map(x => x.codice), ['2']);
});

// N4: alternative con negozio
test('N4 alternative filtrate per negozio', async () => {
  const f = finto([[hit('2', 'riso', 'a', 1, { stores: ['Lidl'] }), hit('3', 'riso', 'a', 1, { stores: ['Conad'] })], [], []]);
  const r = await cercaAlternative(base, regole, f, 5, 'conad');
  assert.ok(decodeURIComponent(f.chiamate[0]).includes('stores:"conad"'));
  assert.deepEqual(r.map(x => x.codice), ['3']);
});
test('N4b senza negozio nessuna clausola stores', async () => {
  const f = finto([[hit('2', 'riso', 'a', 1)]]);
  await cercaAlternative(base, regole, f);
  assert.ok(!decodeURIComponent(f.chiamate[0]).includes('stores:'));
});

// S: scansione
test('S5 ?scan=1', () => { assert.equal(parametroScan('?scan=1'), true); assert.equal(parametroScan('?x=2&scan=1'), true); assert.equal(parametroScan(''), false); assert.equal(parametroScan('?scan=0'), false); });
test('S3 codice valido', () => { assert.equal(codiceValido('8002330116309'), '8002330116309'); assert.equal(codiceValido(' 3017620422003 '), '3017620422003'); assert.equal(codiceValido('abc'), null); assert.equal(codiceValido('12'), null); assert.equal(codiceValido(undefined), null); });
test('S4 vibrazione, mai errore se manca', () => {
  let n = 0; vibra({ vibrate: () => { n++; return true; } }); assert.equal(n, 1);
  assert.doesNotThrow(() => vibra({})); assert.doesNotThrow(() => vibra(undefined)); assert.doesNotThrow(() => vibra({ vibrate: () => { throw new Error('x'); } }));
});
test('S1-S2 pagina: pulsante grande, schermo pieno, chiudi', () => {
  assert.ok(html.includes('id="scansiona"') && html.includes('id="scanner"') && html.includes('id="scanner-chiudi"'));
  assert.ok(readFileSync(new URL('../style.css', import.meta.url), 'utf8').includes('#scanner'));
});
test('P classifiche e negozi in pagina e nel service worker', () => {
  assert.ok(html.includes('id="classifiche"') && html.includes('id="negozio"') && html.includes('incomplet'));
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const f of ['negozi.js', 'classifiche.js', 'scansione.js']) assert.ok(sw.includes(f), f);
});
