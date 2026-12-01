// Voto 0-100 originale (non una copia di Yuka). Formula e pesi: fase 5 e fase 6 CRITERI.md (work/app-cibo-fase6-20261201). Fasce con soglie simili a quelle pubbliche di Yuka (fonti di terzi, non lette dalla fonte ufficiale).
// Fase 10: nessuna porzione registrata. Stati automatici: rosso (alto), arancione (medio o incerto), grigio (basso, stimato dagli ingredienti).
const FODMAP = { rosso: 0, arancione: 40, grigio: 90 };
const NUTRI_PUNTI = { A: 100, B: 80, C: 60, D: 30, E: 5 };
const NOVA_PUNTI = { 1: 100, 2: 85, 3: 55, 4: 10 };
export const PESI = { fodmap: 50, nutriscore: 30, nova: 20 };
export const FASCE = [
  { da: 75, nome: 'Eccellente', colore: '#1e8f4e' },
  { da: 50, nome: 'Buono', colore: '#85bb2f' },
  { da: 25, nome: 'Mediocre', colore: '#ee8100' },
  { da: 0, nome: 'Scarso', colore: '#e63e11' }
];
export const fasciaVoto = n => FASCE.find(f => n >= f.da) ?? FASCE[FASCE.length - 1];
const NUTRI = { A: '#1e8f4e', B: '#85bb2f', C: '#f2c500', D: '#ee8100', E: '#e63e11' };
export function coloreNutriscore(lettera) {
  const l = String(lettera ?? '').toUpperCase();
  return NUTRI[l] ? { lettera: l, colore: NUTRI[l] } : { lettera: '?', colore: '#8a8a8a' };
}
const NOME_FODMAP = { rosso: 'alto', arancione: 'medio', grigio: 'basso (stimato)' };

export function calcolaVoto(scheda) {
  const stato = FODMAP[scheda?.fodmap?.stato] !== undefined ? scheda.fodmap.stato : 'arancione';
  const ns = String(scheda?.nutriscore ?? '').toUpperCase();
  const nova = Number(scheda?.nova);
  // Un dato mancante conta come il caso peggiore (parere ChatGPT 01/12/2026): perdere un'informazione non può alzare il voto.
  const componenti = [
    { id: 'fodmap', nome: 'FODMAP', peso: PESI.fodmap, punti: FODMAP[stato], testo: `FODMAP ${NOME_FODMAP[stato]}` },
    NUTRI_PUNTI[ns] !== undefined ? { id: 'nutriscore', nome: 'Nutri-Score', peso: PESI.nutriscore, punti: NUTRI_PUNTI[ns], testo: `Nutri-Score ${ns}` } : { id: 'nutriscore', nome: 'Nutri-Score', peso: PESI.nutriscore, punti: NUTRI_PUNTI.E, mancante: true, testo: 'Nutri-Score non disponibile' },
    NOVA_PUNTI[nova] !== undefined ? { id: 'nova', nome: 'NOVA', peso: PESI.nova, punti: NOVA_PUNTI[nova], testo: `NOVA ${nova}` } : { id: 'nova', nome: 'NOVA', peso: PESI.nova, punti: NOVA_PUNTI[4], mancante: true, testo: 'NOVA non disponibile' }
  ];
  const somma = componenti.reduce((a, c) => a + c.peso, 0);
  let voto = componenti.reduce((a, c) => a + c.punti * c.peso, 0) / somma;
  const tetti = [];
  // Tetti a scala proporzionale (fase 6): il voto grezzo, che per lo stato FODMAP può arrivare solo fino a un massimo, viene riscalato fino al tetto.
  // Così prodotti diversi con lo stesso colore FODMAP restano distinguibili invece di finire tutti sul tetto.
  const SCALA = { rosso: [50, 39], arancione: [70, 49] };
  if (SCALA[stato]) { const [maxGrezzo, tettoStato] = SCALA[stato]; voto = voto * tettoStato / maxGrezzo; tetti.push({ max: tettoStato, perche: `FODMAP ${NOME_FODMAP[stato]}: il voto è riscalato in proporzione fino a un massimo di ${tettoStato}` }); }
  if ((ns === 'D' || ns === 'E') && voto > 49) { voto = 49; tetti.push({ max: 49, perche: `Nutri-Score ${ns}: il voto non supera 49` }); }
  const provvisorio = componenti.some(c => c.mancante);
  if (provvisorio && voto > 74) { voto = 74; tetti.push({ max: 74, perche: 'dato mancante: il voto non supera 74 (mai «Eccellente»)' }); }
  voto = Math.max(0, Math.min(100, Math.round(voto)));
  const fascia = fasciaVoto(voto);
  const mancanti = componenti.filter(c => c.mancante).map(c => c.nome);
  const motivo = `${componenti.map(c => `${c.nome}: ${c.punti}/100 (peso ${c.peso})${c.mancante ? ' dato mancante, conta come il caso peggiore' : ''}`).join(' · ')}.${tetti.length ? ' Limiti applicati: ' + tetti.map(t => t.perche).join('; ') + '.' : ''}${mancanti.length ? ' Voto provvisorio: ' + mancanti.join(' e ') + ' non disponibile.' : ''}`;
  return { voto, fascia, componenti, tetti, motivo, provvisorio: mancanti.length > 0 };
}
