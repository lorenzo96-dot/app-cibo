// Fase 13 (D1336): guida agli alimenti per la dieta low FODMAP. Dati in data/fodmap.json (solo fonti lette, ogni voce con fonte e data). Criteri: work/app-cibo-fase13-20261202/CRITERI.md.
// Logica pura, senza pagina: ricerca, filtri, semaforo per porzione, «per te» secondo fase e tolleranze, coerenza con le regole del voto.
export const norm = t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const CLASSE = { alto: 'rosso', basso: 'verde', ricco: 'giallo' };
export const livelloStandard = a => a.tipo === 'porzione' ? (a.porzioni[0]?.livello ?? 'giallo') : (CLASSE[a.classe] ?? 'giallo');
export const livelloPorzione = (a, i) => a.tipo === 'porzione' ? (a.porzioni[i]?.livello ?? livelloStandard(a)) : livelloStandard(a);
export const FASI = [['eliminazione', 'Eliminazione'], ['reintroduzione', 'Reintroduzione'], ['personalizzazione', 'Personalizzazione']];
const BASE = { verde: ['ok', 'Basso in FODMAP.'], giallo: ['attenzione', 'Livello medio o non indicato: dipende dalla porzione.'], rosso: ['evita', 'Alto in FODMAP.'] };
// Stato «per te»: 'ok' | 'attenzione' | 'evita' | 'prova' | 'incerto'. Mai «ok» per un alimento non basso se la tolleranza dei suoi gruppi non è stata indicata.
export function perTe(a, fase = 'eliminazione', tolleranze = {}) {
  const lv = livelloStandard(a); const t = tolleranze ?? {};
  const base = () => { const [stato, testo] = BASE[lv]; return { stato, testo }; };
  if (fase === 'reintroduzione') {
    const prova = a.gruppi.filter(g => t[g] === 'prova');
    if (prova.length) return { stato: 'prova', testo: `Adatto alla prova di reintroduzione: ${prova.join(', ')}.` };
    return base();
  }
  if (fase === 'personalizzazione') {
    const no = a.gruppi.filter(g => t[g] === 'no'), parz = a.gruppi.filter(g => t[g] === 'parziale');
    if (no.length) return { stato: 'evita', testo: `Contiene ${no.join(', ')}: lo hai segnato come non tollerato.` };
    if (parz.length) return { stato: 'attenzione', testo: `Contiene ${parz.join(', ')}: tollerato solo in parte.` };
    if (lv === 'verde') return { stato: 'ok', testo: 'Basso in FODMAP.' };
    if (a.gruppi.length && a.gruppi.every(g => t[g] === 'si')) return { stato: 'ok', testo: 'I suoi FODMAP li hai segnati come tollerati.' };
    return { stato: 'incerto', testo: 'Tolleranza non indicata per i suoi FODMAP.' };
  }
  return base();
}
export function cerca(guida, f = {}) {
  const q = norm(f.testo);
  let r = guida.alimenti.filter(a => {
    if (q && ![a.nome, ...a.sinonimi].some(n => norm(n).includes(q))) return false;
    if (f.categoria && a.categoria !== f.categoria) return false;
    if (f.gruppo && !a.gruppi.includes(f.gruppo)) return false;
    if (f.livello && livelloStandard(a) !== f.livello) return false;
    if (f.soloPreferiti && !(f.preferiti ?? []).includes(a.id)) return false;
    if (f.soloPerTe && perTe(a, f.fase, f.tolleranze).stato !== 'ok') return false;
    return true;
  });
  return r.sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
}
export function scheda(guida, a) {
  return { nome: a.nome, livello: livelloStandard(a), tipo: a.tipo, classe: a.classe, porzioni: a.porzioni, gruppi: a.gruppi.map(g => guida.gruppi[g]), nota: a.nota, rivista: a.rivista,
    fonti: a.fonti.map(id => ({ id, ...guida.fonti[id] })) };
}
// Confronto con regole_fodmap.json: una regola ROSSA su un termine che nella guida è VERDE alla porzione standard è una contraddizione.
export function coerenzaConRegole(guida, regole) {
  const contraddizioni = []; let confrontate = 0;
  for (const a of guida.alimenti) {
    const nomi = [a.nome, ...a.sinonimi].map(norm);
    for (const r of regole) {
      const termini = [...(r.termini ?? []), ...(r.termini_tradotti ?? [])].map(t => norm(String(t).replace(/^~/, ''))).filter(Boolean);
      const trovato = termini.find(t => nomi.some(n => ` ${n} `.includes(` ${t} `)));
      if (!trovato) continue;
      confrontate++;
      if (r.livello === 'rosso' && livelloStandard(a) === 'verde') contraddizioni.push({ alimento: a.nome, regola: r.id, termine: trovato });
    }
  }
  return { contraddizioni, confrontate };
}
