// Reglas del ranking, sin pantalla ni internet, para poder probarlas (tests.html).
import { addDays, doneSets, loadKg, pos } from './core.js';
import { LIBRARY, baseId, codesOf, variantOf } from './exercises.js';
import { ageCoef } from './standards.js';

export const BLOCKS = [
  ['Empuje', ['Pecho', 'Hombro', 'Tríceps']],
  ['Tirón', ['Espalda', 'Bíceps', 'Antebrazo']],
  ['Pierna', ['Cuádriceps', 'Femoral', 'Glúteo', 'Aductores', 'Pantorrilla']],
  ['Core y otros', ['Core', 'Otro']],
];
export const WINDOW = 90; // días que cuentan
export const ASK = 30; // cada cuánto se pide el peso
export const GRACE = 45; // días tras los que se pausa el puesto

/* ---------- Fuerza: unos contra otros, con cualquier ejercicio que tengan en común ---------- */

const LIB = new Map(LIBRARY.map(e => [e.id, e]));
const plain = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 30).trim();
const blockOf = muscle => Math.max(0, BLOCKS.findIndex(b => b[1].includes(muscle)));
// Mismo ejercicio en todos los celulares, juntando agarres. En los creados por la persona manda el nombre.
// A un lado se compara aparte, salvo con mancuernas: ahí siempre se anota el peso de una.
export function exKey(e) {
  const id = baseId(e.exId), codes = codesOf(e.exId), l = LIB.get(id), uni = codes.includes('uni') && (l ? !l.dumb : e.x2) ? '~uni' : '';
  if (l) return id + uni;
  const full = String(e.name), tail = codes.length ? variantOf({ id, name: '', type: e.type }, codes).name : '';
  const name = plain(tail && full.endsWith(tail) ? full.slice(0, -tail.length) : full);
  return name && `x${blockOf(BLOCKS.some(b => b[1].includes(e.muscle)) ? e.muscle : 'Otro')}${{ bw: 'c', time: 't' }[e.type] || 'p'}:${name}${uni}`;
}
export function keyInfo(key) {
  const uni = key.endsWith('~uni'), k = uni ? key.slice(0, -4) : key, l = LIB.get(k), own = /^x([0-3])[cpt]:([a-z0-9 ]{1,30})$/.exec(k);
  if (!l && !own) return null;
  const name = l ? l.name : own[2][0].toUpperCase() + own[2].slice(1);
  return { block: l ? blockOf(l.muscle) : +own[1], name: uni ? `${name}, a un lado` : name };
}
// Lo que levanta una mujer típica frente a un hombre típico, ya descontado el peso corporal. Ver SOURCES en standards.js.
const FEM = { Pecho: 0.46, Hombro: 0.58, 'Tríceps': 0.52, Espalda: 0.7, 'Bíceps': 0.56, Antebrazo: 0.56, Core: 0.65, Otro: 0.65 }, FEM_LEG = 0.74, FEM_ID = [[/^prensa/, 0.84], [/^(sentadilla|hack|peso-muerto|rumano|rack-pull)/, 0.68]], FEM_BW = { Espalda: 0.59 }, FEM_BW_REST = 0.71;
// Marca de una serie comparable entre personas: carga × repeticiones (Epley) entre peso corporal^(2/3). Es un ajuste aproximado
// y, con muchas repeticiones, mide más resistencia que fuerza. Por tiempo cuentan los segundos, y más si se agrega peso.
export function mark({ id = '', type, muscle, kg, reps, bw, sex, age }) {
  if (!(reps > 0) || !['h', 'm'].includes(sex)) return 0;
  const walk = id === 'paseo-granjero'; // aquí manda lo que se carga
  if (type === 'time' && !walk) return kg > 0 && bw > 0 ? reps * (1 + kg / bw) : reps;
  const load = (type === 'bw' ? bw : 0) + kg;
  if (!(bw > 0) || !(load > 0)) return 0;
  const fem = sex === 'h' ? 1 : type === 'bw' ? FEM_BW[muscle] || FEM_BW_REST : FEM_ID.find(x => x[0].test(id))?.[1] || FEM[muscle] || FEM_LEG;
  if (walk) return kg * reps / bw ** (2 / 3) * ageCoef(age) / fem;
  return load * (reps === 1 ? 1 : 1 + Math.min(reps, type === 'bw' ? 100 : 20) / 30) / bw ** (2 / 3) * ageCoef(age) / fem;
}
// Mejor marca de cada ejercicio en los últimos días que cuentan.
export function marks(sessions, today, { bwOf, ageOn, sex }) {
  const from = addDays(today, -WINDOW), m = new Map();
  for (const s of sessions) {
    if (s.date < from || s.date > today) continue;
    const bw = bwOf(s), age = ageOn(s.date);
    for (const e of s.entries) {
      const k = exKey(e), id = baseId(e.exId), muscle = LIB.get(id)?.muscle || e.muscle;
      if (!k) continue;
      const v = Math.max(0, ...doneSets(e).map(x => mark({ id, type: e.type, muscle, kg: loadKg(x.load), reps: x.reps, bw, sex, age })));
      if (!v) continue;
      const x = m.get(k) || { v: 0, date: '' };
      m.set(k, { v: Math.max(x.v, v), date: s.date > x.date ? s.date : x.date });
    }
  }
  // La fila del grupo tiene un tamaño máximo: si no caben todos, van los más recientes.
  const out = {}; let size = 0;
  for (const [k, { v }] of [...m].sort((a, b) => b[1].date.localeCompare(a[1].date) || a[0].localeCompare(b[0]))) {
    const n = Number(v.toPrecision(3)), len = JSON.stringify(k).length + String(n).length + 2;
    if (size + len > MAX) break;
    size += len; out[k] = n;
  }
  return out;
}
const MAX = 1700;
// En cada ejercicio que hagan al menos dos, el mejor vale 100 y los demás su proporción. Cada bloque promedia sus ejercicios
// y el puntaje promedia los bloques. Lo que solo hace una persona no da ni quita.
export function duel(members) {
  const top = new Map();
  members.forEach(m => Object.entries(m.card.ex || {}).forEach(([k, v]) => { const t = top.get(k) || { n: 0, max: 0 }; t.n++; t.max = Math.max(t.max, v); top.set(k, t); }));
  const avg = l => l.reduce((a, x) => a + x, 0) / l.length;
  return new Map(members.map(m => {
    const by = BLOCKS.map(() => []), ex = {};
    Object.entries(m.card.ex || {}).forEach(([k, v]) => { const t = top.get(k); if (t.n > 1) { ex[k] = 100 * v / t.max; by[keyInfo(k).block].push(ex[k]); } });
    const b = by.map(l => (l.length ? avg(l) : null)), has = b.filter(x => x != null);
    return [m.id, { ex, b: b.map(x => (x == null ? null : Math.round(x))), s: has.length ? Math.round(avg(has)) : null }];
  }));
}

