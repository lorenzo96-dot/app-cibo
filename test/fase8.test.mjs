// Fase 8 (D1305): criteri in work/app-cibo-fase8-20261201/CRITERI.md della Control Room.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { provaItalia, completezza, idoneo } from '../idoneita.js';
import { TIPOLOGIE, TUTTI, cercaClassifica, sottotipi } from '../classifiche.js';
import { cercaAlternative } from '../alternative.js';

const regole = JSON.parse(readFileSync(new URL('../regole_fodmap.json', import.meta.url))).regole;
const nutri = { 'energy-kcal_100g': 400, fat_100g: 10, 'saturated-fat_100g': 3, carbohydrates_100g: 60, sugars_100g: 20, proteins_100g: 6, salt_100g: 0.5 };
const p = (code, extra = {}) => ({ code, product_name: 'P' + code, ingredients_text_it: 'farina di frumento, zucchero', lang: 'it', nutriscore_grade: 'b', nova_group: 3, categories: ['en:biscuits'], countries: ['en:italy'], brands: ['Barilla'], image_front_small_url: 'https://x/y.jpg', nutriments: nutri, ...extra });
const finto = risposte => { const chiamate = []; const f = async url => { chiamate.push(decodeURIComponent(String(url))); const r = risposte.shift() ?? []; return { ok: true, json: async () => ({ hits: r }) }; }; f.chiamate = chiamate; return f; };

