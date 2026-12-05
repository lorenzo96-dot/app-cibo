// Decisione 304 A: voto subordinato alla quota nota, versione visibile.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { completaDati, nutriscoreCalcolato } from '../completa.js';
import { calcolaNutriscoreCategoria } from '../nutriscore.js';
import { estraiNutrienti } from '../nutrienti.js';
import { calcolaVoto, coloreNutriscore } from '../voto.js';

const per100 = { energia_kj: 1000, grassi: 5, saturi: 1, carboidrati: 40, zuccheri: 5, sale: 0.5, fibre: 3, proteine: 8 };
for (const classe of ['generico', 'bevanda']) {
  for (const fonte of ['scelta', 'OFF']) {
    const categoria = fonte === 'scelta' ? { categoria_scelta: classe } : { categorie: [classe === 'bevanda' ? 'en:beverages' : 'en:snacks'] };
    const scheda = frutta => ({ ...categoria, ingredienti: 'acqua, zucchero', nutrienti: { per100: { ...per100, frutta } } });
    test(`${classe} ${fonte}: quota assente impedisce il voto, 0 e 55 consentono il calcolo`, () => {
      for (const frutta of [null, undefined]) {
        const r = nutriscoreCalcolato(scheda(frutta));
        assert.equal(r.grado, null); assert.match(r.motivo, /quota di frutta e verdura/);
      }
      for (const frutta of [0, 55]) {
        const r = nutriscoreCalcolato(scheda(frutta));
        const atteso = calcolaNutriscoreCategoria({ ...per100, frutta, dolcificanti: 0 }, classe);
        assert.match(atteso.grado, /^[A-E]$/);
        assert.equal(r.grado, atteso.grado); assert.equal(r.calcolato, true);
      }
    });
    test(`${classe} ${fonte}: quota non numerica o non finita non diventa zero`, () => {
      for (const frutta of ['', true, [], 'abc', '0', NaN, Infinity, -Infinity]) {
        const r = nutriscoreCalcolato(scheda(frutta));
        assert.equal(r.grado, null); assert.match(r.motivo, /quota/);
      }
      for (const grezzo of ['', true, [], 'abc']) {
        const estratti = estraiNutrienti({ nutriments: { 'fruits-vegetables-legumes-estimate-from-ingredients_100g': grezzo } });
        assert.equal(estratti.per100.frutta, null);
        assert.equal(nutriscoreCalcolato(scheda(estratti.per100.frutta)).grado, null);
      }
    });
  }
}
test('formaggio, grassi e carne rossa restano votati senza quota', () => {
  for (const categoria_scelta of ['formaggio', 'grassi', 'carne_rossa']) {
    const p = { ...per100, frutta: null };
    const atteso = calcolaNutriscoreCategoria(p, categoria_scelta).grado;
    assert.match(atteso, /^[A-E]$/);
    assert.equal(nutriscoreCalcolato({ categoria_scelta, nutrienti: { per100: p } }).grado, atteso);
  }
});
test('il voto OFF senza quota resta invariato', () => {
  const s = { categorie: ['en:snacks'], nutriscore: 'a', nova: 3, nutrienti: { per100: { ...per100, frutta: null } } };
  assert.equal(completaDati(s), false);
  assert.equal(s.nutriscore, 'a'); assert.equal(s.nutriscore_origine, undefined);
});
test('ricalcolo salvato: senza quota perde il voto, con quota 30 lo mantiene', () => {
  for (const frutta of [null, 30]) {
    const atteso = calcolaNutriscoreCategoria({ ...per100, frutta: 30 }, 'generico').grado;
    const s = { categoria_scelta: 'generico', nutriscore: atteso, nutriscore_origine: 'calcolato', nova: 3, nutrienti: { per100: { ...per100, frutta } } };
    assert.equal(completaDati(s), frutta === null);
    assert.equal(s.nutriscore, frutta === null ? 'non determinabile' : atteso);
    assert.equal(s.nutriscore_origine, frutta === null ? undefined : 'calcolato');
  }
});
test('versione nel footer dentro main uguale alla cache del service worker', () => {
  const leggi = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const cache = leggi('sw.js').match(/const CACHE = 'app-cibo-static-v(\d+)'/);
  const footer = leggi('index.html').match(/<footer><p class="piccolo" id="versione">Versione (\d+)<\/p><\/footer>\s*<\/main>/);
  assert.ok(cache); assert.ok(footer); assert.equal(footer[1], cache[1]);
});
test('scheda: motivo sotto le pastiglie, testo protetto e assente quando il voto esiste', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  // Esegue la parte reale di mostraScheda che costruisce l'HTML, senza avviare l'app o la rete.
  const render = app.slice(app.indexOf('function mostraScheda(s) {'), app.indexOf("  { const cb = $('consigli-btn')")) + '}';
  const proteggi = app.match(/^const escape = .*;$/m)[0];
  const elementi = new Map();
  const s = { categoria_scelta: 'generico', nutrienti: { per100: { ...per100, frutta: null } }, nova: 3,
    fodmap: { stato: 'basso', motivi: [] }, additivi: { elenco: [] }, allergeni: { stato: 'sconosciuti', elenco: [] } };
  const contesto = { s, completaDati, nutriscoreCalcolato, calcolaVoto, coloreNutriscore, FRASE_FODMAP: {}, GRUPPI: {}, COLORE_TESTO: {},
    righeSpiega: () => '', tabellaHtml: () => '',
    $: id => { if (!elementi.has(id)) elementi.set(id, {}); return elementi.get(id); } };
  const esegui = () => {
    runInNewContext(`let corrente; ${proteggi}\n${render}\nmostraScheda(s);`, { ...contesto });
    return elementi.get('scheda').innerHTML;
  };
  const html = esegui();
  assert.match(html, /<p class="piccolo" id="nutri-motivo">Nutri-Score non calcolato: la quota/);
  assert.ok(html.indexOf('id="nutri-motivo"') > html.indexOf('class="pastiglie"'));
  assert.ok(html.indexOf('id="nutri-motivo"') < html.indexOf('class="spiega"'));
  s.nutriscore = 'a'; assert.doesNotMatch(esegui(), /id="nutri-motivo"/);
  s.nutriscore = 'non determinabile';
  contesto.nutriscoreCalcolato = () => ({ grado: null, motivo: '<img src=x onerror="errore"> &' });
  assert.match(esegui(), /&lt;img src=x onerror=&quot;errore&quot;&gt; &amp;\.<\/p>/);
  contesto.nutriscoreCalcolato = () => ({ grado: null });
  assert.doesNotMatch(esegui(), /id="nutri-motivo"/);
});
