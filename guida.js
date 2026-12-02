// Fase 13 (D1336): guida agli alimenti per la dieta low FODMAP. Dati in data/fodmap.json (solo fonti lette, ogni voce con fonte e data). Criteri: work/app-cibo-fase13-20261202/CRITERI.md.
// Logica pura, senza pagina: ricerca, filtri, semaforo per porzione, «per te» secondo le tolleranze, coerenza con le regole del voto.
export const norm = t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const CLASSE = { alto: 'rosso', basso: 'verde', ricco: 'giallo' };
export const livelloStandard = a => a.livello ?? (a.tipo === 'porzione' ? (a.porzioni[0]?.livello ?? 'giallo') : (CLASSE[a.classe] ?? 'giallo'));
export const livelloPorzione = (a, i) => a.tipo === 'porzione' ? piuPrudente(a.porzioni[i]?.livello ?? livelloStandard(a), a.prudenza?.livello) : livelloStandard(a);
// Fase 13b (D1337): livello CALCOLATO. Formula in work/app-cibo-fase13b-20261202/CRITERI.md C1. Soglie per porzione: Varney 2017, tabella 1 (data.soglie).
const GRADO = { verde: 0, giallo: 1, rosso: 2 };
export const piuPrudente = (...lv) => lv.filter(Boolean).reduce((m, x) => (GRADO[x] > GRADO[m] ? x : m), 'verde');
export function rapportiCalcolo(guida, calcolo, g) {
  const S = guida.soglie.valori, c = Object.fromEntries(Object.entries(calcolo.contenuti).map(([k, x]) => [k, x.v * g / 100]));
  const r = {};
  if ('fruttani' in c || 'gos' in c) r.oligosaccaridi = ((c.fruttani ?? 0) + (c.gos ?? 0)) / (calcolo.settore === 'cereali' ? S.oligo_cereali : S.oligo_altro);
  if ('sorbitolo' in c) r.sorbitolo = c.sorbitolo / S.sorbitolo;
  if ('mannitolo' in c) r.mannitolo = c.mannitolo / S.mannitolo;
  if ('sorbitolo' in c || 'mannitolo' in c) r.polioli = ((c.sorbitolo ?? 0) + (c.mannitolo ?? 0)) / S.polioli_tot;
  if ('fruttosio' in c) r.fruttosio = c.fruttosio / S.fruttosio;
  if ('lattosio' in c) r.lattosio = c.lattosio / S.lattosio;
  return r;
}
export function calcolaLivello(guida, calcolo, g) {
  const r = rapportiCalcolo(guida, calcolo, g), banda = guida.soglie.banda_gialla;
  const chiavi = Object.keys(r); if (!chiavi.length) return { livello: 'verde', rapporto: 0, gruppo: null, rapporti: r };
  const gruppo = chiavi.reduce((m, k) => (r[k] > r[m] ? k : m)), x = r[gruppo];
  return { livello: x >= 1 - 1e-9 ? 'rosso' : x >= banda ? 'giallo' : 'verde', rapporto: Math.round(x * 1000) / 1000, gruppo, rapporti: r };
}
// Fase 13c: livello grigio = voce dedotta (nessun dato proprio). La stima di prima resta in a.dedotto.stima, solo per informazione e per il controllo di coerenza con le regole del voto.
export const livelloPerRegole = a => a.dedotto?.stima ?? livelloStandard(a);
export const LIVELLI = ['verde', 'giallo', 'rosso', 'grigio'];
export const ORDINAMENTI = [['nome', 'Nome (A-Z)'], ['livello', 'Livello (verde, giallo, rosso, grigio)'], ['categoria', 'Categoria'], ['gruppo', 'Gruppo FODMAP'], ['sicurezza', 'Sicurezza del dato (studi, Monash, solo classe, dedotto)']];
const perNome = (a, b) => a.nome.localeCompare(b.nome, 'it');
const rangoSicurezza = a => a.tipo === 'calcolato' ? (a.calcolo?.completo ? 0 : 1) : a.tipo === 'porzione' ? 2 : a.tipo === 'classe' ? 3 : 4;
export function ordina(guida, lista, criterio = 'nome') {
  const gr = Object.keys(guida.gruppi), cat = guida.categorie.map(c => c.id);
  const chiave = { livello: a => LIVELLI.indexOf(livelloStandard(a)), categoria: a => { const i = cat.indexOf(a.categoria); return i < 0 ? 99 : i; }, gruppo: a => a.gruppi.length ? Math.min(...a.gruppi.map(g => { const i = gr.indexOf(g); return i < 0 ? 98 : i; })) : 99, sicurezza: rangoSicurezza }[criterio];
  return [...lista].sort(chiave ? (a, b) => chiave(a) - chiave(b) || perNome(a, b) : perNome);
}
const BASE = { grigio: ['incerto', 'Livello dedotto, non misurato: non confermato.'], verde: ['ok', 'Basso in FODMAP.'], giallo: ['attenzione', 'Livello medio o non indicato: dipende dalla porzione.'], rosso: ['evita', 'Alto in FODMAP.'] };
// Stato «per te»: 'ok' | 'attenzione' | 'evita' | 'incerto'. Fase 13c: nessuna scelta di fase (Lorenzo 02/12); valgono il livello e le tolleranze per gruppo segnate dall'utente (valori sconosciuti ignorati).
export function perTe(a, tolleranze = {}) {
  const lv = livelloStandard(a), t = tolleranze && typeof tolleranze === 'object' ? tolleranze : {}, gr = a.gruppi ?? [];
  const no = gr.filter(g => t[g] === 'no'), parz = gr.filter(g => t[g] === 'parziale');
  if (no.length) return { stato: 'evita', testo: `Contiene ${no.join(', ')}: lo hai segnato come non tollerato.` };
  if (parz.length) return { stato: 'attenzione', testo: `Contiene ${parz.join(', ')}: tollerato solo in parte.` };
  if (lv === 'verde') return { stato: 'ok', testo: 'Basso in FODMAP.' };
  if (gr.length && gr.every(g => t[g] === 'si')) return { stato: 'ok', testo: 'I suoi FODMAP li hai segnati come tollerati.' };
  const [stato, testo] = BASE[lv] ?? BASE.grigio; return { stato, testo };
}
export function cerca(guida, f = {}) {
  const q = norm(f.testo);
  let r = guida.alimenti.filter(a => {
    if (q && ![a.nome, ...a.sinonimi].some(n => norm(n).includes(q))) return false;
    if (f.categoria && a.categoria !== f.categoria) return false;
    if (f.gruppo && !a.gruppi.includes(f.gruppo)) return false;
    if (f.livello && livelloStandard(a) !== f.livello) return false;
    if (f.tipo && a.tipo !== f.tipo) return false;
    if (f.soloPreferiti && !(f.preferiti ?? []).includes(a.id)) return false;
    if (f.soloPerTe && perTe(a, f.tolleranze).stato !== 'ok') return false;
    return true;
  });
  return ordina(guida, r, f.ordine);
}
export function scheda(guida, a) {
  return { nome: a.nome, livello: livelloStandard(a), tipo: a.tipo, classe: a.classe, porzioni: a.porzioni, calcolo: a.calcolo, dedotto: a.dedotto, confronto: a.confronto, calcolo_nota: a.calcolo_nota, gruppi: a.gruppi.map(g => guida.gruppi[g]), nota: a.nota, prudenza: a.prudenza, rivista: a.rivista,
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
      if (r.livello === 'rosso' && livelloPerRegole(a) === 'verde') contraddizioni.push({ alimento: a.nome, regola: r.id, termine: trovato });
    }
  }
  return { contraddizioni, confrontate };
}

