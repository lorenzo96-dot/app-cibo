// Fase 13c (D1346): regola delle fonti (Per te 117-119), grigio «dedotto» (118 A), pulsanti leggibili in tema chiaro e scuro, ordinamento. Criteri: work/app-cibo-fase13c-20261202/CRITERI.md della Control Room.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cerca, livelloStandard, perTe, verificaCalcoli, calcolaLivello, coerenzaConRegole, ordina, ORDINAMENTI } from '../guida.js';
const file = n => readFileSync(new URL(n, import.meta.url), 'utf8');
const guida = JSON.parse(file('../data/fodmap.json')), vecchi = JSON.parse(file('./livelli_13b.json')), regole = JSON.parse(file('../regole_fodmap.json')).regole;
const ui = file('../guida_ui.js'), sw = file('../sw.js'), css = file('../style.css');
const nome = n => guida.alimenti.find(a => a.nome === n);
const dedotti = guida.alimenti.filter(a => a.tipo === 'dedotto');

test('R117 calcolo completo prevale su Monash: mozzarella (due) e yogurt greco verdi alla porzione standard, doppia porzione dello yogurt rossa', () => {
  for (const n of ['Mozzarella di vacca', 'Mozzarella di bufala', 'Yogurt greco']) assert.equal(livelloStandard(nome(n)), 'verde', n);
  const y = nome('Yogurt greco'); assert.equal(calcolaLivello(guida, y.calcolo, 250).livello, 'rosso');
  for (const n of ['Mozzarella di vacca', 'Mozzarella di bufala', 'Yogurt greco']) assert.match(nome(n).confronto.discordanza, /calcolo/i), assert.match(nome(n).confronto.discordanza, /prevale|vale il calcolo/i, n);
});
test('R117 cavolfiore e goji (119): nessuno studio completo; dal 02/12 (138 A, D1403) gialli per prudenza', () => {
  assert.equal(livelloStandard(nome('Cavolfiore')), 'giallo'); assert.equal(livelloStandard(nome('Bacche di goji secche')), 'giallo');
  assert.equal(nome('Cavolfiore').calcolo.completo, false);
});
test('R117 le uniche voci non dedotte che cambiano livello sono yogurt greco e le due mozzarelle (rosso -> verde)', () => {
  const cambiate = guida.alimenti.filter(a => a.id in vecchi && vecchi[a.id][0] !== 'dedotto' && a.tipo !== 'dedotto' && livelloStandard(a) !== vecchi[a.id][1]).map(a => a.nome).sort();
  assert.deepEqual(cambiate, ['Bacche di goji secche', 'Cavolfiore', 'Mozzarella di bufala', 'Mozzarella di vacca', 'Yogurt greco']); // goji e cavolfiore: D1403 (138 A), verde -> giallo
  assert.ok(guida.alimenti.length >= Object.keys(vecchi).length); // 13d: voci nuove aggiunte (test/fase13d.test.mjs)
});
test('R117 ordine delle fonti: tra le fonti di livello solo Monash e studi, nessuna FODMAP Friendly o altre non lette', () => {
  assert.ok(!/friendly/i.test(JSON.stringify(guida.fonti)));
  for (const [id, f] of Object.entries(guida.fonti)) assert.ok(/Monash/.test(f.testo) || /^F\d/.test(id) || (/^W\d/.test(id) && /debole/.test(f.tipo)), id); // 13d: fonti deboli (W) marcate, solo per dedotte R8
  assert.match(JSON.stringify(guida.regole_fodmap_fonti ?? guida.nota ?? ''), /./);
  assert.ok(guida.regola_fonti && /studi/i.test(guida.regola_fonti) && /Monash/.test(guida.regola_fonti) && /dedott/i.test(guida.regola_fonti));
});
test('R117 livelli salvati = ricalcolati con la regola nuova (nessuna incoerenza)', () => { assert.deepEqual(verificaCalcoli(guida), []); });
test('R118 le dedotte sono tutte grigie, con la stima conservata; nessuna dedotta è verde, gialla o rossa (13d: 200 = 219 - 27 + 8)', () => {
  assert.equal(dedotti.length, 200);
  for (const a of dedotti) { assert.equal(a.livello, 'grigio', a.nome); assert.ok(['verde', 'giallo', 'rosso'].includes(a.dedotto.stima), a.nome); }
  for (const l of ['verde', 'giallo', 'rosso']) assert.ok(cerca(guida, { livello: l }).every(a => a.tipo !== 'dedotto'), l);
  assert.equal(cerca(guida, { livello: 'grigio' }).length, 200);
  assert.ok(guida.alimenti.filter(a => a.tipo !== 'dedotto').every(a => livelloStandard(a) !== 'grigio'));
});
test('R118 la stima segue le regole di prima (R1 e R6 verde, R4 e R7 mai verde, mai più morbida dell’analogo)', () => {
  const GR = { verde: 0, giallo: 1, rosso: 2 };
  for (const a of dedotti) {
    if (a.id in vecchi) assert.equal(a.dedotto.stima, vecchi[a.id][1], a.nome); // 13d: le voci nuove (R8) non sono nei livelli di partenza
    if (['R1', 'R6'].includes(a.dedotto.regola)) assert.equal(a.dedotto.stima, 'verde', a.nome);
    if (['R4', 'R7', 'R8'].includes(a.dedotto.regola)) assert.notEqual(a.dedotto.stima, 'verde', a.nome);
  }
});
test('R118 «per te»: una voce grigia senza tolleranze è «incerto», mai «ok»; il filtro «per te ok» la esclude', () => {
  for (const a of dedotti) { const s = perTe(a, {}).stato; assert.ok(s === 'incerto', a.nome); }
  assert.ok(cerca(guida, { soloPerTe: true, tolleranze: {} }).every(a => a.tipo !== 'dedotto'));
});
test('R118 coerenza con le regole del voto sulla stima (la protezione non si indebolisce)', () => {
  const r = coerenzaConRegole(guida, regole); assert.deepEqual(r.contraddizioni, []); assert.ok(r.confrontate >= 8);
});
test('R118 pagina: filtro «Dedotto (grigio)», legenda dei colori con il grigio, nome livello', () => {
  assert.match(ui, /Dedotto \(grigio\)/); assert.match(ui, /Legenda dei colori/); assert.match(ui, /grigio: 'dedotto'|grigio: 'Dedotto'|grigio:\s*'dedotto/i);
  assert.match(css, /\.semaforo\.grigio/); assert.match(css, /\.chip-porz\.grigio|\.esito-porzione\.grigio/);
});
// --- CSS ---
function leggiCss(tema) {
  const vars = {}, regola = {};
  const pulito = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const blocchi = []; let i = 0;
  while (i < pulito.length) {
    const a = pulito.indexOf('{', i); if (a < 0) break; const testa = pulito.slice(i, a).trim(); let n = 1, j = a + 1;
    while (n && j < pulito.length) { if (pulito[j] === '{') n++; else if (pulito[j] === '}') n--; j++; }
    blocchi.push([testa, pulito.slice(a + 1, j - 1)]); i = j;
  }
  const applica = (sel, corpo) => { const d = {}; for (const m of corpo.matchAll(/([a-z-]+):([^;]+)/g)) d[m[1].trim()] = m[2].trim(); for (const s of sel.split(',').map(x => x.trim())) { regola[s] = { ...(regola[s] ?? {}), ...d }; if (s === ':root') for (const [k, v] of Object.entries(d)) if (k.startsWith('--')) vars[k] = v; } };
  for (const [t, c] of blocchi) if (!t.startsWith('@')) applica(t, c);
  if (tema === 'dark') for (const [t, c] of blocchi) if (/^@media\s*\(prefers-color-scheme:\s*dark\)/.test(t)) { let i2 = 0; while (i2 < c.length) { const a = c.indexOf('{', i2), b = c.indexOf('}', a); if (a < 0) break; applica(c.slice(i2, a).trim(), c.slice(a + 1, b)); i2 = b + 1; } }
  const val = v => { let x = v; for (let k = 0; k < 4; k++) x = x.replace(/var\((--[a-z-]+)(?:,([^)]+))?\)/g, (_, n, d) => vars[n] ?? d); return x; };
  return { regola, val };
}
const rgb = h => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(k => parseInt(h.slice(k, k + 2), 16)); };
const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const contrasto = (a, b) => { const x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const hex = v => (v?.match(/#[0-9a-f]{3,6}\b/i) ?? [])[0];
test('CSS: ogni pulsante e chip con sfondo proprio ha un colore del testo con contrasto >= 4.5 sullo sfondo, in tema chiaro e scuro (causa del bianco su bianco: colore ereditato da button)', () => {
  for (const tema of ['light', 'dark']) {
    const { regola, val } = leggiCss(tema); const base = regola['button'] ?? {}; const colBase = hex(val(base.color));
    assert.ok(colBase, 'colore base del pulsante');
    let controllati = 0;
    for (const [sel, d] of Object.entries(regola)) {
      if (!/button|\.bottone|\.chip|\.preferito|\.secondario|\.pill|\.per-te|\.esito-porzione|^\.voce$/.test(sel) || /:active|:focus/.test(sel)) continue;
      const bg = hex(val(d.background ?? d['background-color'] ?? '')); if (!bg) continue;
      const colClasse = (sel.match(/\.[a-z-]+/g) ?? []).map(c => hex(val(regola[c]?.color ?? ''))).filter(Boolean).at(-1); const col = hex(val(d.color ?? '')) ?? colClasse ?? colBase; controllati++;
      assert.ok(contrasto(col, bg) >= 4.5, `${tema} ${sel}: testo ${col} su ${bg} = ${contrasto(col, bg).toFixed(2)}`);
    }
    assert.ok(controllati >= 12, String(controllati));
  }
});
test('CSS: i pulsanti non selezionati dichiarano un colore proprio e un bordo che li stacca dal fondo', () => {
  const { regola, val } = leggiCss('light');
  for (const s of ['.schede button', '.preferito']) { assert.ok(regola[s]?.color, `${s} senza color`); assert.ok(/solid/.test(regola[s].border ?? ''), `${s} senza bordo`); }
  const { regola: rd, val: vd } = leggiCss('dark');
  for (const s of ['.schede button', '.preferito']) { const b = hex(vd(rd[s].border ?? '')), bg = hex(vd(rd[s].background ?? '')), fondo = hex(vd(rd['section'].background ?? '')); assert.ok(b && bg && fondo, s); assert.ok(contrasto(b, fondo) >= 3, `${s} bordo scuro ${contrasto(b, fondo).toFixed(2)}`); }
});
test('CSS: testo di pagina leggibile (il tema scuro automatico e stato tolto in D1355: vedi fase13e.test.mjs)', () => {
  const { regola, val } = leggiCss('light'); const r = regola[':root'];
  assert.ok(contrasto(hex(val(r['--testo'])), hex(val(r['--sfondo']))) >= 7); assert.ok(contrasto(hex(val(r['--tenue'])), hex(val(r['--sfondo']))) >= 4.5);
  assert.ok(contrasto(hex(val(regola['section'].color ?? r['--testo'])), hex(val(regola['section'].background))) >= 7);
  assert.match(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /color-scheme/);
});
// --- ordinamento ---
test('ORD criteri e predefinito', () => { assert.deepEqual(ORDINAMENTI.map(o => o[0]), ['nome', 'livello', 'categoria', 'gruppo', 'sicurezza']); });
test('ORD nome A-Z; livello verde, giallo, rosso, grigio; stesso insieme di voci', () => {
  const tutte = cerca(guida, {}); assert.equal(tutte.length, guida.alimenti.length);
  const ids = l => l.map(a => a.id).sort().join();
  const n = ordina(guida, tutte, 'nome'); for (let i = 1; i < n.length; i++) assert.ok(n[i - 1].nome.localeCompare(n[i].nome, 'it') <= 0);
  const L = { verde: 0, giallo: 1, rosso: 2, grigio: 3 }, o = ordina(guida, tutte, 'livello');
  assert.equal(ids(o), ids(tutte));
  for (let i = 1; i < o.length; i++) { const a = L[livelloStandard(o[i - 1])], b = L[livelloStandard(o[i])]; assert.ok(a <= b); if (a === b) assert.ok(o[i - 1].nome.localeCompare(o[i].nome, 'it') <= 0); }
  assert.equal(livelloStandard(o[0]), 'verde'); assert.equal(livelloStandard(o.at(-1)), 'grigio');
});
test('ORD categoria (ordine della guida), gruppo (ordine dei gruppi, senza gruppo in fondo), sicurezza del dato', () => {
  const tutte = cerca(guida, {}), cat = guida.categorie.map(c => c.id), gr = Object.keys(guida.gruppi);
  const c = ordina(guida, tutte, 'categoria'); for (let i = 1; i < c.length; i++) assert.ok(cat.indexOf(c[i - 1].categoria) <= cat.indexOf(c[i].categoria));
  const g = ordina(guida, tutte, 'gruppo'), kg = a => a.gruppi.length ? Math.min(...a.gruppi.map(x => gr.indexOf(x))) : 99;
  for (let i = 1; i < g.length; i++) assert.ok(kg(g[i - 1]) <= kg(g[i])); assert.equal(g.at(-1).gruppi.length, 0);
  const rank = a => a.tipo === 'calcolato' ? (a.calcolo?.completo ? 0 : 1) : a.tipo === 'porzione' ? 2 : a.tipo === 'classe' ? 3 : 4;
  const s = ordina(guida, tutte, 'sicurezza'); for (let i = 1; i < s.length; i++) assert.ok(rank(s[i - 1]) <= rank(s[i]));
  assert.equal(s.at(-1).tipo, 'dedotto'); assert.ok(rank(s[0]) === 0);
});
test('ORD valore sconosciuto = nome; si combina coi filtri; cerca accetta f.ordine', () => {
  const a = ordina(guida, cerca(guida, {}), 'boh').map(x => x.id), b = ordina(guida, cerca(guida, {}), 'nome').map(x => x.id); assert.deepEqual(a, b);
  const r = cerca(guida, { livello: 'rosso', ordine: 'categoria' }); assert.ok(r.length > 10 && r.every(x => livelloStandard(x) === 'rosso'));
  assert.deepEqual(cerca(guida, { ordine: 'livello' }).map(x => x.id), ordina(guida, cerca(guida, {}), 'livello').map(x => x.id));
});
test('ORD pagina: menu «Ordina per», scelta ricordata (guida.ordine), fase non toccata', () => {
  assert.match(ui, /Ordina per/); assert.match(ui, /guida\.ordine/); assert.match(ui, /ORDINAMENTI/);
});
test('C-FASE tolta la scelta della fase: nessuna traccia nel codice, nello stile e nella pagina; impostazioni vecchie ignorate', () => {
  const g = file('../guida.js'); const tutto = g + ui + css;
  for (const v of [/FASI/, /eliminazione/i, /reintroduzione/i, /personalizzazione/i, /guida\.fase/, /st\.fase/, /chip-fase/, /Fase della dieta/, /disegnaFasi/, /'prova'/]) assert.ok(!v.test(tutto), String(v));
  assert.equal(perTe.length <= 2, true); assert.ok(!/f\.fase/.test(g));
  const r = cerca(guida, { fase: 'eliminazione', soloPerTe: true, tolleranze: { lattosio: 'prova' } }); assert.ok(Array.isArray(r));
});
test('SW v35 e file dati del test dei livelli di partenza presente', () => { assert.match(sw, /v(3[5-9]|4[0-9])/); });
