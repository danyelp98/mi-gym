// Cálculos puros: sin pantalla ni almacenamiento, para poder probarlos (tests.html).

import { cleanRank } from './ranking.js';

export const LB = 0.45359237;
const EPS = 0.01;

export const num = (v, d = 0) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : d;
};
export const pos = (v, max = 5000) => Math.min(max, Math.max(0, num(v)));
export const round = (n, d = 1) => { const f = 10 ** d; return Math.round((n + Number.EPSILON) * f) / f; };
export const toKg = (v, u) => (u === 'lb' ? v * LB : v);
export const fromKg = (kg, u) => (u === 'lb' ? kg / LB : kg);
export const fmtKg = (kg, u, d = 1) => `${round(fromKg(kg, u), d)} ${u}`;
export const clone = o => JSON.parse(JSON.stringify(o));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/* ---------- Cargas ----------
   Barra:   {mode:'bar', bar:{v,u}, plates:[{v,u,n}]}  (n = discos POR LADO)
   Directo: {mode:'direct', kg, lb}                    (se suman)            */

export const loadKg = l => !l ? 0 : l.mode === 'bar'
  ? toKg(l.bar.v, l.bar.u) + 2 * l.plates.reduce((s, p) => s + p.n * toKg(p.v, p.u), 0)
  : l.kg + l.lb * LB;

export function describeLoad(l) {
  if (l.mode === 'bar') {
    const bar = l.bar.v ? `Barra ${l.bar.v} ${l.bar.u}` : 'Sin barra';
    if (!l.plates.length) return bar;
    return `${bar} + por lado: ${l.plates.map(p => `${p.n > 1 ? p.n + '×' : ''}${p.v} ${p.u}`).join(' + ')}`;
  }
  const parts = [];
  if (l.kg) parts.push(`${l.kg} kg`);
  if (l.lb) parts.push(`${l.lb} lb`);
  return parts.join(' + ') || '0 kg';
}

export function addPlate(load, v, u, delta = 1) {
  const l = clone(load);
  const p = l.plates.find(x => x.v === v && x.u === u);
  if (p) p.n = Math.min(20, p.n + delta);
  else if (delta > 0) l.plates.push({ v, u, n: delta });
  l.plates = l.plates.filter(x => x.n > 0).sort((a, b) => toKg(b.v, b.u) - toKg(a.v, a.u));
  return l;
}

// Suma un incremento total. En barra pone la mitad en cada lado y junta discos chicos (1.25+1.25 -> 2.5).
export function addIncrement(load, inc, available = []) {
  if (load.mode !== 'bar') {
    const l = clone(load);
    l[inc.u] = round(l[inc.u] + inc.v, 2);
    return l;
  }
  let v = inc.v / 2;
  let l = addPlate(load, v, inc.u);
  for (;;) {
    const p = l.plates.find(x => x.v === v && x.u === inc.u);
    if (!p || p.n < 2 || !available.some(a => a.v === v * 2 && a.u === inc.u)) return l;
    l = addPlate(addPlate(l, v, inc.u, -2), v * 2, inc.u);
    v *= 2;
  }
}

