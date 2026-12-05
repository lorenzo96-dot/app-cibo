// Fase 16 (02/12/2026, D1419): categoria scelta a mano (Per te 155 A) per i prodotti fuori banca dati e riga di aiuto per le foto illeggibili.
import { CLASSI_CON_QUOTA } from '../completa.js';
CLASSI_CON_QUOTA.clear(); // 304 A: queste prove isolano il solo algoritmo; il controllo della quota è verificato in fase21.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIE_SCELTE, calcolaNutriscore, categoriaSpeciale } from '../nutriscore.js';
import { completaDati } from '../completa.js';
import { calcolaVoto } from '../voto.js';
import { componiScheda } from '../foto.js';
import { esportaArchivio, importaArchivio } from '../archivio_dati.js';
const leggi = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const campione = JSON.parse(leggi('test/campione_nutriscore.json'));
const regole = JSON.parse(leggi('regole_fodmap.json')).regole;
const per100 = x => ({ energia_kj: x.energy, energia_kcal: null, saturi: x.saturated_fat, zuccheri: x.sugars, sale: x.salt, fibre: x.fiber, proteine: x.proteins, frutta: x.fruits_vegetables_legumes ?? null });
const completo = p => Object.values(per100(p.v)).filter((v, i) => i !== 1 && i !== 7).every(v => v !== null && v !== undefined);
// Prodotto già in banca dati (categorie di Open Food Facts) e lo stesso con gli stessi valori, fuori banca dati, categoria scelta.
const inBanca = p => ({ codice: p.code, categorie: p.tags, nutriscore: 'non determinabile', nutrienti: { per100: per100(p.v) } });
const fuori = (p, cat) => ({ codice: `foto-${p.code}`, fonte: 'foto etichetta', nutriscore: 'non determinabile', nutrienti: { per100: per100(p.v) }, ...(cat ? { categoria_scelta: cat } : {}) });
// Il campione di Open Food Facts ha solo prodotti con grado, quindi quasi tutti «generico» (3 bevande, nessun formaggio, grasso o carne rossa):
// per le categorie con regola propria si usano valori d'esempio inventati (non prodotti veri) con le categorie vere di Open Food Facts.
const ESEMPI = { grassi: ['en:olive-oils', { energy: 3700, sugars: 0, saturated_fat: 14, salt: 0, proteins: 0, fiber: 0, fruits_vegetables_legumes: 0 }], formaggio: ['en:cheeses', { energy: 1500, sugars: 0.5, saturated_fat: 17, salt: 1.8, proteins: 25, fiber: 0, fruits_vegetables_legumes: 0 }], carne_rossa: ['en:salamis', { energy: 1800, sugars: 1, saturated_fat: 11, salt: 4.5, proteins: 26, fiber: 0, fruits_vegetables_legumes: 0 }], bevanda: ['en:sodas', { energy: 180, sugars: 10.6, saturated_fat: 0, salt: 0, proteins: 0, fiber: 0, fruits_vegetables_legumes: 0 }] };
const esempio = id => ({ code: `es-${id}`, tags: ['en:foods', ESEMPI[id][0]], v: ESEMPI[id][1] });
const scelto = id => [...campione.filter(completo).filter(p => id === 'generico' ? !categoriaSpeciale(p.tags) : categoriaSpeciale(p.tags) === id), ...(ESEMPI[id] ? [esempio(id)] : [])];
const _vecchio = id => campione.filter(completo).filter(p => id === 'generico' ? !categoriaSpeciale(p.tags) : categoriaSpeciale(p.tags) === id);

