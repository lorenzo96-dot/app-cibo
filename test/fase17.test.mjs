// Fase 17 (02/12/2026, D1424): Nutri-Score 2023 delle quattro categorie (158 A) e categoria proposta. Criteri: work/app-cibo-nutriscore-20261202/CONSEGNA.md.
// Campioni: test/corpus_4categorie.json (prodotti veri di Open Food Facts, seme 20261225, valori completi) e test/corpus_categoria.json (100 prodotti, seme 20261226).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calcolaNutriscoreCategoria, contaDolcificanti, calcolaNutriscore } from '../nutriscore.js';
import { completaDati, nutriscoreCalcolato } from '../completa.js';
import { proponiCategoria } from '../categoria_auto.js';
const leggi = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const corpus = JSON.parse(leggi('test/corpus_4categorie.json'));
const cat100 = JSON.parse(leggi('test/corpus_categoria.json'));
const fr = p => p.nd.components.positive.find(x => x.id === 'fruits_vegetables_legumes')?.value ?? 0;
const val = (p, frutta) => ({ energia_kj: p.n.kj ?? p.n.kcal * 4.184, grassi: p.n.grassi, saturi: p.n.saturi, zuccheri: p.n.zuccheri, sale: p.n.sale, fibre: p.n.fibre, proteine: p.n.proteine, frutta, dolcificanti: contaDolcificanti(p.ing) });
for (const cat of ['formaggio', 'bevanda', 'grassi', 'carne_rossa']) {
  test(`${cat}: almeno 25 prodotti veri, stessa lettera di Open Food Facts (Nutri-Score 2023) in almeno il 95%`, () => {
    const lista = corpus[cat].prodotti; assert.ok(lista.length >= 25, `solo ${lista.length}`);
    let ok = 0; const diff = [];
    let conVoto = 0;
    for (const p of lista) { const r = calcolaNutriscoreCategoria(val(p, fr(p)), cat); if (!r.grado) { assert.match(r.motivo, cat === "bevanda" && /dolcificanti|ingredienti/.test(r.motivo) ? /dolcificanti|ingredienti/ : /acqua/, `${p.code}: ${r.motivo}`); continue; } conVoto++; if (r.grado === p.grado.toUpperCase()) ok++; else diff.push(p.code); }
    assert.ok(conVoto >= 25, `solo ${conVoto} con voto`); assert.ok(ok / conVoto >= 0.95, `${ok}/${conVoto}, differenze: ${diff.join(' ')}`);
  });
}
test('dato necessario mancante: nessun voto, mai zero né stimato', () => {
  const b = corpus.bevanda.prodotti[0], g = corpus.grassi.prodotti[0], f = corpus.formaggio.prodotti[0];
  assert.equal(calcolaNutriscoreCategoria({ ...val(b, 0), dolcificanti: null }, 'bevanda').grado, null); // senza ingredienti i dolcificanti non si sanno
  assert.match(calcolaNutriscoreCategoria({ ...val(b, 0), dolcificanti: null }, 'bevanda').motivo, /dolcificanti/);
  assert.equal(calcolaNutriscoreCategoria({ ...val(g, 0), saturi: null }, 'grassi').grado, null);
  assert.equal(calcolaNutriscoreCategoria({ ...val(g, 0), grassi: null }, 'grassi').grado, null); // senza grassi totali il rapporto non si calcola
  for (const k of ['energia_kj', 'saturi', 'zuccheri', 'sale', 'fibre', 'proteine']) assert.equal(calcolaNutriscoreCategoria({ ...val(f, 0), [k]: null }, 'formaggio').grado, null, k);
  assert.equal(calcolaNutriscoreCategoria(val(f, 0), 'inventata').grado, null);
});
test('acqua: valori tutti zero in una bevanda = nessun voto (l\'acqua di sorgente ha una regola a parte)', () => {
  const r = calcolaNutriscoreCategoria({ energia_kj: 0, saturi: 0, zuccheri: 0, sale: 0.01, fibre: 0, proteine: 0, frutta: null, dolcificanti: 0 }, 'bevanda');
  assert.equal(r.grado, null); assert.match(r.motivo, /acqua/);
});
test('dolcificanti non nutritivi: numeri E e nomi in più lingue; nessun ingrediente = nessuna risposta', () => {
  assert.equal(contaDolcificanti(''), null); assert.equal(contaDolcificanti(null), null);
  assert.equal(contaDolcificanti('acqua, zucchero, aroma'), 0);
  assert.ok(contaDolcificanti('acqua, edulcoranti: aspartame, acesulfame K') >= 2);
  assert.ok(contaDolcificanti('eau, E955, E 960a') >= 2);
  assert.equal(contaDolcificanti('acqua, estratto di stevia'), 1);
});
test('regole ufficiali: carne rossa limita le proteine a 2 punti; formaggio conta sempre le proteine; grassi: rapporto saturi/grassi', () => {
  const v = { energia_kj: 700, saturi: 3, zuccheri: 1, sale: 0.5, fibre: 0, proteine: 25, frutta: 0 };
  const rosso = calcolaNutriscoreCategoria(v, 'carne_rossa'), formaggio = calcolaNutriscoreCategoria(v, 'formaggio');
  assert.equal(formaggio.punteggio - rosso.punteggio, -(7 - 2)); // 25 g proteine = 7 punti, per la carne rossa 2
  const olio = calcolaNutriscoreCategoria({ saturi: 14, grassi: 100, zuccheri: 0, sale: 0, fibre: 0, proteine: 0, frutta: 0 }, 'grassi');
  assert.equal(olio.punteggio, 5); assert.equal(olio.grado, 'C'); // energia dai saturi 14x37=518 kJ = 4 punti; rapporto 14% = 1 punto; resto 0
});
test('scheda fuori banca dati: la categoria scelta usa la sua regola, il generico richiede la quota', () => {
  const p = corpus.formaggio.prodotti[0];
  const s = { fonte: 'foto etichetta', nutriscore: 'non determinabile', categoria_scelta: 'formaggio', ingredienti: p.ing, nutrienti: { per100: { energia_kj: p.n.kj ?? null, energia_kcal: p.n.kj == null ? p.n.kcal : null, saturi: p.n.saturi, zuccheri: p.n.zuccheri, sale: p.n.sale, fibre: p.n.fibre, proteine: p.n.proteine, frutta: null, grassi: p.n.grassi } } };
  completaDati(s); assert.equal(s.nutriscore_origine, 'calcolato'); assert.match(s.nutriscore, /^[A-E]$/);
  s.categoria_scelta = 'generico'; s.nutriscore = 'non determinabile'; delete s.nutriscore_origine; completaDati(s);
  assert.equal(s.nutriscore, 'non determinabile'); assert.match(nutriscoreCalcolato(s).motivo, /quota/);
  s.nutrienti.per100.frutta = 0; completaDati(s);
  assert.equal(s.nutriscore, calcolaNutriscore({ energia_kj: s.nutrienti.per100.energia_kj ?? s.nutrienti.per100.energia_kcal * 4.184, saturi: p.n.saturi, zuccheri: p.n.zuccheri, sale: p.n.sale, fibre: p.n.fibre, proteine: p.n.proteine, frutta: 0 }, ['en:foods']).grado);
  assert.ok(nutriscoreCalcolato({ ...s, categoria_scelta: 'bevanda', ingredienti: '' }).motivo.includes('dolcificanti'));
});
test('categoria proposta: su 100 prodotti veri con categoria nota al massimo il 2% di proposte sbagliate', () => {
  assert.equal(cat100.length, 100);
  let sbagliate = [], proposte = 0;
  for (const p of cat100) { const r = proponiCategoria(p.nome, p.ing); if (!r) continue; proposte++; if (r.id !== p.vera) sbagliate.push(`${p.code} ${p.nome}: vera ${p.vera}, proposta ${r.id}`); }
  assert.ok(sbagliate.length <= 2, sbagliate.join(' | ')); assert.ok(proposte >= 30, `solo ${proposte} proposte`);
});
test('categoria proposta: nel dubbio nessuna proposta, e mai senza nome o ingredienti', () => {
  assert.equal(proponiCategoria('', 'farina'), null); assert.equal(proponiCategoria('Qualcosa', ''), null);
  assert.equal(proponiCategoria('Pizza ai quattro formaggi', 'farina, mozzarella, latte'), null);
  assert.equal(proponiCategoria('Prosciutto di tacchino', 'carne di tacchino, sale'), null);
  assert.deepEqual(proponiCategoria('Gnocchi', 'patate, farina'), proponiCategoria('Gnocchi', 'patate, farina')); // deterministica
  assert.equal(proponiCategoria('Mozzarella', 'latte, sale, caglio').id, 'formaggio');
});
test('la proposta è solo una proposta: nessuna scelta automatica, correggibile con un tocco', () => {
  const app = leggi('app.js');
  assert.match(app, /Categoria proposta/); assert.match(app, /id = 'usa-proposta'/);
  assert.match(app, /<option value="">Scegli…<\/option>/);
  assert.ok(!/categoria_scelta\s*=\s*prop/.test(app), 'la proposta non diventa scelta da sola');
});
test('service worker v48 con il file nuovo', () => {
  const sw = leggi('sw.js'); assert.match(sw, /app-cibo-static-v48/); assert.match(sw, /\.\/categoria_auto\.js/);
});
