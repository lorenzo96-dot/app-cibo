import { estraiNutrienti } from './nutrienti.js';
import { avvisoScheda } from './idoneita.js';
const normalizza = valore => String(valore ?? '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/\be\s+(\d{3,4})\b/g, 'e$1')
  .replace(/[^a-z0-9]+/g, ' ').trim();

const separaIngredienti = testo => String(testo ?? '').replace(/^\s*(ingredienti|ingredients)\s*:/i, '')
  .split(/[,;]/).map(normalizza).filter(Boolean);

// Un termine che inizia con «~» vale anche dentro una parola (composti tedeschi: Weizenmehl, Zwiebelpulver).
const prepara = termine => {
  const grezzo = String(termine ?? '');
  const dentro = grezzo.startsWith('~');
  return { n: normalizza(dentro ? grezzo.slice(1) : grezzo), dentro };
};
const contiene = (testo, { n, dentro }) => dentro ? testo.includes(n) : testo.includes(` ${n} `);
const unisci = (regola, campo) => [...(regola[campo] ?? []), ...(regola[`${campo}_tradotti`] ?? regola[`${campo}_tradotte`] ?? [])];

// Voci per le esclusioni: si spezza su virgole e punti e virgola fuori dalle parentesi, poi su «e», «et», «y», «und», «and»
// (così «latte senza lattosio e panna» toglie solo la parte senza lattosio). Parere ChatGPT, PARERE2.md.
function vociPerEsclusione(testo) {
  const pulito = String(testo ?? '').replace(/^\s*(ingredienti|ingredients)\s*:/i, '');
  const voci = []; let profondita = 0, corrente = '';
  for (const c of pulito) {
    if (c === '(' || c === '[') profondita++;
    else if ((c === ')' || c === ']') && profondita > 0) profondita--;
    if ((c === ',' || c === ';') && profondita === 0) { voci.push(corrente); corrente = ''; } else corrente += c;
  }
  voci.push(corrente);
  return voci.flatMap(v => normalizza(v).split(/ (?:e|ed|et|y|und|and) /)).filter(Boolean);
}

export function analizzaIngredienti(testo, regole, opzioni = {}) {
  const pulito = normalizza(testo);
  if (!pulito) return { stato: 'arancione', motivi: [], messaggio: 'Ingredienti assenti: impossibile stimare i FODMAP.' };
  const motivi = [];
  const frase = ` ${pulito} `;
  const elenco = separaIngredienti(testo).map(x => ` ${x} `);
  for (const regola of regole ?? []) {
    // Le esclusioni (senza lattosio, latte vegetale) valgono solo per la voce dell'elenco in cui compaiono (parere ChatGPT, scelta Sala 9da4 30/11/2026).
    const esclusioni = unisci(regola, 'esclusioni').map(prepara).filter(e => e.n);
    let fraseRegola = frase;
    if (esclusioni.length) {
      const voci = vociPerEsclusione(testo);
      const restanti = voci.filter(v => !esclusioni.some(e => contiene(` ${v} `, e)));
      if (restanti.length < voci.length) fraseRegola = ` ${restanti.join(' ')} `;
    }
    for (const neutra of unisci(regola, 'frasi_neutre').map(prepara)) {
      if (!neutra.n) continue;
      fraseRegola = neutra.dentro ? fraseRegola.split(neutra.n).join(' ') : fraseRegola.split(` ${neutra.n} `).join('  ');
    }
    for (const termine of unisci(regola, 'termini')) {
      const t = prepara(termine);
      if (t.n && contiene(fraseRegola, t)) {
        let livello = regola.livello;
        if (regola.rosso_se_primi) {
          const posizione = elenco.findIndex(x => contiene(x, t));
          livello = posizione >= 0 && posizione < regola.rosso_se_primi ? 'rosso' : 'arancione';
        }
        // Fase 10 (L2): un alimento «medio» conta solo se è fra le prime voci dell'etichetta.
        if (regola.solo_se_primi) {
          const posizione = elenco.findIndex(x => contiene(x, t));
          if (posizione < 0 || posizione >= regola.solo_se_primi) continue;
        }
        motivi.push({ regola: regola.id, termine: String(termine).replace(/^~/, ''), livello, gruppo: regola.gruppo, fonte: regola.fonte });
      }
    }
  }
  const stato = motivi.some(m => m.livello === 'rosso') ? 'rosso'
    : motivi.length ? 'arancione' : 'grigio';
  const messaggio = stato === 'grigio' ? 'Nessun ingrediente a rischio trovato.'
    : stato === 'rosso' ? 'Ingredienti a rischio FODMAP individuati.'
    : 'Ingredienti da valutare o informazioni insufficienti.';
  return { stato, motivi, messaggio };
}

const ALLERGENI = { milk: 'latte', gluten: 'glutine', eggs: 'uova', soybeans: 'soia', nuts: 'frutta a guscio', peanuts: 'arachidi', fish: 'pesce', crustaceans: 'crostacei', molluscs: 'molluschi', celery: 'sedano', mustard: 'senape', 'sesame-seeds': 'semi di sesamo', 'sulphur-dioxide-and-sulphites': 'anidride solforosa e solfiti', lupin: 'lupini' };
export const nomeAllergene = tag => { const c = String(tag ?? '').replace(/^[a-z]{2}:/i, ''); return ALLERGENI[c] ?? c.replace(/-/g, ' '); };
const LINGUE = { it: 'italiano', en: 'inglese', fr: 'francese', es: 'spagnolo', de: 'tedesco', nl: 'olandese', pt: 'portoghese', pl: 'polacco', ru: 'russo', sv: 'svedese', da: 'danese', fi: 'finlandese', cs: 'ceco', hu: 'ungherese', ro: 'rumeno', el: 'greco', tr: 'turco', ar: 'arabo', ja: 'giapponese', zh: 'cinese' };
export const nomeLingua = codice => LINGUE[String(codice ?? '').toLowerCase()] ?? String(codice ?? '');
const urlFoto = u => { try { const x = new URL(String(u ?? '')); return x.protocol === 'https:' && x.hostname === 'images.openfoodfacts.org' ? x.href : ''; } catch { return ''; } };
export function fotoProdotto(p) {
  const d = p?.selected_images?.front?.display ?? {};
  const daSelezione = urlFoto(d.it) || urlFoto(d.en) || urlFoto(Object.values(d)[0]);
  return urlFoto(p?.image_front_url) || daSelezione || urlFoto(p?.image_ingredients_url) || urlFoto(p?.image_url);
}
export const servePrimaFoto = p => !!p && p.fonte === 'Open Food Facts' && /^\d{8,14}$/.test(String(p.codice ?? '')) && !p.foto_url && !p.foto_miniatura;
export const nomeProdotto = p => [p?.product_name_it, p?.generic_name_it, p?.product_name, p?.generic_name].map(x => String(x ?? '').trim()).find(Boolean) ?? '';
export function normalizzaRisultato(h) {
  const marca = (Array.isArray(h?.brands) ? h.brands.join(', ') : String(h?.brands ?? '')).replace(/(^|,\s*)[a-z]{2}:/gi, '$1');
  return { codice: String(h?.code ?? ''), nome: nomeProdotto(h), marca, miniatura: urlFoto(h?.image_front_small_url) || urlFoto(h?.image_front_thumb_url) };
}

export function costruisciScheda(rispostaOFF, regole, opzioni = {}) {
  if (rispostaOFF?.status !== 1 || !rispostaOFF.product) return { trovato: false };
  const p = rispostaOFF.product;
  const lingua = String(p.lang ?? '').toLowerCase();
  const ingredienti = p.ingredients_text_it || (lingua === 'en' ? p.ingredients_text_en : '') || p.ingredients_text || '';
  const nonCoperta = !p.ingredients_text_it && String(p.ingredients_text ?? '').trim() && lingua && !['it', 'en', 'fr', 'es', 'de', 'xx'].includes(lingua);
  const grade = String(p.nutriscore_grade ?? '').toUpperCase();
  const tags = Array.isArray(p.allergens_tags) ? p.allergens_tags : [];
  const additivi = Array.isArray(p.additives_tags) ? p.additives_tags : [];
  return {
    fodmap: avvisoLingua(analizzaIngredienti(ingredienti, regole, opzioni), nonCoperta, lingua),
    nutriscore: /^[A-E]$/.test(grade) ? grade : 'non determinabile',
    nova: /^[1-4]$/.test(String(p.nova_group ?? '')) ? Number(p.nova_group) : 'non determinabile',
    additivi: { elenco: additivi.map(x => String(x).replace(/^[a-z]{2}:/i, '').toUpperCase()).filter(x => /^E\d{3,4}[A-Z]?$/.test(x)) },
    allergeni: { stato: tags.length ? 'noti' : 'sconosciuti', elenco: tags.map(nomeAllergene) },
    trovato: true,
    codice: String(p.code ?? rispostaOFF.code ?? ''),
    nome: nomeProdotto(p),
    foto_url: fotoProdotto(p),
    categorie: Array.isArray(p.categories_tags) ? p.categories_tags.filter(t => /^en:[a-z0-9-]+$/.test(t)) : [],
    nutrienti: estraiNutrienti(p),
    ingredienti,
    avvisoIdoneita: avvisoScheda(p)
  };
}

function avvisoLingua(analisi, nonCoperta, lingua) {
  if (!nonCoperta) return analisi;
  if (analisi.stato === 'rosso') return { ...analisi, lingua_non_coperta: true };
  return { ...analisi, lingua_non_coperta: true, stato: 'arancione', messaggio: `Ingredienti in lingua ${nomeLingua(lingua)}: l’app controlla italiano, inglese, francese, spagnolo e tedesco, quindi il risultato non è affidabile. Fotografa l’etichetta italiana o controlla a mano.` };
}
