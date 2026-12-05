// v50 (310 A): categoria per i prodotti di Open Food Facts senza categoria, numeri corretti dopo il salvataggio,
// scelte che restano quando lo stesso codice si cerca di nuovo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mostraSceltaCategoria, nutriscoreCalcolato, completaDati } from '../completa.js';
import { salvaProdotto } from '../archivio.js';
import { unisciConSalvato, puoCorreggere, campiPerCorrezione, correggiTabella, aggiungiFrutta } from '../foto.js';

const leggi = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const per100 = (altro = {}) => ({ energia_kcal: 250, energia_kj: null, grassi: 5, saturi: 1, carboidrati: 40, zuccheri: 5, fibre: 3, proteine: 8, sale: 0.5, frutta: 20, ...altro });
const off = (altro = {}) => ({ codice: '8000000000001', fonte: 'Open Food Facts', trovato: true, nome: 'P', ingredienti: 'farina, sale', nutriscore: 'non determinabile', nova: 3, categorie: [], nutrienti: { per100: per100(), porzione: null }, ...altro });
const aMano = (altro = {}) => off({ fonte: 'foto etichetta', codice: 'foto-1', categoria_scelta: 'generico', nutrienti: { per100: per100(), porzione: null, base: '100 g', origine: 'copiati dalla foto' }, ...altro });

test('C1 la scelta della categoria si offre anche a Open Food Facts senza categoria', () => {
  assert.equal(mostraSceltaCategoria(off()), true);
  assert.equal(mostraSceltaCategoria(off({ categorie: undefined })), true);
  const s = off({ categoria_scelta: 'generico' }); completaDati(s);
  assert.match(s.nutriscore, /^[A-E]$/); assert.equal(s.nutriscore_origine, 'calcolato');
  assert.equal(mostraSceltaCategoria(s), true); // cambiabile
});

test('C1 niente scelta con categoria della banca dati, Nutri-Score ufficiale o senza tabella; foto come prima', () => {
  assert.equal(mostraSceltaCategoria(off({ categorie: ['en:snacks'] })), false);
  assert.equal(mostraSceltaCategoria(off({ nutriscore: 'B' })), false);
  assert.equal(mostraSceltaCategoria(off({ nutrienti: { per100: { grassi: null, frutta: 10 }, porzione: null } })), false);
  assert.equal(mostraSceltaCategoria(off({ nutrienti: undefined })), false);
  assert.equal(mostraSceltaCategoria(aMano({ categoria_scelta: undefined })), true);
  assert.equal(mostraSceltaCategoria(aMano({ categorie: ['en:snacks'] })), false);
});

test('C2 nuova ricerca: la categoria scelta resta solo se la banca dati continua a non darla', () => {
  const salvata = off({ categoria_scelta: 'formaggio' });
  assert.equal(unisciConSalvato(off(), salvata).categoria_scelta, 'formaggio');
  assert.equal(unisciConSalvato(off({ categorie: ['en:snacks'] }), salvata).categoria_scelta, undefined);
  assert.equal(unisciConSalvato(off(), undefined).categoria_scelta, undefined);
});

test('C2 nuova ricerca: tabella scritta a mano e frutta aggiunta a mano restano; la tabella della banca dati si aggiorna', () => {
  const nuova = off({ nutrienti: { per100: per100({ grassi: 9, frutta: null }), porzione: null } });
  const mano = unisciConSalvato(nuova, aMano({ codice: nuova.codice }));
  assert.equal(mano.nutrienti.per100.grassi, 5); assert.equal(mano.nutrienti.origine, 'copiati dalla foto');
  const conFrutta = aggiungiFrutta(off({ nutrienti: { per100: per100({ frutta: null }), porzione: null } }), '35').scheda;
  const r = unisciConSalvato(nuova, conFrutta);
  assert.equal(r.nutrienti.per100.frutta, 35); assert.equal(r.nutrienti.per100.grassi, 9);
  assert.equal(unisciConSalvato(r, r).nutrienti.per100.frutta, 35);
  assert.equal(unisciConSalvato(off({ nutrienti: { per100: per100({ frutta: 12 }), porzione: null } }), conFrutta).nutrienti.per100.frutta, 35); // la quota dell'etichetta vale più della stima
  const vecchia = unisciConSalvato(nuova, off());
  assert.equal(vecchia.nutrienti.per100.grassi, 9); assert.equal(vecchia.nutrienti.per100.frutta, null);
  assert.equal(nuova.nutrienti.per100.frutta, null); // l'originale non si tocca
});

test('C3 si corregge solo una tabella scritta a mano; i campi sono già compilati con la virgola', () => {
  assert.equal(puoCorreggere(aMano()), true);
  assert.equal(puoCorreggere(off()), false);
  assert.equal(puoCorreggere({ codice: 'x' }), false);
  const c = campiPerCorrezione(aMano({ nutrienti: { per100: per100({ sale: 0.55, fibre: null, frutta: 12.345678 }), base: '100 ml', origine: 'copiati dalla foto' } }));
  assert.equal(c.sale, '0,55'); assert.equal(c.fibre, ''); assert.equal(c.frutta, '12,346'); assert.equal(c.energia_kcal, '250');
});

