// Fase 15 (02/12/2026, D1412): lettura degli ingredienti dalla foto e più foto. Consegna: work/app-cibo-ocr-20261202 della Control Room.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leggi = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const regole = JSON.parse(leggi('regole_fodmap.json')).regole;
const modulo = f => import(`../${f}`);

test('taglio alla parola «ingredienti» e prima delle altre lingue', async () => {
  const { tagliaIngredienti } = await modulo('testo_ocr.js');
  assert.equal(tagliaIngredienti('PESTO FRESCO. Ingredienti: olio, sale. Ingredients: oil, salt.'), 'Ingredienti: olio, sale. ');
  assert.equal(tagliaIngredienti('TITOLO\nINGREDIENTI farina 79%'), 'INGREDIENTI farina 79%');
  assert.equal(tagliaIngredienti('sale. Gli ingredienti evidenziati sono allergeni'), 'sale. Gli ingredienti evidenziati sono allergeni');
});
test('pulizia: a capo e trattini, numeri e percentuali mai toccati', async () => {
  const { pulisciTesto } = await modulo('testo_ocr.js');
  assert.equal(pulisciTesto('estrat-\nto di malto 1,4%,\nglucosio-\nfruttosio E-\n300 3-\n4'), 'estratto di malto 1,4%, glucosio-fruttosio E-300 3-4');
});
test('più foto: testi uniti in ordine, con 1, 2 e 3 foto', async () => {
  const { unisciTesti } = await modulo('testo_ocr.js');
  assert.equal(unisciTesti(['farina, sale']), 'farina, sale');
  assert.equal(unisciTesti(['farina di riso, sale', 'olio di oliva']), 'farina di riso, sale olio di oliva');
  assert.equal(unisciTesti(['uno due', '', 'tre']), 'uno due tre');
  assert.equal(unisciTesti([]), '');
});
test('più foto: la parte in comune si toglie solo se identica', async () => {
  const { unisciTesti } = await modulo('testo_ocr.js');
  assert.equal(unisciTesti(['farina, olio di semi di girasole', 'di semi di girasole, sale']), 'farina, olio di semi di girasole, sale');
  assert.equal(unisciTesti(['farina, zucchero 12%, sale marino', 'zucchero 13%, sale marino, uova']), 'farina, zucchero 12%, sale marino zucchero 13%, sale marino, uova');
});
test('parole lette con poca sicurezza evidenziate; lettura vuota mai preferita', async () => {
  const { paroleIncerte } = await modulo('testo_ocr.js');
  assert.deepEqual(paroleIncerte([{ text: 'farina', confidence: 95 }, { text: 'aglio', confidence: 40 }, { text: 'scartata', confidence: 10 }], 'farina, aglio'), ['aglio']);
  const { scegliLettura } = await modulo('ocr.js');
  assert.equal(scegliLettura([{ testo: '', fiducia: 95 }, { testo: 'farina di grano tenero, sale marino', fiducia: 60 }]).fiducia, 60);
});
test('immagine: ritaglio, giro e ingrandimento', async () => {
  const { misure, inGrigi } = await modulo('immagine_ocr.js');
  const m = misure(3000, 4000, [0.5, 0.25, 0.5, 0.5], 90, null);
  assert.deepEqual([m.lw, m.lh, m.sx, m.sy, m.w, m.h], [4000, 3000, 2000, 750, 2000, 1500]);
  assert.equal(misure(400, 200, null, 0, { minimo: 1600, fattore: 3, massimo: 2600 }).w, 1200);
  assert.equal(misure(5000, 1000, null, 0, { minimo: 1600, fattore: 3, massimo: 2600 }).w, 2600);
  assert.equal(inGrigi(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]))[0], 255);
});
test('cosa manca: entrambi, solo ingredienti, solo tabella, niente', async () => {
  const { cosaManca } = await modulo('foto.js');
  const tabella = { per100: { energia_kcal: 100 }, porzione: null };
  assert.deepEqual(cosaManca(null), { ingredienti: true, tabella: true });
  assert.deepEqual(cosaManca({ ingredienti: '', nutrienti: { per100: { energia_kcal: null } } }), { ingredienti: true, tabella: true });
  assert.deepEqual(cosaManca({ ingredienti: '', nutrienti: tabella }), { ingredienti: true, tabella: false });
  assert.deepEqual(cosaManca({ ingredienti: 'sale', fodmap: {}, nutrienti: null }), { ingredienti: false, tabella: true });
  assert.deepEqual(cosaManca({ ingredienti: 'sale', fodmap: {}, nutrienti: tabella }), { ingredienti: false, tabella: false });
  // prodotto di Open Food Facts con la tabella ancora da scaricare: non si chiede
  assert.equal(cosaManca({ ingredienti: 'sale', fodmap: {}, fonte: 'Open Food Facts' }).tabella, false);
});
test('numeri scritti a mano: virgola, vuoto = mancante (mai zero), testo non valido segnalato', async () => {
  const { leggiNumeri } = await modulo('foto.js');
  const r = leggiNumeri({ energia_kcal: '433', grassi: '11,3', saturi: '', sale: '<0,5', zuccheri: '0' });
  assert.equal(r.valori.grassi, 11.3); assert.equal(r.valori.saturi, null); assert.equal(r.valori.sale, null); assert.equal(r.valori.zuccheri, 0); assert.equal(r.valori.fibre, null);
  assert.deepEqual(r.errati, ['Sale']);
});
test('controlli di coerenza come avviso', async () => {
  const { controllaTabella } = await modulo('nutrienti.js');
  assert.equal(controllaTabella({ energia_kcal: 433, grassi: 11.3, saturi: 1.1, carboidrati: 70.9, zuccheri: 2, fibre: 3, proteine: 10.3, sale: 1.5 }).length, 0);
  assert.match(controllaTabella({ carboidrati: 2, zuccheri: 20 }).join(), /zuccheri/);
  assert.match(controllaTabella({ grassi: 1, saturi: 11 }).join(), /saturi/);
  assert.match(controllaTabella({ energia_kcal: 4330 }).join(), /900/);
  assert.match(controllaTabella({ energia_kcal: 36, grassi: 6.8, carboidrati: 71, proteine: 11 }).join(), /non tornano/);
  assert.equal(controllaTabella({ grassi: null, saturi: 3 }).length, 0);
});
test('scheda completata dalle foto: si aggiunge solo ciò che mancava', async () => {
  const { componiScheda } = await modulo('foto.js');
  const base = { codice: '8000000000001', nome: 'Cracker', ingredienti: 'farina di riso, sale', fodmap: { stato: 'grigio', motivi: [] }, nutriscore: 'non determinabile', nova: 3, categorie: ['en:crackers'], foto_url: 'x', nutrienti: { per100: {} }, fonte: 'Open Food Facts' };
  const s = componiScheda(base, { ingredienti: 'ALTRO', valori: { energia_kcal: 400, grassi: 5 }, per: '100 g' }, regole);
  assert.equal(s.ingredienti, 'farina di riso, sale'); assert.equal(s.nutrienti.per100.grassi, 5); assert.equal(s.nutrienti.per100.sale, null); assert.equal(s.foto_url, 'x'); assert.equal(s.nova, 3); assert.equal(s.fonte, 'foto etichetta');
  const t = componiScheda(null, { ingredienti: 'aglio, olio', valori: {}, per: '100 g', codice: 'foto-1', nome: 'N' }, regole);
  assert.equal(t.fodmap.stato, 'rosso'); assert.equal(t.nutrienti, undefined); assert.equal(t.nutriscore, 'non determinabile');
});
test('la schermata: due gruppi, fotocamera e galleria, avviso di controllo; file offline e versione', () => {
  const html = leggi('index.html'), ui = leggi('foto_ui.js'), sw = leggi('sw.js');
  for (const id of ['gruppo-ingredienti', 'gruppo-tabella', 'testo-etichetta', 'conferma-foto', 'parole-incerte']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(html, /capture="environment"/); assert.match(html, /accept="image\/\*" multiple/);
  assert.match(ui, /Controlla e correggi/); assert.match(ui, /Togli/); assert.match(ui, /Aggiungi un’altra/);
  for (const f of ['immagine_ocr.js', 'testo_ocr.js', 'foto.js', 'foto_ui.js']) assert.ok(sw.includes(`'./${f}'`), f);
  assert.match(sw, /app-cibo-static-v(4[5-9]|5[0-2])/);
});
