import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { servePrimaFoto } from '../motore.js';
import { FILE_OFFLINE } from '../offline.js';
import { puoEssereSalvata } from '../miniatura.js';

const off = extra => ({ fonte: 'Open Food Facts', codice: '3017620422003', ...extra });
test('G1 serve la foto solo ai prodotti OFF senza foto', () => {
  assert.equal(servePrimaFoto(off({})), true);
  assert.equal(servePrimaFoto(off({ foto_url: 'https://images.openfoodfacts.org/a.jpg' })), false);
  assert.equal(servePrimaFoto(off({ foto_miniatura: 'data:image/jpeg;base64,AAAA' })), false);
  assert.equal(servePrimaFoto({ fonte: 'foto etichetta', codice: 'foto-123' }), false);
  assert.equal(servePrimaFoto(off({ codice: 'abc' })), false);
  assert.equal(servePrimaFoto(null), false);
});
test('G2 miniatura salvabile: solo piccola immagine jpeg', () => {
  assert.equal(puoEssereSalvata('data:image/jpeg;base64,' + 'A'.repeat(100)), true);
  assert.equal(puoEssereSalvata('data:image/jpeg;base64,' + 'A'.repeat(25000)), false);
  assert.equal(puoEssereSalvata('data:text/html;base64,AAAA'), false);
  assert.equal(puoEssereSalvata('https://x.example/a.jpg'), false);
  assert.equal(puoEssereSalvata(''), false);
});
test('G3 elenco file offline completo ed esistente', () => {
  for (const f of FILE_OFFLINE) assert.ok(existsSync(new URL('../' + f.replace('./', ''), import.meta.url)), f);
  const n = FILE_OFFLINE.join(' ');
  for (const k of ['tesseract.min.js', 'worker.min.js', 'tesseract-core-lstm', 'tesseract-core-simd-lstm', 'tesseract-core-relaxedsimd-lstm', 'ita.traineddata']) assert.ok(n.includes(k), k);
});
test('G4 elimina: testo e funzione presenti', () => {
  assert.match(readFileSync(new URL('../archivio.js', import.meta.url), 'utf8'), /export (async )?function eliminaProdotto|export const eliminaProdotto/);
  assert.match(readFileSync(new URL('../index.html', import.meta.url), 'utf8') + readFileSync(new URL('../app.js', import.meta.url), 'utf8'), /Elimina questo prodotto/);
});
test('G4b non risalva un prodotto eliminato mentre la foto si scarica', () => {
  assert.match(readFileSync(new URL('../archivio.js', import.meta.url), 'utf8'), /export const esisteProdotto/);
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.ok(app.indexOf('esisteProdotto(db, p.codice)') > 0 && app.indexOf('esisteProdotto(db, p.codice)') < app.indexOf('await salvaProdotto(db, nuovo)'));
});