// Combinación de discos por lado más cercana al objetivo, mezclando kg y lb.
export function solvePlates(targetKg, bar, available) {
  const barKg = toKg(bar.v, bar.u);
  const need = (Math.min(targetKg, 700) - barKg) / 2;
  const load = { mode: 'bar', bar: { ...bar }, plates: [] };
  if (need > 0 && available.length) {
    const G = 0.01;
    const coins = available.map(p => Math.round(toKg(p.v, p.u) / G));
    const size = Math.ceil(need / G) + Math.min(...coins) + 1;
    const count = new Uint16Array(size).fill(65535);
    const from = new Int16Array(size).fill(-1);
    count[0] = 0;
    for (let w = 1; w < size; w++) {
      for (let i = 0; i < coins.length; i++) {
        const c = coins[i];
        if (c <= w && count[w - c] !== 65535 && count[w - c] + 1 < count[w]) { count[w] = count[w - c] + 1; from[w] = i; }
      }
    }
    // Penaliza un poco cada disco: evita usar cinco discos por ganar 100 g.
    let best = 0, bestScore = Infinity;
    for (let w = 0; w < size; w++) {
      if (count[w] === 65535) continue;
      const score = Math.abs(w * G - need) * 2 + count[w] * 0.1;
      if (score < bestScore) { bestScore = score; best = w; }
    }
    let l = load;
    while (best > 0) { const i = from[best]; l = addPlate(l, available[i].v, available[i].u); best -= coins[i]; }
    load.plates = l.plates;
  }
  const total = loadKg(load);
  return { load, total, diff: total - targetKg };
}

/* ---------- Marcas y estadísticas ---------- */

// Epley. Con más de 12 repeticiones deja de ser confiable, así que no se calcula.
export const e1rm = (kg, reps) => reps < 1 || reps > 12 || kg <= 0 ? 0 : reps === 1 ? kg : kg * (1 + reps / 30);

export const doneSets = entry => entry.sets.filter(s => s.done && s.reps > 0);

// Una serie puede llevar bajadas: drops = [{load, reps}]. Es una sola serie: las marcas salen de la primera parte y el volumen las suma todas.
const setStats = (type, s, bwKg) => {
  const kg = loadKg(s.load), more = (s.drops || []).reduce((v, p) => v + p.reps * (loadKg(p.load) + (type === 'bw' && bwKg > 0 ? bwKg : 0)), 0);
  if (type === 'time') return { kg: 0, e1: 0, reps: s.reps, vol: 0 };
  if (type === 'bw') {
    const total = bwKg > 0 ? bwKg + kg : 0;
    return { kg, e1: e1rm(total, s.reps), reps: s.reps, vol: s.reps * (total || kg) + more };
  }
  return { kg, e1: e1rm(kg, s.reps), reps: s.reps, vol: s.reps * kg + more };
};

export function bestOf(entry, bwKg = 0, sets = doneSets(entry)) {
  return sets.reduce((b, s) => {
    const x = setStats(entry.type, s, bwKg);
    // x2: unilateral en polea o máquina; se anota un lado y el volumen cuenta los dos.
    return { kg: Math.max(b.kg, x.kg), e1: Math.max(b.e1, x.e1), reps: Math.max(b.reps, x.reps), vol: b.vol + x.vol * (entry.x2 ? 2 : 1), sets: b.sets + 1 };
  }, { kg: 0, e1: 0, reps: 0, vol: 0, sets: 0 });
}

export const sessionVolume = (s, muscle = '') => s.entries.reduce((v, e) => (muscle && e.muscle !== muscle ? v : v + bestOf(e, s.bwKg).vol), 0);
export const sessionSets = s => s.entries.reduce((v, e) => v + doneSets(e).length, 0);

export const byDate = (a, b) => (a.start || 0) - (b.start || 0);

export function history(sessions, exId, exceptId) {
  const out = [];
  for (const s of [...sessions].sort(byDate)) {
    if (s.id === exceptId) continue;
    for (const e of s.entries) if (e.exId === exId && doneSets(e).length) out.push({ session: s, entry: e, best: bestOf(e, s.bwKg) });
  }
  return out;
}

// Compara con las marcas previas. Sin historial no hay récord: es la línea base.
export function newRecords(prev, now, type) {
  if (!prev) return [];
  const r = [];
  if (type === 'time') { if (now.reps > prev.reps) r.push('tiempo'); return r; }
  if (now.kg > prev.kg + EPS) r.push('peso');
  // En peso corporal el 1RM sube solo con engordar, así que no cuenta como récord.
  if (type === 'weight' && now.e1 > prev.e1 + EPS && prev.e1 > 0) r.push('1RM');
  if (type === 'bw' && now.reps > prev.reps) r.push('reps');
  return r;
}

