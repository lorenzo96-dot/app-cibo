const normalizza = valore => String(valore ?? '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/\be\s+(\d{3,4})\b/g, 'e$1')
  .replace(/[^a-z0-9]+/g, ' ').trim();

const separaIngredienti = testo => String(testo ?? '').replace(/^\s*(ingredienti|ingredients)\s*:/i, '')
  .split(/[,;]/).map(normalizza).filter(Boolean);

export function analizzaIngredienti(testo, regole, opzioni = {}) {
  const pulito = normalizza(testo);
  if (!pulito) return { stato: 'arancione', motivi: [], messaggio: 'Ingredienti assenti: impossibile stimare i FODMAP.' };
  const motivi = [];
  const frase = ` ${pulito} `;
  const elenco = separaIngredienti(testo).map(x => ` ${x} `);
  for (const regola of regole ?? []) {
    if ((regola.esclusioni ?? []).some(e => normalizza(e) && frase.includes(` ${normalizza(e)} `))) continue;
    let fraseRegola = frase;
    for (const neutra of regola.frasi_neutre ?? []) {
      const n = normalizza(neutra);
      if (n) fraseRegola = fraseRegola.split(` ${n} `).join('  ');
    }
    for (const termine of regola.termini ?? []) {
      const t = normalizza(termine);
      if (t && fraseRegola.includes(` ${t} `)) {
        let livello = regola.livello;
        if (regola.rosso_se_primi) {
          const posizione = elenco.findIndex(x => x.includes(` ${t} `));
          livello = posizione >= 0 && posizione < regola.rosso_se_primi ? 'rosso' : 'arancione';
        }
        motivi.push({ regola: regola.id, termine, livello, gruppo: regola.gruppo, fonte: regola.fonte });
      }
    }
  }
  const stato = motivi.some(m => m.livello === 'rosso') ? 'rosso'
    : motivi.length ? 'arancione'
    : String(opzioni?.verde?.fonte ?? '').trim() && String(opzioni?.verde?.porzione ?? '').trim() ? 'verde' : 'grigio';
  const messaggio = stato === 'grigio' ? 'Nessun ingrediente a rischio trovato. FODMAP non verificato.'
    : stato === 'verde' ? 'Porzione registrata con una fonte.'
    : stato === 'rosso' ? 'Ingredienti a rischio FODMAP individuati.'
    : 'Ingredienti da valutare o informazioni insufficienti.';
  return { stato, motivi, messaggio };
}

export function costruisciScheda(rispostaOFF, regole, opzioni = {}) {
  if (rispostaOFF?.status !== 1 || !rispostaOFF.product) return { trovato: false };
  const p = rispostaOFF.product;
  const ingredienti = p.ingredients_text_it || p.ingredients_text_en || p.ingredients_text || '';
  const lingua = String(p.lang ?? '').toLowerCase();
  const nonCoperta = !p.ingredients_text_it && !p.ingredients_text_en && String(p.ingredients_text ?? '').trim() && lingua && !['it', 'en', 'xx'].includes(lingua);
  const grade = String(p.nutriscore_grade ?? '').toUpperCase();
  const tags = Array.isArray(p.allergens_tags) ? p.allergens_tags : [];
  const additivi = Array.isArray(p.additives_tags) ? p.additives_tags : [];
  return {
    fodmap: avvisoLingua(analizzaIngredienti(ingredienti, regole, opzioni), nonCoperta, lingua),
    nutriscore: /^[A-E]$/.test(grade) ? grade : 'non determinabile',
    nova: /^[1-4]$/.test(String(p.nova_group ?? '')) ? Number(p.nova_group) : 'non determinabile',
    additivi: { elenco: additivi.map(x => String(x).replace(/^[a-z]{2}:/i, '').toUpperCase()).filter(x => /^E\d{3,4}[A-Z]?$/.test(x)) },
    allergeni: { stato: tags.length ? 'noti' : 'sconosciuti', elenco: tags.map(x => String(x).replace(/^[a-z]{2}:/i, '')) },
    trovato: true,
    codice: String(p.code ?? rispostaOFF.code ?? ''),
    nome: String(p.product_name ?? ''),
    ingredienti
  };
}

function avvisoLingua(analisi, nonCoperta, lingua) {
  if (!nonCoperta || analisi.stato === 'rosso') return analisi;
  return { ...analisi, stato: 'arancione', messaggio: `Ingredienti in lingua «${lingua}»: l’app controlla solo italiano e inglese, quindi il risultato non è affidabile. Fotografa l’etichetta italiana o controlla a mano.` };
}