/* ---------- Mejora del mes: un extra, no cambia el puntaje ---------- */

const BEFORE = 60; // días anteriores al mes que sirven de punto de partida
const TOP = 3; // cuentan los ejercicios que más subieron
// Una serie en un solo número, para comparar a cada quien consigo mismo. Si tiene bajadas, cuenta la primera parte.
const value = (type, s, bw) => (type === 'time' ? s.reps : ((type === 'bw' ? bw : 0) + loadKg(s.load)) * (1 + Math.min(s.reps, 30) / 30));
export function monthGain(sessions, today, bw = 60) {
  const first = `${today.slice(0, 7)}-01`, from = addDays(first, -BEFORE), m = new Map();
  // Un ejercicio repetido el mismo día cuenta una vez, con su mejor serie, aunque sea en otro entrenamiento.
  const days = new Map();
  for (const s of sessions) {
    if (s.date < from || s.date > today) continue;
    const best = days.get(s.date) || new Map();
    for (const e of s.entries) {
      const v = Math.max(0, ...doneSets(e).map(x => value(e.type, x, bw)));
      if (v > (best.get(e.exId)?.v || 0)) best.set(e.exId, { v, name: e.name });
    }
    days.set(s.date, best);
  }
  for (const [date, best] of [...days].sort((a, b) => a[0].localeCompare(b[0]))) {
    for (const [exId, { v, name }] of best) {
      const x = m.get(exId) || { exId, name, base: 0, now: 0 };
      // Punto de partida: lo mejor de los 60 días anteriores o, si no hay, la primera vez del mes.
      if (date < first || !x.base) x.base = Math.max(x.base, v); else x.now = Math.max(x.now, v);
      m.set(exId, x);
    }
  }
  const all = [...m.values()].filter(x => x.now > 0).map(x => ({ exId: x.exId, name: x.name, gain: Math.max(0, x.now / x.base - 1) }));
  const top = all.filter(x => x.gain > 0.0005).sort((a, b) => b.gain - a.gain).slice(0, TOP);
  // Porcentaje promedio de esos tres; lo que falte cuenta como 0 y cada uno aporta 50 % como mucho, por si hubo un error al anotar.
  return { up: Math.round(top.reduce((a, x) => a + Math.min(0.5, x.gain), 0) / TOP * 1000) / 10, top, measured: all.length };
}

