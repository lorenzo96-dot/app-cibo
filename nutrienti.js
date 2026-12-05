// Tabella nutrizionale da Open Food Facts: valore assente = null («dato mancante»), mai uno 0 inventato.
const CAMPI = [
  ['energia_kcal', 'energy-kcal'], ['energia_kj', 'energy-kj'], ['grassi', 'fat'], ['saturi', 'saturated-fat'],
  ['carboidrati', 'carbohydrates'], ['zuccheri', 'sugars'], ['fibre', 'fiber'], ['proteine', 'proteins'], ['sale', 'salt'], ['frutta', 'fruits-vegetables-legumes-estimate-from-ingredients']
];
// D1431: solo numeri veri o testi numerici («3,5» ok); spazi, booleani e liste sono dato mancante, mai 0.
const numero = v => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const t = v.trim().replace(',', '.');
  return /^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(t) ? Number(t) : null;
};
export function estraiNutrienti(p) {
  const n = p?.nutriments ?? {};
  const per100 = {}, serv = {};
  let haPorzione = false;
  for (const [k, off] of CAMPI) {
    per100[k] = numero(n[`${off}_100g`]);
    serv[k] = numero(n[`${off}_serving`]);
    if (serv[k] !== null) haPorzione = true;
  }
  const etichetta = String(p?.serving_size ?? '').trim();
  return { per100, porzione: haPorzione ? { etichetta, valori: serv } : null };
}
const fmt = (v, unita) => v === null || v === undefined ? 'dato mancante' : `${String(Math.round(v * 100) / 100).replace('.', ',')} ${unita}`;
const RIGHE = [
  ['Energia', 'energia_kcal', 'kcal'], ['Grassi', 'grassi', 'g'], ['di cui saturi', 'saturi', 'g'], ['Carboidrati', 'carboidrati', 'g'],
  ['di cui zuccheri', 'zuccheri', 'g'], ['Fibre', 'fibre', 'g'], ['Proteine', 'proteine', 'g'], ['Sale', 'sale', 'g']
];
export function righeTabella(n) {
  const ha = n?.porzione;
  return RIGHE.map(([nome, k, u]) => ({
    nome,
    per100: fmt(n?.per100?.[k] ?? null, u),
    porzione: ha ? fmt(ha.valori[k] ?? null, u) : null
  }));
}
export const haNutrienti = n => !!n && Object.values(n.per100 ?? {}).some(v => v !== null);

// Fase 15: tabella copiata a mano dalle foto. La lettura automatica non ha superato la prova (02/12/2026): non c'è.
// Campo lasciato vuoto = dato mancante (mai zero, mai stima).
export const CAMPI_TABELLA = [
  ['energia_kcal', 'Energia', 'kcal'], ['grassi', 'Grassi', 'g'], ['saturi', 'di cui saturi', 'g'], ['carboidrati', 'Carboidrati', 'g'],
  ['zuccheri', 'di cui zuccheri', 'g'], ['fibre', 'Fibre', 'g'], ['proteine', 'Proteine', 'g'], ['sale', 'Sale', 'g']
];
const c_e = v => v !== null && v !== undefined && Number.isFinite(v);
// Controlli di coerenza: sono avvisi, non correggono nulla.
export function controllaTabella(v) {
  const a = [];
  if (c_e(v.zuccheri) && c_e(v.carboidrati) && v.zuccheri > v.carboidrati) a.push('Gli zuccheri sono più dei carboidrati: controlla i due numeri.');
  if (c_e(v.saturi) && c_e(v.grassi) && v.saturi > v.grassi) a.push('I grassi saturi sono più dei grassi totali: controlla i due numeri.');
  if (c_e(v.energia_kcal) && (v.energia_kcal > 900 || v.energia_kcal < 0)) a.push('Le kcal per 100 non possono superare 900: controlla il numero.');
  for (const k of ['grassi', 'saturi', 'carboidrati', 'zuccheri', 'fibre', 'proteine', 'sale']) if (c_e(v[k]) && (v[k] > 100 || v[k] < 0)) { a.push('Un valore è fuori da 0-100 g: controlla.'); break; }
  if (c_e(v.grassi) && c_e(v.carboidrati) && c_e(v.proteine)) {
    const somma = v.grassi + v.carboidrati + v.proteine + (v.fibre ?? 0) + (v.sale ?? 0);
    if (somma > 105) a.push('La somma dei valori supera 100 g: controlla i numeri.');
    const attese = 9 * v.grassi + 4 * v.carboidrati + 4 * v.proteine + 2 * (v.fibre ?? 0);
    if (c_e(v.energia_kcal) && Math.abs(attese - v.energia_kcal) > Math.max(40, 0.2 * v.energia_kcal)) a.push('Le kcal non tornano con grassi, carboidrati e proteine: controlla i numeri.');
  }
  return a;
}
