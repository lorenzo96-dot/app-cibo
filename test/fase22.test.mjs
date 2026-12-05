// 304 A, due precisazioni prima della prova: acqua (regola a parte) senza voto; stima di frutta oltre 100 trattata come 100 (Open Food Facts ne dà fino a 124).
import test from 'node:test';
import assert from 'node:assert/strict';
import { nutriscoreCalcolato } from '../completa.js';
const per100 = { energia_kj: 40, grassi: 0, saturi: 0, carboidrati: 1, zuccheri: 0.6, sale: 0.02, fibre: 0, proteine: 0 };
test('acqua con categoria Open Food Facts en:waters: nessun voto, con motivo', () => {
  const r = nutriscoreCalcolato({ categorie: ['en:beverages', 'en:waters'], ingredienti: 'acqua', nutrienti: { per100: { ...per100, frutta: 0 } } });
  assert.equal(r.grado, null); assert.match(r.motivo, /acqua/);
});
test('stima di frutta oltre 100 vale come 100, non come dato non valido', () => {
  const base = { categorie: ['en:snacks'], nutrienti: { per100: { energia_kj: 300, grassi: 1, saturi: 0.2, carboidrati: 10, zuccheri: 9, sale: 0.01, fibre: 2, proteine: 1 } } };
  const a = nutriscoreCalcolato({ ...base, nutrienti: { per100: { ...base.nutrienti.per100, frutta: 100 } } });
  const b = nutriscoreCalcolato({ ...base, nutrienti: { per100: { ...base.nutrienti.per100, frutta: 124.4 } } });
  assert.match(a.grado, /^[A-E]$/); assert.equal(b.grado, a.grado);
  const c = nutriscoreCalcolato({ ...base, nutrienti: { per100: { ...base.nutrienti.per100, frutta: -3 } } });
  assert.equal(c.grado, null);
});
test('oltre 100 vale 100 solo per generico e bevanda: formaggio con quota 124 resta dato non valido (invariato)', () => {
  const r = nutriscoreCalcolato({ categoria_scelta: 'formaggio', nutrienti: { per100: { energia_kj: 1000, grassi: 5, saturi: 1, carboidrati: 40, zuccheri: 5, sale: 0.5, fibre: 3, proteine: 8, frutta: 124 } } });
  assert.equal(r.grado, null);
});
test('app.js: il motivo del Nutri-Score si ridisegna quando arriva la tabella (controllo sul testo del sorgente)', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(src, /completaDati\(\{ \.\.\.p \}\) \|\| \$\('nutri-motivo'\)/);
});
