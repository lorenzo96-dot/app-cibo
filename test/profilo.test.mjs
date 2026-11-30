// Criteri P1-P10 di fase3/CRITERI_COMPITO2.md, scritti PRIMA del codice (30/11/2026). Non modificare dopo il risultato.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { analizzaIngredienti, costruisciScheda } from '../motore.js';
import { applicaProfilo, normalizzaProfilo, PROFILO_PREDEFINITO, coloreNutriscore } from '../profilo.js';
const regole = JSON.parse(fs.readFileSync(new URL('../regole_fodmap.json', import.meta.url), 'utf8')).regole;
const corpus = JSON.parse(fs.readFileSync(new URL('./corpus_off.json', import.meta.url), 'utf8'));
const prof = (gruppi = {}, fase = 'eliminazione') => normalizzaProfilo({ fase, gruppi });
const col = (testo, profilo) => applicaProfilo(analizzaIngredienti(testo, regole), profilo).stato;

test('P1 senza profilo i colori sono quelli di oggi (corpus e frasi)', () => {
  for (const p of corpus) {
    const base = costruisciScheda({ status: 1, product: { code: '1', ingredients_text: p.ingredients_text, lang: p.lang } }, regole).fodmap;
    assert.equal(applicaProfilo(base, PROFILO_PREDEFINITO).stato, base.stato, p.code);
  }
  for (const t of ['zucchero, cacao', 'latte, zucchero', 'aglio, sale', 'mela, miele', 'sorbitolo, acqua', 'funghi, olio', '']) {
    const base = analizzaIngredienti(t, regole);
    assert.equal(applicaProfilo(base, PROFILO_PREDEFINITO).stato, base.stato, t);
  }
});

test('P2 mela: fruttosio e sorbitolo controllati entrambi', () => {
  assert.equal(col('mela, zucchero', prof({ fruttosio: 'tollerato', sorbitolo: 'tollerato' })), 'verde');
  assert.equal(col('mela, zucchero', prof({ fruttosio: 'tollerato', sorbitolo: 'da_evitare' })), 'rosso');
  assert.equal(col('mela, zucchero', prof({ fruttosio: 'tollerato' })), 'arancione');
  assert.equal(col('mela, zucchero', prof({ fruttosio: 'tollerato', sorbitolo: 'tollerato_poco' })), 'arancione');
});

test('P3 lattosio e funghi', () => {
  assert.equal(col('latte, zucchero', prof({ lattosio: 'tollerato' })), 'verde');
  assert.equal(col('latte, zucchero', prof({ lattosio: 'tollerato_poco' })), 'arancione');
  assert.equal(col('latte, zucchero', prof({ lattosio: 'da_evitare' })), 'rosso');
  assert.equal(col('funghi, olio', prof({ mannitolo: 'tollerato' })), 'verde');
  assert.equal(col('funghi, olio', prof({ mannitolo: 'da_evitare' })), 'rosso');
  assert.equal(col('ricotta, sale', prof({ lattosio: 'tollerato' })), 'verde');
});

test('P4 aglio e fasi della dieta', () => {
  assert.equal(col('aglio, sale', prof({}, 'eliminazione')), 'rosso');
  assert.equal(col('aglio, sale', prof({}, 'reintroduzione')), 'arancione');
  assert.equal(col('aglio, sale', prof({}, 'personalizzazione')), 'arancione');
  for (const f of ['eliminazione', 'reintroduzione', 'personalizzazione'])
    assert.equal(col('aglio, sale', prof({ fruttani: 'da_evitare' }, f)), 'rosso', f);
  assert.equal(col('aglio, sale', prof({ fruttani: 'tollerato' }, 'personalizzazione')), 'verde');
});

test('P5 gli aromi restano arancioni con qualsiasi profilo', () => {
  const tutti = Object.fromEntries(['fruttosio', 'mannitolo', 'sorbitolo', 'lattosio', 'fruttani', 'gos'].map(g => [g, 'tollerato']));
  assert.equal(col('zucchero, aromi naturali', prof(tutti, 'personalizzazione')), 'arancione');
  assert.equal(col('latte, aromi', prof(tutti)), 'arancione');
});