export function mergeBest(list) {
  if (!list.length) return null;
  return list.reduce((a, b) => ({ kg: Math.max(a.kg, b.kg), e1: Math.max(a.e1, b.e1), reps: Math.max(a.reps, b.reps) }), { kg: 0, e1: 0, reps: 0 });
}

/* ---------- Progresión doble: primero repeticiones, luego peso ---------- */

export function incrementFor(ex, load, unit, available = ALL_PLATES) {
  const inc = wantedIncrement(ex, load, unit);
  if (load.mode !== 'bar' || available.some(p => p.v === inc.v / 2 && p.u === inc.u)) return inc;
  // Sin ese disco: el par disponible más cercano, sea en kg o en lb.
  const off = p => Math.abs(toKg(p.v, p.u) * 2 - toKg(inc.v, inc.u));
  const p = [...available].sort((a, b) => off(a) - off(b))[0];
  return p ? { v: p.v * 2, u: p.u } : inc;
}
function wantedIncrement(ex, load, unit) {
  if (ex.inc && ex.inc.v > 0) return ex.inc;
  const big = load.mode === 'bar' && ['Cuádriceps', 'Femoral', 'Glúteo'].includes(ex.muscle);
  const u = load.mode === 'direct' && (load.lb > 0 || load.kg > 0) ? (load.lb > 0 && !load.kg ? 'lb' : 'kg') : unit;
  return u === 'lb' ? { v: big ? 10 : 5, u } : { v: big ? 5 : 2.5, u };
}

export function suggest(entry, target, ex, unit, available) {
  if (!entry) return null;
  const sets = doneSets(entry);
  if (!sets.length) return null;
  const all = sets.length >= target.sets && sets.every(s => s.reps >= target.repMax);
  if (entry.type === 'time') {
    return all ? { kind: 'up', text: `Completaste ${target.repMax} s en todas. Prueba 5 s más.`, addReps: 5 }
      : { kind: 'keep', text: `Busca ${target.repMax} s en todas las series.` };
  }
  const top = sets.reduce((a, s) => (loadKg(s.load) > loadKg(a.load) ? s : a));
  const maxed = sets.some(s => s.rpe >= 10);
  if (all && maxed) return { kind: 'keep', text: 'Completaste todo, pero al límite (RPE 10). Repite el peso una vez más.' };
  if (all) {
    const inc = incrementFor(ex, top.load, unit, available), want = wantedIncrement(ex, top.load, unit);
    const incKg = toKg(inc.v, inc.u);
    // Solo frena saltos grandes de verdad: más de 5 kg y más del doble de lo deseado.
    if (incKg > 5.1 && incKg > 2.25 * toKg(want.v, want.u)) {
      return { kind: 'keep', text: `Completaste ${target.sets}×${target.repMax}, pero el par de discos que mejor encaja suma ${inc.v} ${inc.u}. Haz más reps antes de subir o prueba a cambiar discos.` };
    }
    return { kind: 'up', inc, text: `Completaste ${target.sets}×${target.repMax}. Prueba +${inc.v} ${inc.u}.` };
  }
  if (sets.every(s => s.reps < target.repMin)) return { kind: 'down', text: `Quedaste por debajo de ${target.repMin} reps. Repite el peso o baja un poco.` };
  return { kind: 'keep', text: `Mantén el peso y busca ${target.repMax} reps en todas las series.` };
}

/* ---------- Fechas (siempre hora local) ---------- */

const p2 = n => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => { const x = new Date(d); return `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}`; };
export const fromKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return dayKey(d); };
export const weekStart = k => addDays(k, -((fromKey(k).getDay() + 6) % 7));

export const daysInWeek = (sessions, wk) => new Set(sessions.filter(s => weekStart(s.date) === wk).map(s => s.date)).size;

