// Logica pura della scansione (fase 6). La fotocamera vera non è provabile senza telefono.
export const parametroScan = ricerca => new URLSearchParams(String(ricerca ?? '')).get('scan') === '1';
export const codiceValido = raw => { const c = String(raw ?? '').trim(); return /^\d{8,14}$/.test(c) ? c : null; };
export function vibra(nav) { try { nav?.vibrate?.(80); } catch { /* nessuna vibrazione: nessun problema */ } }
