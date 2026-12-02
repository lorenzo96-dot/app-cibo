import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calcolaVoto, fasciaVoto } from '../voto.js';
import { estraiNutrienti, righeTabella } from '../nutrienti.js';
import { cercaAlternative, motivoAlternativa } from '../alternative.js';
import { costruisciScheda } from '../motore.js';

const regole = JSON.parse(readFileSync(new URL('../regole_fodmap.json', import.meta.url))).regole;
const S = (stato, nutriscore, nova) => ({ fodmap: { stato }, nutriscore, nova, ingredienti: 'farina, acqua' });
const STATI = ['rosso', 'arancione', 'grigio'], NS = ['A', 'B', 'C', 'D', 'E', 'non determinabile'], NV = [1, 2, 3, 4, 'non determinabile'];

test('V1 rosso mai sopra 39', () => { for (const n of NS) for (const v of NV) assert.ok(calcolaVoto(S('rosso', n, v)).voto <= 39, `${n}${v}`); });
test('V2 arancione mai sopra 49', () => { for (const n of NS) for (const v of NV) assert.ok(calcolaVoto(S('arancione', n, v)).voto <= 49); });
test('V9 (fase 12) dato mancante: voto null, mai un numero', () => { for (const n of NS) for (const v of NV) { const r = calcolaVoto(S('grigio', n, v)); if (r.mancanti.length > 0) assert.equal(r.voto, null); } });
test('V10 (fase 12) niente caso peggiore: con un dato mancante nessun numero', () => {
  for (const s of STATI) { for (const v of NV) assert.equal(calcolaVoto(S(s, 'non determinabile', v)).voto, null); for (const n of NS) assert.equal(calcolaVoto(S(s, n, 'non determinabile')).voto, null); }
});
test('V3 Nutri-Score D/E mai sopra 49', () => { for (const s of STATI) for (const n of ['D', 'E']) for (const v of NV) assert.ok(calcolaVoto(S(s, n, v)).voto <= 49); });
test('V4 intero 0-100; con dati mancanti null', () => {
  for (const s of STATI) for (const n of NS) for (const v of NV) { const x = calcolaVoto(S(s, n, v)).voto; assert.ok(x === null || (Number.isInteger(x) && x >= 0 && x <= 100)); }
  assert.equal(calcolaVoto(S('grigio', 'non determinabile', 'non determinabile')).voto, null);
  assert.equal(calcolaVoto(S('grigio', 'non determinabile', 'non determinabile')).mancanti.length > 0, true);
});
test('V5 monotonia', () => {
  for (const s of STATI) for (const v of NV) for (let i = 0; i < 4; i++) assert.ok(calcolaVoto(S(s, 'ABCDE'[i], v)).voto >= calcolaVoto(S(s, 'ABCDE'[i + 1], v)).voto);
  for (const s of STATI) for (const n of NS) for (let i = 1; i < 4; i++) assert.ok(calcolaVoto(S(s, n, i)).voto >= calcolaVoto(S(s, n, i + 1)).voto);
});
test('V6 fasce ai bordi', () => {
  const nomi = [[0, 'Scarso'], [24, 'Scarso'], [25, 'Mediocre'], [49, 'Mediocre'], [50, 'Buono'], [74, 'Buono'], [75, 'Eccellente'], [100, 'Eccellente']];
  for (const [n, nome] of nomi) assert.equal(fasciaVoto(n).nome, nome, String(n));
});
test('V7 casi noti', () => {
  assert.equal(calcolaVoto(S('grigio', 'A', 1)).fascia.nome, 'Eccellente');
  assert.equal(calcolaVoto(S('rosso', 'E', 4)).fascia.nome, 'Scarso');
  assert.equal(calcolaVoto(S('grigio', 'A', 1)).voto, 95);
});
test('V8 spiegazione presente', () => {
  const v = calcolaVoto(S('rosso', 'A', 1));
  assert.ok(v.componenti.length === 3 && v.tetti.length >= 1 && v.motivo.includes('FODMAP'));
});

