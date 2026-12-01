// Fase 9 (D1313): criteri in work/app-cibo-fase9-20261201/CRITERI.md della Control Room.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { completezza, idoneo, AVVISO_CLASSIFICA, avvisoScheda } from '../idoneita.js';
import { aggiungi, distinti, inCsv, nuovaVoce, registra, leggiRegistro, LIMITE } from '../registro.js';

const nutri = { 'energy-kcal_100g': 400, fat_100g: 10, 'saturated-fat_100g': 3, carbohydrates_100g: 60, sugars_100g: 20, proteins_100g: 6, salt_100g: 0.5 };
const p = (extra = {}) => ({ code: '8001234567890', product_name: 'X', ingredients_text_it: 'farina', lang: 'it', nutriscore_grade: 'b', nova_group: 3, countries: ['en:italy'], nutriments: nutri, ...extra });
const file = n => readFileSync(new URL('../' + n, import.meta.url), 'utf8');

// F: foto fuori dalla soglia
test('F1 senza foto ma con il resto completo: idoneo', () => {
  assert.equal(idoneo(p({ image_front_small_url: '', image_front_url: '' })), true);
  assert.deepEqual(completezza(p()).mancanti, []);
});
test('F2 NOVA resta obbligatoria', () => { assert.deepEqual(completezza(p({ nova_group: undefined })).mancanti, ['NOVA']); });
test('F3 né mancanti né avvisi citano la foto', () => {
  const m = completezza(p({ nova_group: undefined, nutriscore_grade: 'unknown', ingredients_text_it: '', nutriments: {} })).mancanti.join(' ');
  assert.ok(!/foto/i.test(m)); assert.ok(!/foto/i.test(AVVISO_CLASSIFICA)); assert.ok(!/foto/i.test(avvisoScheda(p({ nova_group: undefined }))));
});

// R: registro dei codici a barre
const scheda = { trovato: true, codice: '8001', nome: 'Pasta', nutriscore: 'B', nova: 3, fodmap: { stato: 'grigio' }, avvisoIdoneita: null };
test('R1 voce con scheda trovata: campi e idoneo', () => {
  const v = nuovaVoce({ codice: '8001', origine: 'camera', esito: 'trovato', mostrato: true, scheda }, new Date('2026-12-02T10:00:00Z'));
  assert.deepEqual(v, { ts: '2026-12-02T10:00:00.000Z', codice: '8001', origine: 'camera', esito: 'trovato', mostrato: true, nome: 'Pasta', nutriscore: 'B', nova: 3, fodmap: 'grigio', idoneo: true, motivi: '' });
});
test('R1 voce non idonea: motivi dall’avviso; non trovato: campi vuoti', () => {
  const v = nuovaVoce({ codice: '1', origine: 'digitato', esito: 'trovato', mostrato: true, scheda: { ...scheda, avvisoIdoneita: 'Non entra: dati incompleti: NOVA.' } });
  assert.equal(v.idoneo, false); assert.equal(v.motivi, 'Non entra: dati incompleti: NOVA.');
  const n = nuovaVoce({ codice: '2', origine: 'camera', esito: 'non_trovato', mostrato: false });
  assert.equal(n.nome, ''); assert.equal(n.idoneo, ''); assert.equal(n.mostrato, false);
});
test('R1 origine e esito sconosciuti diventano valori sicuri', () => {
  const v = nuovaVoce({ codice: '3', origine: 'x', esito: 'y' }); assert.equal(v.origine, 'elenco'); assert.equal(v.esito, 'errore');
});
test('R3 conteggio: codici distinti con origine camera o digitato', () => {
  let l = [];
  for (const [c, o] of [['1', 'camera'], ['1', 'digitato'], ['2', 'camera'], ['3', 'elenco'], ['4', 'digitato']]) l = aggiungi(l, nuovaVoce({ codice: c, origine: o, esito: 'trovato' }));
  assert.equal(distinti(l), 3);
});
test('R4 limite righe: le più vecchie cadono', () => {
  assert.equal(LIMITE, 2000);
  let l = []; for (let i = 0; i < LIMITE + 5; i++) l = aggiungi(l, nuovaVoce({ codice: String(i), origine: 'camera', esito: 'trovato' }));
  assert.equal(l.length, LIMITE); assert.equal(l[0].codice, '5');
});
test('R4 storage: salva e rilegge; storage rotto o dati corrotti non lanciano', () => {
  const m = new Map(); const st = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  registra(st, { codice: '9', origine: 'camera', esito: 'trovato', mostrato: true, scheda });
  assert.equal(leggiRegistro(st).length, 1);
  assert.doesNotThrow(() => registra({ getItem() { throw new Error('x'); }, setItem() { throw new Error('quota'); } }, { codice: '9' }));
  assert.deepEqual(leggiRegistro({ getItem: () => '{rotto' }), []);
  assert.deepEqual(leggiRegistro(null), []);
});
test('R2 CSV: intestazione, virgolette raddoppiate, a capo', () => {
  const l = [nuovaVoce({ codice: '5', origine: 'camera', esito: 'trovato', mostrato: true, scheda: { ...scheda, nome: 'Pasta "bio", 500 g\nnuova' } })];
  const c = inCsv(l).split('\n');
  assert.equal(c[0], 'ts,codice,origine,esito,mostrato,nome,nutriscore,nova,fodmap,idoneo,motivi');
  assert.ok(inCsv(l).includes('"Pasta ""bio"", 500 g nuova"'));
});
test('R1/R2 pagina e app: registro collegato, pulsante esporta, conteggio, SW v24 con registro.js', () => {
  const html = file('index.html'), app = file('app.js'), sw = file('sw.js');
  assert.ok(html.includes('id="esporta-registro"') && html.includes('id="registro-conta"'));
  assert.ok(app.includes("from './registro.js'") && /registra\(/.test(app));
  assert.ok(/app-cibo-static-v2[456]/.test(sw) && sw.includes('registro.js'));
});
test('R1 un 404 di Open Food Facts è «non trovato», non un errore del servizio', () => {
  const app = file('app.js'); assert.ok(/risposta\.status !== 404/.test(app) && /status === 404 \? \{ status: 0 \}/.test(app));
});
test('V1 fotocamera: l’anteprima riempie tutto lo schermo (niente max-height né margine ereditati da video{})', () => {
  const css = file('style.css'); const r = css.match(/#scanner video\{([^}]*)\}/)?.[1] ?? '';
  assert.ok(/position:absolute/.test(r) && /inset:0/.test(r) && /width:100%/.test(r) && /height:100%/.test(r) && /object-fit:cover/.test(r));
  assert.ok(/max-height:none/.test(r) && /margin:0/.test(r));
});
