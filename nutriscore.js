// Fase 12 (D1332): Nutri-Score calcolato dalla tabella con l'algoritmo 2023 (alimenti generali). Criteri C1-C2: work/app-cibo-fase12-20261202/CRITERI.md.
// Bevande, grassi/oli/noci, formaggi, carni rosse hanno regole proprie (calcolaNutriscoreCategoria, più sotto), usate quando la categoria la sceglie Lorenzo o è una bevanda;
// calcolaNutriscore (qui) dà il grado solo ai generici: per le categorie speciali della banca dati non applica mai la regola generale.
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
// D1419 (155 A), D1424: categorie tra cui Lorenzo sceglie per un prodotto senza categoria. Sono le sole che cambiano il calcolo di questo codice:
// ognuna delle cinque ha la sua regola di calcolo.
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
// D1431 (parere Codex): un numero è valido solo se è un numero finito o un testo numerico non vuoto («3,5» ok); spazi, booleani, liste e testi sono «non valido», mai zero.
const num = v => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const t = v.trim().replace(',', '.');
  return /^[+-]?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
};
const assente = v => v === null || v === undefined || v === ''; // solo il vuoto vero: uno spazio è un dato non valido
// kcal -> kJ; un valore non numerico (spazio, false...) resta com'è, così il calcolo lo rifiuta invece di leggerlo come 0.
export const kcalAKj = k => (assente(k) ? null : num(k) === null ? k : num(k) * 4.184);
const lettera = s => (s <= 0 ? 'A' : s <= 2 ? 'B' : s <= 10 ? 'C' : s <= 18 ? 'D' : 'E');
// Intervalli possibili per 100 g (energia: il grasso puro è circa 3700 kJ).
const MAX_VALORE = { energia_kj: 4000, grassi: 100, saturi: 100, carboidrati: 100, zuccheri: 100, sale: 100, fibre: 100, proteine: 100, frutta: 100 };
const NOME_VALORE = { energia_kj: 'energia' };
// UN SOLO punto d'ingresso dei valori: ritorna {x} oppure {errore: {grado:null, motivo}}. richiesti: obbligatori; opzionali: se presenti devono essere validi (mancanti = nessun problema).
function leggiValori(v, richiesti, opzionali) {
  const x = {}, mancanti = [], non_validi = [];
  for (const k of [...richiesti, ...opzionali]) {
    const grezzo = v?.[k];
    if (assente(grezzo)) { if (richiesti.includes(k)) mancanti.push(NOME_VALORE[k] ?? k); continue; }
    const n = num(grezzo);
    if (n === null || n < 0 || n > MAX_VALORE[k]) non_validi.push(NOME_VALORE[k] ?? k); else x[k] = n;
  }
  if (mancanti.length) return { errore: { grado: null, motivo: `valori mancanti: ${mancanti.join(', ')}` } };
  if (non_validi.length) return { errore: { grado: null, motivo: `valori non validi o impossibili (negativi, oltre il massimo, non numeri): ${non_validi.join(', ')}` } };
  if (x.grassi !== undefined && x.saturi > x.grassi) return { errore: { grado: null, motivo: `dato incoerente: grassi saturi (${x.saturi}) oltre i grassi totali (${x.grassi})` } };
  if (x.carboidrati !== undefined && x.zuccheri > x.carboidrati) return { errore: { grado: null, motivo: `dato incoerente: zuccheri (${x.zuccheri}) oltre i carboidrati (${x.carboidrati})` } };
  return { x };
}
// v: valori per 100 g {energia_kj, saturi, zuccheri, sale, fibre, proteine, frutta (% o null)}; tags: categorie OFF.
// Ritorna {grado, calcolato:true} oppure {grado:null, motivo}. Mai un grado se manca un valore o la categoria non è sicura.
// D1431: nessun calcolo proprio: il generico passa dallo stesso calcolo delle altre categorie (calcolaNutriscoreCategoria).
export function calcolaNutriscore(v, tags) {
  if (!Array.isArray(tags) || !tags.length) return { grado: null, motivo: 'categoria sconosciuta' };
  const speciale = categoriaSpeciale(tags);
  if (speciale) return { grado: null, motivo: `categoria con regola propria (${speciale})` };
  const r = calcolaNutriscoreCategoria(v, 'generico');
  return r.grado ? { grado: r.grado, calcolato: true } : r;
}
// Dalla scheda di Open Food Facts (`nutriments`): energia in kJ (da kcal se manca). D1431: la quota di frutta/verdura/legumi è SOLO il campo 2023 (fruits-vegetables-legumes-estimate-from-ingredients_100g);
// il vecchio campo frutta/verdura/noci (2021) non è la quota dell'algoritmo 2023 e non si usa.
export function valoriDaNutrienti(n) {
  const kj = num(n?.['energy-kj_100g']) ?? (num(n?.['energy-kcal_100g']) !== null ? num(n['energy-kcal_100g']) * 4.184 : null);
  return { energia_kj: kj, grassi: num(n?.['fat_100g']), saturi: num(n?.['saturated-fat_100g']), carboidrati: num(n?.['carbohydrates_100g']), zuccheri: num(n?.['sugars_100g']), sale: num(n?.['salt_100g']) ?? (num(n?.['sodium_100g']) !== null ? num(n['sodium_100g']) * 2.5 : null), fibre: num(n?.['fiber_100g']), proteine: num(n?.['proteins_100g']), frutta: num(n?.['fruits-vegetables-legumes-estimate-from-ingredients_100g']) };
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
// D1431: testo normalizzato prima (maiuscole, accenti, spazi doppi o non separabili), così «E  950» e «e-950» valgono come «e950».
const RE_DOLCIFICANTI = /\be\s*-?\s*(950|951|952|954|955|957|959|960[a-e]?|961|962|969)\b|acesulfam|aspartam|ciclamat|cyclamat|ciclam|saccarin|saccharin|sacarin|sucralos|sucralose|taumatin|thaumatin|neoesperidin|neohesperidin|glicosidi steviolici|steviol|(?:estratt[oi] di (?:foglie di )?|extract of |extrait de |extracto de |extrakt )stevia|stevia (?:rebaudiana )?(?:leaf )?extract|rebaudiosid|neotam|advantam/g;
const RE_PAROLA_DOLCIFICANTE = /dolcificant|sweetener|edulcor|endulzante|suessstoff|sussstoff|sussungsmittel|suessungsmittel/;
const RE_FRAMMENTO = /dolcif(?!icant[ei])|edulc(?!orant)|sweeten(?!er)|endulz(?!ante)|suess(?!stoff)|suss(?!stoff|ungsmittel)/;
const RE_NO_DOLCIFICANTI = /\b(senza|sans|sin|ohne|no|without|free of|zero)\s+(?:\w+\s+)?(?:dolcificant\w*|edulcor\w*|sweeten\w*|endulz\w*)/g;
const RE_POLIOLI = /sorbitol|maltitol|xilitol|xylitol|eritritol|erythritol|mannitol|isomalt|lactitol|lactitol|\be\s*-?\s*(420|421|965|966|967|968)\b/;
const normIng = t => String(t ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ß/g, 'ss').replace(/\s+/g, ' ').replace(/\be ?-? ?(\d{3,4}[a-e]?)\b/g, 'e$1').trim();
// Ingredienti leggibili e completi? Euristica: niente caratteri da OCR rotto, parole miste lettere e cifre (salvo E+numero), parentesi chiuse, testo non troncato.
function ingredientiLeggibili(n) {
  if (n.length < 3) return false;
  if (/[#~|^@$<>\\?!{}¬�]/.test(n)) return false;
  if (/(?:\.\.\.|…|[:(\[\-–/])$/.test(n)) return false;
  const apri = (n.match(/[(\[]/g) || []).length, chiudi = (n.match(/[)\]]/g) || []).length;
  if (apri !== chiudi) return false;
  for (const w of n.split(/[^a-z0-9]+/)) if (w.length >= 4 && /[a-z]/.test(w) && /\d/.test(w) && !/^e\d{3,4}[a-e]?$/.test(w)) return false;
  return true;
}
// Ultima parola che è l'inizio tagliato di un dolcificante (OCR o testo troncato: «sucralo», «aspart»).
const NOMI_DOLCIFICANTI = ['sucralosio', 'sucralose', 'aspartame', 'acesulfame', 'saccarina', 'saccharin', 'sacarina', 'ciclamato', 'cyclamate', 'taumatina', 'neotame', 'advantame'];
const NOMI_COMPLETI = new Set(['aspartam', 'acesulfam', 'saccharin', 'cyclamat', 'taumatin', 'neotam', 'advantam', 'sucralose', 'aspartame', 'acesulfame']);
const nomeTagliato = n => { const w = n.replace(/[^a-z0-9]+$/, '').split(/[^a-z0-9]+/).pop() ?? ''; return w.length >= 5 && !NOMI_COMPLETI.has(w) && NOMI_DOLCIFICANTI.some(d => d.startsWith(w) && d !== w); };
// {n, motivo}: n = numero di dolcificanti non nutritivi trovati; n null (con motivo) se gli ingredienti mancano, sono illeggibili/incompleti o nominano «dolcificanti» senza dire quali: mai 0 per assenza di riconoscimento.
export function analizzaDolcificanti(ingredienti) {
  const n = normIng(ingredienti);
  if (!n) return { n: null, motivo: 'ingredienti mancanti' };
  if (!ingredientiLeggibili(n)) return { n: null, motivo: 'ingredienti illeggibili o incompleti' };
  if (nomeTagliato(n)) return { n: null, motivo: 'ingredienti incompleti (nome di dolcificante tagliato)' };
  const r = n.match(RE_DOLCIFICANTI);
  const senza = n.replace(RE_NO_DOLCIFICANTI, ' ');
  if (!r && RE_FRAMMENTO.test(senza)) return { n: null, motivo: 'ingredienti incompleti (parola «dolcificante» tagliata)' };
  if (r) return { n: new Set(r.map(x => x.replace(/[\s-]/g, ''))).size };
  if (RE_PAROLA_DOLCIFICANTE.test(senza) && !RE_POLIOLI.test(senza)) return { n: null, motivo: 'ingredienti con «dolcificanti» senza il nome: non so se sono non nutritivi' };
  return { n: 0 };
}
export const contaDolcificanti = ingredienti => analizzaDolcificanti(ingredienti).n;
// Frutta, verdura o legumi (succo, purea, polpa...) tra gli ingredienti: per le bevande la percentuale conta fino a 6 punti e l'app non la conosce.
const RE_FRUTTA = /succo|succhi|juice|jus|zumo|saft|purea|puree|polpa|pulp|frutta|fruit|verdur|vegetable|legum|concentrat/i;
export const haFruttaOVerdura = ingredienti => RE_FRUTTA.test(String(ingredienti ?? '').normalize('NFD').replace(/[̀-ͯ]/g, ''));
// v: {energia_kj, grassi, carboidrati, saturi, zuccheri, sale, fibre, proteine, frutta, dolcificanti, dolcificanti_motivo}; id: bevanda | grassi | formaggio | carne_rossa | generico.
// D1431: unico calcolo del punteggio per tutte le categorie. Proteine (Nutriscore.pm 2023): sempre nelle bevande e nei formaggi; con negativi < 11 per generico e carne rossa; con negativi < 7 per i grassi. Nessuna eccezione per la frutta.
export function calcolaNutriscoreCategoria(v, id) {
  const comuni = ['saturi', 'zuccheri', 'sale', 'fibre', 'proteine'];
  const richiesti = id === 'grassi' ? [...comuni, 'grassi'] : ['energia_kj', ...comuni];
  const opzionali = ['frutta', ...(id === 'grassi' ? [] : ['grassi']), 'carboidrati'];
  if (!['generico', 'formaggio', 'carne_rossa', 'bevanda', 'grassi'].includes(id)) return { grado: null, motivo: 'categoria non riconosciuta' };
  const l = leggiValori(v, richiesti, opzionali);
  if (l.errore) return l.errore;
  const x = l.x, frutta = x.frutta ?? 0; // Per te 113 = B: frutta/verdura/legumi non nota = 0%
  if (id === 'bevanda') {
    const dol = assente(v?.dolcificanti) ? null : num(v.dolcificanti);
    if (dol === null || !Number.isInteger(dol) || dol < 0) return { grado: null, motivo: `valori mancanti: dolcificanti (${v?.dolcificanti_motivo ?? 'servono gli ingredienti'})` };
    // 162 B (Lorenzo, 02/12/2026): frutta non nota nelle bevande = 0% e voto «calcolato», come 113 B (prima: nessun voto se c'erano succo o frutta).
    if (x.energia_kj === 0 && x.zuccheri === 0 && x.saturi === 0 && x.proteine === 0 && dol === 0) return { grado: null, motivo: 'potrebbe essere acqua, che ha una regola a parte: nessun voto' };
    const neg = punti(x.energia_kj, SOGLIE_BEV.energia) + punti(x.zuccheri, SOGLIE_BEV.zuccheri) + punti(x.saturi, SOGLIE.saturi) + punti(x.sale, SOGLIE.sale) + (dol > 0 ? 4 : 0);
    const s = neg - (punti(x.proteine, SOGLIE_BEV.proteine) + punti(x.fibre, SOGLIE.fibre) + punti(frutta, SOGLIE_BEV.frutta));
    return { grado: GRADI_PER_CATEGORIA.bevanda(s), calcolato: true, punteggio: s };
  }
  if (id === 'grassi') {
    const rapporto = x.saturi > 0 ? x.saturi / x.grassi * 100 : 0; // grassi > 0 garantito: saturi > 0 con grassi 0 è già «dato incoerente»
    const rapp1 = Math.round(rapporto * 10) / 10; // Open Food Facts arrotonda a 1 decimale
    const neg = punti(x.saturi * 37, SOGLIE_GRASSI.energia_saturi) + punti(x.zuccheri, SOGLIE.zuccheri) + SOGLIE_GRASSI.rapporto_saturi.filter(t => rapp1 >= t).length + punti(x.sale, SOGLIE.sale);
    const s = neg - ((neg < 7 ? punti(x.proteine, SOGLIE.proteine) : 0) + punti(x.fibre, SOGLIE.fibre) + punti(frutta, SOGLIE_FRUTTA));
    return { grado: GRADI_PER_CATEGORIA.grassi(s), calcolato: true, punteggio: s };
  }
  const neg = punti(x.energia_kj, SOGLIE.energia) + punti(x.zuccheri, SOGLIE.zuccheri) + punti(x.saturi, SOGLIE.saturi) + punti(x.sale, SOGLIE.sale);
  let pp = punti(x.proteine, SOGLIE.proteine);
  if (id === 'carne_rossa' && pp > 2) pp = 2;
  const conta = id === 'formaggio' || neg < 11;
  const s = neg - ((conta ? pp : 0) + punti(x.fibre, SOGLIE.fibre) + punti(frutta, SOGLIE_FRUTTA));
  return { grado: lettera(s), calcolato: true, punteggio: s };
}
