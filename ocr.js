function caricaScript(src) {
  return new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = no;
    document.head.appendChild(s);
  });
}

export async function leggiTestoFoto(file) {
  // Libreria e dati lingua sono in ./vendor (copiati da fonti ufficiali, vedi vendor/ORIGINE.txt); nessuna risorsa remota.
  if (!globalThis.Tesseract?.recognize) {
    try { await caricaScript('./vendor/tesseract.min.js'); } catch { return null; }
  }
  if (!globalThis.Tesseract?.recognize) return null;
  try {
    const risultato = await globalThis.Tesseract.recognize(file, 'ita', {
      langPath: './vendor', gzip: false, workerPath: './vendor/worker.min.js', corePath: './vendor',
      cacheMethod: 'none'
    });
    return risultato?.data?.text ?? '';
  } catch {
    return null;
  }
}
