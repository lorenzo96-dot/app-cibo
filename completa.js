// Fase 12 (D1332): recupero dei dati mancanti. Nutri-Score «calcolato» dalla tabella, NOVA «stimato» dagli ingredienti. Mai se il dato c'è già da Open Food Facts.
import { calcolaNutriscore, tagDaCategoriaScelta, calcolaNutriscoreCategoria, contaDolcificanti, haFruttaOVerdura } from './nutriscore.js';
const norm = t => ` ${String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\be\s+(\d{3,4})\b/g, 'e$1').replace(/[^a-z0-9]+/g, ' ').trim()} `;
// Marcatori NOVA 4 (ingredienti industriali e additivi cosmetici) in italiano, inglese, francese, spagnolo, tedesco.
const NOVA4 = ['aroma', 'aromi', 'aromatizzant', 'flavour', 'flavor', 'arome', 'aroma natural', 'aromen', 'sciroppo di glucosio', 'sciroppo di fruttosio', 'glucosio fruttosio', 'glucose syrup', 'fructose', 'glucose fructose', 'sirop de glucose', 'jarabe de glucosa', 'glukosesirup', 'maltodestrin', 'maltodextrin', 'destrosio', 'dextrose', 'proteine isolate', 'proteine idrolizzate', 'isolat', 'hydrolys', 'idrolizzat', 'emulsionant', 'emulsifier', 'emulsifiant', 'emulgator', 'lecitin', 'lecithin', 'colorant', 'colouring', 'coloring', 'esaltator', 'flavour enhancer', 'edulcorant', 'sweetener', 'amido modificato', 'modified starch', 'amidon modifie', 'grassi vegetali', 'vegetable fat', 'oli vegetali', 'olio di palma', 'palm oil', 'palm fat', 'stabilizzant', 'addensant', 'gelificant', 'antiossidant', 'conservant', 'preservative', 'acidificant', 'regolator di acidita', 'agente di resa', 'siero di latte in polvere', 'whey powder', 'caseinat', 'polioli', 'sorbitolo', 'maltitolo', 'glucosio', 'glucose', 'fibra di', 'inulina', 'cacao magro', 'burro di cacao in polvere', 'agenti lievitanti', 'raising agent'];
const CULINARI = ['olio', 'oil', 'burro', 'butter', 'zucchero', 'sugar', 'sale', 'salt', 'miele', 'honey', 'aceto', 'vinegar', 'strutto', 'amido', 'starch', 'acqua', 'water', 'lievito', 'yeast'];
// Stima NOVA 1-4 dall'elenco ingredienti (stima semplice: può sbagliare di un livello, 3 contro 4). null se non ci sono ingredienti.
export function stimaNova(ingredienti) {
  const testo = String(ingredienti ?? '').trim(); if (!testo) return null;
  const t = norm(testo);
  if (/ e\d{3,4}[a-z]? /.test(t) && !/ e(300|330|331|332|333|334|440|460|406|407|412|415) /.test(t)) return 4;
  if (NOVA4.some(m => t.includes(` ${m}`) || (m.length > 5 && t.includes(m)))) return 4;
  const voci = testo.replace(/^\s*(ingredienti|ingredients)\s*:/i, '').split(/[,;]/).map(v => norm(v)).filter(v => v.trim());
  if (!voci.length) return null;
  const culinaria = v => CULINARI.some(c => v.includes(` ${c} `));
  if (voci.length <= 2 && !voci.some(culinaria)) return 1;
  if (voci.every(culinaria)) return 2;
  return 3;
}
const validoNS = x => /^[A-E]$/.test(String(x ?? '').toUpperCase());
const validoNova = x => /^[1-4]$/.test(String(x ?? ''));
// Completa la scheda (modifica l'oggetto). Ritorna true se qualcosa è cambiato.
// D1419: categoria per il calcolo. Quella di Open Food Facts se c'è; sennò la scelta di Lorenzo (categoria_scelta), mai una categoria presupposta.
export function tagPerCalcolo(s) {
  if (Array.isArray(s.categorie) && s.categorie.length) return { tags: s.categorie, scelta: false };
  const t = tagDaCategoriaScelta(s.categoria_scelta);
  return { tags: t ? [t] : [], scelta: !!t };
}
export function nutriscoreCalcolato(s) {
  const p = s.nutrienti?.per100; if (!p) return { grado: null, motivo: 'tabella nutrizionale mancante' };
  const { tags, scelta } = tagPerCalcolo(s);
  if (!tags.length) return { grado: null, motivo: 'categoria non scelta' };
  const energia_kj = p.energia_kj ?? (p.energia_kcal !== null && p.energia_kcal !== undefined ? p.energia_kcal * 4.184 : null);
  // D1424: con la categoria scelta da Lorenzo si applica la regola ufficiale di quella categoria (bevande, grassi, formaggi, carne rossa).
  if (scelta && s.categoria_scelta !== 'generico') return calcolaNutriscoreCategoria({ energia_kj, grassi: p.grassi, saturi: p.saturi, zuccheri: p.zuccheri, sale: p.sale, fibre: p.fibre, proteine: p.proteine, frutta: p.frutta, dolcificanti: s.categoria_scelta === 'bevanda' ? contaDolcificanti(s.ingredienti) : null, conFrutta: s.categoria_scelta === 'bevanda' && haFruttaOVerdura(s.ingredienti) }, s.categoria_scelta);
  return calcolaNutriscore({ energia_kj, saturi: p.saturi, zuccheri: p.zuccheri, sale: p.sale, fibre: p.fibre, proteine: p.proteine, frutta: p.frutta }, tags);
}
export function completaDati(s) {
  let cambiato = false;
  if (s.nutriscore_origine === 'calcolato' && !(Array.isArray(s.categorie) && s.categorie.length) && !validoNS(nutriscoreCalcolato(s).grado)) { s.nutriscore = 'non determinabile'; delete s.nutriscore_origine; cambiato = true; } // la scelta è cambiata o tolta
  if (!validoNS(s.nutriscore) && s.nutrienti?.per100) {
    const r = nutriscoreCalcolato(s);
    if (r.grado) { s.nutriscore = r.grado; s.nutriscore_origine = 'calcolato'; cambiato = true; }
  }
  if (!validoNova(s.nova)) {
    const n = stimaNova(s.ingredienti);
    if (n) { s.nova = n; s.nova_origine = 'stimato'; cambiato = true; }
  }
  return cambiato;
}