const OFF = { nutriments: { 'energy-kcal_100g': 539, 'energy-kj_100g': 2252, fat_100g: 30.9, 'saturated-fat_100g': 10.6, carbohydrates_100g: 57.5, sugars_100g: 56.3, fiber_100g: 0, proteins_100g: 6.3, salt_100g: 0.107, 'energy-kcal_serving': 81, fat_serving: 4.6 }, serving_size: '15 g' };
test('T1 estrazione per 100 g', () => {
  const n = estraiNutrienti(OFF);
  assert.equal(n.per100.energia_kcal, 539); assert.equal(n.per100.saturi, 10.6); assert.equal(n.per100.sale, 0.107);
});
test('T2 mancanti null, zero vero resta 0', () => {
  const n = estraiNutrienti({ nutriments: { fat_100g: 0 } });
  assert.equal(n.per100.grassi, 0); assert.equal(n.per100.proteine, null);
  const righe = righeTabella(n); assert.ok(righe.find(r => r.nome === 'Proteine').per100 === 'dato mancante'); assert.equal(righe.find(r => r.nome === 'Grassi').per100, '0 g');
  assert.equal(estraiNutrienti({}).per100.energia_kcal, null);
});
test('T3 porzione', () => {
  const n = estraiNutrienti(OFF); assert.equal(n.porzione.etichetta, '15 g'); assert.equal(n.porzione.valori.energia_kcal, 81);
  assert.equal(estraiNutrienti({ nutriments: { fat_100g: 1 } }).porzione, null);
  assert.equal(righeTabella(n).find(r => r.nome === 'Grassi').porzione, '4,6 g');
});
test('T5 scheda include nutrienti', () => assert.equal(costruisciScheda({ status: 1, product: { code: '1', ingredients_text_it: 'sale', ...OFF } }, regole).nutrienti.per100.grassi, 30.9));

const hit = (code, ingr, ns, nova, extra = {}) => ({ code, product_name: 'P' + code, ingredients_text_it: ingr, lang: 'it', nutriscore_grade: ns, nova_group: nova, categories: ['en:sauces', 'en:tomato-sauces'], countries: ['en:italy'], image_front_small_url: 'https://x/y.jpg', nutriments: { 'energy-kcal_100g': 400, fat_100g: 10, sugars_100g: 20, salt_100g: 0.5 }, ...extra });
const base = costruisciScheda({ status: 1, product: { code: '1', ingredients_text_it: 'pomodoro, sale', lang: 'it', nutriscore_grade: 'c', nova_group: 3, categories_tags: ['en:foods', 'en:sauces', 'en:tomato-sauces'] } }, regole);
const finto = risposte => { const chiamate = []; const f = async url => { if (String(url).includes('page_size=1&')) return { ok: true, json: async () => ({ count: 100, hits: [] }) }; chiamate.push(String(url)); const r = risposte.shift() ?? []; return { ok: true, json: async () => ({ hits: r }) }; }; f.chiamate = chiamate; return f; };
test('A1 filtro e ordine', async () => {
  const f = finto([[hit('2', 'pomodoro, sale', 'a', 1), hit('3', 'pomodoro, sale', 'b', 1), hit('4', 'aglio, sale', 'a', 1), hit('5', '', 'a', 1), hit('6', 'pomodoro', 'non', 1), hit('1', 'pomodoro', 'a', 1), hit('7', 'pomodoro, zucchero', 'c', 4)]]);
  const r = await cercaAlternative(base, regole, f);
  assert.deepEqual(r.map(x => x.codice), ['2', '3']);
  assert.ok(r[0].voto >= r[1].voto);
});
test('A2 massimo 5', async () => {
  const hits = Array.from({ length: 12 }, (_, i) => hit(String(100 + i), 'pomodoro', 'a', 1));
  assert.equal((await cercaAlternative(base, regole, finto([hits]))).length, 5);
});
test('A3 mai rosso né voto non più alto', async () => {
  const rossa = hit('9', 'aglio, cipolla, sale', 'a', 1);
  const r = await cercaAlternative(base, regole, finto([[rossa, hit('8', 'pomodoro', 'e', 4)], [], [], []]));
  assert.equal(r.length, 0);
});
test('A4 motivo', () => {
  const m = motivoAlternativa({ voto: 30, fodmap: { stato: 'rosso' }, nutriscore: 'D', nova: 4 }, { voto: 80, fodmap: { stato: 'grigio' }, nutriscore: 'A', nova: 1 });
  assert.ok(m.includes('FODMAP') && m.includes('Nutri-Score'));
});
test('A5 nessun candidato: lista vuota', async () => assert.deepEqual(await cercaAlternative(base, regole, finto([[], [], [], []])), []));
test('A6 errore di rete non rompe', async () => assert.deepEqual(await cercaAlternative(base, regole, async () => { throw new Error('rete'); }), []));
test('A7 (fase 14) solo Italia, una sola ricerca nella categoria piu specifica: la ricerca nel mondo non puo dare prodotti idonei', async () => {
  const f = finto([[hit('2', 'pomodoro', 'a', 1)], [hit('3', 'pomodoro', 'a', 1), hit('4', 'pomodoro', 'b', 1)]]);
  const r = await cercaAlternative(base, regole, f);
  assert.equal(f.chiamate.length, 1); assert.ok(decodeURIComponent(f.chiamate[0]).includes('en:italy'));
  assert.equal(r.length, 1);
});

