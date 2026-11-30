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
}
