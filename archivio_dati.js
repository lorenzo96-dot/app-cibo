export function esportaArchivio(archivio) {
  valida(archivio);
  return JSON.stringify({ versione: 1, ...archivio }, null, 2);
}

export function importaArchivio(testo) {
  const archivio = JSON.parse(testo);
  if (archivio?.versione !== 1) throw new Error('Versione archivio non riconosciuta');
  valida(archivio);
  const { versione, ...dati } = archivio;
  return dati;
}

function valida(dati) {
  if (!dati || !Array.isArray(dati.prodotti) || !Array.isArray(dati.osservazioni) ||
    !dati.impostazioni || typeof dati.impostazioni !== 'object' || Array.isArray(dati.impostazioni)) {
    throw new Error('Archivio non valido');
  }
  // R949: un prodotto senza codice o una voce non oggetto fanno fallire la scrittura DOPO che l'archivio è stato svuotato: si rifiutano prima.
  const oggetto = x => !!x && typeof x === 'object' && !Array.isArray(x);
  if (!dati.prodotti.every(p => oggetto(p) && typeof p.codice === 'string' && p.codice !== '') || !dati.osservazioni.every(o => oggetto(o) && (!('id' in o) || typeof o.id === 'number' || typeof o.id === 'string'))) {
    throw new Error('Archivio non valido: prodotto senza codice o voce non riconosciuta');
  }
}