test('P6 peggiore vince, verde solo se tutti verdi, nessun ingrediente = grigio', () => {
  assert.equal(col('farina di frumento, latte', prof({ fruttani: 'tollerato', lattosio: 'da_evitare' })), 'rosso');
  assert.equal(col('farina di frumento, latte', prof({ fruttani: 'tollerato', lattosio: 'tollerato' })), 'verde');
  assert.equal(col('farina di frumento, latte', prof({ fruttani: 'tollerato' })), 'arancione');
  assert.equal(col('zucchero, cacao', prof({ lattosio: 'da_evitare', fruttani: 'da_evitare' })), 'grigio');
  assert.equal(col('zucchero, cacao', prof({}, 'personalizzazione')), 'grigio');
});

test('P7 polioli: sorbitolo e mannitolo separati', () => {
  assert.equal(col('sorbitolo, acqua', prof({ sorbitolo: 'tollerato', mannitolo: 'da_evitare' })), 'verde');
  assert.equal(col('mannitolo, acqua', prof({ sorbitolo: 'tollerato', mannitolo: 'da_evitare' })), 'rosso');
  assert.equal(col('maltitolo, acqua', prof({ sorbitolo: 'tollerato', mannitolo: 'da_evitare' })), 'rosso');
  assert.equal(col('maltitolo, acqua', prof({ sorbitolo: 'tollerato', mannitolo: 'tollerato' })), 'verde');
});

test('P8 lingua non coperta con profilo: grigio diventa arancione, rosso resta rosso', () => {
  const profilo = prof({ lattosio: 'tollerato' });
  const nl = costruisciScheda({ status: 1, product: { code: '1', ingredients_text: 'suiker, water', lang: 'nl' } }, regole).fodmap;
  const r = applicaProfilo(nl, profilo);
  assert.equal(r.stato, 'arancione'); assert.ok(/lingua/i.test(r.messaggio));
  const rosso = costruisciScheda({ status: 1, product: { code: '1', ingredients_text: 'water, sorbitol', lang: 'nl' } }, regole).fodmap;
  assert.equal(applicaProfilo(rosso, prof({ sorbitolo: 'da_evitare' })).stato, 'rosso');
  // verde da profilo non nasconde la lingua non coperta
  const latteNl = costruisciScheda({ status: 1, product: { code: '1', ingredients_text: 'melk, suiker, latte', lang: 'nl' } }, regole).fodmap;
  assert.equal(applicaProfilo(latteNl, profilo).stato, 'arancione');
});

test('P9 profilo non valido si ripulisce', () => {
  const p = normalizzaProfilo({ fase: 'boh', gruppi: { fruttosio: 'forse', lattosio: 'tollerato', zucchero: 'tollerato' }, x: 1 });
  assert.equal(p.fase, 'eliminazione');
  assert.equal(p.gruppi.fruttosio, 'non_verificato');
  assert.equal(p.gruppi.lattosio, 'tollerato');
  assert.ok(!('zucchero' in p.gruppi) && !('x' in p));
  assert.deepEqual(normalizzaProfilo(null), PROFILO_PREDEFINITO);
  assert.deepEqual(normalizzaProfilo('testo'), PROFILO_PREDEFINITO);
  assert.equal(PROFILO_PREDEFINITO.fase, 'eliminazione');
  assert.deepEqual(Object.keys(PROFILO_PREDEFINITO.gruppi).sort(), ['fruttani', 'fruttosio', 'gos', 'lattosio', 'mannitolo', 'sorbitolo']);
});

test('P10 Nutri-Score: lettere colorate, nessun punteggio', () => {
  const colori = ['A', 'B', 'C', 'D', 'E'].map(l => coloreNutriscore(l));
  assert.deepEqual(colori.map(c => c.lettera), ['A', 'B', 'C', 'D', 'E']);
  assert.equal(new Set(colori.map(c => c.colore)).size, 5);
  assert.ok(colori.every(c => /^#[0-9a-f]{6}$/i.test(c.colore) && !('punteggio' in c)));
  const nd = coloreNutriscore('non determinabile');
  assert.equal(nd.lettera, '?'); assert.ok(/^#[0-9a-f]{6}$/i.test(nd.colore));
  assert.notEqual(nd.colore, colori[0].colore);
});
