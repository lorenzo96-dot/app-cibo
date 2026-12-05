// Fase 14 (D1356): alternative con categoria piu specifica obbligatoria e FODMAP prima del voto; ricerca per nome senza prodotti privi di dati. Criteri: work/app-cibo-fase14-20261202/CRITERI.md della Control Room.
import { CLASSI_CON_QUOTA } from '../completa.js';
CLASSI_CON_QUOTA.clear(); // 304 A: queste prove isolano il solo algoritmo; il controllo della quota è verificato in fase21.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cercaAlternative } from '../alternative.js';
import { filtraRisultati, righeNascosti } from '../ricerca.js';

const regole = JSON.parse(readFileSync(new URL('../regole_fodmap.json', import.meta.url))).regole;
const nutri = { 'energy-kcal_100g': 400, fat_100g: 10, 'saturated-fat_100g': 3, carbohydrates_100g: 60, sugars_100g: 20, proteins_100g: 6, salt_100g: 0.5 };
const p = (code, extra = {}) => ({ code, product_name: 'P' + code, ingredients_text_it: 'farina di frumento, zucchero', lang: 'it', nutriscore_grade: 'b', nova_group: 3, categories: ['en:cereals', 'en:biscuits', 'en:dry-biscuits'], countries: ['en:italy'], brands: ['Barilla'], nutriments: nutri, ...extra });
const finto = risposte => { const chiamate = []; const f = async url => { chiamate.push(decodeURIComponent(String(url))); const r = risposte.shift() ?? []; return { ok: true, json: async () => ({ hits: r }) }; }; f.chiamate = chiamate; return f; };
const base = { codice: '8999', categorie: ['en:cereals', 'en:biscuits', 'en:dry-biscuits'], fodmap: { stato: 'rosso' }, nutriscore: 'E', nova: 4, ingredienti: 'farina' };

test('A1 la categoria piu specifica e obbligatoria: chi ha solo le due piu larghe non entra', async () => {
  const f = finto([[p('8001', { categories: ['en:cereals', 'en:biscuits', 'en:dry-biscuits'] }), p('8002', { categories: ['en:cereals', 'en:biscuits', 'en:crackers'] })], [], []]);
  assert.deepEqual((await cercaAlternative(base, regole, f)).map(x => x.codice), ['8001']);
});
test('A1 la ricerca usa solo la categoria piu specifica', async () => {
  const f = finto([[], [], []]); await cercaAlternative(base, regole, f);
  assert.ok(f.chiamate.length >= 1 && f.chiamate.every(u => u.includes('categories:"en:dry-biscuits"') && !u.includes('categories:"en:biscuits"')));
});
test('A1 prodotto con una sola categoria: basta quella', async () => {
  const f = finto([[p('8001', { categories: ['en:biscuits'] })], [], []]);
  assert.equal((await cercaAlternative({ ...base, categorie: ['en:biscuits'] }, regole, f)).length, 1);
});
test('A1 con due o piu categorie serve la specifica piu almeno un\'altra delle ultime 3', async () => {
  const f = finto([[p('8001', { categories: ['en:dry-biscuits'] }), p('8002', { categories: ['en:biscuits', 'en:dry-biscuits'] })], [], []]);
  assert.deepEqual((await cercaAlternative(base, regole, f)).map(x => x.codice), ['8002']);
});
test('A1 ordine: prima FODMAP migliore, poi voto', async () => {
  const f = finto([[p('8001', { nutriscore_grade: 'a', nova_group: 1 }), p('8002', { ingredients_text_it: 'riso, acqua', nutriscore_grade: 'e', nova_group: 4 })], [], []]);
  const alt = await cercaAlternative(base, regole, f); // base rosso: arancione A/1 vale 49, grigio E/4 vale 49 o meno
  assert.deepEqual(alt.map(x => x.fodmap.stato), ['grigio', 'arancione']);
});
test('A1 niente piu etichetta «non risulta venduto in Italia»: tutte le alternative sono italiane', async () => {
  const f = finto([[p('8001')], [], []]);
  const alt = await cercaAlternative(base, regole, f); assert.ok(alt.every(a => a.italia === true));
  assert.ok(!readFileSync(new URL('../app.js', import.meta.url), 'utf8').includes('non risulta venduto in Italia'));
});

