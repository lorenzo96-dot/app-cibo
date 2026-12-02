// D1424 (158 A, nota «la categoria non puoi sceglierla in automatico?»): categoria PROPOSTA da nome e ingredienti, con regole fisse e prudenti.
// Mai una scelta: l'app la mostra come «categoria proposta» e Lorenzo la conferma o la cambia con un tocco. Nel dubbio nessuna proposta (null).
// Regole scritte prima della prova sui 100 prodotti veri (work/app-cibo-nutriscore-20261202/ESITO.md).
const norm = t => ` ${String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
const PAROLE = {
  formaggio: ['formaggio', 'formaggi', 'cheese', 'fromage', 'queso', 'kase', 'mozzarella', 'parmigiano', 'grana padano', 'pecorino', 'gorgonzola', 'ricotta', 'mascarpone', 'provolone', 'emmental', 'gouda', 'cheddar', 'brie', 'camembert', 'asiago', 'taleggio', 'scamorza', 'stracchino', 'feta', 'burrata', 'caciotta', 'fontina', 'raclette', 'edamer', 'maasdam', 'crescenza', 'primosale', 'montasio', 'caprino', 'robiola', 'philadelphia', 'sottilette'],
  bevanda: ['bibita', 'bibite', 'bevanda', 'bevande', 'beverage', 'drink', 'boisson', 'bebida', 'succo', 'succhi', 'juice', 'jus', 'zumo', 'saft', 'aranciata', 'limonata', 'cola', 'soda', 'gassosa', 'chinotto', 'tonica', 'tonic', 'birra', 'beer', 'biere', 'cerveza', 'te freddo', 'tea', 'infuso', 'tisana', 'acqua', 'water', 'eau', 'agua', 'wasser', 'energy drink', 'smoothie', 'spremuta', 'nettare', 'sparkling'],
  grassi: ['olio', 'oil', 'huile', 'aceite', 'burro', 'butter', 'beurre', 'mantequilla', 'margarina', 'margarine', 'panna', 'cream', 'creme', 'strutto', 'noci', 'noce', 'nuts', 'nut', 'noix', 'nueces', 'mandorle', 'mandorla', 'almonds', 'amandes', 'nocciole', 'nocciola', 'hazelnuts', 'noisettes', 'pistacchi', 'pistacchio', 'pistachios', 'arachidi', 'peanuts', 'cacahuetes', 'anacardi', 'cashew', 'pinoli', 'semi di', 'seeds', 'graines', 'semillas', 'sesamo', 'girasole', 'lino', 'chia', 'zucca semi', 'tahini'],
  carne_rossa: ['prosciutto', 'salame', 'salami', 'salsiccia', 'salsicce', 'mortadella', 'bresaola', 'pancetta', 'speck', 'wurstel', 'wurst', 'hamburger', 'manzo', 'bovino', 'maiale', 'suino', 'agnello', 'vitello', 'ham', 'sausage', 'beef', 'pork', 'lamb', 'jambon', 'saucisson', 'saucisse', 'bacon', 'cotechino', 'coppa', 'guanciale', 'nduja', 'lardo', 'carne', 'meat', 'viande', 'carne di', 'cotto', 'crudo', 'culatello', 'zampone', 'porchetta']
};
// Parole che indicano un piatto o un prodotto composto: lì il nome non dice la categoria, quindi nessuna proposta.
const COMPOSTI = ['pizza', 'torta', 'torte', 'gnocchi', 'lasagn', 'tortellin', 'ravioli', 'cappelletti', 'cracker', 'crackers', 'grissini', 'biscott', 'biscuit', 'snack', 'patatine', 'chips', 'barretta', 'barrette', 'bar', 'panino', 'tramezzin', 'sandwich', 'salsa', 'sauce', 'sugo', 'condimento', 'pesto', 'zuppa', 'minestra', 'soup', 'insalata', 'piadina', 'focaccia', 'pane', 'pasta', 'ripieno', 'ripiena', 'ripieni', 'gelato', 'ghiacciolo', 'yogurt', 'cioccolat', 'chocolate', 'crema', 'cereal', 'muesli', 'granola', 'merenda', 'plumcake', 'croissant', 'brioche', 'dolce', 'dessert', 'budino', 'sorbetto', 'tonno', 'sgombro', 'sardine', 'acciughe', 'filetti', 'sott olio', 'sottolio', 'sott aceto', 'in olio', 'conserva', 'polpa', 'passata', 'pomodor', 'carciof', 'funghi', 'verdure', 'legumi', 'fagioli', 'ceci', 'lenticchie', 'frutta', 'marmellata', 'confettura', 'miele', 'crostini', 'risotto', 'riso', 'cous', 'polenta', 'pollo', 'tacchino', 'chicken', 'turkey', 'pesce', 'fish', 'salmone', 'gamberi', 'sciroppo', 'syrup', 'concentrat', 'polvere', 'powder', 'solubile', 'capsule', 'cialde', 'caffe', 'coffee', 'cacao', 'integratore', 'vitamin', 'proteic', 'protein', 'shake', 'frullato', 'latte', 'milk', 'lait', 'leche', 'milch', 'kefir', 'mousse', 'uova', 'uovo', 'maionese', 'mayonnaise', 'ketchup', 'senape', 'dado', 'brodo'];
const ha = (t, lista) => lista.some(p => t.includes(` ${p} `) || (p.length > 4 && t.includes(` ${p}`)));
const primi = (ing, n) => norm(String(ing ?? '').split(/[,;]/).slice(0, n).join(','));
// {id, perche} oppure null (nessuna proposta). id: generico | bevanda | grassi | formaggio | carne_rossa.
export function proponiCategoria(nome, ingredienti) {
  const n = norm(nome), ing = norm(ingredienti);
  if (!n.trim() || !ing.trim()) return null;
  const voci = String(ingredienti).replace(/^\s*(ingredienti|ingredients)\s*:/i, '').split(/[,;]/).map(x => x.trim()).filter(Boolean);
  const composto = ha(n, COMPOSTI);
  const trovate = Object.keys(PAROLE).filter(k => ha(n, PAROLE[k]));
  // formaggio: nome da formaggio, ingredienti del latte, niente farine né altro di composto
  if (trovate.length === 1 && trovate[0] === 'formaggio' && !ha(n, COMPOSTI.filter(c => !['pane', 'crema'].includes(c)))) {
    if (ha(primi(ingredienti, 2), ['latte', 'milk', 'lait', 'leche', 'milch', 'caglio', 'rennet', 'presure']) && !ha(ing, ['farina', 'flour', 'farine', 'harina', 'mehl', 'pasta', 'pane', 'uova', 'pomodor', 'carne', 'prosciutto', 'pollo', 'verdur'])) return { id: 'formaggio', perche: 'nome da formaggio e ingredienti a base di latte' };
    return null;
  }
  // bevanda: nome da bevanda e primo ingrediente acqua o succo/estratto, niente composti
  if (trovate.length === 1 && trovate[0] === 'bevanda' && !composto) {
    if (ha(primi(ingredienti, 1), ['acqua', 'water', 'eau', 'agua', 'wasser', 'succo', 'juice', 'jus', 'zumo', 'saft', 'te ', 'tea', 'the', 'infuso'])) return { id: 'bevanda', perche: 'nome da bevanda e primo ingrediente acqua o succo' };
    return null;
  }
  // grassi: nome da grasso/olio/frutta secca/semi, al massimo 3 ingredienti e il primo dello stesso tipo
  if (trovate.length === 1 && trovate[0] === 'grassi' && !composto && voci.length <= 3) {
    if (ha(primi(ingredienti, 1), PAROLE.grassi) || ha(primi(ingredienti, 1), ['olive', 'oliva', 'olives', 'grassi', 'latte', 'cream', 'panna', 'creme', 'semi', 'oleaginos'])) return { id: 'grassi', perche: 'nome da grasso, olio, frutta secca o semi e pochi ingredienti' };
    return null;
  }
  // carne rossa: nome da carne rossa/salume e primo ingrediente carne (maiale, manzo...), niente pollame o pesce
  if (trovate.length === 1 && trovate[0] === 'carne_rossa' && !ha(n, COMPOSTI.filter(c => !['crudo', 'cotto'].includes(c)))) {
    if (ha(primi(ingredienti, 1), ['carne', 'maiale', 'suino', 'suina', 'manzo', 'bovino', 'bovina', 'vitello', 'agnello', 'pork', 'beef', 'lamb', 'meat', 'viande', 'porc', 'boeuf', 'cerdo', 'jambon', 'prosciutto', 'coscia', 'spalla', 'pancetta']) && !ha(ing, ['pollo', 'tacchino', 'chicken', 'turkey', 'pesce', 'tonno', 'farina', 'pasta', 'formaggio', 'pomodor'])) return { id: 'carne_rossa', perche: 'nome da salume o carne rossa e primo ingrediente carne' };
    return null;
  }
  // generico: solo se né il nome né gli ingredienti toccano le altre quattro famiglie, e il nome dice un alimento comune
  if (!trovate.length && composto && !ha(ing, ['acqua gassata', 'anidride carbonica', 'carbon dioxide', 'dioxyde de carbone', 'olio', 'oil', 'burro', 'butter', 'formaggio', 'cheese', 'fromage', 'queso', 'carne', 'meat', 'maiale', 'suino', 'manzo', 'bovino', 'pork', 'beef', 'prosciutto', 'salame', 'mandorle', 'nocciole', 'noci', 'arachidi', 'pistacchi', 'panna', 'cream', 'latte', 'milk', 'lait', 'leche', 'succo', 'juice', 'jus', 'zumo', 'dolcificant', 'sweetener']) && !ha(primi(ingredienti, 1), ['acqua', 'water', 'eau', 'agua', 'wasser'])) return { id: 'generico', perche: 'alimento comune senza ingredienti da bevanda, formaggio, grasso o carne rossa' };
  return null;
}
