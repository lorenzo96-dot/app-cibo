// v52 (D1557, 06/12): ricerca con una frase. Criteri C1-C12 in work/app-cibo-ricerca-20261206/CRITERI.md della Control Room. Il modulo ricerca_ai.js ha i suoi test (ricerca_ai.test.mjs); qui l'integrazione.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { valutaRisultati } from '../ricerca.js';
import { ordinaPerVoto, riepilogo, scartaEsclusi } from '../ricerca_ai.js';

const file = n => readFileSync(new URL(n, import.meta.url), 'utf8');
const regole = JSON.parse(file('../regole_fodmap.json')).regole;
const nutri = { 'energy-kcal_100g': 400, fat_100g: 10, 'saturated-fat_100g': 3, carbohydrates_100g: 60, sugars_100g: 20, proteins_100g: 6, salt_100g: 0.5 };
const p = (code, extra = {}) => ({ code, product_name: 'Biscotto ' + code, ingredients_text_it: 'farina di frumento, zucchero', lang: 'it', nutriscore_grade: 'b', nova_group: 3, categories: ['en:cereals', 'en:biscuits'], brands: ['Barilla'], nutriments: nutri, unique_scans_n: 10, ...extra });
const nessunaRete = async () => { throw new Error('rete non attesa'); };

test('C7 valutaRisultati: voto e motivo per ogni prodotto con dati, scartati quelli senza', async () => {
  const hits = [p('1001'), p('1002', { nutriscore_grade: 'a', unique_scans_n: 99 }), p('1003', { ingredients_text_it: '', ingredients_text: '', ingredients_text_en: '', nutriscore_grade: undefined, nova_group: undefined })];
  const v = await valutaRisultati(hits, regole, nessunaRete);
  assert.ok(v.length >= 1 && v.length <= 2);
  assert.ok(!v.some(x => x.h.code === '1003'));
  for (const x of v) { assert.ok(Number.isFinite(x.voto) && x.voto >= 0 && x.voto <= 100); assert.ok(x.motivo.length > 0 && !x.motivo.includes('\n')); assert.equal(typeof x.scansioni, 'number'); assert.ok(x.risultato.codice); }
});
test('C7 ordine per voto decrescente e riepilogo «Esaminati N, mostrati M»', async () => {
  const hits = [p('1', { nutriscore_grade: 'e', unique_scans_n: 500 }), p('2', { nutriscore_grade: 'a', unique_scans_n: 5 }), p('3', { nutriscore_grade: 'c', unique_scans_n: 50 })];
  const v = ordinaPerVoto(await valutaRisultati(hits, regole, nessunaRete));
  for (let i = 1; i < v.length; i++) assert.ok(v[i - 1].voto >= v[i].voto);
  assert.equal(riepilogo(3, v.length), `Esaminati 3 prodotti, mostrati ${v.length}.`);
});
test('C6 esclusioni applicate prima del voto', () => {
  const hits = [p('1', { product_name: 'Biscotti senza lattosio' }), p('2', { ingredients_text_it: 'farina, latte' }), p('3')];
  assert.deepEqual(scartaEsclusi(hits, ['lattosio', 'latte']).map(h => h.code), ['3']);
});
test('C5 al massimo 12 richieste prodotto per i soli senza Nutri-Score', async () => {
  const hits = Array.from({ length: 30 }, (_, i) => p('20' + String(i).padStart(2, '0'), { nutriscore_grade: undefined }));
  let n = 0; const f = async () => { n++; return { ok: false }; };
  await valutaRisultati(hits, regole, f);
  assert.ok(n <= 12, `richieste: ${n}`);
});
test('C1 C8 pagina e codice: form con la frase, campo chiave nascosto, ripiego sulla ricerca a parole', () => {
  const html = file('../index.html'), app = file('../app.js');
  assert.match(html, /id="frase-form"/); assert.match(html, /id="chiave-ai" type="password"/);
  assert.match(app, /const ripiego = /); assert.match(app, /if \(!chiave\) return ripiego\(/); assert.match(app, /return ripiego\(/);
  assert.ok(file('../sw.js').includes("'./ricerca_ai.js'"));
});
test('C2 C12 nessuna chiave nel codice: nessun file dell\'app contiene una chiave Google (AIza…)', () => {
  const dir = new URL('../', import.meta.url);
  for (const f of readdirSync(dir)) if (/\.(js|html|json|webmanifest|css)$/.test(f)) assert.doesNotMatch(readFileSync(new URL(f, dir), 'utf8'), /AIza[0-9A-Za-z_-]{20,}/, f);
});
test('C2 la chiave non finisce nell\'indirizzo né nei messaggi: app.js la passa solo a chiediPiano', () => {
  const app = file('../app.js');
  assert.equal((app.match(/leggiChiave\(localStorage\)/g) || []).length, 2);
  assert.doesNotMatch(app, /[?&]key=/);
});
test('C6 esclusione anche nelle categorie quando sono un elenco (revisione D1557)', () => {
  const hits = [p('1', { categories: ['en:cereals', 'en:gluten-free'] }), p('2')];
  assert.deepEqual(scartaEsclusi(hits, ['gluten']).map(h => h.code), ['2']);
});
