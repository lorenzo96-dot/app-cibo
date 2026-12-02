// Tabella nutrizionale da Open Food Facts: valore assente = null («dato mancante»), mai uno 0 inventato.
const CAMPI = [
  ['energia_kcal', 'energy-kcal'], ['energia_kj', 'energy-kj'], ['grassi', 'fat'], ['saturi', 'saturated-fat'],
  ['carboidrati', 'carbohydrates'], ['zuccheri', 'sugars'], ['fibre', 'fiber'], ['proteine', 'proteins'], ['sale', 'salt'], ['frutta', 'fruits-vegetables-legumes-estimate-from-ingredients']
];
const numero = v => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v))) ? null : Number(v);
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
