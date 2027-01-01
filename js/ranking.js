// Reglas del ranking, sin pantalla ni internet, para poder probarlas (tests.html).
import { addDays, pos } from './core.js';

export const BLOCKS = [
  ['Empuje', ['press-banca', 'press-militar', 'flexiones']],
  ['Tirón', ['jalon', 'jalon-neutro', 'dominadas', 'curl-predicador', 'curl-barra', 'curl-z', 'curl-manc']],
  ['Pierna', ['sentadilla', 'peso-muerto', 'peso-muerto-sumo', 'prensa']],
];
export const WINDOW = 90; // días que cuentan
export const ASK = 30; // cada cuánto se pide el peso
export const GRACE = 45; // días tras los que se pausa el puesto

// Cada bloque vale su mejor ejercicio, así probar uno nuevo nunca resta. El total es el promedio de los tres.
export function score(ranks) {
  const b = BLOCKS.map(([, ids]) => { const l = ranks.filter(r => r.p != null && ids.includes(r.base)).map(r => r.p); return l.length ? Math.max(...l) : null; });
  return { b: b.map(x => (x == null ? null : Math.round(x))), s: b.includes(null) ? null : Math.round(b.reduce((a, x) => a + x, 0) / 3) };
}

export function makeCard({ ranks, days, goal, week, weightDate, today, share }) {
  return { v: 1, ...score(ranks), days, goal, week, until: weightDate ? addDays(weightDate, GRACE) : '', on: today, share: !!share };
}

// Lo que llega de internet se valida: solo números y fechas en su rango.
const day = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
const pct = v => (typeof v === 'number' && v >= 0 && v <= 100 ? Math.round(v) : null);
export function cleanCard(c) {
  const b = [0, 1, 2].map(i => pct(c?.b?.[i]));
  return { s: b.includes(null) ? null : pct(c?.s), b, days: Math.min(7, pos(c?.days)), goal: Math.min(7, Math.max(1, pos(c?.goal))), week: day(c?.week), until: day(c?.until), on: day(c?.on), share: !!c?.share };
}

// Texto de por qué alguien no tiene puesto; vacío = compite.
export function paused(c, today) {
  if (!c.until) return 'Falta registrar su peso';
  if (c.s == null) return `Falta ${BLOCKS.filter((_, i) => c.b[i] == null).map(x => x[0].toLowerCase()).join(' y ') || 'registrar ejercicios'}`;
  if (c.until < today) return 'Falta actualizar su peso';
  if (!c.on || addDays(c.on, GRACE) < today) return 'Sin actividad reciente';
  return '';
}

// Ordena y asigna puestos; con el mismo puntaje comparten puesto.
export function standings(members, today) {
  const l = members.map(m => ({ ...m, why: paused(m.card, today) }));
  const on = l.filter(m => !m.why).sort((a, b) => b.card.s - a.card.s || a.name.localeCompare(b.name, 'es'));
  on.forEach((m, i) => { m.place = i && on[i - 1].card.s === m.card.s ? on[i - 1].place : i + 1; m.gap = on[0].card.s - m.card.s; });
  return [...on, ...l.filter(m => m.why).sort((a, b) => a.name.localeCompare(b.name, 'es'))];
}
export const weekly = (members, week) => members.map(m => ({ id: m.id, name: m.name, days: m.card.week === week ? m.card.days : 0, goal: m.card.goal }))
  .sort((a, b) => Math.min(1, b.days / b.goal) - Math.min(1, a.days / a.goal) || b.days - a.days || a.name.localeCompare(b.name, 'es'));

const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sin 0/O ni 1/I
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(12))].map(n => ABC[n % 32]).join('');
export const cleanCode = s => { const c = String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length === 12 && [...c].every(x => ABC.includes(x)) ? c : ''; };
export const showCode = c => c.match(/.{4}/g).join('-');
export function cleanRank(r) {
  const code = cleanCode(r?.code), name = String(r?.name ?? '').trim().slice(0, 30);
  return code && name ? { code, name, uid: String(r.uid ?? '').slice(0, 128), refresh: String(r.refresh ?? '').slice(0, 4000), share: r.share === true } : null;
}