import { existsSync } from 'node:fs';
import { analizzaIngredienti } from '../motore.js';
test('P2 colori senza profilo = colori col profilo predefinito di prima', async () => {
  const vecchio = new URL('../../../app-cibo-20261201/app/profilo.js', import.meta.url);
  if (!existsSync(vecchio)) return;
  const { applicaProfilo, PROFILO_PREDEFINITO } = await import(vecchio.href);
  const prove = ['aglio, sale', 'latte, zucchero', 'miele, acqua', 'mela, pera', 'sorbitolo, acqua', 'pomodoro, sale', 'farina di grano, olio', 'ceci, sale', 'maltitolo, cacao', 'sale', 'funghi, acqua', 'cipolla', 'inulina, acqua', ''];
  for (const t of prove) {
    const f = analizzaIngredienti(t, regole); const v = applicaProfilo(f, PROFILO_PREDEFINITO);
    assert.equal(v.stato, f.stato, t); assert.deepEqual(v.motivi.map(m => m.colore), f.motivi.map(m => m.livello), t);
  }
});
test('A8 una sola categoria in comune: scartato', async () => {
  const r = await cercaAlternative(base, regole, finto([[hit('2', 'pomodoro', 'a', 1, { categories: ['en:sauces'] }), hit('3', 'pomodoro', 'a', 1)]]));
  assert.deepEqual(r.map(x => x.codice), ['3']);
});

test('A9 mai FODMAP peggiore del prodotto di partenza', async () => {
  const verde = { ...base, fodmap: { ...base.fodmap, stato: 'grigio' }, nutriscore: 'C', nova: 3 };
  const r = await cercaAlternative(verde, regole, finto([[hit('2', 'aglio', 'a', 1)], [], []]));
  assert.deepEqual(r, []);
});

test('A10 voto provvisorio o lingua non coperta: mai proposto', async () => {
  const r = await cercaAlternative(base, regole, finto([[hit('2', 'pomodoro', 'a', undefined), hit('3', 'tomaat, zout', 'a', 1, { lang: 'nl', ingredients_text_it: undefined, ingredients_text: 'tomaat, zout' })], [], []]));
  assert.deepEqual(r, []);
});
