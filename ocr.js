import { inGrigi, stira, adattivo, daInvertire, misure } from './immagine_ocr.js';
import { tagliaIngredienti, pulisciTesto, paroleIncerte } from './testo_ocr.js';

// Scelte misurate il 02/12/2026 su foto vere (fase 15): due letture con preparazioni diverse,
// vince quella di cui il lettore è più sicuro.
export const LETTURE = [{ scala: null, contrasto: 'adattivo', psm: '3' }, { scala: { minimo: 1600, fattore: 3, massimo: 2600 }, contrasto: 'no', psm: '6' }];

function caricaScript(src) {
  return new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = no;
    document.head.appendChild(s);
  });
}

// Foto raddrizzata (dati della fotocamera), girata, ritagliata, ridimensionata e ripulita.
export async function preparaImmagine(file, o) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const rot = (((o.rotazione ?? 0) % 360) + 360) % 360;
  const m = misure(bmp.width, bmp.height, o.ritaglio, rot, o.scala);
  const c = document.createElement('canvas'); c.width = m.w; c.height = m.h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, m.w, m.h); g.imageSmoothingQuality = 'high';
  g.scale(m.w / m.sw, m.h / m.sh); g.translate(-m.sx, -m.sy);
  g.translate(m.lw / 2, m.lh / 2); g.rotate(rot * Math.PI / 180); g.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
  bmp.close?.();
  if (o.contrasto && o.contrasto !== 'no') {
    const d = g.getImageData(0, 0, m.w, m.h);
    let v = inGrigi(d.data);
    if (o.contrasto === 'stira') v = stira(v);
    if (o.contrasto === 'adattivo') v = adattivo(v, m.w, m.h, o.lato, o.forza);
    if (o.invertire && daInvertire(v)) v = v.map(x => 255 - x);
    for (let i = 0; i < v.length; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v[i]; d.data[i * 4 + 3] = 255; }
    g.putImageData(d, 0, 0);
  }
  return c;
}

// Ritorna le letture [{ testo, fiducia, parole }] oppure null se il lettore locale non c'è.
async function leggi(file, opzioni) {
  // Libreria e dati lingua sono in ./vendor (copiati da fonti ufficiali, vedi vendor/ORIGINE.txt); nessuna risorsa remota.
  if (!globalThis.Tesseract?.createWorker) {
    try { await caricaScript('./vendor/tesseract.min.js'); } catch { return null; }
  }
  if (!globalThis.Tesseract?.createWorker) return null;
  let lettore;
  try {
    lettore = await globalThis.Tesseract.createWorker('ita', 1, {
      langPath: './vendor', gzip: false, workerPath: './vendor/worker.min.js', corePath: './vendor',
      cacheMethod: 'none'
    });
    const esiti = [];
    for (const lettura of opzioni.letture ?? LETTURE) {
      const immagine = await preparaImmagine(file, { invertire: true, ...lettura, ritaglio: opzioni.ritaglio, rotazione: opzioni.rotazione });
      await lettore.setParameters({ tessedit_pageseg_mode: lettura.psm, user_defined_dpi: '300', debug_file: '/dev/null' });
      const { data } = await lettore.recognize(immagine, {}, { text: true, blocks: true });
      const parole = (data?.blocks ?? []).flatMap(b => b.paragraphs.flatMap(p => p.lines.flatMap(l => l.words)));
      esiti.push({ testo: data?.text ?? '', fiducia: data?.confidence ?? 0, parole: parole.map(w => ({ text: w.text, confidence: w.confidence })) });
    }
    return esiti;
  } catch {
    return null;
  } finally {
    await lettore?.terminate().catch(() => {});
  }
}

// Una lettura vuota (o quasi) può dirsi «sicura»: si scarta, a meno che siano tutte così.
export function scegliLettura(esiti) {
  const lettere = e => (e.testo.match(/\p{L}/gu) ?? []).length;
  const piene = esiti.filter(e => lettere(e) >= 20);
  return piene.length ? piene.reduce((a, b) => b.fiducia > a.fiducia ? b : a) : esiti.reduce((a, b) => lettere(b) > lettere(a) ? b : a);
}

// Ingredienti: ritorna { testo, incerte } oppure null. incerte = parole lette con poca sicurezza.
export async function leggiTestoFoto(file, opzioni = {}) {
  const esiti = await leggi(file, opzioni);
  if (!esiti) return null;
  const meglio = scegliLettura(esiti);
  const testo = pulisciTesto(tagliaIngredienti(meglio.testo));
  return { testo, incerte: paroleIncerte(meglio.parole, testo) };
}