// Semanas seguidas cumpliendo la meta. La semana en curso suma si ya cumplió, pero no rompe la racha.
export function streak(sessions, goal, today = dayKey()) {
  let wk = weekStart(today), n = 0;
  if (daysInWeek(sessions, wk) >= goal) n++;
  for (wk = addDays(wk, -7); daysInWeek(sessions, wk) >= goal; wk = addDays(wk, -7)) n++;
  return n;
}

export function setsByMuscle(sessions, wk) {
  const m = {};
  for (const s of sessions) if (weekStart(s.date) === wk) for (const e of s.entries) {
    const n = doneSets(e).length;
    if (n) m[e.muscle] = (m[e.muscle] || 0) + n;
  }
  return m;
}

// Lo que va de esta semana contra los mismos días de la anterior, y las dos últimas semanas completas.
export function compareWeeks(sessions, muscle = '', today = dayKey()) {
  const wk = weekStart(today), sum = (from, to) => sessions.filter(s => s.date >= from && s.date <= to).reduce((v, s) => v + sessionVolume(s, muscle), 0);
  return { now: sum(wk, today), same: sum(addDays(wk, -7), addDays(today, -7)), last: sum(addDays(wk, -7), addDays(wk, -1)), before: sum(addDays(wk, -14), addDays(wk, -8)) };
}

export function weeklyVolume(sessions, weeks, today = dayKey(), muscle = '') {
  const end = weekStart(today);
  return Array.from({ length: weeks }, (_, i) => {
    const wk = addDays(end, -7 * (weeks - 1 - i));
    return { d: wk, y: sessions.filter(s => weekStart(s.date) === wk).reduce((v, s) => v + sessionVolume(s, muscle), 0) };
  });
}

export function monthlyVolume(sessions, today = dayKey(), muscle = '') {
  const m = {};
  sessions.forEach(s => { const k = s.date.slice(0, 7); m[k] = (m[k] || 0) + sessionVolume(s, muscle); });
  const out = [], end = today.slice(0, 7);
  for (let k = Object.keys(m).sort()[0] || end; k <= end; k = dayKey(new Date(+k.slice(0, 4), +k.slice(5), 1, 12)).slice(0, 7)) out.push({ d: `${k}-01`, y: m[k] || 0 });
  return out;
}

// Nombre automático según lo más trabajado: "Pecho y tríceps".
export function autoName(entries) {
  const m = {};
  entries.forEach(e => { const n = doneSets(e).length; if (n && e.muscle !== 'Otro') m[e.muscle] = (m[e.muscle] || 0) + n; });
  const top = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]);
  return top.length ? top.map((t, i) => (i ? t.toLowerCase() : t)).join(' y ') : 'Entrenamiento';
}

// Peso corporal de esa fecha: el de esa semana; si no hay, el primero posterior dentro de un mes
// (así un día reciente usa el peso actual y no uno viejo); si tampoco, el más cercano.
export function bodyWeightAt(body, date) {
  const l = body.filter(b => b.weightKg > 0).sort((a, b) => a.date.localeCompare(b.date));
  const near = l.reduce((a, b) => (!a || daysApart(b.date, date) < daysApart(a.date, date) ? b : a), null);
  const later = near && daysApart(near.date, date) > 7 && l.find(b => b.date > date && daysApart(b.date, date) <= 31);
  return (later || near)?.weightKg || 0;
}
const daysApart = (a, b) => Math.abs(Math.round((fromKey(a) - fromKey(b)) / 864e5));
export const weightKnown = (body, date, days = 31) => body.some(b => b.weightKg > 0 && daysApart(b.date, date) <= days);
// Hace un mes o menos se asume el peso actual. Más atrás se pregunta, salvo que ya haya uno de esa misma semana.
export const askWeight = (body, date, today = dayKey()) => !weightKnown(body, date, daysApart(date, today) > 31 ? 7 : 31);