export function makeCard({ ex, days, goal, week, weightDate, today, share, up = 0 }) {
  return { v: 3, ex, days, goal, week, until: weightDate ? addDays(weightDate, GRACE) : '', on: today, up, share: !!share };
}

// Lo que llega de internet se valida: solo números y fechas en su rango.
const day = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
export function cleanCard(c) {
  const own = c?.ex && typeof c.ex === 'object' && !Array.isArray(c.ex);
  const ex = own ? Object.fromEntries(Object.entries(c.ex).slice(0, 200).filter(([k, v]) => typeof v === 'number' && v > 0 && v < 1e5 && keyInfo(k))) : null;
  return { ex, days: Math.min(7, pos(c?.days)), goal: Math.min(7, Math.max(1, pos(c?.goal))), week: day(c?.week), until: day(c?.until), on: day(c?.on),
    up: typeof c?.up === 'number' ? Math.round(pos(c.up, 50) * 10) / 10 : null, share: !!c?.share };
}

// Texto de por qué alguien no tiene puesto; vacío = compite.
export function paused(c, today) {
  if (!c.ex) return 'Falta que abra el ranking en la versión nueva';
  if (!c.until) return 'Falta registrar su peso';
  if (c.until < today) return 'Falta actualizar su peso';
  if (!c.on || addDays(c.on, GRACE) < today) return 'Sin actividad reciente';
  return '';
}

// Ordena y asigna puestos; con el mismo puntaje comparten puesto. Quien está en pausa no sirve de rival.
export function standings(members, today) {
  const l = members.map(m => ({ ...m, why: paused(m.card, today), ex: {}, b: BLOCKS.map(() => null), s: null })), d = duel(l.filter(m => !m.why));
  l.forEach(m => { if (!d.has(m.id)) return; Object.assign(m, d.get(m.id)); if (m.s == null) m.why = 'Falta un ejercicio en común'; });
  const on = l.filter(m => !m.why).sort((a, b) => b.s - a.s || a.name.localeCompare(b.name, 'es'));
  on.forEach((m, i) => { m.place = i && on[i - 1].s === m.s ? on[i - 1].place : i + 1; m.gap = on[0].s - m.s; });
  return [...on, ...l.filter(m => m.why).sort((a, b) => a.name.localeCompare(b.name, 'es'))];
}
// Cada ejercicio en común, con los puntos de cada quien.
export function versus(list) {
  const m = new Map();
  list.forEach(p => Object.entries(p.ex).forEach(([k, v]) => m.set(k, [...(m.get(k) || []), { id: p.id, name: p.name, v: Math.round(v) }])));
  return BLOCKS.map(([t], i) => [t, [...m].filter(([k]) => keyInfo(k).block === i).map(([k, l]) => ({ name: keyInfo(k).name, l: l.sort((a, b) => b.v - a.v || a.name.localeCompare(b.name, 'es')) })).sort((a, b) => a.name.localeCompare(b.name, 'es'))]).filter(x => x[1].length);
}
export const weekly = (members, week) => members.map(m => ({ id: m.id, name: m.name, days: m.card.week === week ? m.card.days : 0, goal: m.card.goal }))
  .sort((a, b) => Math.min(1, b.days / b.goal) - Math.min(1, a.days / a.goal) || b.days - a.days || a.name.localeCompare(b.name, 'es'));
// up null = su app todavía no envía la mejora.
export const gains = (members, today) => members.map(m => ({ id: m.id, name: m.name, up: m.card.up == null ? null : m.card.on.slice(0, 7) === today.slice(0, 7) ? m.card.up : 0 }))
  .sort((a, b) => (b.up ?? -1) - (a.up ?? -1) || a.name.localeCompare(b.name, 'es'));

const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sin 0/O ni 1/I
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(12))].map(n => ABC[n % 32]).join('');
export const cleanCode = s => { const c = String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length === 12 && [...c].every(x => ABC.includes(x)) ? c : ''; };
export const showCode = c => c.match(/.{4}/g).join('-');
export function cleanRank(r) {
  const code = cleanCode(r?.code), name = String(r?.name ?? '').trim().slice(0, 30);
  return code && name ? { code, name, uid: String(r.uid ?? '').slice(0, 128), refresh: String(r.refresh ?? '').slice(0, 4000), share: r.share === true, ok: r.ok === true } : null;
}
