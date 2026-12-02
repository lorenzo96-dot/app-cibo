// Fase 12 (D1332): Nutri-Score calcolato dalla tabella con l'algoritmo 2023 (alimenti generali). Criteri C1-C2: work/app-cibo-fase12-20261202/CRITERI.md.
// Bevande, grassi/oli/noci, formaggi, carni rosse: regola propria non implementata, quindi NESSUN grado (mai la regola generale).
const SOGLIE = {
  energia: [335, 670, 1005, 1340, 1675, 2010, 2345, 2680, 3015, 3350],
  zuccheri: [3.4, 6.8, 10, 14, 17, 20, 24, 27, 31, 34, 37, 41, 44, 48, 51],
  saturi: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  sale: [0.2, 0.4, 0.6, 0.8, 1, 1.2, 1.4, 1.6, 1.8, 2, 2.2, 2.4, 2.6, 2.8, 3, 3.2, 3.4, 3.6, 3.8, 4],
  proteine: [2.4, 4.8, 7.2, 9.6, 12, 14, 17],
  fibre: [3, 4.1, 5.2, 6.3, 7.4],
  frutta: []
};
const punti = (v, soglie) => soglie.filter(s => v > s).length;
const puntiFrutta = p => (p > 80 ? 5 : p > 60 ? 2 : p > 40 ? 1 : 0);
const CATEGORIE_SPECIALI = {
  bevanda: ['en:beverages', 'en:waters', 'en:milks', 'en:dairy-drinks', 'en:plant-based-milk-alternatives', 'en:fruit-juices', 'en:sodas', 'en:drinkable-yogurts', 'en:beverages-and-beverages-preparations', 'en:instant-beverages', 'en:coffees', 'en:teas', 'en:infusions'],
  grassi: ['en:fats', 'en:oils', 'en:vegetable-oils', 'en:olive-oils', 'en:butters', 'en:margarines', 'en:creams', 'en:nuts', 'en:seeds', 'en:nut-butters', 'en:peanut-butters', 'en:dried-nuts', 'en:oilseeds', 'en:tree-nuts', 'en:mayonnaises', 'en:spreadable-fats', 'en:fats-and-oils', 'en:cooking-fats'],
  formaggio: ['en:cheeses', 'en:cheese'],
  carne_rossa: ['en:meats', 'en:red-meats', 'en:beef', 'en:pork', 'en:lamb', 'en:charcuterie', 'en:cured-meats', 'en:salamis', 'en:hams', 'en:sausages', 'en:meat-based-products', 'en:prepared-meats', 'en:processed-meats', 'en:delicatessen-meats', 'en:cold-cuts']
};
// D1419 (155 A): categorie tra cui Lorenzo sceglie per un prodotto fuori banca dati. Sono le sole che cambiano il calcolo di questo codice:
// «generico» calcola il grado; le altre quattro hanno regola propria non implementata, quindi nessun grado, con il motivo.
export const CATEGORIE_SCELTE = [
  { id: 'generico', nome: 'Alimento generico (non bevanda, grasso, formaggio o carne rossa)', tag: 'en:foods' },
  { id: 'bevanda', nome: 'Bevanda', tag: 'en:beverages' },
  { id: 'grassi', nome: 'Grassi, oli, frutta secca e semi', tag: 'en:fats' },
  { id: 'formaggio', nome: 'Formaggio', tag: 'en:cheeses' },
  { id: 'carne_rossa', nome: 'Carne rossa e salumi', tag: 'en:meats' }
];
export const tagDaCategoriaScelta = id => CATEGORIE_SCELTE.find(c => c.id === id)?.tag ?? null;
export function categoriaSpeciale(tags) {
  const t = new Set(Array.isArray(tags) ? tags : []);
  for (const [nome, lista] of Object.entries(CATEGORIE_SPECIALI)) if (lista.some(x => t.has(x))) return nome;
  return '';
}
const num = v => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v))) ? null : Number(v);
const lettera = s => (s <= 0 ? 'A' : s <= 2 ? 'B' : s <= 10 ? 'C' : s <= 18 ? 'D' : 'E');
function punteggio(v, fruttaPct) {
  const neg = punti(v.energia, SOGLIE.energia) + punti(v.zuccheri, SOGLIE.zuccheri) + punti(v.saturi, SOGLIE.saturi) + punti(v.sale, SOGLIE.sale);
  const pf = puntiFrutta(fruttaPct);
  const pp = punti(v.proteine, SOGLIE.proteine);
  const pfi = punti(v.fibre, SOGLIE.fibre);
  const proteine = neg < 11 || pf === 5 ? pp : 0;
  return neg - (proteine + pfi + pf);
}
// v: valori per 100 g {energia_kj, saturi, zuccheri, sale, fibre, proteine, frutta (% o null)}; tags: categorie OFF.
// Ritorna {grado, calcolato:true} oppure {grado:null, motivo}. Mai un grado se manca un valore o la categoria non è sicura.
export function calcolaNutriscore(v, tags) {
  if (!Array.isArray(tags) || !tags.length) return { grado: null, motivo: 'categoria sconosciuta' };
  const speciale = categoriaSpeciale(tags);
  if (speciale) return { grado: null, motivo: `categoria con regola propria (${speciale})` };
  const x = { energia: num(v?.energia_kj), saturi: num(v?.saturi), zuccheri: num(v?.zuccheri), sale: num(v?.sale), fibre: num(v?.fibre), proteine: num(v?.proteine) };
  const mancanti = Object.entries(x).filter(([, val]) => val === null).map(([k]) => k);
  if (mancanti.length) return { grado: null, motivo: `valori mancanti: ${mancanti.join(', ')}` };
  const frutta = num(v?.frutta);
  // Scelta di Lorenzo (Per te 113 = B, 02/12/2026): frutta/verdura/legumi non nota = 0%, come fa Open Food Facts; il grado resta marcato «calcolato».
  const a = lettera(punteggio(x, frutta ?? 0));
  return { grado: a, calcolato: true };
}
// Dalla scheda di Open Food Facts (`nutriments`): energia in kJ (da kcal se manca).
export function valoriDaNutrienti(n) {
  const kj = num(n?.['energy-kj_100g']) ?? (num(n?.['energy-kcal_100g']) !== null ? num(n['energy-kcal_100g']) * 4.184 : null);
  return { energia_kj: kj, saturi: num(n?.['saturated-fat_100g']), zuccheri: num(n?.['sugars_100g']), sale: num(n?.['salt_100g']) ?? (num(n?.['sodium_100g']) !== null ? num(n['sodium_100g']) * 2.5 : null), fibre: num(n?.['fiber_100g']), proteine: num(n?.['proteins_100g']), frutta: num(n?.['fruits-vegetables-legumes-estimate-from-ingredients_100g']) ?? num(n?.['fruits-vegetables-nuts-estimate-from-ingredients_100g']) };
}