test('C3 la correzione salva i numeri nuovi, ricalcola il voto e non tocca l originale', () => {
  const s = aMano(); completaDati(s); const prima = s.nutriscore;
  const campi = { ...campiPerCorrezione(s), zuccheri: '38', saturi: '5', sale: '3,5' };
  const r = correggiTabella(s, campi, '100 g');
  assert.equal(r.errore, undefined);
  assert.equal(r.scheda.nutrienti.per100.sale, 3.5); assert.equal(r.scheda.nutrienti.origine, 'corretti a mano');
  assert.equal(r.scheda.nutriscore, 'non determinabile'); assert.equal(r.scheda.nutriscore_origine, undefined);
  completaDati(r.scheda);
  assert.equal(r.scheda.nutriscore, nutriscoreCalcolato(r.scheda).grado); assert.notEqual(r.scheda.nutriscore, prima);
  assert.equal(s.nutrienti.per100.sale, 0.5); assert.equal(s.nutriscore, prima);
  assert.equal(puoCorreggere(r.scheda), true);
});

test('C3 vuoto = dato mancante (mai zero); Nutri-Score ufficiale intatto; base 100 ml', () => {
  const s = aMano({ nutriscore: 'B' });
  const r = correggiTabella(s, { ...campiPerCorrezione(s), fibre: '', frutta: '' }, '100 ml');
  assert.equal(r.scheda.nutrienti.per100.fibre, null); assert.equal(r.scheda.nutrienti.per100.frutta, null);
  assert.equal(r.scheda.nutrienti.per100.energia_kj, null); assert.equal(r.scheda.nutrienti.base, '100 ml');
  assert.equal(r.scheda.nutriscore, 'B');
});

test('C3 valori non validi, tutti vuoti o tabella non a mano: errore, nessuna scheda', () => {
  const s = aMano(); const c = campiPerCorrezione(s);
  for (const male of [{ grassi: '<0,5' }, { sale: 'abc' }, { frutta: '101' }, { zuccheri: '-1' }]) {
    const r = correggiTabella(s, { ...c, ...male }, '100 g'); assert.ok(r.errore, JSON.stringify(male)); assert.equal(r.scheda, undefined);
  }
  const vuoti = Object.fromEntries(Object.keys(c).map(k => [k, k === 'frutta' ? '30' : '']));
  assert.ok(correggiTabella(s, vuoti, '100 g').errore);
  assert.ok(correggiTabella(off(), c, '100 g').errore);
});

test('v50 collegamento in pagina: scelta, ricerca che non cancella, correzione, miniatura che non sovrascrive', () => {
  const app = leggi('app.js');
  assert.match(app, /mostraSceltaCategoria\(s\)/);
  assert.match(app, /unisciConSalvato\(/);
  assert.match(app, /id = 'correggi-numeri'/);
  assert.match(app, /correggiTabella\(/);
});

test('v50: versione 50 uguale nel service worker e in pagina', () => {
  assert.equal(leggi('sw.js').match(/app-cibo-static-v(\d+)/)[1], '50');
  assert.match(leggi('index.html'), /id="versione">Versione 50</);
});

// Revisione Codex D1493.
import { aggiornaProdotto } from '../archivio.js';
// Archivio finto: conta le transazioni e applica le scritture accodate nell'ordine di apertura, come IndexedDB.
function archivioFinto(iniziale) {
  const dati = new Map(iniziale.map(p => [p.codice, p])), transazioni = [];
  let coda = Promise.resolve();
  const db = { transaction: (_t, modo) => {
    transazioni.push(modo);
    const tx = {}, lavori = [];
    const richiesta = fa => { const r = {}; lavori.push(() => { r.result = fa(); r.onsuccess?.(); }); return r; };
    tx.objectStore = () => ({ get: k => richiesta(() => structuredClone(dati.get(k))), put: p => richiesta(() => { dati.set(p.codice, structuredClone(p)); }), count: k => richiesta(() => dati.has(k) ? 1 : 0) });
    coda = coda.then(() => new Promise(fine => setImmediate(() => { for (let i = 0; i < lavori.length; i++) lavori[i](); tx.oncomplete?.(); fine(); })));
    return tx;
  } };
  return { db, dati, transazioni };
}

test('D1493 1: la miniatura si aggiunge in una sola transazione, senza annullare una scelta salvata intanto', async () => {
  const a = archivioFinto([{ codice: '1', categoria_scelta: 'generico' }]);
  const foto = aggiornaProdotto(a.db, '1', { foto_miniatura: 'm' });
  const scelta = salvaProdotto(a.db, { codice: '1', categoria_scelta: 'formaggio' });
  await Promise.all([foto, scelta]);
  assert.equal(a.dati.get('1').categoria_scelta, 'formaggio');
  const b = archivioFinto([{ codice: '1', categoria_scelta: 'formaggio' }]);
  assert.equal(await aggiornaProdotto(b.db, '1', { foto_miniatura: 'm' }), true);
  assert.deepEqual(b.dati.get('1'), { codice: '1', categoria_scelta: 'formaggio', foto_miniatura: 'm' });
  assert.deepEqual(b.transazioni, ['readwrite']);
  assert.equal(await aggiornaProdotto(b.db, '2', { foto_miniatura: 'm' }), false); // eliminato: non si ricrea
  assert.equal(b.dati.has('2'), false);
  assert.match(leggi('app.js'), /await aggiornaProdotto\(db, p\.codice, foto\)/);
});

test('D1493 2: con Nutri-Score ufficiale niente scelta, anche se una categoria era stata scelta prima', () => {
  const nuova = unisciConSalvato(off({ nutriscore: 'B' }), off({ categoria_scelta: 'generico' }));
  assert.equal(mostraSceltaCategoria(nuova), false);
});
