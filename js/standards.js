// Comparación con personas comunes que entrenan, a partir de estudios publicados. Las tablas se copian tal cual; no se editan.
// Cada persona se compara con gente de su sexo, así que el ajuste entre hombres y mujeres sale de los datos de cada ejercicio.
import { LB } from './core.js';

export const SOURCES = [
  { what: 'Jalón, press banca, press militar, curl y prensa', who: '1,095 hombres y 371 mujeres universitarios de 18 a 25 años, con unos 4 y 2 años de experiencia en promedio, medidos antes de un curso de fuerza. Se compara con tu categoría de peso. En press militar, los datos de mujeres de 79 a 91 kg tienen un error en el estudio y se usa la categoría anterior.', cite: 'Piper et al., Int. J. Strength and Conditioning, 2021 y 2022 (CC BY 4.0, creativecommons.org/licenses/by/4.0)', url: 'doi.org/10.47206/ijsc.v1i1.40 · doi.org/10.47206/ijsc.v2i1.138' },
  { what: 'Press inclinado, con mancuernas, en Smith y de hombro con mancuernas', who: 'Se convierten a su equivalente en press banca o militar: con mancuernas se levanta 17 % menos que con barra, en Smith 3 % menos y en banco inclinado de 25 a 30° cerca de 20 % menos. El inclinado con mancuernas combina las dos y es el menos preciso. El de hombro con mancuernas se compara sin corrección, porque no encontramos ese dato. Son grupos pequeños y no encontramos mediciones en mujeres: tómalo como una estimación.', cite: 'Saeterbakken et al., J. Sports Sciences, 2011; J. Human Kinetics, 2017; Rodríguez-Ridao et al., IJERPH, 2020', url: 'read.qxmd.com/read/21225489 · pmc.ncbi.nlm.nih.gov/articles/PMC5504579 · mdpi.com/1660-4601/17/19/7339' },
  { what: 'Sentadilla y peso muerto', who: '64,457 registros de hombres y 10,435 de mujeres que entrenan por afición o se interesan por la fuerza; no es una muestra de competidores. Son datos que ellos mismos reportaron. Se compara con tu edad.', cite: 'Clark, Latella y van den Hoek, BMC Sports Sci Med Rehabil, 2026 (CC BY-NC-ND 4.0, creativecommons.org/licenses/by-nc-nd/4.0)', url: 'doi.org/10.1186/s13102-026-02195-6' },
  { what: 'Sentadilla hack', who: 'Se convierte a su equivalente en sentadilla: en la hack de 45° levantaron en promedio 171 kg y en la sentadilla 142 kg. Son solo 10 hombres entrenados y el estudio no aclara si contó el peso del carro; no encontramos mediciones en mujeres. Tómalo como una estimación. Se compara con tu edad.', cite: 'Clark, Lambert y Hunter, J. Strength Cond Res, 2019', url: 'doi.org/10.1519/JSC.0000000000002144' },
  { what: 'Dominadas', who: 'Solo 35 hombres y 23 mujeres universitarios. El porcentaje es una estimación a partir de su promedio.', cite: 'Johnson et al., J. Strength Cond Res, 2009', url: 'pubmed.ncbi.nlm.nih.gov/19387371' },
  { what: 'Flexiones', who: 'Flexiones completas en un minuto: 2,397 hombres de un programa de bienestar laboral y más de 1,000 mujeres soldado de EE. UU. No hay datos de mujeres desde los 50 años.', cite: 'Cooper Institute, 2013, según fitnessnorms.pages.dev', url: 'fitnessnorms.pages.dev/strength/cooper-push-ups' },
  { what: 'Flexiones de rodillas (mujeres)', who: 'Nivel por edad, no porcentaje.', cite: 'Canadian Society for Exercise Physiology, 2019, reproducido por ACE', url: 'contentcdn.eacefitness.com/assets/certification/ace-answers/forms/pt/36_Push-up_Assessment_Protocol.pdf' },
  { what: 'Ajuste entre hombres y mujeres en el ranking', who: 'El ranking divide la marca de cada mujer entre lo que levanta una mujer típica frente a un hombre típico, ya descontado el peso corporal: 46 % en pecho, 58 % en hombro, 70 % en espalda, 56 % en bíceps, 84 % en prensas, 68 % en sentadillas y peso muerto, 59 % en dominadas y 71 % en flexiones. Lo calculamos con las medianas de los estudios de esta lista. En los demás ejercicios es una aproximación.', cite: 'Cálculo propio con Piper et al., Clark et al., Johnson et al. y Cooper Institute', url: 'ver arriba' },
  { what: 'Ajuste desde los 41 años', who: 'Coeficientes de edad de McCulloch, usados en powerlifting. Se aplican donde el estudio solo midió a jóvenes y, en el ranking, en todos los ejercicios menos los de tiempo, salvo el paseo del granjero.', cite: 'OpenPowerlifting, crates/coefficients (licencia MIT)', url: 'gitlab.com/openpowerlifting/opl-data' },
];

