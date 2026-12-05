// Fase 18 (02/12/2026, D1431): correzioni dopo il parere di Codex (work/app-cibo-parere-nutri-20261202/PARERE.md). Criteri: work/app-cibo-correzione-nutri-20261202/CONSEGNA.md.
// Fonte: Nutriscore.pm (openfoodfacts-server, commit 9cc31a9), compute_nutriscore_score_2023: nel 2023 le proteine contano solo con negativi < 11 (nessuna eccezione per la frutta oltre 80%; quella era la regola 2021).
import test from 'node:test';
import assert from 'node:assert/strict';
import { calcolaNutriscoreCategoria, calcolaNutriscore, contaDolcificanti, valoriDaNutrienti } from '../nutriscore.js';
import { nutriscoreCalcolato } from '../completa.js';

const G = { energia_kj: 1000, zuccheri: 0, saturi: 0, sale: 2.01, fibre: 0, proteine: 18, frutta: 81 };
const bev = (ing, extra = {}) => ({ energia_kj: 31, zuccheri: 0.6, saturi: 0, sale: 0, fibre: 0, proteine: 0, frutta: 0, dolcificanti: contaDolcificanti(ing), ...extra });

test('1 generico: i due percorsi danno la stessa lettera (C: proteine escluse con negativi 12)', () => {
  assert.equal(calcolaNutriscore(G, ['en:foods']).grado, 'C');
  assert.equal(calcolaNutriscoreCategoria(G, 'generico').grado, 'C');
  assert.equal(nutriscoreCalcolato({ categoria_scelta: 'generico', nutrienti: { per100: { energia_kj: 1000, zuccheri: 0, saturi: 0, sale: 2.01, fibre: 0, proteine: 18, frutta: 81 } } }).grado, 'C');
});
test('1b generico: il resto dei casi coincide fra i due percorsi', () => {
  for (const v of [{ ...G, frutta: 0 }, { ...G, proteine: 5, sale: 0.1 }, { ...G, energia_kj: 300, sale: 0.1, frutta: 90 }]) {
    assert.equal(calcolaNutriscore(v, ['en:foods']).grado, calcolaNutriscoreCategoria(v, 'generico').grado);
  }
});

test('2 dolcificanti: spazi doppi, maiuscole, trattini, OCR leggero', () => {
  for (const t of ['acqua, dolcificante E  950', 'ACQUA, DOLCIFICANTE E 950', 'acqua, e-950', 'acqua, E 950', 'water, sweetener: acesulfame K', 'eau, ÉDULCORANTS : sucralose']) assert.equal(contaDolcificanti(t), 1, t);
  assert.equal(calcolaNutriscoreCategoria(bev('acqua, dolcificante E  950'), 'bevanda').grado, 'C');
});
test('2b stevia: le foglie non contano, l\'estratto sì', () => {
  assert.equal(contaDolcificanti('acqua, foglie di Stevia rebaudiana'), 0);
  assert.equal(contaDolcificanti('acqua, stevia'), 0);
  assert.equal(contaDolcificanti('acqua, estratto di foglie di stevia'), 1);
  assert.equal(contaDolcificanti('water, stevia leaf extract'), 1);
  assert.equal(contaDolcificanti('acqua, glicosidi steviolici'), 1);
  assert.equal(calcolaNutriscoreCategoria(bev('acqua, foglie di Stevia rebaudiana'), 'bevanda').grado, 'B');
});
test('2c ingredienti mancanti, illeggibili, incompleti: nessun voto, mai 0 dolcificanti', () => {
  for (const t of [null, undefined, '', '   ', 'acqua, dolcif', 'acqua, zucch…', 'ac#ua, d0lc~f1cante E9?0 &&', 'acqua, dolcificanti', 'water, sweeteners', 'acqua, aroma (naturale', 'acqua, zucchero, aroma (']) {
    assert.equal(contaDolcificanti(t), null, String(t));
    const r = calcolaNutriscoreCategoria(bev(t), 'bevanda');
    assert.equal(r.grado, null, String(t));
    assert.match(r.motivo, /dolcificanti/);
  }
});
test('2d ingredienti leggibili senza dolcificanti: 0 (non regressione)', () => {
  assert.equal(contaDolcificanti('acqua, zucchero, anidride carbonica, aromi, acidificante: acido citrico'), 0);
  assert.equal(contaDolcificanti('acqua, dolcificanti: sorbitolo, maltitolo'), 0);
  assert.equal(contaDolcificanti('acqua'), 0);
});
test('2e dolcificanti non numero valido nella bevanda: nessun voto', () => {
  for (const d of ['', ' ', false, true, -1, 1.5, 'x', [], NaN]) assert.equal(calcolaNutriscoreCategoria(bev('acqua', { dolcificanti: d }), 'bevanda').grado, null, JSON.stringify(d));
});