// Controllo di coerenza interna: il livello salvato di ogni voce con calcolo deve essere uguale a quello ricalcolato dalla formula.
export function verificaCalcoli(guida) {
  const errori = [];
  for (const a of guida.alimenti) {
    if (!a.calcolo) continue;
    const c = a.calcolo, ric = calcolaLivello(guida, c, c.rif_g);
    if (ric.livello !== c.sul_rif.livello) errori.push({ id: a.id, nome: a.nome, cosa: 'livello al rif', salvato: c.sul_rif.livello, ricalcolato: ric.livello });
    for (const p of c.porzioni) { const r2 = calcolaLivello(guida, c, p.g); if (r2.livello !== p.livello) errori.push({ id: a.id, nome: a.nome, cosa: `porzione ${p.g} g`, salvato: p.livello, ricalcolato: r2.livello }); }
    // Fase 13c (Per te 117): studi con misure (calcolo completo) prima di Monash; calcolo parziale solo se dice «alto»; poi Monash; poi grigio.
    let atteso;
    if (a.tipo === 'porzione') { const p0 = a.porzioni[0], l0 = calcolaLivello(guida, c, p0.g).livello; atteso = (c.completo || l0 === 'rosso') ? l0 : p0.livello; }
    else { const mon = a.confronto?.monash ?? CLASSE[a.classe] ?? null; atteso = c.completo ? ric.livello : ric.livello === 'rosso' ? 'rosso' : (mon ?? 'giallo'); }
    if (a.prudenza) atteso = piuPrudente(atteso, a.prudenza.livello); // D1403 (Per te 138 A): giallo per prudenza, con motivo nella scheda
    if (atteso !== livelloStandard(a)) errori.push({ id: a.id, nome: a.nome, cosa: 'livello mostrato', salvato: livelloStandard(a), ricalcolato: atteso });
  }
  return errori;
}