/* ---------- Piper: 10RM en libras, antes del curso. Columnas = categoría de peso corporal (lb) ---------- */

const P11 = [95, 90, 80, 70, 60, 50, 40, 30, 20, 10, 5];
const CLASSES = { h: [135, 150, 165, 190, 210, 240, 270, Infinity], m: [110, 120, 130, 140, 155, 175, 200, Infinity] };
const PIPER = {
  h: {
    jalon: `134.5 158 160 170 200 200 189 200
      130 140 160 160 170 180 180 173
      120 130 140 150 160 160 160 163
      120 120 140 140 150 150 160 150
      113 120 130 140 140 150 140 150
      110 110 120 130 140 140 130 150
      104 110 120 120 130 130 130 140
      100 110 110 120 130 120 120 130
      90 100 100 110 120 120 120 120
      80 90 100 100 107 106 110 110
      70 80 90 100 100 100 100 100`,
    banca: `137.25 164 181.5 205 225 233.75 223 270
      135 145 165 185 218 225 205 235
      125 135 155 165 195 185 185 205
      115 135 144.5 155 185 185 175 190
      105 135 135 145 165 165 155 185
      95 115 135 135 155 155 155 160
      95 105 115 135 144 145 135 155
      95 98 115 135 135 135 135 135
      81 95 105 115 135 120 123 130
      65 85 95 95 115 115 97 95
      50.5 75.5 86.75 85.5 103.5 95 87 87.5`,
    militar: `107.5 114 115 135 145 155 135 167.5
      95 95 115 115 135 150 135 147
      80 95 105 115 125 135 116 135
      75 95 95 105 115 115 115 135
      75 85 95 95 105 105 115 115
      70 80 90 95 100 95 105 115
      65 75 85 95 95 95 95 109
      65 65 75 85 95 95 95 95
      65 65 75 75 85 75 85 78
      55 55 65 65 75 65 65 65
      52.5 50 56.25 65 65 65 65 58`,
    curl: `70 74.5 80 90 96.25 103.5 103.5 110
      70 70 75 85 90 90 95 110
      64 70 70 75 80 80 85 90
      58.5 60 70 70 75 75 75 79.5
      50 60 65 70 75 70 74 75
      50 55 60 65 70 70 70 70
      50 50 60 60 70 65 70 70
      41.5 50 55 60 62.5 60 64.5 70
      40 45 50 50 60 60 60 60
      40 40 40 45 50 50 50 45
      30 40 40 40 45 41.5 40 41.75`,
    prensa: `348.5 405 483 495.5 585 585 675 755.5
      295 363.5 419 494.2 542 540 643 675
      283 315 405 405 494.8 495 585 585
      228.5 315 350 395 425 445 495 585
      225 295 315 335 405 405 460 521
      225 270 315 315 385 405 405 495
      205 230 275 315 315 360 405 407
      181.5 225 245 302 315 315 373 405
      139 225 225 270 280 315 335 328
      135 189.5 223 225 225 245 315 273
      130.5 135 181.5 184.5 225 225 225 211`,
  },
  m: {
    jalon: `99.5 88 90 90 100 98.5 100 120
      89 80 90 80 97 90 90 103
      80 70 80 80 90 90 90 100
      78.5 70 80 80 80 80 80 90
      70 70 75 80 80 80 80 90
      70 70 70 70 77.5 80 80 85
      60 66 70 70 70 70 70 80
      60 60 70 70 70 70 70 80
      52 60 60 60 70 70 70 80
      41 50 60 50 60 60 60 70
      40 50 50 50 60 60 60 70`,
    banca: `74.25 65 70 75 84 84.25 90 115
      59.5 65 65 70 74 75 85 91
      55 55 65 65 65 65 70 76
      45 55 60 55 65 65 65 65
      45 50 55 55 60 59 65 65
      45 45 50 50 55 55 60 55
      45 45 45 45 55 55 55 55
      45 45 45 45 50 45 55 55
      40 39 45 45 45 45 45 49
      26.5 35 40 45 45 45 45 45
      25 30 35 45 45 45 35 45`,
    militar: `54.75 55 55 60.25 55 55 45 65
      49.5 45 55 55 55 55 40 65
      45 45 50 45 50 55 40 59
      45 45 45 45 45 50 40 55
      45 45 45 45 45 46 35 49
      42.5 45 45 45 45 45 35 45
      37 35 40 40 45 45 30 45
      35 35 38.5 35 45 45 30 45
      35 35 35 35 40 42 20 45
      26 35 35 34.5 35 35 20 41.5
      20.25 27.75 25 25 35 35 20 35`,
    curl: `40 40 42.75 40.25 45 45 45 50
      39.5 35 40 40 40 45 40 48.5
      30 30 35 35 35 40 40 40
      30 30 30 30 32.38 40 40 40
      30 30 30 30 30 35 35 35
      25 25 30 30 30 30 35 35
      25 25 25 30 30 30 30 30
      25 25 25 25 30 30 30 30
      21 25 20 20 25 27 20 30
      20 20 20 20 20 25 20 30
      10.5 20 20 20 20 20 20 23.25`,
    prensa: `272.5 323 347.5 367 365 405 435 495
      225 309 315 315 315 365 405 487
      225 245 285 279 315 323 365 406
      225 225 240 275 286 315 315 393
      200 225 225 245 270 280 300 315
      185 215 225 225 245 240 275 305
      171 187 200 225 225 225 275 275
      150 185 160 202 225 194.5 270 234
      146 175 150 180 185 175 225 225
      113.5 126.5 135 145 150 139.5 185 190
      62.5 106.5 87 127 130.75 120 160 148.5`,
  },
};

