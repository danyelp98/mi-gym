// Plantillas HTML que escapan todo por defecto, más hojas, avisos y confirmaciones.
class Raw { constructor(s) { this.s = s; } }
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const val = v => v == null || v === false || v === true ? '' : v instanceof Raw ? v.s : Array.isArray(v) ? v.map(val).join('') : esc(v);
export const h = (st, ...v) => new Raw(st.reduce((a, s, i) => a + s + (i < v.length ? val(v[i]) : ''), ''));

const $ = id => document.getElementById(id);

const paths = {
  hoy: 'M4 5h16v15H4zM4 10h16M8 3v4M16 3v4', rutinas: 'M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1', progreso: 'M4 19h16M5 15l4-5 4 3 6-8',
  cuerpo: 'M12 3a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M5 11h14M12 11v5M12 16l-3 5M12 16l3 5', mas: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5', opciones: 'M12 5h.01M12 12h.01M12 19h.01',
  sync: 'M20 11a8 8 0 0 0-14.5-3.5M4 4v4.5h4.5M4 13a8 8 0 0 0 14.5 3.5M20 20v-4.5h-4.5', check: 'M5 12.5l4.5 4.5L19 7.5', back: 'M15 5l-7 7 7 7', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', x: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
};
export const icon = n => new Raw(`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[n]}"/></svg>`);

let sheetFn = null;
export function openSheet(fn) {
  sheetFn = fn;
  const d = $('sheet');
  d.innerHTML = fn().s;
  if (!d.open) d.showModal();
  d.scrollTop = 0;
}
export const drawSheet = () => { if (sheetFn && $('sheet').open) { const d = $('sheet'), y = d.scrollTop; d.innerHTML = sheetFn().s; d.scrollTop = y; } };
export const closeSheet = () => { sheetFn = null; if ($('sheet').open) $('sheet').close(); };

let toastT;
const toastEl = $('toast');
export function toast(msg, kind = '') {
  const t = toastEl;
  t.textContent = msg;
  t.className = `show ${kind}`;
  // Un popover queda por encima de las hojas abiertas.
  if (t.showPopover) { try { t.hidePopover(); } catch { /* ya oculto */ } t.showPopover(); }
  else (document.querySelector('dialog[open]') || document.body).append(t);
  clearTimeout(toastT);
  toastT = setTimeout(() => { t.className = ''; try { t.hidePopover?.(); } catch { /* ya oculto */ } }, kind === 'pr' ? 4500 : 3000);
}

export const ask = (title, text, yes = 'Aceptar', danger = false) => new Promise(ok => {
  const d = $('confirm');
  d.innerHTML = h`<form method="dialog"><h2>${title}</h2><p>${text}</p><div class="row end">
    <button class="btn" value="no">Cancelar</button><button class="btn ${danger ? 'danger' : 'primary'}" value="yes">${yes}</button></div></form>`.s;
  d.returnValue = 'no';
  d.onclose = () => ok(d.returnValue === 'yes'); // también cubre Esc y el gesto de volver
  d.querySelector('form').onsubmit = e => ok(e.submitter?.value === 'yes');
  d.showModal();
});
