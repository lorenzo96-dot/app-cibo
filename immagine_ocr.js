// Preparazione della foto prima della lettura: funzioni pure sui pixel (provabili senza browser).
export function inGrigi(rgba) {
  const g = new Uint8ClampedArray(rgba.length / 4);
  for (let i = 0; i < g.length; i++) g[i] = (rgba[i * 4] * 299 + rgba[i * 4 + 1] * 587 + rgba[i * 4 + 2] * 114) / 1000;
  return g;
}
// Allarga il contrasto fra il 2° e il 98° percentile.
export function stira(g) {
  const h = new Array(256).fill(0); for (const v of g) h[v]++;
  const soglia = q => { let s = 0; for (let v = 0; v < 256; v++) { s += h[v]; if (s >= q * g.length) return v; } return 255; };
  const lo = soglia(0.02), hi = soglia(0.98); if (hi - lo < 10) return g;
  return g.map(v => (v - lo) * 255 / (hi - lo));
}
// Contrasto adattivo: ogni punto è confrontato con la media dei dintorni (luce non uniforme, riflessi).
export function adattivo(g, w, h, lato = 31, forza = 2.2) {
  const W = w + 1, S = new Float64Array(W * (h + 1)), Q = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) { let s = 0, q = 0; for (let x = 0; x < w; x++) { const v = g[y * w + x]; s += v; q += v * v; S[(y + 1) * W + x + 1] = S[y * W + x + 1] + s; Q[(y + 1) * W + x + 1] = Q[y * W + x + 1] + q; } }
  const r = lato >> 1, out = new Uint8ClampedArray(g.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1), n = (x1 - x0) * (y1 - y0);
    const som = M => M[y1 * W + x1] - M[y0 * W + x1] - M[y1 * W + x0] + M[y0 * W + x0];
    const media = som(S) / n, dev = Math.sqrt(Math.max(0, som(Q) / n - media * media));
    out[y * w + x] = 128 + (g[y * w + x] - media) * 128 / (forza * Math.max(dev, 12));
  }
  return out;
}
// Scritte chiare su fondo scuro: si invertono (il lettore preferisce nero su bianco).
export function daInvertire(g) { const o = [...g.filter((_, i) => i % 7 === 0)].sort((a, b) => a - b); const med = o[o.length >> 1]; const media = o.reduce((s, v) => s + v, 0) / o.length; return media > med + 6 && med < 170; }
// Misure di lavoro: ingrandisce i ritagli piccoli, riduce le foto enormi. rect = [x, y, w, h] fra 0 e 1.
export function misure(W, H, rect, rotazione, scala) {
  const gira = rotazione % 180 !== 0; const lw = gira ? H : W, lh = gira ? W : H;
  const [x, y, w, h] = rect ?? [0, 0, 1, 1];
  const sx = Math.round(x * lw), sy = Math.round(y * lh), sw = Math.max(1, Math.round(w * lw)), sh = Math.max(1, Math.round(h * lh));
  let k = 1;
  if (scala) { if (sw < scala.minimo) k = Math.min(scala.fattore, scala.minimo / sw); k = Math.min(k, scala.massimo / Math.max(sw, sh)); }
  return { lw, lh, sx, sy, sw, sh, w: Math.max(1, Math.round(sw * k)), h: Math.max(1, Math.round(sh * k)) };
}
