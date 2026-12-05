// Decisione 308 A: campo facoltativo «% frutta e verdura» nella tabella copiata a mano.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CAMPI_TABELLA, haNutrienti, righeTabella, haValoriTabella } from '../nutrienti.js';
import { leggiNumeri, componiScheda } from '../foto.js';
import { nutriscoreCalcolato, completaDati } from '../completa.js';
import { calcolaNutriscore, calcolaNutriscoreCategoria } from '../nutriscore.js';
import { esportaArchivio, importaArchivio } from '../archivio_dati.js';

const tutti = extra => ({ energia_kcal: '250', grassi: '5', saturi: '1', carboidrati: '40', zuccheri: '5', fibre: '3', proteine: '8', sale: '0,5', ...extra });

test('308 A: il campo frutta è l\'ultimo della tabella a mano, in percentuale', () => {
  const f = CAMPI_TABELLA.find(c => c[0] === 'frutta');
  assert.ok(f); assert.match(f[2], /^%/); assert.match(f[2], /facoltativo/); assert.equal(f[1], 'Frutta e verdura');
  assert.equal(CAMPI_TABELLA[CAMPI_TABELLA.length - 1][0], 'frutta');
});

test('308 A: leggiNumeri accetta 0-100 per la frutta, vuoto = non noto', () => {
  assert.deepEqual(leggiNumeri(tutti({ frutta: '' })).errati, []);
  assert.equal(leggiNumeri(tutti({ frutta: '' })).valori.frutta, null);
  assert.equal(leggiNumeri(tutti({})).valori.frutta, null);
  assert.equal(leggiNumeri(tutti({ frutta: '0' })).valori.frutta, 0);
  assert.equal(leggiNumeri(tutti({ frutta: '45' })).valori.frutta, 45);
  assert.equal(leggiNumeri(tutti({ frutta: '45,5' })).valori.frutta, 45.5);
  assert.equal(leggiNumeri(tutti({ frutta: '100' })).valori.frutta, 100);
  assert.equal(leggiNumeri(tutti({ frutta: ' 30 ' })).valori.frutta, 30);
});

test('308 A: frutta oltre 100, negativa o non numerica è errata e resta fuori', () => {
  for (const t of ['101', '100,5', '1000', '-3', 'abc', '1e2', '<5', '5%']) {
    const r = leggiNumeri(tutti({ frutta: t }));
    assert.equal(r.valori.frutta, null, t);
    assert.equal(r.errati.length, 1, t);
  }
  // gli altri campi non cambiano comportamento
  assert.equal(leggiNumeri(tutti({ grassi: '101' })).valori.grassi, 101);
});

test('308 A: haValoriTabella ignora la sola frutta', () => {
  assert.equal(haValoriTabella({ frutta: 40, grassi: null }), false);
  assert.equal(haValoriTabella({}), false);
  assert.equal(haValoriTabella(null), false);
  assert.equal(haValoriTabella({ frutta: null, sale: 0 }), true);
  assert.equal(haValoriTabella({ grassi: 3 }), true);
});

test('308 A: haNutrienti ignora la sola stima di frutta', () => {
  assert.equal(haNutrienti({ per100: { energia_kj: null, frutta: 30, grassi: null } }), false);
  assert.equal(haNutrienti({ per100: { energia_kj: null, frutta: null, grassi: 0 } }), true);
});

test('308 A: componiScheda salva la frutta; da sola non crea la tabella', () => {
  const regole = { regole: [] };
  const v = leggiNumeri(tutti({ frutta: '0' })).valori;
  let s = componiScheda(null, { codice: 'foto-1', nome: 'X', ingredienti: 'acqua', valori: v, per: '100 g' }, []);
  assert.equal(s.nutrienti.per100.frutta, 0);
  s = componiScheda(null, { codice: 'foto-1', nome: 'X', ingredienti: 'acqua', valori: leggiNumeri(tutti({ frutta: '45' })).valori, per: '100 ml' }, []);
  assert.equal(s.nutrienti.per100.frutta, 45); assert.equal(s.nutrienti.base, '100 ml');
  s = componiScheda(null, { codice: 'foto-1', nome: 'X', ingredienti: 'acqua', valori: leggiNumeri(tutti({})).valori, per: '100 g' }, []);
  assert.equal(s.nutrienti.per100.frutta, null);
  s = componiScheda(null, { codice: 'foto-1', nome: 'X', ingredienti: 'acqua', valori: leggiNumeri({ frutta: '40' }).valori, per: '100 g' }, []);
  assert.equal(s.nutrienti, undefined);
});

for (const classe of ['generico', 'bevanda']) {
  test(`308 A: ${classe} da foto: senza frutta nessun voto, con 0 e 45 il voto della stessa formula`, () => {
    const crea = frutta => componiScheda(null, { codice: 'foto-9', nome: 'P', ingredienti: 'acqua, zucchero', valori: leggiNumeri(tutti(frutta === undefined ? {} : { frutta: String(frutta) })).valori, per: '100 g' }, []);
    const base = { energia_kj: 250 * 4.184, grassi: 5, saturi: 1, carboidrati: 40, zuccheri: 5, sale: 0.5, fibre: 3, proteine: 8 };
    const s0 = { ...crea(undefined), categoria_scelta: classe };
    const r0 = nutriscoreCalcolato(s0); assert.equal(r0.grado, null); assert.match(r0.motivo, /quota di frutta e verdura/);
    for (const frutta of [0, 45]) {
      const s = { ...crea(frutta), categoria_scelta: classe };
      const r = nutriscoreCalcolato(s);
      const atteso = classe === 'bevanda' ? calcolaNutriscoreCategoria({ ...base, frutta, dolcificanti: 0 }, 'bevanda') : calcolaNutriscore({ ...base, frutta }, ['en:snacks']);
      assert.match(r.grado, /^[A-E]$/);
      assert.ok(Math.abs(s.nutrienti.per100.energia_kcal * 4.184 - base.energia_kj) < 2);
      if (classe === 'bevanda') assert.equal(r.grado, atteso.grado);
      const sc = { ...s }; assert.equal(completaDati(sc), true); assert.equal(sc.nutriscore, r.grado);
    }
  });
}

test('308 A: la tabella mostra la frutta solo se nota', () => {
  const senza = { per100: { energia_kcal: 100, grassi: 1, frutta: null }, porzione: null };
  assert.equal(righeTabella(senza).length, 8);
  const con = righeTabella({ per100: { ...senza.per100, frutta: 45.5 }, porzione: null });
  assert.equal(con.length, 9);
  assert.equal(con[8].nome, 'Frutta e verdura'); assert.equal(con[8].per100, '45,5 %');
  assert.equal(righeTabella({ per100: { ...senza.per100, frutta: 0 }, porzione: null })[8].per100, '0 %');
});

test('308 A: archivio ed esportazione conservano la frutta 0 e 45', () => {
  const p = (codice, frutta) => ({ codice, nome: codice, nutrienti: { per100: { grassi: 1, frutta }, porzione: null } });
  const arch = { prodotti: [p('a', 0), p('b', 45), p('c', null)], osservazioni: [], impostazioni: {} };
  const dentro = importaArchivio(esportaArchivio(arch));
  assert.deepEqual(dentro.prodotti.map(x => x.nutrienti.per100.frutta), [0, 45, null]);
});

test('308 A: versione 51 uguale nel service worker e in pagina; campo e aiuto nella pagina', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.equal(sw.match(/app-cibo-static-v(\d+)/)[1], '51');
  assert.match(html, /id="versione">Versione 51</);
  assert.match(html, /id="aiuto-frutta"/);
});