// I: solo mercato italiano
test('I1 prove forti: EAN 80-83, lingua italiana con ingredienti italiani, catena italiana', () => {
  assert.equal(provaItalia(p('8001234567890')), 'ean');
  assert.equal(provaItalia(p('8301234567890')), 'ean');
  assert.equal(provaItalia(p('3001234567890', { lang: 'it' })), 'lingua');
  assert.equal(provaItalia(p('3001234567890', { lang: 'fr', ingredients_text_it: '', stores: ['Conad'] })), 'catena');
});
test('I1 prodotto straniero con Italia fra i paesi ma nessuna prova forte: non italiano', () => {
  assert.equal(provaItalia(p('5010822990279', { lang: 'en', ingredients_text_it: '', ingredients_text: 'flour' })), '');
  assert.equal(provaItalia(p('3038351665002', { lang: 'cs', ingredients_text_it: '' })), '');
  assert.equal(provaItalia(p('84100733', { lang: 'fr', ingredients_text_it: '' })), '');
});
test('I1 senza Italia fra i paesi: mai, nemmeno con EAN italiano', () => {
  assert.equal(provaItalia(p('8001234567890', { countries: ['en:france'] })), '');
  assert.equal(provaItalia(p('8001234567890', { countries: undefined })), '');
});
test('I1 funziona anche con countries_tags (API prodotto)', () => {
  assert.equal(provaItalia(p('8001234567890', { countries: undefined, countries_tags: ['en:italy'] })), 'ean');
});
// C: completezza
test('C1 completo: tutto presente', () => { assert.deepEqual(completezza(p('1')), { ok: true, mancanti: [] }); });
test('C1 ogni mancanza è nominata', () => {
  assert.deepEqual(completezza(p('1', { ingredients_text_it: '', ingredients_text: '' })).mancanti, ['ingredienti']);
  assert.deepEqual(completezza(p('1', { nutriscore_grade: 'unknown' })).mancanti, ['Nutri-Score']);
  assert.deepEqual(completezza(p('1', { nova_group: undefined })).mancanti, ['NOVA']);
  assert.deepEqual(completezza(p('1', { image_front_small_url: '' })).mancanti, []); // fase 9 (F1): la foto non è più richiesta
  const poche = completezza(p('1', { nutriments: { 'energy-kcal_100g': 400, fat_100g: 10, sugars_100g: 3 } }));
  assert.equal(poche.ok, false); assert.deepEqual(poche.mancanti, ['valori nutrizionali (3 su 8, ne servono 4)']);
});
test('C1 quattro valori su otto bastano', () => {
  assert.equal(completezza(p('1', { nutriments: { 'energy-kcal_100g': 400, fat_100g: 10, sugars_100g: 3, salt_100g: 1 } })).ok, true);
});
test('C1 l’energia in kJ conta come energia, ma una sola volta', () => {
  assert.equal(completezza(p('1', { nutriments: { 'energy-kj_100g': 1500, 'energy-kcal_100g': 360, fat_100g: 10, sugars_100g: 3 } })).ok, false);
});
test('idoneo = italiano e completo', () => {
  assert.equal(idoneo(p('8001')), true);
  assert.equal(idoneo(p('8001', { nova_group: undefined })), false);
  assert.equal(idoneo(p('3001', { lang: 'fr', ingredients_text_it: '' })), false);
});
// classifiche: scarti
test('I1/C1 la classifica scarta stranieri e incompleti, tiene gli idonei', async () => {
  const f = finto([[p('8001'), p('3002', { lang: 'fr', ingredients_text_it: '', ingredients_text: 'farine, sucre' }), p('8003', { nova_group: undefined }), p('8004', { nutriments: {} })]]);
  const r = await cercaClassifica(TUTTI, regole, f, { pausa: 0 });
  assert.deepEqual(r.righe.map(x => x.codice), ['8001']);
});
test('I1/C1 le alternative scartano stranieri e incompleti anche senza filtro Italia', async () => {
  const base = { codice: '8999', categorie: ['en:biscuits'], fodmap: { stato: 'arancione' }, nutriscore: 'E', nova: 4 };
  const f = finto([[p('8001', { ingredients_text_it: 'riso, zucchero', nutriscore_grade: 'a', nova_group: 1 }), p('3002', { lang: 'fr', ingredients_text_it: '', ingredients_text: 'farine', nutriscore_grade: 'a', nova_group: 1 }), p('8003', { nutriscore_grade: 'a', nova_group: undefined })], [], []]);
  const alt = await cercaAlternative(base, regole, f);
  assert.deepEqual(alt.map(x => x.codice), ['8001']);
});
// T: tipologie
test('T1 la pasta ha 7 sottotipi con i tag verificati', () => {
  const pasta = TIPOLOGIE.find(t => t.id === 'pasta');
  assert.deepEqual(sottotipi(pasta).map(s => s.id), ['semola', 'integrale', 'uovo', 'fresca', 'ripiena', 'senzaglutine', 'gnocchi']);
});
test('T1 il sottotipo usa i propri tag in OR ed esclude gli altri', async () => {
  const pasta = TIPOLOGIE.find(t => t.id === 'pasta');
  const integrale = sottotipi(pasta).find(s => s.id === 'integrale');
  const f = finto([[p('8001', { categories: ['en:pastas', 'en:whole-durum-wheat-pasta'] }), p('8002', { categories: ['en:pastas', 'en:durum-wheat-pasta'] })]]);
  const r = await cercaClassifica(integrale, regole, f, { pausa: 0 });
  assert.deepEqual(r.righe.map(x => x.codice), ['8001']);
  assert.ok(f.chiamate[0].includes('categories:"en:whole-durum-wheat-pasta"') && f.chiamate[0].includes('categories:"en:dried-wholemeal-pasta"'));
});
test('T1 la pasta di semola esclude uovo, integrale, fresca, ripiena, senza glutine', async () => {
  const semola = sottotipi(TIPOLOGIE.find(t => t.id === 'pasta')).find(s => s.id === 'semola');
  const f = finto([[p('8001', { categories: ['en:pastas', 'en:durum-wheat-pasta'] }), p('8002', { categories: ['en:pastas', 'en:durum-wheat-pasta', 'en:egg-pastas'] }), p('8003', { categories: ['en:pastas', 'en:durum-wheat-pasta', 'en:gluten-free-pasta'] })]]);
  const r = await cercaClassifica(semola, regole, f, { pausa: 0 });
  assert.deepEqual(r.righe.map(x => x.codice), ['8001']);
  assert.ok(f.chiamate[0].includes('NOT categories:"en:egg-pastas"'));
});
test('T2 ogni tipologia ha almeno un tag e tutte le altre tipologie hanno sottovoci dove misurato', () => {
  for (const t of TIPOLOGIE) assert.ok(t.tag || t.tags?.length, t.id);
  for (const id of ['biscotti', 'yogurt', 'formaggi', 'salumi']) assert.ok(sottotipi(TIPOLOGIE.find(t => t.id === id)).length >= 3, id);
});
test('T3 la voce generale resta e raccoglie tutto', async () => {
  const pasta = TIPOLOGIE.find(t => t.id === 'pasta');
  const f = finto([[p('8001', { categories: ['en:pastas'] })]]);
  const r = await cercaClassifica(pasta, regole, f, { pausa: 0 });
  assert.equal(r.righe.length, 1);
});
test('T2 Salumi non usa più il tag vuoto en:cured-meats', () => {
  const sal = TIPOLOGIE.find(t => t.id === 'salumi');
  assert.ok(!JSON.stringify(sal).includes('en:cured-meats'));
});
test('C1 la ricerca non dà nutriments: i valori del Nutri-Score (nutriscore_data) contano come valori per 100 g', () => {
  const comp = { negative: [{ id: 'energy', value: 2270 }, { id: 'sugars', value: 51 }, { id: 'saturated_fat', value: 5.7 }, { id: 'salt', value: 0.12 }], positive: [{ id: 'fiber', value: 3.6 }, { id: 'fruits_vegetables_legumes', value: 0 }] };
  assert.equal(completezza(p('1', { nutriments: undefined, nutriscore_data: { components: comp } })).ok, true);
  const pochi = { negative: [{ id: 'energy', value: 2270 }, { id: 'sugars', value: null }], positive: [{ id: 'fruits_vegetables_legumes', value: 0 }] };
  assert.equal(completezza(p('1', { nutriments: undefined, nutriscore_data: { components: pochi } })).ok, false);
});
// S: filtro supermercato tolto (misura: 2 combinazioni su 12, soglia 9)
test('S2 nessun filtro supermercato in pagina, codice e query', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.ok(!html.includes('id="negozio"') && !html.includes('classifica-senza-negozio') && !/In quale supermercato/.test(html));
  assert.ok(!/localStorage\.(get|set)Item\('negozio'/.test(app) && !app.includes('selNegozio'));
});
test('S2 la query non contiene mai stores:', async () => {
  const f = finto([[p('8001')]]); await cercaClassifica(TUTTI, regole, f, { pausa: 0 }); assert.ok(!f.chiamate[0].includes('stores:'));
});
test('C2 la scheda di un prodotto incompleto o non italiano porta un avviso', async () => {
  const { costruisciScheda } = await import('../motore.js');
  assert.equal(costruisciScheda({ status: 1, product: p('8001') }, regole).avvisoIdoneita, null);
  const a = costruisciScheda({ status: 1, product: p('8001', { image_front_small_url: '', nova_group: undefined }) }, regole).avvisoIdoneita;
  assert.ok(!/foto/.test(a) && /NOVA/.test(a) && /classifiche/.test(a));
  assert.ok(/prove forti di vendita in Italia/.test(costruisciScheda({ status: 1, product: p('3001', { lang: 'fr', ingredients_text_it: '' }) }, regole).avvisoIdoneita));
});
test('T pagina: tipo specifico presente e classifica lo usa', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.ok(html.includes('id="sottotipo"') && app.includes('sottotipi')); assert.ok(/v2[23456]/.test(readFileSync(new URL('../sw.js', import.meta.url), 'utf8')));
  assert.ok(readFileSync(new URL('../sw.js', import.meta.url), 'utf8').includes('idoneita.js'));
});
test('C2 la richiesta della scheda chiede i campi usati dall’avviso (paesi, negozi, valori Nutri-Score)', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const riga = app.split('\n').find(l => l.includes("const fields = 'code,product_name"));
  for (const c of ['countries_tags', 'stores', 'nutriscore_data', 'nutriments']) assert.ok(riga.includes(c), c);
});
