import { esportaArchivio, importaArchivio } from './archivio_dati.js';

const DB = 'app-cibo-v1';
const tabelle = ['prodotti', 'osservazioni', 'impostazioni'];

export function apriArchivio() {
  return new Promise((resolve, reject) => {
    const richiesta = indexedDB.open(DB, 1);
    richiesta.onupgradeneeded = () => {
      const db = richiesta.result;
      db.createObjectStore('prodotti', { keyPath: 'codice' });
      db.createObjectStore('osservazioni', { keyPath: 'id', autoIncrement: true });
      db.createObjectStore('impostazioni', { keyPath: 'chiave' });
    };
    richiesta.onsuccess = () => resolve(richiesta.result);
    richiesta.onerror = () => reject(richiesta.error);
  });
}

function operazione(db, tabella, modo, esegui) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(tabella, modo);
    const req = esegui(tx.objectStore(tabella));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Operazione interrotta'));
  });
}

export const salvaProdotto = (db, prodotto) => operazione(db, 'prodotti', 'readwrite', store => store.put(prodotto));
export const salvaOsservazione = (db, osservazione) => operazione(db, 'osservazioni', 'readwrite', store => store.add(osservazione));
export function eliminaProdotto(db, codice) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['prodotti', 'osservazioni'], 'readwrite');
    tx.objectStore('prodotti').delete(codice);
    const cursore = tx.objectStore('osservazioni').openCursor();
    cursore.onsuccess = () => { const c = cursore.result; if (c) { if (c.value.codice === codice) c.delete(); c.continue(); } };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Eliminazione interrotta'));
  });
}
export const leggiProdotto = (db, codice) => operazione(db, 'prodotti', 'readonly', store => store.get(codice));
export const esisteProdotto = (db, codice) => operazione(db, 'prodotti', 'readonly', store => store.count(codice)).then(n => n > 0);
export const tutti = (db, tabella) => {
  if (!tabelle.includes(tabella)) throw new Error('Tabella non valida');
  return operazione(db, tabella, 'readonly', store => store.getAll());
};
export async function cercaProdotti(db, nome) {
  const termine = String(nome ?? '').trim().toLocaleLowerCase('it');
  return (await tutti(db, 'prodotti')).filter(p => String(p.nome ?? '').toLocaleLowerCase('it').includes(termine));
}
export async function esportaDati(db) {
  const [prodotti, osservazioni, righe] = await Promise.all(tabelle.map(t => tutti(db, t)));
  const impostazioni = Object.fromEntries(righe.map(({ chiave, valore }) => [chiave, valore]));
  return esportaArchivio({ prodotti, osservazioni, impostazioni });
}
export async function importaDati(db, testo) {
  const dati = importaArchivio(testo);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(tabelle, 'readwrite');
    try {
      for (const nome of tabelle) tx.objectStore(nome).clear();
      for (const p of dati.prodotti) tx.objectStore('prodotti').put(p);
      for (const o of dati.osservazioni) tx.objectStore('osservazioni').put(o);
      for (const [chiave, valore] of Object.entries(dati.impostazioni)) tx.objectStore('impostazioni').put({ chiave, valore });
    } catch (errore) { try { tx.abort(); } catch { /* già chiusa */ } reject(errore); return; } // R949: un errore dopo lo svuotamento annulla tutto, l'archivio resta com'era
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Importazione interrotta'));
  });
}
export async function chiediMemoriaPersistente() {
  if (!navigator.storage?.persist) return false;
  return navigator.storage.persist();
}
// v50: legge e aggiorna solo alcuni campi nella stessa transazione, così non annulla una scelta salvata intanto. false = prodotto eliminato (non si ricrea).
export function aggiornaProdotto(db, codice, campi) {
  let trovato = false;
  return operazione(db, 'prodotti', 'readwrite', store => {
    const req = store.get(codice);
    req.onsuccess = () => { if (req.result) { trovato = true; store.put({ ...req.result, ...campi }); } };
    return req;
  }).then(() => trovato);
}