// B: ricerca testuale
const hit = (code, extra = {}) => ({ code, product_name: 'Nome ' + code, ingredients_text_it: 'riso, acqua', lang: 'it', nutriscore_grade: 'a', nova_group: 1, categories: ['en:rices'], ...extra });
const nessunProdotto = async () => ({ ok: false, status: 404 });
test('B1 prodotto con dati sufficienti: mostrato', async () => {
  const r = await filtraRisultati([hit('1')], regole, nessunProdotto);
  assert.deepEqual(r.mostrati.map(x => x.codice), ['1']); assert.equal(r.nascosti, 0);
});
test('B1 senza ingredienti: nascosto', async () => {
  const r = await filtraRisultati([hit('1'), hit('2', { ingredients_text_it: '', ingredients_text: '', ingredients_text_en: '' })], regole, nessunProdotto);
  assert.deepEqual(r.mostrati.map(x => x.codice), ['1']); assert.equal(r.nascosti, 1);
});
test('B1 ingredienti in lingua non letta: nascosto', async () => {
  const r = await filtraRisultati([hit('1', { ingredients_text_it: '', ingredients_text: 'ryz, voda', lang: 'cs' })], regole, nessunProdotto);
  assert.equal(r.mostrati.length, 0); assert.equal(r.nascosti, 1);
});
test('B1 Nutri-Score non determinabile ma tabella nel prodotto: si controlla il prodotto e resta se il voto si calcola', async () => {
  const f = async url => { assert.ok(String(url).includes('/api/v2/product/2')); return { ok: true, json: async () => ({ status: 1, product: hit('2', { nutriscore_grade: 'unknown', nutriments: { 'energy-kcal_100g': 120, 'energy-kj_100g': 500, fat_100g: 1, 'saturated-fat_100g': 0.2, carbohydrates_100g: 25, sugars_100g: 1, fiber_100g: 1, proteins_100g: 3, salt_100g: 0.01 } }) }) }; };
  const r = await filtraRisultati([hit('2', { nutriscore_grade: 'unknown' })], regole, f);
  assert.deepEqual(r.mostrati.map(x => x.codice), ['2']); assert.equal(r.nascosti, 0);
});
test('B1 Nutri-Score non determinabile e nessuna tabella: nascosto', async () => {
  const f = async () => ({ ok: true, json: async () => ({ status: 1, product: hit('2', { nutriscore_grade: 'unknown' }) }) });
  const r = await filtraRisultati([hit('2', { nutriscore_grade: 'unknown' })], regole, f);
  assert.equal(r.mostrati.length, 0); assert.equal(r.nascosti, 1);
});
test('B1 servizio fermo nel controllo del prodotto: nascosto, mai un errore', async () => {
  const f = async () => { throw new Error('rete'); };
  const r = await filtraRisultati([hit('2', { nutriscore_grade: 'unknown' })], regole, f);
  assert.equal(r.mostrati.length, 0); assert.equal(r.nascosti, 1);
});
test('B1 massimo 10 mostrati; i nascosti contano solo fino al decimo mostrato', async () => {
  const hits = [hit('x1', { ingredients_text_it: '' }), ...Array.from({ length: 12 }, (_, i) => hit(String(i + 1))), hit('x2', { ingredients_text_it: '' })];
  const r = await filtraRisultati(hits, regole, nessunProdotto);
  assert.equal(r.mostrati.length, 10); assert.equal(r.nascosti, 1);
});
test('B2 la riga dei nascosti: singolare, plurale, zero, tutti nascosti senza chiedere ricerche a mano', () => {
  assert.equal(righeNascosti(0, 3), '');
  assert.equal(righeNascosti(1, 3), '1 prodotto nascosto perché senza dati sufficienti');
  assert.equal(righeNascosti(4, 3), '4 prodotti nascosti perché senza dati sufficienti');
  assert.ok(!/fotograf|cerca|manual/i.test(righeNascosti(4, 0)));
});
test('B3 la ricerca per codice a barre resta com\'e: pulsante «Fotografa gli ingredienti» presente', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('Fotografa gli ingredienti') && app.includes('id = \'foto-mancanti\''));
  assert.ok(app.includes('filtraRisultati'));
});