// Las rutinas, sesiones y ajustes que quedaron con el descanso anterior por defecto (90 s) pasan a 3 min, una sola vez.
export function upgradeRest(settings, routines, sessions = []) {
  if (settings.v >= 2) return false;
  if (settings.rest === 90) settings.rest = 180;
  routines.forEach(r => r.items.forEach(i => { if (i.rest === 90) i.rest = 180; }));
  sessions.forEach(s => s.entries.forEach(e => { if (e.target?.rest === 90) e.target.rest = 180; }));
  settings.v = 2;
  return true;
}

export function nextRoutine(routines, sessions) {
  if (!routines.length) return null;
  const last = [...sessions].sort(byDate).reverse().find(s => routines.some(r => r.id === s.routineId));
  return last ? routines[(routines.findIndex(r => r.id === last.routineId) + 1) % routines.length] : routines[0];
}

export const bmi = (kg, cm) => (kg > 0 && cm > 0 ? kg / (cm / 100) ** 2 : 0);

/* ---------- Validación de copias de seguridad ---------- */

const str = (v, max = 500) => String(v ?? '').slice(0, max);
const unit = u => (u === 'lb' ? 'lb' : 'kg');
const arr = v => (Array.isArray(v) ? v : []);
const isDay = v => /^\d{4}-\d{2}-\d{2}$/.test(v);
const TYPES = ['weight', 'bw', 'time'];

export function cleanLoad(l) {
  if (l?.mode === 'bar') return {
    mode: 'bar', bar: { v: pos(l.bar?.v), u: unit(l.bar?.u) },
    plates: arr(l.plates).map(p => ({ v: pos(p?.v), u: unit(p?.u), n: Math.round(pos(p?.n, 20)) })).filter(p => p.v && p.n),
  };
  return { mode: 'direct', kg: pos(l?.kg), lb: pos(l?.lb) };
}
const cleanDrops = d => {
  const l = arr(d).slice(0, 5).map(p => ({ load: cleanLoad(p?.load), reps: Math.round(pos(p?.reps, 9999)) })).filter(p => p.reps);
  return l.length ? { drops: l } : {};
};
const cleanTarget = t => {
  const repMin = Math.round(pos(t?.repMin, 999)) || 8;
  return { sets: Math.round(pos(t?.sets, 20)) || 3, repMin, repMax: Math.max(repMin, Math.round(pos(t?.repMax, 999)) || 12), rest: Math.round(pos(t?.rest, 1800)) };
};

export function cleanBackup(o) {
  if (!o || o.app !== 'gym-log' || !Array.isArray(o.sessions) || !Array.isArray(o.routines)) throw new Error('Este archivo no es una copia de seguridad de la app.');
  return {
    exercises: arr(o.exercises).filter(e => e?.id && e?.name).map(e => ({
      id: str(e.id, 60), name: str(e.name, 80), muscle: str(e.muscle, 30) || 'Otro', type: TYPES.includes(e.type) ? e.type : 'weight',
      mode: e.mode === 'bar' ? 'bar' : 'direct', archived: !!e.archived, ...(e.dumb ? { dumb: true } : {}), ...(e.chosen ? { chosen: true } : {}), ...(e.inc?.v > 0 ? { inc: { v: pos(e.inc.v), u: unit(e.inc.u) } } : {}),
    })),
    routines: o.routines.filter(r => r?.id).map((r, i) => ({
      id: str(r.id, 60), name: str(r.name, 60) || 'Rutina', order: num(r.order, i),
      items: arr(r.items).filter(x => x?.exId).map(x => ({ exId: str(x.exId, 60), ...cleanTarget(x) })),
    })),
    sessions: o.sessions.filter(s => s?.id && isDay(s.date)).map(s => ({
      id: str(s.id, 60), date: s.date, start: num(s.start) || fromKey(s.date).getTime(), dur: pos(s.dur, 1440), saved: pos(s.saved, 1e15), routineId: s.routineId ? str(s.routineId, 60) : null,
      name: str(s.name, 60), note: str(s.note, 2000), bwKg: pos(s.bwKg, 500),
      entries: arr(s.entries).filter(e => e?.exId).map(e => ({
        exId: str(e.exId, 60), name: str(e.name, 160), muscle: str(e.muscle, 30) || 'Otro', type: TYPES.includes(e.type) ? e.type : 'weight',
        target: cleanTarget(e.target), note: str(e.note, 1000), ...(e.x2 ? { x2: true } : {}),
        sets: arr(e.sets).map(x => ({ load: cleanLoad(x?.load), reps: Math.round(pos(x?.reps, 9999)), rpe: pos(x?.rpe, 10), done: !!x?.done, ...cleanDrops(x?.drops) })),
      })),
    })),
    body: arr(o.body).filter(b => b?.id && isDay(b.date)).map(b => {
      const r = { id: b.date, date: b.date };
      for (const k of ['weightKg', 'waist', 'chest', 'arm', 'thigh', 'hip', 'fat']) if (num(b[k]) > 0) r[k] = pos(b[k], 500);
      return r;
    }),
    settings: cleanSettings(o.settings),
  };
}

