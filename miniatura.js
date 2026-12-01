// Miniatura salvata nell'archivio: così la foto si vede anche senza internet.
export const puoEssereSalvata = url => typeof url === 'string' && /^data:image\/jpeg;base64,/.test(url) && url.length <= 20000;
export async function creaMiniatura(urlFoto, lato = 96) {
  try {
    const risposta = await fetch(urlFoto, { referrerPolicy: 'no-referrer' });
    if (!risposta.ok) return '';
    const bitmap = await createImageBitmap(await risposta.blob());
    const scala = Math.min(1, lato / Math.max(bitmap.width, bitmap.height));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bitmap.width * scala)); c.height = Math.max(1, Math.round(bitmap.height * scala));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bitmap, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', 0.7);
    return puoEssereSalvata(url) ? url : '';
  } catch { return ''; }
}
