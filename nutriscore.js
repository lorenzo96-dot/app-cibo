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

// ---- D1424 (158 A): calcolo ufficiale 2023 per bevande, formaggi, grassi/oli/frutta secca/semi, carne rossa e salumi ----
// Fonte letta (02/12/2026): codice pubblico di Open Food Facts, github.com/openfoodfacts/openfoodfacts-server (repository pubblico),
//   lib/ProductOpener/Nutriscore.pm (compute_nutriscore_score_2023, compute_nutriscore_grade_2023, soglie points_thresholds_2023; ultimo commit letto 9cc31a9, 23/10/2026)
//   lib/ProductOpener/Food.pm (compute_nutriscore_data: energy_from_saturated_fat = grassi saturi x 37, saturated_fat_ratio = saturi / grassi x 100; is_cheese, is_red_meat_product, is_fat_oil_nuts_seeds)
//   taxonomies/additives.txt (proprietà non_nutritive_sweetener:en:yes: E950, E951, E952, E954, E955, E957, E959, E960 e derivati, E961, E962, E969).
// Algoritmo di Santé publique France (aggiornamento 2022/2023), come lo applica quel codice; il documento ufficiale non è stato letto direttamente.
const SOGLIE_BEV = {
  energia: [30, 90, 150, 210, 240, 270, 300, 330, 360, 390],
  zuccheri: [0.5, 2, 3.5, 5, 6, 7, 8, 9, 10, 11],
  proteine: [1.2, 1.5, 1.8, 2.1, 2.4, 2.7, 3.0],
  frutta: [40, 40, 60, 60, 80, 80]
};
const SOGLIE_GRASSI = {
  energia_saturi: [120, 240, 360, 480, 600, 720, 840, 960, 1080, 1200],
  rapporto_saturi: [10, 16, 22, 28, 34, 40, 46, 52, 58, 64] // soglie con «>=», le altre con «>»
};
const SOGLIE_FRUTTA = [40, 60, 80, 80, 80];
const lettera5 = (s, lim) => (s <= lim[0] ? 'A' : s <= lim[1] ? 'B' : s <= lim[2] ? 'C' : s <= lim[3] ? 'D' : 'E');
export const GRADI_PER_CATEGORIA = {
  bevanda: s => (s <= 2 ? 'B' : s <= 6 ? 'C' : s <= 9 ? 'D' : 'E'), // l'acqua di sorgente (A) ha una regola per categoria che qui non si può sapere
  grassi: s => lettera5(s, [-6, 2, 10, 18]),
  generico: s => lettera5(s, [0, 2, 10, 18])
};
// Dolcificanti non nutritivi (taxonomy additives di Open Food Facts): numeri E e nomi in italiano, inglese, francese, spagnolo, tedesco.
// La stevia conta solo come estratto o glicosidi steviolici (E960): le foglie di stevia in una tisana sono un ingrediente, non l'additivo.
const RE_DOLCIFICANTI = /\be\s?-?(950|951|952|954|955|957|959|960[a-e]?|961|962|969)\b|acesulfam|aspartam|ciclamat|cyclamat|ciclam|saccarin|saccharin|sacarin|sucralos|sucralose|taumatin|thaumatin|neoesperidin|neohesperidin|glicosidi steviolici|steviol|(?:estratt[oi] di|extract of|extrait de|extracto de|extrakt)\s+stevia|stevia\s+(?:extract|rebaudiana)|stevia\s+leaf\s+extract|rebaudiosid|neotam|advantam/i;
// Ritorna il numero di dolcificanti non nutritivi trovati negli ingredienti, oppure null se gli ingredienti mancano (allora niente voto).
export function contaDolcificanti(ingredienti) {
  const t = String(ingredienti ?? '').trim(); if (!t) return null;
  const r = t.normalize('NFD').replace(/[̀-ͯ]/g, '').match(new RegExp(RE_DOLCIFICANTI.source, 'gi'));
  return r ? new Set(r.map(x => x.toLowerCase().replace(/[\s-]/g, ''))).size : 0;
}
// Frutta, verdura o legumi (succo, purea, polpa...) tra gli ingredienti: per le bevande la percentuale conta fino a 6 punti e l'app non la conosce.
const RE_FRUTTA = /succo|succhi|juice|jus|zumo|saft|purea|puree|polpa|pulp|frutta|fruit|verdur|vegetable|legum|concentrat/i;
export const haFruttaOVerdura = ingredienti => RE_FRUTTA.test(String(ingredienti ?? '').normalize('NFD').replace(/[̀-ͯ]/g, ''));
// v: {energia_kj, grassi, saturi, zuccheri, sale, fibre, proteine, frutta, dolcificanti}; id: bevanda | grassi | formaggio | carne_rossa | generico.
export function calcolaNutriscoreCategoria(v, id) {
  const base = { saturi: num(v?.saturi), zuccheri: num(v?.zuccheri), sale: num(v?.sale), fibre: num(v?.fibre), proteine: num(v?.proteine) };
  const energia = num(v?.energia_kj), grassi = num(v?.grassi);
  const frutta = num(v?.frutta) ?? 0; // Per te 113 = B: frutta/verdura/legumi non nota = 0%
  const manca = x => ({ grado: null, motivo: `valori mancanti: ${x.join(', ')}` });
  if (id === 'generico' || id === 'formaggio' || id === 'carne_rossa') {
    const m = Object.entries({ ...base, energia }).filter(([, a]) => a === null).map(([k]) => k); if (m.length) return manca(m);
    const neg = punti(energia, SOGLIE.energia) + punti(base.zuccheri, SOGLIE.zuccheri) + punti(base.saturi, SOGLIE.saturi) + punti(base.sale, SOGLIE.sale);
    let pp = punti(base.proteine, SOGLIE.proteine);
    if (id === 'carne_rossa' && pp > 2) pp = 2;
    const conta = id === 'formaggio' || neg < 11;
    const s = neg - ((conta ? pp : 0) + punti(base.fibre, SOGLIE.fibre) + punti(frutta, SOGLIE_FRUTTA));
    return { grado: lettera(s), calcolato: true, punteggio: s };
  }
  if (id === 'bevanda') {
    const dol = v?.dolcificanti === null || v?.dolcificanti === undefined ? null : Number(v.dolcificanti);
    const m = Object.entries({ ...base, energia }).filter(([, a]) => a === null).map(([k]) => k);
    if (dol === null || !Number.isFinite(dol)) m.push('dolcificanti (servono gli ingredienti)');
    if (m.length) return manca(m);
    // D1424: 113 B (frutta non nota = 0%) vale per i cibi; in una bevanda con succo o frutta lo 0% è quasi certamente falso (prova: 4 differenze su 5 erano succhi o puree), quindi nessun voto.
    if (num(v?.frutta) === null && v?.conFrutta) return { grado: null, motivo: 'ci sono succo o frutta tra gli ingredienti e la percentuale non è nota: non la stimo, quindi nessun voto' };
    if (energia === 0 && base.zuccheri === 0 && base.saturi === 0 && base.proteine === 0 && dol === 0) return { grado: null, motivo: 'potrebbe essere acqua, che ha una regola a parte: nessun voto' };
    const neg = punti(energia, SOGLIE_BEV.energia) + punti(base.zuccheri, SOGLIE_BEV.zuccheri) + punti(base.saturi, SOGLIE.saturi) + punti(base.sale, SOGLIE.sale) + (dol > 0 ? 4 : 0);
    const s = neg - (punti(base.proteine, SOGLIE_BEV.proteine) + punti(base.fibre, SOGLIE.fibre) + punti(frutta, SOGLIE_BEV.frutta));
    return { grado: GRADI_PER_CATEGORIA.bevanda(s), calcolato: true, punteggio: s };
  }
  if (id === 'grassi') {
    const m = Object.entries({ ...base, grassi }).filter(([, a]) => a === null).map(([k]) => k); if (m.length) return manca(m);
    const rapporto = base.saturi > 0 ? base.saturi / (grassi <= 0 ? base.saturi : grassi) * 100 : 0;
    const rapp1 = Math.round(rapporto * 10) / 10; // Open Food Facts arrotonda a 1 decimale
    const neg = punti(base.saturi * 37, SOGLIE_GRASSI.energia_saturi) + punti(base.zuccheri, SOGLIE.zuccheri) + SOGLIE_GRASSI.rapporto_saturi.filter(t => rapp1 >= t).length + punti(base.sale, SOGLIE.sale);
    const conta = neg < 7;
    const s = neg - ((conta ? punti(base.proteine, SOGLIE.proteine) : 0) + punti(base.fibre, SOGLIE.fibre) + punti(frutta, SOGLIE_FRUTTA));
    return { grado: GRADI_PER_CATEGORIA.grassi(s), calcolato: true, punteggio: s };
  }
  return { grado: null, motivo: 'categoria non riconosciuta' };
}