/* ---------- Clark: 1RM estimado / peso corporal, percentiles 10 a 90 ---------- */

const P9 = [10, 20, 30, 40, 50, 60, 70, 80, 90];
const AGES = [[12, 17], [18, 35], [36, 59], [60, 79]];
const CLARK = {
  h: {
    sentadilla: ['1.20 1.37 1.49 1.61 1.71 1.83 1.94 2.08 2.29', '1.21 1.40 1.54 1.66 1.77 1.89 2.02 2.17 2.40', '1.05 1.24 1.36 1.47 1.57 1.67 1.79 1.92 2.13', '0.90 1.07 1.19 1.28 1.38 1.50 1.63 1.79 1.97'],
    muerto: ['1.50 1.69 1.81 1.93 2.04 2.15 2.27 2.43 2.66', '1.49 1.70 1.87 2.00 2.12 2.25 2.39 2.55 2.78', '1.27 1.49 1.64 1.76 1.88 2.00 2.12 2.27 2.50', '1.15 1.34 1.46 1.58 1.70 1.83 1.95 2.07 2.30'],
  },
  m: {
    sentadilla: ['0.85 1.02 1.13 1.23 1.35 1.45 1.59 1.73 1.93', '0.82 0.98 1.10 1.20 1.30 1.41 1.52 1.67 1.89', '0.68 0.84 0.94 1.04 1.13 1.23 1.33 1.47 1.66', '0.60 0.74 0.83 0.91 0.99 1.06 1.15 1.26 1.45'],
    muerto: ['1.04 1.23 1.36 1.48 1.59 1.70 1.83 1.99 2.23', '1.03 1.21 1.34 1.46 1.58 1.69 1.82 1.99 2.22', '0.90 1.08 1.21 1.32 1.43 1.53 1.67 1.83 2.04', '0.82 1.03 1.14 1.24 1.35 1.43 1.53 1.65 1.82'],
  },
};

/* ---------- Otras referencias ---------- */