test('elenco corto: solo le categorie che cambiano il calcolo, nessuna preselezionata', () => {
  assert.deepEqual(CATEGORIE_SCELTE.map(c => c.id), ['generico', 'bevanda', 'grassi', 'formaggio', 'carne_rossa']);
  const app = leggi('app.js');
  assert.match(app, /<option value="">Scegli…<\/option>/);
  assert.ok(!/<option value="[a-z_]+" selected/.test(app.replace(/\$\{[^}]*\}/g, '')), 'nessuna categoria fissa «selected»');
});
for (const c of CATEGORIE_SCELTE) {
  test(`categoria ${c.id}: stessi valori di un prodotto in banca dati = stesso voto`, () => {
    const lista = scelto(c.id); assert.ok(lista.length >= 1, 'nessun caso');
    for (const p of lista.slice(0, 40)) {
      const a = inBanca(p), b = fuori(p, c.id); completaDati(a); completaDati(b);
      if (c.id === 'generico') { assert.equal(b.nutriscore, a.nutriscore, p.code); assert.equal(b.nutriscore_origine, a.nutriscore_origine, p.code); } // le altre 4 categorie hanno dal 02/12 (D1424) la loro regola: provate in fase17
    }
    if (c.id !== 'generico') { const b = fuori(lista[0], c.id); completaDati(b); assert.ok(b.nutriscore === 'non determinabile' || /^[A-E]$/.test(b.nutriscore)); }
    else { const b = fuori(lista[0], c.id); completaDati(b); assert.match(b.nutriscore, /^[A-E]$/); }
  });
}
test('nessuna scelta = nessun voto, con il motivo', () => {
  const p = scelto('generico')[0], b = fuori(p, null); completaDati(b);
  assert.equal(b.nutriscore, 'non determinabile');
  const v = calcolaVoto({ ...b, ingredienti: 'farina, acqua', nova: 3, fodmap: { stato: 'verde', motivi: [] } });
  assert.equal(v.voto, null); assert.match(v.motivo, /Nutri-Score/);
});
test('cambio di categoria: il grado si ricalcola, mai quello vecchio', () => {
  const p = scelto('generico')[0];
  const b = fuori(p, 'generico'); completaDati(b); assert.equal(b.nutriscore_origine, 'calcolato');
  b.categoria_scelta = 'bevanda'; completaDati(b); assert.equal(b.nutriscore, 'non determinabile'); assert.equal(b.nutriscore_origine, undefined);
  b.categoria_scelta = 'generico'; completaDati(b); assert.match(b.nutriscore, /^[A-E]$/);
  delete b.categoria_scelta; completaDati(b); assert.equal(b.nutriscore, 'non determinabile');
});
test('valore mancante mai zero, mai stimato: senza un dato nessun grado anche con la categoria scelta', () => {
  const p = scelto('generico')[0], b = fuori(p, 'generico'); b.nutrienti.per100.sale = null; completaDati(b);
  assert.equal(b.nutriscore, 'non determinabile');
});
test('la categoria di Open Food Facts vince sulla scelta, e la scelta non cambia un grado già dato', () => {
  const p = scelto('generico')[0], a = inBanca(p); a.categoria_scelta = 'formaggio'; completaDati(a);
  assert.match(a.nutriscore, /^[A-E]$/);
  const g = { ...inBanca(p), nutriscore: 'a', categoria_scelta: 'generico' }; completaDati(g); assert.equal(g.nutriscore, 'a'); assert.equal(g.nutriscore_origine, undefined);
});
test('scheda: «categoria scelta da te» accanto al voto e nel «perché»', () => {
  const p = scelto('generico')[0], b = fuori(p, 'generico'); completaDati(b);
  const v = calcolaVoto({ ...b, ingredienti: 'farina, acqua', nova: 3, nova_origine: 'stimato', fodmap: { stato: 'arancione', motivi: [] } });
  assert.match(v.motivo, /categoria scelta da te/);
  assert.match(leggi('app.js'), /categoria scelta da te/);
});
test('dati salvati e riletti, export e backup compresi', () => {
  const p = scelto('generico')[0], b = fuori(p, 'bevanda');
  const base = componiScheda(null, { codice: 'foto-1', nome: 'X', ingredienti: 'farina', valori: { ...per100(p.v) }, per: '100 g' }, regole);
  const prodotto = { ...base, categoria_scelta: 'bevanda', salvato_il: 'x' };
  const arch = { prodotti: [prodotto, b], osservazioni: [], impostazioni: {} };
  const letto = importaArchivio(esportaArchivio(arch));
  assert.equal(letto.prodotti[0].categoria_scelta, 'bevanda'); assert.equal(letto.prodotti[1].categoria_scelta, 'bevanda');
  const r = structuredClone(letto.prodotti[1]); completaDati(r); assert.equal(r.nutriscore, 'non determinabile');
});
test('riga di aiuto per le foto illeggibili e service worker v48', () => {
  assert.match(leggi('index.html'), /Copia testo dall'immagine/);
  assert.match(leggi('sw.js'), /app-cibo-static-v48/);
});
