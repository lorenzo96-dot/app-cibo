// File da scaricare in anticipo per leggere le etichette senza internet (circa 15 MB; il browser sceglie un solo core).
export const FILE_OFFLINE = ['./vendor/tesseract.min.js', './vendor/worker.min.js', './vendor/tesseract-core-lstm.wasm.js',
  './vendor/tesseract-core-simd-lstm.wasm.js', './vendor/tesseract-core-relaxedsimd-lstm.wasm.js', './vendor/ita.traineddata'];
export async function preparaOffline(avanzamento = () => {}) {
  let fatti = 0;
  for (const f of FILE_OFFLINE) {
    const r = await fetch(f);
    if (!r.ok) throw new Error(`file non scaricato: ${f}`);
    await r.arrayBuffer();
    avanzamento(++fatti, FILE_OFFLINE.length);
  }
}