// Archivo para agregar entrenamientos sin tocar lo demás. Lleva otro nombre para que una versión vieja no lo tome por una copia.
export const isAddFile = o => o?.app === 'gym-log-add';
export const cleanAdd = o => cleanBackup({ app: 'gym-log', routines: [], sessions: arr(o.sessions) }).sessions.filter((s, i, l) => s.entries.length && l.findIndex(x => x.id === s.id) === i);
// Los días que ya tienen algo no se tocan. Un entrenamiento que vino antes de un archivo (mismo id) se actualiza.
export function planAdd(old, extra) {
  const ids = new Set(old.map(s => s.id)), busy = new Set(old.filter(s => !extra.some(x => x.id === s.id)).map(s => s.date));
  const free = extra.filter(s => !busy.has(s.date));
  return { fresh: free.filter(s => !ids.has(s.id)), update: free.filter(s => ids.has(s.id)), skip: extra.filter(s => busy.has(s.date)) };
}

export const ALL_PLATES = [
  ...[45, 35, 25, 10, 5, 2.5].map(v => ({ v, u: 'lb' })),
  ...[25, 20, 15, 10, 5, 2.5, 1.25].map(v => ({ v, u: 'kg' })),
];
export const DEFAULTS = {
  unit: 'kg', height: 0, goal: 3, bar: { v: 20, u: 'kg' }, plates: ALL_PLATES, rest: 180, sound: true, wake: true, lastBackup: 0, theme: 'dark', v: 2, sex: '', birth: 0, rank: null,
};
export function cleanSettings(s = {}) {
  s = s || {};
  const plates = arr(s.plates).map(p => ({ v: pos(p?.v, 100), u: unit(p?.u) })).filter(p => p.v);
  return {
    unit: unit(s.unit), height: pos(s.height, 260), goal: Math.min(7, Math.max(1, Math.round(num(s.goal, 3)))),
    bar: s.bar ? { v: pos(s.bar.v, 100), u: unit(s.bar.u) } : DEFAULTS.bar, plates: plates.length ? plates : ALL_PLATES,
    rest: Math.round(pos(s.rest ?? 180, 1800)), theme: ['light', 'auto'].includes(s.theme) ? s.theme : 'dark', v: num(s.v),
    rank: cleanRank(s.rank), sex: ['h', 'm', 'n'].includes(s.sex) ? s.sex : '', birth: num(s.birth) >= 1900 && num(s.birth) <= new Date().getFullYear() ? Math.round(num(s.birth)) : 0, sound: s.sound !== false, wake: s.wake !== false, lastBackup: pos(s.lastBackup, 1e15),
  };
}
