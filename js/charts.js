import { fromKey, round } from './core.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs, parent, text) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  parent?.append(e);
  return e;
};
export const shortDate = k => fromKey(k).toLocaleDateString('es', { day: 'numeric', month: 'short' });
export const longDate = k => fromKey(k).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });

function ticks(min, max, n = 4) {
  const raw = (max - min || 1) / n, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find(s => s * mag >= raw) * mag;
  const out = [];
  for (let v = Math.floor(min / step) * step; ; v += step) { out.push(round(v, 4)); if (v >= max - 1e-9) return out; }
}
const compact = (v, big) => (big ? `${round(v / 1000, 1)}K` : `${round(v, 2)}`);

// Curva suave que pasa por todos los puntos sin inventar picos ni valles (Hermite monótona).
function curve(P) {
  const n = P.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return d.map((_, i) => { const h = (P[i + 1][0] - P[i][0]) / 3; return `M${P[i][0]} ${P[i][1]}C${P[i][0] + h} ${P[i][1] + h * m[i]} ${P[i + 1][0] - h} ${P[i + 1][1] - h * m[i + 1]} ${P[i + 1][0]} ${P[i + 1][1]}`; });
}

// points: [{d:'YYYY-MM-DD', y, note?}] · kind: 'line' | 'bar' · partial: el último periodo aún no termina (tramo punteado)
export function chart(box, { points, unit, name, kind = 'line', smooth = false, partial = false }) {
  box.textContent = '';
  if (!points.length) return;
  const W = Math.max(260, box.clientWidth), H = 210, top = 22, bottom = 26;
  const ys = points.map(p => p.y);
  let lo = kind === 'bar' ? 0 : Math.min(...ys), hi = Math.max(...ys);
  if (kind === 'line' && hi - lo < hi * 0.04) { lo = Math.max(0, lo - hi * 0.03); hi += hi * 0.03; }
  if (hi === lo) hi = lo + 1;
  const tk = ticks(lo, hi), y0 = tk[0], y1 = tk[tk.length - 1], big = y1 >= 10000;
  const labels = tk.map(v => compact(v, big));
  const left = Math.max(...labels.map(l => l.length)) * 7 + 12, right = 20;
  const Y = v => top + (1 - (v - y0) / (y1 - y0)) * (H - top - bottom);
  const t = points.map(p => fromKey(p.d).getTime()), t0 = t[0], t1 = t[t.length - 1];
  const band = (W - left - right) / points.length;
  const X = i => kind === 'bar' ? left + band * (i + 0.5) : t1 === t0 ? left + (W - left - right) / 2 : left + 6 + ((t[i] - t0) / (t1 - t0)) * (W - left - right - 6);

  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, tabindex: 0, role: 'img', 'aria-label': `${name}. ${points.length} registros, último ${round(ys[ys.length - 1])} ${unit}. Usa las flechas para recorrerla.` });
  tk.forEach((v, i) => {
    el('line', { x1: left, x2: W - right, y1: Y(v), y2: Y(v), class: i ? 'grid' : 'axis' }, svg);
    el('text', { x: left - 8, y: Y(v) + 4, 'text-anchor': 'end', class: 'tick' }, svg, labels[i]);
  });
  const xl = points.length === 1 ? [0] : [0, points.length - 1];
  xl.forEach((i, k) => el('text', { x: xl.length === 1 ? X(i) : k ? W - right : left, y: H - 6, 'text-anchor': xl.length === 1 ? 'middle' : k ? 'end' : 'start', class: 'tick' }, svg, shortDate(points[i].d)));

  const cross = el('line', { y1: top, y2: H - bottom, class: 'cross', visibility: 'hidden' }, svg);
  const bars = [];
  if (kind === 'line') {
    if (points.length > 1 && smooth) {
      const seg = curve(points.map((p, i) => [X(i), Y(p.y)])), open = partial ? seg.pop() : '';
      if (seg.length) el('path', { d: seg.join(''), class: 'line' }, svg);
      if (open) el('path', { d: open, class: 'line open' }, svg);
    } else if (points.length > 1) el('path', { d: points.map((p, i) => `${i ? 'L' : 'M'}${X(i)} ${Y(p.y)}`).join(''), class: 'line' }, svg);
    if (points.length <= 20) points.forEach((p, i) => el('circle', { cx: X(i), cy: Y(p.y), r: 4, class: 'dot' }, svg));
    else el('circle', { cx: X(points.length - 1), cy: Y(ys[ys.length - 1]), r: 4, class: 'dot' }, svg);
  } else {
    const w = Math.max(1, Math.min(24, band - (band > 4 ? 2 : 0.5)));
    points.forEach((p, i) => {
      const x = X(i) - w / 2, b = Y(0), y = Y(p.y), r = Math.min(4, b - y, w / 2);
      bars.push(el('path', { d: p.y > 0 ? `M${x} ${b}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${b}Z` : '', class: 'bar' }, svg));
    });
  }
  const last = points.length - 1;
  if (kind === 'line') el('text', { x: Math.min(W - 2, X(last) + (kind === 'bar' ? 14 : 8)), y: Math.max(13, Y(ys[last]) - 10), 'text-anchor': 'end', class: 'endlabel' }, svg, `${ys[last] >= 1000 ? Math.round(ys[last]).toLocaleString('es') : compact(ys[last])} ${unit}`);
  const mark = el('circle', { r: 5, class: 'dot', visibility: 'hidden' }, svg);

  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.hidden = true;
  box.append(svg, tip);

  let cur = last;
  const show = i => {
    cur = i;
    const p = points[i];
    if (kind === 'line') {
      cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('visibility', 'visible');
      mark.setAttribute('cx', X(i)); mark.setAttribute('cy', Y(p.y)); mark.setAttribute('visibility', 'visible');
    } else bars.forEach((b, k) => b.classList.toggle('on', k === i));
    tip.textContent = '';
    const s = document.createElement('strong');
    s.textContent = `${round(p.y).toLocaleString('es')} ${unit}`;
    const d = document.createElement('span');
    d.textContent = p.label || longDate(p.d);
    tip.append(s, d);
    if (p.note) { const n = document.createElement('span'); n.textContent = p.note; tip.append(n); }
    tip.hidden = false;
    tip.style.left = `${Math.min(W - tip.offsetWidth, Math.max(0, X(i) - tip.offsetWidth / 2))}px`;
  };
  const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); mark.setAttribute('visibility', 'hidden'); bars.forEach(b => b.classList.remove('on')); };
  const at = e => {
    const x = e.clientX - svg.getBoundingClientRect().left;
    let b = 0;
    points.forEach((_, i) => { if (Math.abs(X(i) - x) < Math.abs(X(b) - x)) b = i; });
    show(b);
  };
  svg.addEventListener('pointermove', at);
  svg.addEventListener('pointerdown', at);
  svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hide(); });
  svg.addEventListener('blur', hide);
  svg.addEventListener('keydown', e => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) { e.preventDefault(); show(Math.min(last, Math.max(0, tip.hidden ? last : cur + d))); }
    if (e.key === 'Escape') hide();
  });
}