const base = { energia_kj: 1000, zuccheri: 1, saturi: 1, sale: 0.1, fibre: 1, proteine: 5, frutta: 0 };
test('3 valori non validi: dato mancante con motivo, mai zero', () => {
  for (const [k, val] of [['energia_kj', ' '], ['energia_kj', false], ['energia_kj', true], ['zuccheri', '  '], ['saturi', -1], ['sale', 101], ['fibre', false], ['proteine', 'abc'], ['proteine', [5]], ['zuccheri', 100.5], ['energia_kj', -5], ['energia_kj', 5000], ['frutta', ' '], ['frutta', -3], ['frutta', 120]]) {
    for (const id of ['generico', 'formaggio', 'carne_rossa']) {
      const r = calcolaNutriscoreCategoria({ ...base, [k]: val }, id);
      assert.equal(r.grado, null, `${id} ${k}=${JSON.stringify(val)}`);
      assert.ok(r.motivo, `${id} ${k}`);
    }
    assert.equal(calcolaNutriscore({ ...base, [k]: val }, ['en:foods']).grado, null, `calcolaNutriscore ${k}=${JSON.stringify(val)}`);
  }
});
test('3b esempio del parere: energia " " e tutto il resto 0 non dà A', () => {
  assert.equal(calcolaNutriscore({ energia_kj: ' ', zuccheri: 0, saturi: 0, sale: 0, fibre: 0, proteine: 0, frutta: 0 }, ['en:foods']).grado, null);
});
test('3c incoerenze: saturi oltre i grassi, zuccheri oltre i carboidrati, grassi 0 con saturi > 0', () => {
  for (const id of ['generico', 'formaggio', 'carne_rossa', 'grassi']) {
    assert.equal(calcolaNutriscoreCategoria({ ...base, grassi: 0.5, saturi: 1 }, id).grado, null, id + ' saturi>grassi');
    assert.equal(calcolaNutriscoreCategoria({ ...base, grassi: 0, saturi: 1 }, id).grado, null, id + ' grassi 0');
    assert.match(calcolaNutriscoreCategoria({ ...base, grassi: 0, saturi: 1 }, id).motivo, /incoerent/);
    assert.equal(calcolaNutriscoreCategoria({ ...base, carboidrati: 3, zuccheri: 5 }, id).grado === null, true, id + ' zuccheri>carboidrati');
  }
  assert.equal(calcolaNutriscoreCategoria(bev('acqua', { carboidrati: 0.2 }), 'bevanda').grado, null);
  assert.equal(calcolaNutriscoreCategoria({ ...base, grassi: 5, saturi: 1, carboidrati: 10, zuccheri: 2 }, 'generico').calcolato, true);
});
test('3d grassi: dati validi e numeri come testo', () => {
  assert.equal(calcolaNutriscoreCategoria({ grassi: 10, saturi: 1, zuccheri: 0, sale: 0, fibre: 0, proteine: 0, frutta: 0 }, 'grassi').grado, 'B');
  assert.equal(calcolaNutriscoreCategoria({ grassi: 100, saturi: 9.95, zuccheri: 0, sale: 0, fibre: 0, proteine: 0, frutta: 0 }, 'grassi').grado, 'C');
  assert.equal(calcolaNutriscoreCategoria({ grassi: '10', saturi: '1', zuccheri: '0', sale: '0', fibre: '0', proteine: '0', frutta: '0' }, 'grassi').grado, 'B');
  assert.equal(calcolaNutriscoreCategoria({ grassi: 0, saturi: 0.3, zuccheri: 0, sale: 0, fibre: 0, proteine: 0 }, 'grassi').grado, null);
  assert.equal(calcolaNutriscoreCategoria({ grassi: ' ', saturi: 0, zuccheri: 0, sale: 0, fibre: 0, proteine: 0 }, 'grassi').grado, null);
});
test('3e esempi formaggio e carne del parere (regressione)', () => {
  const f = { energia_kj: 1000, zuccheri: 0, saturi: 5, sale: 1.01, fibre: 0, proteine: 18, frutta: 0 };
  assert.equal(calcolaNutriscoreCategoria(f, 'formaggio').grado, 'C');
  assert.equal(calcolaNutriscoreCategoria(f, 'carne_rossa').grado, 'D');
  assert.equal(calcolaNutriscoreCategoria({ ...f, sale: 1 }, 'carne_rossa').grado, 'C');
});
test('3f il solo algoritmo conserva il fallback storico; la scheda senza quota si astiene', () => {
  assert.equal(calcolaNutriscore({ ...G, frutta: null }, ['en:foods']).grado, 'D');
  assert.equal(calcolaNutriscoreCategoria({ ...G, frutta: undefined }, 'generico').grado, 'D');
  assert.equal(nutriscoreCalcolato({ categoria_scelta: 'generico', nutrienti: { per100: { ...G, frutta: null } } }).grado, null);
});

test('4 il vecchio campo frutta/verdura/NOCI (2021) non si usa', () => {
  assert.equal(valoriDaNutrienti({ 'fruits-vegetables-nuts-estimate-from-ingredients_100g': 90 }).frutta, null);
  assert.equal(valoriDaNutrienti({ 'fruits-vegetables-legumes-estimate-from-ingredients_100g': 90 }).frutta, 90);
});
test('3g energia in kcal: spazio o false non diventano 0 kJ', () => {
  const sc = kcal => nutriscoreCalcolato({ categoria_scelta: 'generico', nutrienti: { per100: { energia_kj: null, energia_kcal: kcal, zuccheri: 0, saturi: 0, sale: 0, fibre: 0, proteine: 0, frutta: 0 } } }).grado;
  assert.equal(sc(' '), null); assert.equal(sc(false), null); assert.equal(sc(null), null); assert.equal(sc(-3), null);
  assert.equal(sc(50), 'A'); assert.equal(sc('50'), 'A');
});
// 304 A sostituisce 162 B nella scheda: la quota ignota impedisce il voto.
test('bevanda con succo: fallback del solo algoritmo, scheda senza quota senza voto', () => {
  const r = calcolaNutriscoreCategoria({ ...bev('acqua, succo di mela'), conFrutta: true, frutta: null }, 'bevanda');
  assert.equal(r.calcolato, true); assert.equal(r.grado, 'B');
  const s = nutriscoreCalcolato({ categoria_scelta: 'bevanda', ingredienti: 'acqua, succo di mela', nutrienti: { per100: { energia_kj: 31, zuccheri: 0.6, saturi: 0, sale: 0, fibre: 0, proteine: 0 } } });
  assert.equal(s.grado, null); assert.match(s.motivo, /quota/);
});
