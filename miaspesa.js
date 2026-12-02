// D1361: «La mia spesa». Logica pura (senza DOM) sui dati di data/miaspesa.json, aggiornabili senza toccare il codice.
export const ESITI = [
  ['ok', 'Già comprati e OK', 'ok'],
  ['alternative', 'Alternative suggerite (non ancora comprate)', 'alt'],
  ['limitare', 'Da limitare', 'lim'],
  ['ko', 'KO (sconsigliati come abitudine)', 'ko'],
];
export const AVVISO = 'Indicazioni informative: non sostituiscono dietista o medico.';
// Controlla che il file sia coerente: conteggi, avviso, alternative per ogni KO e da limitare.
export function verifica(d) {
  const errori = [];
  if (!d || !Array.isArray(d.pasti) || !d.riepilogo) return ['dati mancanti'];
  if (!d.avviso) errori.push('avviso mancante');
  let ok = 0, li = 0, ko = 0;
  for (const p of d.pasti) {
    ok += p.ok.length; li += p.limitare.length; ko += p.ko.length;
    if (p.conteggi.ok !== p.ok.length || p.conteggi.limitare !== p.limitare.length || p.conteggi.ko !== p.ko.length) errori.push(`conteggi del pasto ${p.id}`);
    for (const e of ['ok', 'ko']) for (const i of p[e]) if (i.disaccordo) errori.push(`${p.id}: «${i.nome}» in disaccordo ma non in «Da limitare»`);
    const note = new Set(p.alternative.map(a => a.nome));
    for (const i of [...p.limitare, ...p.ko]) for (const a of i.alternative ?? []) if (!note.has(a)) errori.push(`${p.id}: alternativa «${a}» non elencata`);
  }
  const r = d.riepilogo;
  if (r.ok !== ok || r.limitare !== li || r.ko !== ko || r.analizzati !== ok + li + ko) errori.push('riepilogo non coerente con i pasti');
  if (r.ok_dedotti + r.ok_verificati !== r.ok) errori.push('OK dedotti e verificati non sommano');
  return errori;
}
// Testo breve per le card di riepilogo.
export const percento = (n, tot) => tot ? `${Math.round(100 * n / tot)}%` : '0%';
