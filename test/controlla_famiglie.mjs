// uso: node test/controlla_famiglie.mjs  -> per categorie base, elenca le famiglie delle alternative proposte da Open Food Facts e segnala incoerenze (prima = senza filtro, dopo = con filtro)
import { famigliaUso, stessaFamiglia } from '../alternative.js';
const BASI = ['en:biscuits','en:dry-biscuits','en:chocolate-biscuits','en:biscuits-and-crackers','en:crackers','en:breadsticks','en:wafers','en:sweet-snacks','en:salty-snacks','en:potato-crisps','en:breads','en:sliced-breads','en:rusks','en:pastas','en:rices','en:breakfast-cereals','en:cereal-bars','en:yogurts','en:milks','en:cheeses','en:fruit-juices','en:sodas','en:waters','en:tomato-sauces','en:olive-oils','en:jams','en:chocolates','en:hams','en:canned-tunas','en:frozen-pizzas','en:fruits','en:legumes'];
const out = []; let incoerenti = 0, totale = 0;
for (const base of BASI) {
  const q = `categories:"${base}" AND countries:"en:italy" AND nutriscore_grade:(a OR b OR c OR d OR e)`;
  let hits = []; try { hits = (await (await fetch(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=60&fields=code,product_name,categories`, { headers: { 'User-Agent': 'app-cibo-controllo' } })).json()).hits ?? []; } catch { out.push(`${base}: servizio non raggiungibile`); continue; }
  const fb = famigliaUso([base], '');
  const conta = {}; let scartati = 0;
  for (const h of hits) { const cat = Array.isArray(h.categories) ? h.categories : []; const f = famigliaUso(cat, h.product_name ?? '') ?? '?'; conta[f] = (conta[f] ?? 0) + 1; totale++; if (!stessaFamiglia({ tags: [base], nome: '' }, { tags: cat, nome: h.product_name ?? '' })) { scartati++; incoerenti++; } }
  out.push(`${base} [${fb ?? '?'}] -> ${hits.length} candidati; famiglie: ${JSON.stringify(conta)}; scartati dal filtro: ${scartati}`);
}
console.log(out.join('\n')); console.log(`TOTALE candidati ${totale}, scartati ${incoerenti}`);
