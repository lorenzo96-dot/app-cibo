// D1431: 304 A: senza quota nota resta senza voto e ricalcolo dei voti calcolati salvati.
import test from 'node:test';
import assert from 'node:assert/strict';
import { completaDati, nutriscoreCalcolato } from '../completa.js';

const per100 = { energia_kj: 1000, grassi: 5, saturi: 1, carboidrati: 40, zuccheri: 5, sale: 0.5, fibre: 3, proteine: 8 };

test('generico senza quota: nessun voto, sia scelto a mano sia dalle categorie della banca dati', () => {
  for (const s of [{ categoria_scelta: 'generico' }, { categorie: ['en:foods', 'en:snacks'] }]) {
    const r = nutriscoreCalcolato({ ...s, nutrienti: { per100 } });
    assert.equal(r.grado, null); assert.match(r.motivo, /quota di frutta e verdura non è nota/);
  }
});
test('bevanda senza quota: nessun voto', () => {
  const r = nutriscoreCalcolato({ categoria_scelta: 'bevanda', ingredienti: 'acqua, zucchero', nutrienti: { per100 } });
  assert.equal(r.grado, null); assert.match(r.motivo, /quota di frutta e verdura non è nota/);
});
test('le classi che hanno superato la prova restano votate', () => {
  for (const c of ['formaggio', 'grassi', 'carne_rossa']) assert.match(nutriscoreCalcolato({ categoria_scelta: c, nutrienti: { per100 } }).grado, /^[A-E]$/);
});
test('un voto calcolato salvato per un generico sparisce; quello della banca dati resta', () => {
  const s = { categorie: ['en:snacks'], nutriscore: 'C', nutriscore_origine: 'calcolato', nutrienti: { per100 } };
  assert.equal(completaDati(s), true); assert.equal(s.nutriscore, 'non determinabile'); assert.equal(s.nutriscore_origine, undefined);
  const off = { categorie: ['en:snacks'], nutriscore: 'a', nova: 3, nutrienti: { per100 } };
  completaDati(off); assert.equal(off.nutriscore, 'a');
});
test('un voto calcolato salvato e sbagliato viene aggiornato', () => {
  const s = { categoria_scelta: 'formaggio', nutriscore: 'A', nutriscore_origine: 'calcolato', nutrienti: { per100: { ...per100, saturi: 4 } } };
  const g = nutriscoreCalcolato(s).grado; assert.notEqual(g, 'A');
  completaDati(s); assert.equal(s.nutriscore, g);
});
