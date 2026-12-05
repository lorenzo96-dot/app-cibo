// Fase 13: pagina della guida FODMAP. Logica in guida.js, dati in data/fodmap.json. Tolleranze, preferiti e ordine restano sul telefono (localStorage).
import { cerca, perTe, scheda, livelloStandard, livelloPorzione, calcolaLivello, ORDINAMENTI } from './guida.js';
const el = (tag, cls, testo) => { const e = document.createElement(tag); if (cls) e.className = cls; if (testo !== undefined) e.textContent = testo; return e; };
const leggi = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } };
const salva = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* spazio pieno o navigazione privata: la scelta vale solo per ora */ } };
const NOME_LIVELLO = { verde: 'basso', giallo: 'medio', rosso: 'alto' };
const NOME_STATO = { ok: 'Per te: ok', attenzione: 'Per te: attenzione', evita: 'Per te: da evitare', incerto: 'Per te: da verificare' };
const TOLLERANZE = [['', 'Non so'], ['si', 'Tollerato'], ['parziale', 'In parte'], ['no', 'Non tollerato']];
export async function avviaGuida(radice, scarica = fetch) {
  const r = await scarica('./data/fodmap.json'); if (!r.ok) { radice.textContent = 'Guida non disponibile: dati non caricati.'; return; }
  const guida = await r.json();
  const st = { testo: '', categoria: '', gruppo: '', livello: '', soloPreferiti: false, soloPerTe: false, ordine: (o => ORDINAMENTI.some(x => x[0] === o) ? o : 'nome')(leggi('guida.ordine', 'nome')), tolleranze: leggi('guida.tolleranze', {}), preferiti: leggi('guida.preferiti', []), aperto: null, porzione: {}, grammi: {} };
  radice.replaceChildren();
  radice.append(el('h2', '', 'Guida FODMAP agli alimenti'), el('p', 'avviso-fisso', 'Guida informativa: non sostituisce dietista o medico. Tutto va letto con la porzione: lo stesso alimento può essere basso, medio o alto, e più alimenti verdi nello stesso pasto si sommano. La dieta low FODMAP è temporanea e va seguita con un dietista: un alimento verde non garantisce l’assenza di sintomi e uno rosso non è da escludere per sempre.'));
  const tol = document.createElement('details'); tol.className = 'tolleranze';
  const lista = el('div', 'elenco-guida'); lista.setAttribute('aria-live', 'polite');
  const conta = el('p', 'piccolo conta');
  const disegnaTol = () => {
    tol.replaceChildren(el('summary', '', 'Le mie tolleranze (per gruppo FODMAP)'));
    tol.append(el('p', 'piccolo', 'Segna come reagisci a ogni gruppo: l’elenco «per te» si adatta. Restano solo su questo telefono.'));
    for (const [g, nome] of Object.entries(guida.gruppi)) {
      const riga = el('label', 'riga-tol'); riga.append(el('span', '', nome));
      const s = document.createElement('select'); s.setAttribute('aria-label', `Tolleranza ${nome}`);
      for (const [v, t] of TOLLERANZE) { const o = el('option', '', t); o.value = v; if ((st.tolleranze[g] ?? '') === v) o.selected = true; s.append(o); }
      s.addEventListener('change', () => { if (s.value) st.tolleranze[g] = s.value; else delete st.tolleranze[g]; salva('guida.tolleranze', st.tolleranze); disegna(); });
      riga.append(s); tol.append(riga);
    }
  };
  // ricerca e filtri
  const form = el('div', 'filtri');
  const q = document.createElement('input'); q.type = 'search'; q.placeholder = 'Cerca un alimento (anche sinonimi)'; q.setAttribute('aria-label', 'Cerca un alimento'); q.autocomplete = 'off';
  q.addEventListener('input', () => { st.testo = q.value; disegna(); });
  const sel = (etichetta, opzioni, chiave) => { const s = document.createElement('select'); s.setAttribute('aria-label', etichetta); for (const [v, t] of [['', etichetta], ...opzioni]) { const o = el('option', '', t); o.value = v; s.append(o); } s.addEventListener('change', () => { st[chiave] = s.value; disegna(); }); return s; };
  const usate = new Set(guida.alimenti.map(a => a.categoria));
  form.append(q, sel('Tutte le categorie', guida.categorie.filter(c => usate.has(c.id)).map(c => [c.id, c.nome]), 'categoria'), sel('Ogni gruppo FODMAP', Object.entries(guida.gruppi), 'gruppo'), sel('Ogni livello', [['verde', 'Basso (verde)'], ['giallo', 'Medio (giallo)'], ['rosso', 'Alto (rosso)']], 'livello'), sel('Ogni tipo di voce', [['calcolato', 'Calcolato'], ['porzione', 'Porzioni Monash'], ['classe', 'Solo classe'], ['dedotto', 'Dedotto']], 'tipo'));
  const spunta = (testo, chiave) => { const l = el('label', 'spunta'); const c = document.createElement('input'); c.type = 'checkbox'; c.addEventListener('change', () => { st[chiave] = c.checked; disegna(); }); l.append(c, ' ' + testo); return l; };
  const ord = document.createElement('select'); ord.setAttribute('aria-label', 'Ordina per'); for (const [v, t] of ORDINAMENTI) { const o = el('option', '', 'Ordina per: ' + t); o.value = v; if (st.ordine === v) o.selected = true; ord.append(o); }
  ord.addEventListener('change', () => { st.ordine = ord.value; salva('guida.ordine', st.ordine); disegna(); }); form.append(ord);
  form.append(spunta('Solo i miei preferiti', 'soloPreferiti'), spunta('Solo «per te: ok»', 'soloPerTe'));
  radice.append(tol, form, conta, lista);
  // fase 13b: contenuto per gruppo, porzione libera, soglie e verde massimo
  const NOME_GR = { fruttani: 'Fruttani', gos: 'GOS', fruttosio: 'Fruttosio in eccesso', sorbitolo: 'Sorbitolo', mannitolo: 'Mannitolo', lattosio: 'Lattosio' };
  const NOME_RAPP = { oligosaccaridi: 'oligosaccaridi (fruttani + GOS)', sorbitolo: 'sorbitolo', mannitolo: 'mannitolo', polioli: 'polioli totali', fruttosio: 'fruttosio in eccesso', lattosio: 'lattosio' };
  function bloccoCalcolo(a) {
    const c = a.calcolo, box = el('div', 'calcolo-box');
    box.append(el('h4', '', 'Calcolo per porzione'));
    const riga = el('label', 'riga-grammi'); riga.append(el('span', '', 'Porzione (g) '));
    const inp = document.createElement('input'); inp.type = 'number'; inp.min = '1'; inp.max = '2000'; inp.step = '1'; inp.value = String(st.grammi[a.id] ?? c.rif_g); inp.setAttribute('aria-label', 'Porzione in grammi'); riga.append(inp);
    const esito = el('p', 'esito-porzione'); const tab = el('ul', 'piccolo lista-calcolo');
    const agg = () => {
      const g = Math.max(1, Math.min(2000, Number(inp.value) || c.rif_g)); st.grammi[a.id] = g; const r = calcolaLivello(guida, c, g);
      esito.className = 'esito-porzione ' + r.livello; esito.textContent = `${g} g: ${NOME_LIVELLO[r.livello]} nei gruppi misurati${c.completo ? '' : ' (calcolo parziale)'}`;
      tab.replaceChildren(...Object.entries(r.rapporti).map(([k, x]) => el('li', '', `${NOME_RAPP[k]}: ${Math.round(x * 100)}% della soglia`)));
    };
    inp.addEventListener('input', agg); agg();
    box.append(riga, esito, tab);
    const info = el('p', 'piccolo', `Porzione di riferimento: ${c.rif_misura}. ` + (c.verde_max_g ? `Resta verde fino a circa ${c.verde_max_g} g.` : 'Nessun limite pratico di porzione nei gruppi misurati.')); box.append(info);
    const ul = el('ul', 'piccolo'); for (const [k, x] of Object.entries(c.contenuti)) { const alt = (x.altri ?? []).length ? ` (altre fonti: ${x.altri.map(o => `${o.v} g, ${o.fonte}`).join('; ')})` : ''; ul.append(el('li', '', `${NOME_GR[k]}: ${x.v} g per 100 g (fonte ${x.fonte}${x.nota ? ', ' + x.nota : ''})${alt}`)); }
    box.append(ul);
    if (!c.completo) box.append(el('p', 'piccolo', 'Calcolo parziale: non sono misurati tutti i gruppi possibili. Può dire «alto»; «basso» solo se l’elenco pubblico conferma proprio questo alimento.'));
    if (a.calcolo_nota) box.append(el('p', 'piccolo', a.calcolo_nota));
    return box;
  }
  // dettaglio di una voce
  function dettaglio(a) {
    const s = scheda(guida, a); const box = el('div', 'dettaglio');
    if (a.tipo === 'porzione') {
      const i0 = st.porzione[a.id] ?? 0; const sceltaBox = el('div', 'porzioni'); sceltaBox.setAttribute('role', 'group'); sceltaBox.setAttribute('aria-label', 'Porzione');
      const esito = el('p', 'esito-porzione');
      const mostra = i => { st.porzione[a.id] = i; const p = a.porzioni[i]; esito.className = 'esito-porzione ' + p.livello; esito.textContent = `${p.u ? `${p.g} ${p.u}` : `${p.misura} (${p.g} g)`}: ${NOME_LIVELLO[p.livello]} in FODMAP`; [...sceltaBox.children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); };
      a.porzioni.forEach((p, i) => { const b = el('button', 'chip-porz ' + p.livello, `${p.g} ${p.u ?? 'g'}`); b.type = 'button'; b.addEventListener('click', () => mostra(i)); sceltaBox.append(b); });
      box.append(sceltaBox, esito); mostra(i0);
      if (a.porzioni.length === 1) box.append(el('p', 'piccolo', 'Per porzioni più grandi la fonte pubblica non dà il livello.'));
    } else if (a.tipo === 'dedotto') {
      const esito = el('p', 'esito-porzione ' + s.livello, `${NOME_LIVELLO[s.livello][0].toUpperCase() + NOME_LIVELLO[s.livello].slice(1)} in FODMAP, non misurato. Nessuna porzione indicata. `);
      esito.append(el('span', 'etichetta-dedotto', 'dedotto')); box.append(esito);
    } else if (a.tipo === 'classe' || (a.tipo === 'calcolato' && a.classe)) box.append(el('p', 'esito-porzione ' + s.livello, (a.classe === 'ricco' && !a.livello) ? 'Ricco di FODMAP: livello e porzione non indicati dalla fonte.' : `${NOME_LIVELLO[s.livello][0].toUpperCase() + NOME_LIVELLO[s.livello].slice(1)} in FODMAP (classe dell’elenco pubblico, senza porzione).`));
    if (a.calcolo) box.append(bloccoCalcolo(a));
    if (a.dedotto) {
      const d = a.dedotto, t = el('div', 'calcolo-box'); t.append(el('p', 'piccolo', `Regola ${d.regola}: ${guida.regole_deduzione[d.regola]}`));
      if (d.rif_nome) t.append(el('p', 'piccolo', `Alimento di riferimento: ${d.rif_nome}${d.spiegazione ? ' (' + d.spiegazione + ')' : ''}.`));
      else if (d.spiegazione) t.append(el('p', 'piccolo', d.spiegazione + '.'));
      t.append(el('p', 'piccolo avviso-dedotto', 'Livello dedotto, non misurato: l’etichetta non basta sempre a stabilire i FODMAP; se puoi, chiedi al dietista.')); box.append(t);
    }
    if (a.confronto?.discordanza) box.append(el('p', 'discordanza', 'Discordanza fra le fonti: ' + a.confronto.discordanza));
    if (a.confronto?.nota_parziale) box.append(el('p', 'piccolo', a.confronto.nota_parziale));
    if (a.confronto?.rif_opposti) {
      const alto = a.confronto.rif_opposti.some(x => x.rif === 'rosso');
      box.append(el('p', 'discordanza', alto ? 'Le fonti forniscono indicazioni discordanti: un’altra app di riferimento lo dà come ALTO. Il livello non è confermato. Preferisci alimenti e porzioni con contenuto documentato e valuta la tua tolleranza, preferibilmente con un dietista.' : 'Un’altra app di riferimento dà questo alimento come basso in FODMAP, mentre qui risulta alto per prudenza (porzione o fonte diversa). Con porzioni piccole può essere diverso.'));
    }
    if (s.gruppi.length) box.append(el('p', '', 'Gruppi FODMAP: ' + s.gruppi.join(', ')));
    else box.append(el('p', 'piccolo', 'Gruppi FODMAP: non indicati dalla fonte.'));
    if (s.nota) box.append(el('p', 'piccolo', s.nota));
    const f = el('ul', 'fonti-voce'); for (const x of s.fonti) { const li = el('li', 'piccolo'); const link = document.createElement('a'); link.href = x.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = x.testo; li.append(link, ` · fonte del ${x.data}, letta il ${x.letta}`); f.append(li); }
    box.append(f, el('p', 'piccolo', `Voce rivista il ${s.rivista}.`));
    return box;
  }
  function disegna() {
    const risultati = cerca(guida, st);
    conta.textContent = `${risultati.length} ${risultati.length === 1 ? "alimento" : "alimenti"} su ${guida.alimenti.length}`;
    lista.replaceChildren();
    for (const a of risultati.slice(0, 200)) {
      const lv = livelloStandard(a); const per = perTe(a, st.tolleranze);
      const d = document.createElement('details'); d.className = 'voce-guida'; if (st.aperto === a.id) d.open = true;
      d.addEventListener('toggle', () => { if (d.open) st.aperto = a.id; else if (st.aperto === a.id) st.aperto = null; });
      const sm = el('summary'); const dot = el('span', 'semaforo ' + lv); dot.setAttribute('role', 'img'); dot.setAttribute('aria-label', 'Livello ' + NOME_LIVELLO[lv] + (a.tipo === 'dedotto' ? ', dedotto' : ''));
      const nome = el('span', 'nome', a.nome); const stato = el('span', 'per-te ' + per.stato, NOME_STATO[per.stato]); const ETI = { classe: 'solo classe', calcolato: a.calcolo && !a.calcolo.completo ? 'calcolato parziale' : 'calcolato' }; const tipo = a.tipo === 'dedotto' ? el('span', 'etichetta-dedotto', 'dedotto') : ETI[a.tipo] ? el('span', 'solo-classe piccolo tipo-' + a.tipo, ETI[a.tipo]) : null;
      sm.append(dot, nome, ...(tipo ? [tipo] : []), stato); d.append(sm);
      const fav = el('button', 'preferito', st.preferiti.includes(a.id) ? '★ Tra i preferiti' : '☆ Aggiungi ai preferiti'); fav.type = 'button'; fav.setAttribute('aria-pressed', String(st.preferiti.includes(a.id)));
      fav.addEventListener('click', () => { st.preferiti = st.preferiti.includes(a.id) ? st.preferiti.filter(x => x !== a.id) : [...st.preferiti, a.id]; salva('guida.preferiti', st.preferiti); fav.textContent = st.preferiti.includes(a.id) ? '★ Tra i preferiti' : '☆ Aggiungi ai preferiti'; fav.setAttribute('aria-pressed', String(st.preferiti.includes(a.id))); });
      d.append(dettaglio(a), el('p', 'piccolo', per.testo), fav); lista.append(d);
    }
    if (!risultati.length) lista.append(el('p', 'piccolo', 'Nessun alimento trovato. Se non c’è, la guida non ha una fonte pubblica letta per quell’alimento: vedi «Alimenti non coperti» qui sotto.'));
  }
  const leg = document.createElement('details'); leg.className = 'legenda-guida'; leg.append(el('summary', '', 'Legenda dei colori'));
  for (const [lv, testo] of [['verde', 'Verde: basso in FODMAP alla porzione indicata (dato misurato o fonte pubblica).'], ['giallo', 'Giallo: medio o al limite; dipende dalla porzione.'], ['rosso', 'Rosso: alto in FODMAP alla porzione indicata.']]) { const r = el('p', 'riga-legenda'); const d = el('span', 'semaforo ' + lv); d.setAttribute('aria-hidden', 'true'); r.append(d, ' ' + testo); leg.append(r); }
  const rd = el('p', 'riga-legenda'); rd.append(el('span', 'etichetta-dedotto', 'dedotto'), ' Il colore è dedotto da una regola scritta o da un alimento analogo: nessun dato proprio, non misurato né confermato.'); leg.append(rd);
  const cc = document.createElement('details'); cc.className = 'come-calcola'; cc.append(el('summary', '', 'Come si calcola e che cosa significano i tipi'));
  const tc = {}; for (const a of guida.alimenti) tc[a.tipo] = (tc[a.tipo] ?? 0) + 1;
  cc.append(el('p', 'piccolo', `Voci: ${guida.alimenti.length} (calcolate ${tc.calcolato ?? 0}, porzioni Monash ${tc.porzione ?? 0}, solo classe ${tc.classe ?? 0}, dedotte ${tc.dedotto ?? 0}).`),
    el('p', 'piccolo', 'Calcolato: contenuto per gruppo FODMAP (g per 100 g) letto in articoli scientifici, moltiplicato per la porzione e confrontato con le soglie per porzione pubblicate (Varney 2017): oligosaccaridi 0,20 g (0,30 g per cereali, legumi, frutta secca), sorbitolo e mannitolo 0,20 g, polioli totali 0,40 g, fruttosio in eccesso 0,15 g, lattosio 1 g. Rosso: sopra la soglia. Giallo: tra il 75% e il 100% (banda prudenziale nostra, non validata clinicamente e non di Monash). Verde: sotto il 75%. Per il fruttosio in eccesso si usa sempre 0,15 g (Varney ammette 0,40 g per frutta e verdura fresche se è l’unico FODMAP: noi restiamo più prudenti).'),
    el('p', 'piccolo', 'Se mancano gruppi, il calcolo è «parziale»: può dire «alto» ma non basta per dire «basso». Ordine delle fonti: prima gli studi con misure (calcolo completo), poi la fonte più autorevole (Monash), poi il dedotto. Se le fonti non concordano la discordanza è scritta nella scheda.'),
    el('p', 'piccolo', 'Dedotto: nessun dato proprio; il livello viene da una regola scritta o da un alimento analogo. Si vede col suo colore e l’etichetta «dedotto»: non misurato e non confermato, per questo «per te» resta «da verificare» se non hai segnato le tolleranze.'));
  const ru = el('ul', 'piccolo'); for (const [k, t] of Object.entries(guida.regole_deduzione)) ru.append(el('li', '', `${k}: ${t}`)); cc.append(ru);
  const nc = document.createElement('details'); nc.className = 'non-coperti'; nc.append(el('summary', '', `Alimenti non coperti (${guida.non_coperte.length})`), el('p', 'piccolo', 'Alimenti che ci si aspetta di trovare e per i quali non c’è una fonte pubblica letta. Non sono «sicuri» né «da evitare»: manca il dato. Per questi serve l’app Monash o il dietista.'));
  const ul = el('ul', 'piccolo'); for (const x of guida.non_coperte) ul.append(el('li', '', `${x.alimento}: ${x.motivo}`)); nc.append(ul);
  const fonti = document.createElement('details'); fonti.className = 'fonti-guida'; fonti.append(el('summary', '', 'Fonti usate'));
  const ul2 = el('ul', 'piccolo'); for (const [id, f] of Object.entries(guida.fonti)) { const li = el('li'); const a = document.createElement('a'); a.href = f.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = f.testo; li.append(`${id}: `, a, ` · ${f.data} · letta il ${f.letta}`); ul2.append(li); } fonti.append(ul2, el('p', 'piccolo', `Dati rivisti il ${guida.revisione}. ${guida.nota}`));
  radice.append(leg, cc, nc, fonti);
  disegnaTol(); disegna();
}