const PULL = { h: [1.16, 0.15], m: [0.73, 0.09] }; // Johnson: 1RM total / peso corporal, promedio y desviación
const Z = [[5, -1.645], [10, -1.282], [20, -0.842], [30, -0.524], [40, -0.253], [50, 0], [60, 0.253], [70, 0.524], [80, 0.842], [90, 1.282], [95, 1.645]];
const P5 = [5, 25, 50, 75, 95];
const PUSH = { // Cooper: 20-29, 30-39, 40-49, 50-59, 60+
  h: ['13 24 33 44 62', '9 19 27 36 52', '5 13 21 29 40', '3 9.5 15 24 39', '2 7 15 22 28'],
  m: ['6 11 18 27 42', '4 9 14 19 39.5', '1 7 11 15 20'],
};
const KNEE = [[33, 25, 18, 12], [30, 21, 15, 10], [27, 20, 13, 8], [24, 15, 11, 5], [21, 11, 7, 2], [17, 12, 5, 2]]; // CSEP: 15-19 a 60-69
const LEVELS = ['Excelente', 'Muy bueno', 'Bueno', 'Aceptable'];
/* Los coeficientes MCCULLOCH provienen de OpenPowerlifting, crates/coefficients. Su licencia:

Copyright (c) 2020 The OpenPowerlifting Project

Permission is hereby granted, free of charge, to any person obtaining a
copy of this software and/or associated documentation files (the
"Materials"), to deal in the Materials without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Materials, and to
permit persons to whom the Materials are furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be included
in all copies or substantial portions of the Materials.

THE MATERIALS ARE PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
MATERIALS OR THE USE OR OTHER DEALINGS IN THE MATERIALS. */
const MCCULLOCH = '1.010 1.020 1.031 1.043 1.055 1.068 1.082 1.097 1.113 1.130 1.147 1.165 1.184 1.204 1.225 1.246 1.268 1.291 1.315 1.340 1.366 1.393 1.421 1.450 1.480 1.511 1.543 1.576 1.610 1.645 1.681 1.718 1.756 1.795 1.835 1.876 1.918 1.961 2.005 2.050'.split(' ').map(Number); // 41 a 80
export const ageCoef = age => (age > 40 ? MCCULLOCH[Math.min(age, 80) - 41] : 1);

// approx: ejercicio parecido al del estudio, no el mismo. x: mancuernas que se levantan a la vez.
const MAP = {
  jalon: ['piper', 'jalon'], 'press-banca': ['piper', 'banca'], 'press-militar': ['piper', 'militar'], 'curl-predicador': ['piper', 'curl'], prensa: ['piper', 'prensa'],
  'jalon-neutro': ['piper', 'jalon', { approx: true }], 'curl-barra': ['piper', 'curl', { approx: true }], 'curl-z': ['piper', 'curl', { approx: true }], 'curl-manc': ['piper', 'curl', { approx: true, x: 2 }],
  // f: cuánto más se levantaría en el ejercicio del estudio.
  'press-smith': ['piper', 'banca', { approx: true, f: 1 / 0.97 }], 'press-inclinado': ['piper', 'banca', { approx: true, f: 1 / 0.8 }], 'press-manc': ['piper', 'banca', { approx: true, x: 2, f: 1 / 0.83 }],
  'press-inc-manc': ['piper', 'banca', { approx: true, x: 2, f: 1 / (0.83 * 0.8) }], 'press-hombro-manc': ['piper', 'militar', { approx: true, x: 2 }],
  sentadilla: ['clark', 'sentadilla'], hack: ['clark', 'sentadilla', { approx: true, f: 142 / 171 }], 'peso-muerto': ['clark', 'muerto'], 'peso-muerto-sumo': ['clark', 'muerto'],
  dominadas: ['pull', '', { approx: true }], flexiones: ['push', '', { approx: true }], 'flexiones-rodillas': ['knee'],
};
export const hasData = base => !!MAP[base];

const zip = (ps, vs) => ps.map((p, i) => [p, vs[i]]).sort((a, b) => a[0] - b[0]);
const nums = s => s.split(' ').map(Number);

// Percentil de x en una tabla [percentil, valor] ascendente. 0 = por debajo de la tabla; con empates, el punto medio.
export function percentile(t, x) {
  const same = t.filter(r => Math.abs(r[1] - x) < 1e-6);
  if (same.length) return (same[0][0] + same[same.length - 1][0]) / 2;
  if (x < t[0][1]) return 0;
  const i = t.findLastIndex(r => r[1] < x), a = t[i], b = t[i + 1];
  return b ? a[0] + (b[0] - a[0]) * (x - a[1]) / (b[1] - a[1]) : a[0];
}

// Con más de 12 repeticiones se cuentan 12: nunca infla el resultado.
const est1 = (kg, reps) => (reps === 1 ? kg : kg * (1 + Math.min(reps, 12) / 30));

function tableFor(kind, key, sex, age, bw) {
  if (kind === 'piper') {
    const lb = bw / LB;
    let c = CLASSES[sex].findIndex(m => lb <= m);
    // En el estudio, esa columna del press en mujeres no coincide con su propio promedio: se usa la categoría vecina.
    if (sex === 'm' && key === 'militar' && c === 6) c = 5;
    return zip(P11, PIPER[sex][key].split('\n').map(r => nums(r.trim())[c]));
  }
  if (kind === 'clark') { const g = AGES.findIndex(([a, b]) => age >= a && age <= b); return g < 0 ? null : zip(P9, nums(CLARK[sex][key][g])); }
  if (kind === 'pull') return Z.map(([p, z]) => [p, PULL[sex][0] + z * PULL[sex][1]]);
  if (kind === 'push') { const row = age >= 18 && PUSH[sex][Math.max(0, Math.min(4, Math.floor(age / 10) - 2))]; return row ? zip(P5, nums(row)) : null; }
  return null;
}

