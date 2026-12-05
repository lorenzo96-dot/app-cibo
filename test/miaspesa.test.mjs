// D1361: «La mia spesa». Criteri scritti prima in work/app-cibo-miaspesa-20261202/CRITERI.md
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { verifica, ESITI, AVVISO, percento } from '../miaspesa.js';
const l = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const d = JSON.parse(l('data/miaspesa.json')), html = l('index.html'), sw = l('sw.js'), app = l('app.js'), css = l('style.css');
test('M1 i dati sono coerenti (conteggi, alternative elencate, avviso)', () => { assert.deepEqual(verifica(d), []); assert.match(d.avviso, /non sostituiscono dietista o medico/); });
test('M2 ogni pasto ha i quattro blocchi e i pasti sono sei', () => {
  assert.deepEqual(ESITI.map(e => e[0]), ['ok', 'alternative', 'limitare', 'ko']); assert.deepEqual(d.pasti.map(p => p.id), ['colazione', 'pranzo', 'cena', 'spuntino', 'dispensa', 'bevande']);
  for (const p of d.pasti) for (const [k] of ESITI) assert.ok(Array.isArray(p[k]), `${p.id} ${k}`);
});
test('M3 riepilogo: 5 correzioni con prodotti veri della lista', () => {
  assert.equal(d.riepilogo.correzioni.length, 5);
  const tutti = new Set(d.pasti.flatMap(p => [...p.ok, ...p.limitare, ...p.ko].map(i => i.nome)));
  for (const c of d.riepilogo.correzioni) { assert.equal(c.n, c.prodotti.length); for (const n of c.prodotti) assert.ok(tutti.has(n), `${c.titolo}: ${n}`); }
});
test('M4 ogni KO e da limitare ha un motivo; i KO hanno almeno una alternativa; mai marche (nessuna alternativa vuota)', () => {
  for (const p of d.pasti) for (const i of [...p.ko, ...p.limitare]) { assert.ok(i.motivo.length > 5, i.nome); if (p.ko.includes(i)) assert.ok(i.alternative.length >= 1 && i.alternative.length <= 3, `KO ${i.nome}`); assert.ok(i.alternative.length <= 3); }
  for (const p of d.pasti) for (const i of p.limitare) assert.ok(i.porzione, `da limitare senza porzione: ${i.nome}`);
});
test('M5 le alternative suggerite non sono prodotti già nei OK dello stesso pasto e dicono dove cercare', () => {
  for (const p of d.pasti) { const ok = new Set(p.ok.map(i => i.nome.replace(/\s*\(.*?\)/, '').toLowerCase())); for (const a of p.alternative) { assert.ok(!ok.has(a.nome.toLowerCase()), a.nome); assert.ok(a.dove && a.perche && a.per.length, a.nome); assert.ok(['V', 'D', 'N'].includes(a.guida)); } }
});
test('M6 sezione collegata: bottone, sezione, vai(), service worker v51 con i file nuovi', () => {
  assert.match(html, /id="vai-spesa"[^>]*>La mia spesa</); assert.match(html, /<section id="miaspesa" hidden/);
  assert.match(app, /avviaMiaSpesa/); assert.match(app, /vai\('spesa'\)/);
  assert.match(sw, /app-cibo-static-v51/); for (const f of ['./miaspesa.js', './miaspesa_ui.js', './data/miaspesa.json']) assert.ok(sw.includes(`'${f}'`), f);
  assert.match(css, /:not\(#miaspesa\)/);
});
test('M7 il giudizio è onesto: gli OK dedotti sono dichiarati e sommano', () => {
  const r = d.riepilogo; assert.equal(r.ok_dedotti + r.ok_verificati, r.ok);
  const dedotti = d.pasti.flatMap(p => p.ok).filter(i => i.dedotto).length; assert.equal(dedotti, r.ok_dedotti);
  assert.equal(percento(1, 4), '25%'); assert.equal(percento(0, 0), '0%'); assert.equal(AVVISO.includes('dietista'), true);
});
test('M9 note del parere: fase restrittiva, KO non per sempre, senza glutine non è low FODMAP, dietista; controlla sui prodotti composti', () => {
  const n = d.note.join(' '); assert.match(n, /fase restrittiva/); assert.match(n, /non vietato per sempre/); assert.match(n, /Senza glutine/); assert.match(n, /dietista/);
  const c = d.pasti.flatMap(p => [...p.limitare, ...p.ko]).filter(i => i.controlla); assert.ok(c.length >= 15);
  for (const nome of ['sugo pronto', 'pesto', 'dado da brodo']) assert.ok(c.some(i => i.nome === nome), nome);
});
test('M8 verifica() segnala dati rotti', () => {
  const x = structuredClone(d); x.pasti[0].ok.pop(); assert.ok(verifica(x).length > 0);
  const y = structuredClone(d); y.pasti[0].ko[0].alternative.push('inesistente'); assert.ok(verifica(y).some(e => e.includes('inesistente')));
  assert.deepEqual(verifica(null), ['dati mancanti']);
});
test('M10 revisione completa D1365: conteggi del secondo parere e pareri in disaccordo sempre in «Da limitare» con motivo', () => {
  const r = d.riepilogo, v = r.revisione; assert.equal(v.giusti + v.discutibili + v.sbagliati + v.senza_verdetto, r.analizzati + 0);
  const dis = d.pasti.flatMap(p => [...p.ok, ...p.limitare, ...p.ko].filter(i => i.disaccordo)); assert.equal(dis.length, r.disaccordo); assert.ok(dis.length > 0);
  for (const p of d.pasti) for (const i of dis) { if (p.limitare.includes(i)) { assert.ok(i.porzione && i.motivo.length > 20, i.nome); } assert.ok(!p.ok.includes(i) && !p.ko.includes(i), i.nome); }
  assert.match(d.legenda.disaccordo, /pareri in disaccordo/); assert.match(l('miaspesa_ui.js'), /pareri in disaccordo/);
  const y = structuredClone(d); const q = y.pasti.flatMap(p => p.ko)[0]; q.disaccordo = true; assert.ok(verifica(y).some(e => e.includes('disaccordo')));
  assert.ok(!d.pasti.flatMap(p => [...p.limitare, ...p.ko]).some(i => i.alternative.includes('sciroppo di riso')));
});
