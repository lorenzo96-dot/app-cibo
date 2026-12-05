// v51 (Lorenzo 05/12): niente grigio per le voci dedotte, colore del livello dedotto ed etichetta «dedotto». Criteri: work/app-cibo-v51-20261205/CRITERI.md della Control Room.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cerca, livelloStandard, perTe, ordina, LIVELLI, ORDINAMENTI } from '../guida.js';
const file = n => readFileSync(new URL(n, import.meta.url), 'utf8');
const guida = JSON.parse(file('../data/fodmap.json'));
const ui = file('../guida_ui.js'), css = file('../style.css'), sw = file('../sw.js'), html = file('../index.html');
const dedotti = guida.alimenti.filter(a => a.tipo === 'dedotto');
test('C1 nessuna voce grigia: dati, livelli, ordinamento, pagina e stile della guida', () => {
  assert.ok(guida.alimenti.every(a => livelloStandard(a) !== 'grigio' && a.livello !== 'grigio'));
  assert.deepEqual(LIVELLI, ['verde', 'giallo', 'rosso']);
  assert.equal(cerca(guida, { livello: 'grigio' }).length, 0);
  assert.doesNotMatch(JSON.stringify(guida), /grigi/i);
  assert.doesNotMatch(ui, /grigi/i);
  assert.doesNotMatch(css, /(semaforo|chip-porz|esito-porzione)\.grigio/);
  assert.doesNotMatch(ORDINAMENTI.map(o => o[1]).join(), /grigi/i);
});
test('C2 ogni dedotta ha il colore del suo livello dedotto; il filtro per livello la comprende', () => {
  assert.equal(dedotti.length, 200);
  for (const a of dedotti) assert.equal(livelloStandard(a), a.dedotto.stima, a.nome);
  for (const l of LIVELLI) assert.equal(cerca(guida, { livello: l, tipo: 'dedotto' }).length, dedotti.filter(a => a.dedotto.stima === l).length, l);
  assert.deepEqual(LIVELLI.map(l => cerca(guida, { livello: l, tipo: 'dedotto' }).length), [94, 56, 50]);
});
test('C3 etichetta «dedotto» ben visibile nell’elenco e nella scheda', () => {
  assert.match(ui, /el\('span', 'etichetta-dedotto', 'dedotto'\)/);
  assert.ok((ui.match(/'etichetta-dedotto'/g) ?? []).length >= 3, 'elenco, scheda e legenda');
  const r = css.match(/\.etichetta-dedotto\{([^}]*)\}/); assert.ok(r, 'stile mancante');
  assert.match(r[1], /background:#1c2b27/); assert.match(r[1], /color:#fff/); assert.match(r[1], /font-weight:800/);
});
test('C5 ordinamento: livello verde, giallo, rosso; sicurezza del dato lascia le dedotte in fondo', () => {
  const o = ordina(guida, cerca(guida, {}), 'livello').map(a => LIVELLI.indexOf(livelloStandard(a)));
  assert.ok(o.every((x, i) => x >= 0 && (!i || o[i - 1] <= x)));
  const s = ordina(guida, cerca(guida, {}), 'sicurezza');
  assert.ok(s.slice(-dedotti.length).every(a => a.tipo === 'dedotto'));
});
test('C6 «per te» invariato: una dedotta, anche verde, non diventa «ok» né «evita» da sola; le tolleranze valgono come prima', () => {
  const tutteSi = Object.fromEntries(Object.keys(guida.gruppi).map(g => [g, 'si']));
  for (const a of dedotti) {
    assert.deepEqual([perTe(a, {}).stato, perTe(a, {}).testo], ['incerto', 'Livello dedotto, non misurato: non confermato.'], a.nome);
    assert.equal(perTe(a, tutteSi).stato, a.gruppi.length ? 'ok' : 'incerto', a.nome);
  }
  const conGruppo = dedotti.find(a => a.gruppi.length);
  assert.equal(perTe(conGruppo, { [conGruppo.gruppi[0]]: 'no' }).stato, 'evita');
});
test('C7 versione 51 nel service worker e in pagina', () => {
  assert.match(sw, /app-cibo-static-v51/); assert.match(html, /id="versione">Versione 51</);
});
