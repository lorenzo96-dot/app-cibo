// Dopo la lettura: solo tagli e unione di righe. Nessuna parola viene inventata o corretta, nessun numero toccato.
const INIZIO = /(?:\bingredienti\s*[:;]|^[^\p{L}\n]*INGREDIENTI\b\s*[:;.]?)/imu;
const ALTRA_LINGUA = /\b(?:ingredients|ingr[ée]dients|ingredientes|zutaten)\s*[:;]/i;
export function tagliaIngredienti(testo) {
  let t = String(testo ?? '');
  const i = t.search(INIZIO);
  if (i >= 0) t = t.slice(i);
  const f = t.search(ALTRA_LINGUA);
  if (f > 20) t = t.slice(0, f);
  return t;
}
export function pulisciTesto(testo) {
  return String(testo ?? '')
    .replace(/(\p{Ll}{2,})(?<!glucosio|mono)-[ \t]*\n\s*(?=\p{Ll})/gu, '$1')
    .replace(/-[ \t]*\n\s*/g, '-')
    .replace(/\s+/g, ' ').trim();
}
const nudo = p => p.toLowerCase().replace(/^[^\p{L}\p{N}%]+|[^\p{L}\p{N}%]+$/gu, '');
// Testi di più foto, nell'ordine delle foto. Le parole in comune fra la fine di una e l'inizio della successiva si tolgono solo se identiche (almeno 3).
export function unisciTesti(testi) {
  let fatto = [];
  for (const t of testi) {
    const nuove = String(t ?? '').split(/\s+/).filter(Boolean);
    if (!nuove.length) continue;
    let comuni = 0;
    for (let n = Math.min(fatto.length, nuove.length); n >= 3; n--) {
      if (nuove.slice(0, n).every((p, i) => nudo(p) === nudo(fatto[fatto.length - n + i]))) { comuni = n; break; }
    }
    if (comuni) fatto.splice(fatto.length - comuni, comuni);
    fatto = fatto.concat(nuove);
  }
  return fatto.join(' ');
}
export function paroleIncerte(parole, testo, soglia = 75) {
  const presenti = new Set(String(testo).split(/\s+/).map(nudo));
  const brutte = parole.filter(p => p.confidence < soglia).map(p => String(p.text).trim()).filter(p => p.split(/\s+/).some(q => nudo(q) && (presenti.has(nudo(q)) || String(testo).includes(q))));
  return [...new Set(brutte)];
}
