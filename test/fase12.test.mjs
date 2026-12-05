// Fase 12 (D1332): dati mancanti, scelta C di Lorenzo (Per te 108). Criteri C1-C6: work/app-cibo-fase12-20261202/CRITERI.md della Control Room.
import { CLASSI_CON_QUOTA } from '../completa.js';
CLASSI_CON_QUOTA.clear(); // 304 A: queste prove isolano il solo algoritmo; il controllo della quota è verificato in fase21.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calcolaNutriscore, valoriDaNutrienti, categoriaSpeciale } from '../nutriscore.js';
import { completaDati, stimaNova } from '../completa.js';
import { calcolaVoto } from '../voto.js';
import { estraiNutrienti } from '../nutrienti.js';
const campione = JSON.parse(readFileSync(new URL('./campione_nutriscore.json', import.meta.url)));
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const voto = readFileSync(new URL('../voto.js', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const V = x => ({ energia_kj: x.energy, saturi: x.saturated_fat, zuccheri: x.sugars, sale: x.salt, fibre: x.fiber, proteine: x.proteins, frutta: x.fruits_vegetables_legumes });

test('C1 coincidenza col grado di Open Food Facts ≥ 95% su 300 prodotti (nessun errore di categoria speciale)', () => {
  let n = 0, uguali = 0;
  for (const p of campione) { const r = calcolaNutriscore(V(p.v), p.tags); if (!r.grado) continue; n++; if (r.grado === p.grado.toUpperCase()) uguali++; }
  assert.ok(n >= 150, `solo ${n} prodotti con grado`);
  assert.ok(uguali / n >= 0.95, `${uguali}/${n}`);
});
test('C2 bevande, grassi, formaggi, carni rosse: nessun grado; categoria sconosciuta: nessun grado', () => {
  const v = { energia_kj: 400, saturi: 1, zuccheri: 5, sale: 0.1, fibre: 1, proteine: 3, frutta: 0 };
  for (const t of ['en:beverages', 'en:waters', 'en:olive-oils', 'en:butters', 'en:cheeses', 'en:salamis', 'en:nut-butters']) assert.equal(calcolaNutriscore(v, ['en:foods', t]).grado, null, t);
  assert.equal(calcolaNutriscore(v, []).grado, null);
  assert.equal(categoriaSpeciale(['en:pastas']), '');
});
test('C2b valore mancante: nessun grado; frutta non nota: calcolato con 0% (Per te 113 B)', () => {
  const v = { energia_kj: 400, saturi: 1, zuccheri: 5, sale: 0.1, fibre: 1, proteine: 3, frutta: 0 };
  assert.equal(calcolaNutriscore({ ...v, fibre: null }, ['en:pastas']).grado, null);
  assert.ok(/^[A-E]$/.test(calcolaNutriscore({ ...v, energia_kj: 1800, zuccheri: 15, saturi: 6, sale: 1.2, frutta: null }, ['en:pastas']).grado)); // Per te 113 = B: frutta non nota = 0%
  assert.equal(calcolaNutriscore(v, ['en:pastas']).grado, 'B');
});
test('C3 marcatura: calcolato e stimato sulla scheda, nessuna marca se il dato è di OFF', () => {
  const s = { nutriscore: 'non determinabile', nova: 'non determinabile', ingredienti: 'farina di grano, acqua, sale', categorie: ['en:pastas'], nutrienti: { per100: { energia_kj: 1500, energia_kcal: 350, saturi: 0.4, zuccheri: 3, sale: 0.01, fibre: 3, proteine: 12, frutta: 0 } } };
  assert.equal(completaDati(s), true);
  assert.match(s.nutriscore, /^[A-E]$/); assert.equal(s.nutriscore_origine, 'calcolato'); assert.equal(s.nova_origine, 'stimato');
  const off = { nutriscore: 'B', nova: 3, ingredienti: 'farina', categorie: ['en:pastas'], nutrienti: { per100: {} } };
  assert.equal(completaDati(off), false); assert.equal(off.nutriscore_origine, undefined); assert.equal(off.nova_origine, undefined);
  assert.match(app, /calcolato/); assert.match(app, /stimato/);
  assert.match(calcolaVoto({ ...s, fodmap: { stato: 'grigio' } }).motivo, /calcolato dalla tabella/);
});
test('C4 senza tutti i dati: nessun voto, «manca X»; la regola del caso peggiore non esiste più', () => {
  const base = { fodmap: { stato: 'grigio' }, nutriscore: 'A', nova: 1, ingredienti: 'riso' };
  assert.equal(calcolaVoto(base).voto, 95);
  const r = calcolaVoto({ ...base, ingredienti: '', nutriscore: 'non determinabile' });
  assert.equal(r.voto, null); assert.equal(r.fascia, null); assert.deepEqual(r.mancanti, ['ingredienti', 'Nutri-Score']);
  assert.match(r.motivo, /Voto non calcolabile: manca ingredienti, Nutri-Score/);
  assert.equal(calcolaVoto({ ...base, nova: 'non determinabile' }).mancanti[0], 'NOVA');
  assert.ok(!/caso peggiore|non supera 74/.test(voto.replace(/\/\/.*$/gm, '')));
  assert.match(app, /Voto non calcolabile: manca/); assert.match(app, /Fotografa gli ingredienti/);
});
test('C4b ingredienti in lingua non coperta: nessun voto', () => {
  assert.equal(calcolaVoto({ fodmap: { stato: 'arancione', lingua_non_coperta: true }, nutriscore: 'A', nova: 1, ingredienti: 'x' }).voto, null);
});
test('C5 NOVA stimato: esempi', () => {
  assert.equal(stimaNova('farina di grano, acqua, sale'), 3);
  assert.equal(stimaNova('zucchero, olio di palma, aromi, lecitina di soia'), 4);
  assert.equal(stimaNova('pomodori'), 1);
  assert.equal(stimaNova(''), null);
  assert.equal(stimaNova('farina, E471, acqua'), 4);
});
test('C6 energia solo in kcal e sodio: conversioni', () => {
  const v = valoriDaNutrienti({ 'energy-kcal_100g': 100, 'saturated-fat_100g': 1, 'sugars_100g': 2, 'sodium_100g': 0.4, 'fiber_100g': 1, 'proteins_100g': 3 });
  assert.ok(Math.abs(v.energia_kj - 418.4) < 0.01); assert.equal(v.sale, 1);
});
test('C7 la frutta/verdura entra nella tabella estratta', () => {
  assert.equal(estraiNutrienti({ nutriments: { 'fruits-vegetables-legumes-estimate-from-ingredients_100g': 55 } }).per100.frutta, 55);
});
test('C8 service worker v32 con i file nuovi', () => { assert.match(sw, /app-cibo-static-v(3[2-9]|[45][0-9])/); assert.match(sw, /nutriscore\.js/); assert.match(sw, /completa\.js/); });