export const STEPS = [50, 60, 70, 80, 90, 95];
const people = sex => (sex === 'm' ? 'mujeres' : 'hombres');

// Una serie frente a la referencia. null = sin datos para compararla. bw y kg en kilos.
export function rankSet({ base, uni, kg, reps, bw, sex, age }) {
  const m = MAP[base];
  if (!m || uni || !(reps > 0) || !['h', 'm'].includes(sex)) return null;
  const [kind, key, o = {}] = m;
  if (kind === 'knee') {
    if (sex !== 'm' || !(age >= 15 && age <= 69)) return null;
    const i = KNEE[Math.max(0, Math.floor(age / 10) - 1)].findIndex(n => reps >= n);
    return { base, level: i < 0 ? 'En camino' : LEVELS[i], step: i < 0 ? 0 : Math.max(0, 3 - i), p: null, group: 'mujeres de tu edad' };
  }
  if (kind !== 'push' && !(bw > 0)) return null;
  if (kind === 'piper' && !(kg > 0)) return null;
  const t = tableFor(kind, key, sex, age, bw);
  if (!t) return null;
  const co = kind === 'piper' || kind === 'pull' ? ageCoef(age) : 1, x = (o.x || 1) * (o.f || 1);
  const v = kind === 'piper' ? est1(kg, reps) * x * co / (4 / 3) / LB : kind === 'clark' ? est1(kg, reps) * x / bw : kind === 'pull' ? est1(bw + kg, reps) * co / bw : reps;
  // Por debajo de la tabla solo se sabe que es menos que su primer percentil: se toma la mitad y se marca.
  const raw = percentile(t, v), low = raw === 0, p = low ? t[0][0] / 2 : raw, top = v >= t[t.length - 1][1];
  // Lo que falta para el siguiente escalón.
  const goal = STEPS.find(s => s > p && s <= t[t.length - 1][0]), at = goal && reach(t, goal, { piper: 2.5, clark: 0.01, push: 1 }[kind] || 0.01);
  const next = !goal ? null : kind === 'piper' ? { goal, kg: at * LB * (4 / 3) / co / x / (4 / 3), reps: 10 } : kind === 'clark' ? { goal, kg: at * bw / x / (1 + 5 / 30), reps: 5 }
    : kind === 'push' ? { goal, reps: Math.ceil(at) } : pullGoal(goal, at * bw / co, bw);
  const group = kind === 'piper' ? `${people(sex)} de tu categoría de peso` : kind === 'clark' ? `${people(sex)} de tu edad que entrenan fuerza` : kind === 'pull' ? `${people(sex)} universitarios` : `${people(sex)} de tu edad`;
  return { base, p, low, top, approx: !!o.approx, step: STEPS.filter(s => p >= s).length, next, group: kind === 'pull' && sex === 'm' ? 'mujeres universitarias' : group };
}
// Si varios percentiles comparten valor, hay que pasarlo un poco para llegar de verdad al escalón.
const reach = (t, p, extra) => { const v = valueAt(t, p); return percentile(t, v) < p ? v + extra : v; };
function valueAt(t, p) {
  const i = t.findIndex(r => r[0] >= p), b = t[i], a = t[i - 1];
  return b[0] === p || !a ? b[1] : a[1] + (b[1] - a[1]) * (p - a[0]) / (b[0] - a[0]);
}
function pullGoal(goal, total, bw) {
  const add = total / (1 + 5 / 30) - bw;
  return add > 0 ? { goal, kg: add, reps: 5, plus: true } : { goal, reps: total > bw ? Math.max(2, Math.ceil(30 * (total / bw - 1))) : 1 };
}

export const better = (a, b) => (!a ? b : !b ? a : b.step > a.step || (b.step === a.step && (b.p ?? 0) > (a.p ?? 0)) ? b : a);
// Se redondea hacia abajo de 5 en 5: los datos no dan para más precisión.
export const praise = r => (r.p == null ? `Nivel ${r.level.toLowerCase()} para ${r.group}` : r.top ? `Superas a más del ${Math.floor(r.p / 5) * 5} % de ${r.group}` : `Superas a cerca del ${Math.floor(r.p / 5) * 5} % de ${r.group}`);
