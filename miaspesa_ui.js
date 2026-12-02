// D1361: sezione «La mia spesa». Dati in data/miaspesa.json (aggiornabili); logica in miaspesa.js.
import { verifica, ESITI, AVVISO, percento } from './miaspesa.js';
const el = (tag, cls, testo) => { const e = document.createElement(tag); if (cls) e.className = cls; if (testo !== undefined) e.textContent = testo; return e; };
export async function avviaMiaSpesa(radice, scarica = fetch) {
  const r = await scarica('./data/miaspesa.json'); if (!r.ok) { radice.textContent = 'La mia spesa non è disponibile: dati non caricati.'; return; }
  const d = await r.json(); const err = verifica(d);
  radice.replaceChildren(el('h2', '', 'La mia spesa'), el('p', 'avviso-fisso', d.avviso || AVVISO));
  if (err.length) { radice.append(el('p', 'piccolo', `Dati non coerenti: ${err[0]}`)); return; }
  if (d.note?.length) { const ul = el('ul', 'note-spesa'); for (const n of d.note) ul.append(el('li', 'piccolo', n)); radice.append(ul); }
  const ri = d.riepilogo;
  const num = (n, nome, cls) => { const c = el('div', `conta-esito ${cls}`); c.append(el('strong', '', String(n)), el('span', '', nome)); return c; };
  const riga = el('div', 'riepilogo-spesa'); riga.append(num(ri.ok, 'OK', 'ok'), num(ri.limitare, 'Da limitare', 'lim'), num(ri.ko, 'KO', 'ko'));
  radice.append(el('p', 'piccolo', `${ri.analizzati} prodotti della tua lista. ${percento(ri.ok, ri.analizzati)} OK, ${percento(ri.limitare, ri.analizzati)} da limitare, ${percento(ri.ko, ri.analizzati)} KO. Dei ${ri.ok} OK, ${ri.ok_dedotti} sono giudizi dedotti (alimenti semplici, non verificati nella guida).`), riga);
  const cor = el('div', 'correzioni'); cor.append(el('h3', '', 'Le 5 correzioni più utili'));
  const ol = el('ol'); for (const c of ri.correzioni) { const li = el('li'); li.append(el('strong', '', c.titolo), el('span', 'riga-dett', c.testo), el('span', 'riga-dett', `Riguarda ${c.n} prodotti: ${c.prodotti.join(', ')}.`)); ol.append(li); }
  cor.append(ol); radice.append(cor);
  const nav = el('div', 'pasti-nav'); nav.setAttribute('role', 'group'); nav.setAttribute('aria-label', 'Pasto');
  const corpo = el('div', 'pasto-corpo'); let corrente = d.pasti[0].id;
  const voce = (i, cls) => {
    const v = el('div', `voce-spesa ${cls}`); const t = el('div', 'riga-nome'); t.append(el('strong', '', i.nome)); if (i.dedotto) t.append(el('span', 'marca-dedotto', 'dedotto')); if (i.disaccordo) t.append(el('span', 'marca-dedotto marca-disaccordo', 'pareri in disaccordo')); v.append(t, el('span', 'riga-dett', i.motivo));
    if (i.porzione) v.append(el('span', 'riga-dett porz', `Quanto: ${i.porzione}.`));
    if (i.controlla) v.append(el('span', 'riga-dett ctl', `Controlla: ${i.controlla}`));
    if (i.alternative?.length) v.append(el('span', 'riga-dett alt-per', `Cerca: ${i.alternative.join(', ')}.`));
    return v;
  };
  const disegna = () => {
    const p = d.pasti.find(x => x.id === corrente); corpo.replaceChildren();
    for (const b of nav.children) { const on = b.dataset.id === corrente; b.classList.toggle('attivo', on); b.setAttribute('aria-pressed', String(on)); }
    for (const [chiave, titolo, cls] of ESITI) {
      const lista = p[chiave]; const det = document.createElement('details'); det.className = `blocco-spesa ${cls}`; if (chiave === 'ok') det.open = true; // D1369: i consigli (alternative) restano chiusi
      det.append(el('summary', '', `${titolo} (${lista.length})`));
      if (!lista.length) det.append(el('p', 'piccolo', 'Nessuno.'));
      for (const i of lista) {
        if (chiave === 'alternative') { const v = el('div', 'voce-spesa alt'); const t = el('div', 'riga-nome'); t.append(el('strong', '', i.nome)); if (i.guida === 'N') t.append(el('span', 'marca-dedotto', 'non in guida')); else if (i.guida === 'D') t.append(el('span', 'marca-dedotto', 'dedotto')); v.append(t, el('span', 'riga-dett', `Dove: ${i.dove}.`), el('span', 'riga-dett', i.perche), el('span', 'riga-dett alt-per', `Al posto di: ${i.per.join(', ')}.`)); det.append(v); }
        else det.append(voce(i, cls));
      }
      corpo.append(det);
    }
  };
  for (const p of d.pasti) { const b = el('button', '', `${p.nome} (${p.conteggi.ok + p.conteggi.limitare + p.conteggi.ko})`); b.type = 'button'; b.dataset.id = p.id; b.addEventListener('click', () => { corrente = p.id; disegna(); }); nav.append(b); }
  radice.append(nav, corpo);
  if (ri.fuori_analisi?.length) radice.append(el('p', 'piccolo', `Non alimentari, non valutati: ${ri.fuori_analisi.join(', ')}.`));
  radice.append(el('p', 'piccolo', `${d.fonte} Giudizi del ${d.data}. ${d.legenda.dedotto}`));
  disegna();
}
