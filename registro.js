// Fase 9 (D1313): registro automatico dei codici a barre cercati (criteri R in work/app-cibo-fase9-20261201/CRITERI.md della Control Room).
// Solo sul telefono (localStorage); si esporta con un pulsante. Nessun invio a servizi esterni.
export const CHIAVE = 'registro-codici-v1';
export const LIMITE = 2000;
const ORIGINI = ['camera', 'digitato', 'elenco'];
const ESITI = ['trovato', 'non_trovato', 'errore'];
export const COLONNE = ['ts', 'codice', 'origine', 'esito', 'mostrato', 'nome', 'nutriscore', 'nova', 'fodmap', 'idoneo', 'motivi'];

export function nuovaVoce({ codice, origine, esito, mostrato = false, scheda = null }, quando = new Date()) {
  const trovata = esito === 'trovato' && scheda?.trovato !== false && scheda;
  return {
    ts: quando.toISOString(),
    codice: String(codice ?? '').slice(0, 14),
    origine: ORIGINI.includes(origine) ? origine : 'elenco',
    esito: ESITI.includes(esito) ? esito : 'errore',
    mostrato: !!mostrato,
    nome: trovata ? String(scheda.nome ?? '') : '',
    nutriscore: trovata ? String(scheda.nutriscore ?? '') : '',
    nova: trovata ? (scheda.nova ?? '') : '',
    fodmap: trovata ? String(scheda.fodmap?.stato ?? '') : '',
    idoneo: trovata ? !scheda.avvisoIdoneita : '',
    motivi: trovata ? String(scheda.avvisoIdoneita ?? '') : ''
  };
}
export const aggiungi = (lista, voce) => [...lista, voce].slice(-LIMITE);
export const distinti = lista => new Set(lista.filter(v => v.origine === 'camera' || v.origine === 'digitato').map(v => v.codice)).size;
const cella = v => { const t = String(v ?? '').replace(/\r?\n/g, ' '); return /[",]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
export const inCsv = lista => [COLONNE.join(','), ...lista.map(v => COLONNE.map(c => cella(v[c])).join(','))].join('\n');
export function leggiRegistro(storage) {
  try { const l = JSON.parse(storage.getItem(CHIAVE) ?? '[]'); return Array.isArray(l) ? l : []; } catch { return []; }
}
// Mai un'eccezione: se la scrittura fallisce la ricerca prosegue (CRITERI R4).
export function registra(storage, dati) {
  try { storage.setItem(CHIAVE, JSON.stringify(aggiungi(leggiRegistro(storage), nuovaVoce(dati)))); return true; } catch { return false; }
}
