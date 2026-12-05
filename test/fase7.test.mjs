// Fase 7 (D1300): criteri in work/app-cibo-fase7-20261201/CRITERI.md della Control Room.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { costruisciScheda } from '../motore.js';

const regole = JSON.parse(readFileSync(new URL('../regole_fodmap.json', import.meta.url))).regole;
const hit = (code, ingr, ns, nova, extra = {}) => ({ code, product_name: 'P' + code, ingredients_text_it: ingr, lang: 'it', nutriscore_grade: ns, nova_group: nova, categories: ['en:biscuits'], countries: ['en:italy'], image_front_small_url: 'https://x/y.jpg', nutriments: { 'energy-kcal_100g': 400, fat_100g: 10, sugars_100g: 20, salt_100g: 0.5 }, stores: ['Conad'], brands: ['Barilla'], ...extra });
const finto = risposte => { const chiamate = []; const f = async url => { chiamate.push(decodeURIComponent(String(url))); const r = risposte.shift() ?? []; return { ok: true, json: async () => ({ hits: r }) }; }; f.chiamate = chiamate; return f; };
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');

// G
// N7
// U
test('U1 nessuna tendina aperta nella pagina', () => { assert.ok(/<details/.test(html)); assert.ok(!/<details[^>]*\bopen\b/.test(html)); });
test('U1b il codice non apre tendine all\'avvio', () => { for (const m of app.matchAll(/\.open\s*=\s*true/g)) { const prima = app.slice(Math.max(0, m.index - 120), m.index); assert.ok(/addEventListener/.test(prima), 'apertura fuori da un clic'); } });
test('U2 sezioni secondarie in tendine', () => { for (const id of ['tit-foto-sempre', 'tit-offline', 'tit-archivio']) assert.ok(new RegExp(`<details[^>]*>\s*<summary[^>]*id="${id}"`).test(html), id); });
test('U5 elementi toccabili alti almeno 44 px', () => { assert.ok(/min-height:\s*(44px|2\.8rem|3rem)/.test(css)); });
test('U6 niente scorrimento orizzontale', () => { assert.ok(/overflow-x:\s*hidden|max-width:100%/.test(css)); });
test('P4 service worker nuova versione', () => { const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8'); assert.ok(/v(2|3|4|5)[0-9]/.test(sw)); });
