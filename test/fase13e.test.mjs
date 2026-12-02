// D1355: sfondo sempre bianco, niente tema scuro automatico
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const l = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = l('style.css').replace(/\/\*[\s\S]*?\*\//g, ''), html = l('index.html'), sw = l('sw.js'), man = JSON.parse(l('manifest.webmanifest'));
const rgb = h => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(k => parseInt(h.slice(k, k + 2), 16)); };
const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const contrasto = (a, b) => { const x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const root = css.match(/:root\{([^}]*)\}/)[1]; const v = n => (root.match(new RegExp('--' + n + ':(#[0-9a-f]{3,6})', 'i')) ?? [])[1];
test('C1 nessun tema scuro nel CSS, color-scheme solo light', () => {
  assert.doesNotMatch(css, /prefers-color-scheme/); assert.doesNotMatch(css, /color-scheme:\s*light dark/); assert.match(css, /color-scheme:\s*light\s*[;}]/);
  const m = html.match(/<meta name="color-scheme" content="([^"]*)"/); assert.ok(m); assert.equal(m[1].trim(), 'light');
});
test('C2 sfondo del body bianco, senza sfumatura verde', () => {
  assert.equal(v('sfondo').toLowerCase(), '#fff'); assert.equal(v('alto').toLowerCase(), '#fff');
  const body = css.match(/(?:^|[\s}])body\{([^}]*)\}/)[1]; assert.match(body, /background:[^;]*var\(--sfondo\)/);
  assert.doesNotMatch(body, /gradient/);
});
test('C3 testo e testo tenue leggibili sul bianco', () => {
  assert.ok(contrasto(v('testo'), '#fff') >= 7); assert.ok(contrasto(v('tenue'), '#fff') >= 4.5);
});
test('C4 service worker v45 e manifest bianco', () => { assert.match(sw, /app-cibo-static-v45/); assert.equal(man.background_color.toLowerCase(), '#ffffff'); });
