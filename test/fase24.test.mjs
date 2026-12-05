// R949: controllo errori. Ogni prova è stata vista rossa sul codice v48 prima della correzione.
import test from 'node:test';
import assert from 'node:assert/strict';
import { importaArchivio } from '../archivio_dati.js';
import { cosaManca, componiScheda, leggiNumeri } from '../foto.js';
import { readFileSync } from 'node:fs';

const base = { versione: 1, prodotti: [], osservazioni: [], impostazioni: {} };
test('R949 E1: importare un archivio con un prodotto senza codice si rifiuta prima di cancellare tutto', () => {
  for (const p of [{ nome: 'x' }, { codice: '' }, { codice: 5 }, null, 'testo', []]) {
    assert.throws(() => importaArchivio(JSON.stringify({ ...base, prodotti: [p] })), /Archivio non valido/, JSON.stringify(p));
  }
  for (const o of [null, 'x', 4]) assert.throws(() => importaArchivio(JSON.stringify({ ...base, osservazioni: [o] })), /Archivio non valido/);
  assert.equal(importaArchivio(JSON.stringify({ ...base, prodotti: [{ codice: '1', nome: 'ok' }], osservazioni: [{ codice: '1' }] })).prodotti.length, 1);
});

test('R949 E2: un prodotto con la sola stima di frutta da Open Food Facts chiede comunque la tabella; la stima non si perde', () => {
  const off = { trovato: true, fonte: 'Open Food Facts', ingredienti: 'acqua', nutrienti: { per100: { energia_kj: null, grassi: null, frutta: 30 }, porzione: null } };
  assert.equal(cosaManca(off).tabella, true);
  const v = leggiNumeri({ grassi: '5', saturi: '1' }).valori;
  const s = componiScheda(off, { codice: '1', nome: 'x', ingredienti: '', valori: v, per: '100 g' }, []);
  assert.equal(s.nutrienti.per100.grassi, 5);
  assert.equal(s.nutrienti.per100.frutta, 30);
  const v2 = leggiNumeri({ grassi: '5', frutta: '10' }).valori;
  assert.equal(componiScheda(off, { codice: '1', nome: 'x', ingredienti: '', valori: v2, per: '100 g' }, []).nutrienti.per100.frutta, 10);
});

test('R949 E3: la legenda dice che per generici e bevande serve la quota di frutta e verdura', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /generici e bevande[^<]*frutta e verdura/);
});

import { ricalcolaSalvati } from '../completa.js';
test('R949 E4: i voti calcolati vecchi nell archivio si ricalcolano senza riaprire la scheda', () => {
  const per100 = { energia_kcal: 250, energia_kj: null, grassi: 5, saturi: 1, carboidrati: 40, zuccheri: 5, fibre: 3, proteine: 8, sale: 0.5, frutta: null };
  const vecchio = { codice: '1', categoria_scelta: 'generico', ingredienti: 'farina', nutriscore: 'C', nutriscore_origine: 'calcolato', nova: 3, nutrienti: { per100 } };
  const dellOff = { codice: '2', categorie: ['en:snacks'], ingredienti: 'farina', nutriscore: 'B', nova: 3, nutrienti: { per100 } };
  const r = ricalcolaSalvati([vecchio, dellOff]);
  assert.equal(r.length, 1); assert.equal(r[0].codice, '1');
  assert.equal(r[0].nutriscore, 'non determinabile'); assert.equal(r[0].nutriscore_origine, undefined);
  assert.equal(vecchio.nutriscore, 'C'); // l originale non si tocca
  assert.deepEqual(ricalcolaSalvati([r[0]]), []);
});

import { aggiungiFrutta } from '../foto.js';
import { nutriscoreCalcolato, MOTIVO_SENZA_VOTO } from '../completa.js';
test('R949 E5 (revisione Codex): la quota di frutta si aggiunge dopo, dalla scheda già salvata', () => {
  const per100 = { energia_kcal: 250, energia_kj: null, grassi: 5, saturi: 1, carboidrati: 40, zuccheri: 5, fibre: 3, proteine: 8, sale: 0.5, frutta: null };
  const s = { codice: 'foto-1', fonte: 'foto etichetta', categoria_scelta: 'generico', ingredienti: 'farina', nutriscore: 'non determinabile', nova: 3, nutrienti: { per100, porzione: null, base: '100 g' } };
  assert.equal(nutriscoreCalcolato(s).motivo, MOTIVO_SENZA_VOTO);
  const r = aggiungiFrutta(s, '35');
  assert.equal(r.scheda.nutrienti.per100.frutta, 35); assert.equal(s.nutrienti.per100.frutta, null);
  assert.match(nutriscoreCalcolato(r.scheda).grado, /^[A-E]$/);
  assert.equal(aggiungiFrutta(s, '0').scheda.nutrienti.per100.frutta, 0);
  for (const t of ['', '  ', '101', 'abc', '-1']) assert.ok(aggiungiFrutta(s, t).errore, t);
  assert.ok(aggiungiFrutta({ codice: 'x' }, '5').errore); // senza tabella non c'è dove metterla
});

test('R949 E6 (revisione Codex): importare un archivio con una chiave non valida non lascia l archivio vuoto', () => {
  const t = readFileSync(new URL('../archivio.js', import.meta.url), 'utf8');
  assert.match(t, /tx\.abort\(\)/);
  assert.throws(() => importaArchivio(JSON.stringify({ ...base, osservazioni: [{ id: null, codice: '1' }] })), /Archivio non valido/);
  assert.throws(() => importaArchivio(JSON.stringify({ ...base, osservazioni: [{ id: {}, codice: '1' }] })), /Archivio non valido/);
  assert.equal(importaArchivio(JSON.stringify({ ...base, osservazioni: [{ id: 3, codice: '1' }, { codice: '2' }] })).osservazioni.length, 2);
});
