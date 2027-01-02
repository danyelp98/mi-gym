import * as C from './core.js';
import { LIBRARY, MUSCLES, GROUPS, groupsOf, baseId, codesOf, variantId, variantOf, matches, codesFrom } from './exercises.js';
import * as DB from './store.js';
import { h, icon, openSheet, drawSheet, closeSheet, toast, ask } from './ui.js';
import { chart, shortDate, longDate } from './charts.js';
import * as K from './ranking.js';
import * as Cloud from './cloud.js';
import { SOURCES, hasData, rankSet, better, praise } from './standards.js';

const { num, round, loadKg, describeLoad, dayKey } = C;
const S = { exercises: [], routines: [], sessions: [], body: [], settings: { ...C.DEFAULTS }, active: null };
const V = { month: dayKey().slice(0, 7), range: 90, metric: 'kg', exId: null, week: C.weekStart(dayKey()), body: 'weightKg', q: '', muscle: '', volKind: 'line', volMuscle: '' };
const APP = '1.13', AUTHOR = 'Mateo Pinto';
const N = window.GymApp; // solo existe dentro del APK de Android
let T = null; // borrador de la hoja abierta
let rest = null; // {end, total}

const $ = id => document.getElementById(id);
const U = () => S.settings.unit;
const other = u => (u === 'kg' ? 'lb' : 'kg');
const kgs = (kg, d = 1) => C.fmtKg(kg, U(), d);
const thousands = n => Math.round(n).toLocaleString('es');
const exMap = () => { const m = new Map(LIBRARY.map(e => [e.id, e])); S.exercises.forEach(e => { const l = m.get(e.id); m.set(e.id, l ? { ...e, groups: l.groups, dumb: l.dumb, muscle: l.muscle === 'Aductores' && e.muscle === 'Glúteo' && !e.chosen ? l.muscle : e.muscle } : e); }); return m; };
const exById = (id, snap) => {
  const m = exMap(), base = m.get(baseId(id));
  return base ? (codesOf(id).length ? variantOf(base, codesOf(id)) : base) : unknownEx(id, snap);
};
const unknownEx = (id, snap) => ({ id, name: snap?.name || 'Ejercicio eliminado', muscle: snap?.muscle || 'Otro', type: snap?.type || 'weight', mode: 'direct', groups: '', x2: !!snap?.x2 });
const repUnit = type => (type === 'time' ? 's' : 'reps');
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

const save = p => p.catch(e => { console.error(e); toast('No se pudo guardar. Cierra la app y ábrela de nuevo.', 'bad'); throw e; });
const quiet = p => save(p).catch(() => {});
// Copia inmediata en localStorage por si el sistema cierra la app antes de terminar de guardar.
const mirror = () => { try { S.active ? localStorage.setItem('gym-active', JSON.stringify(S.active)) : localStorage.removeItem('gym-active'); } catch { /* opcional */ } };
let finishing = false;
const saveActive = () => { if (finishing) return; mirror(); return quiet(DB.setKV('active', S.active)); };
const saveSettings = () => quiet(DB.setKV('settings', S.settings));
const saveRoutine = r => quiet(DB.put('routines', r));
const lastBody = key => [...S.body].filter(b => b[key]).sort((a, b) => b.date.localeCompare(a.date))[0];

/* ================= Navegación ================= */

const TABS = [['hoy', 'Hoy'], ['rutinas', 'Rutinas'], ['progreso', 'Progreso'], ['cuerpo', 'Cuerpo'], ['mas', 'Más']];
const route = () => { const [name, id] = decodeURIComponent(location.hash.slice(1) || 'hoy').split('/'); return { name, id }; };
const go = to => { if (location.hash === `#${to}`) render(); else location.hash = to; };
let shown = '';
const PARENT = { ranking: 'hoy', miembro: 'hoy', rutina: 'rutinas', sesion: 'hoy', ejercicios: 'mas', discos: 'mas' };
// Botón atrás de Android: cierra lo abierto o sube un nivel. false = salir de la app.
window.gymBack = () => {
  if ($('confirm').open) { $('confirm').close(); return true; }
  if ($('sheet').open) { closeSheet(); return true; }
  const { name } = route();
  if (name === 'hoy') return false;
  go(name === 'miembro' ? 'ranking' : PARENT[name] || 'hoy');
  return true;
};

function render() {
  const r = route();
  let view = VIEWS[r.name] ? r.name : 'hoy';
  if (view === 'entreno' && !S.active) view = 'hoy';
  const f = document.activeElement?.tagName === 'BUTTON' ? document.activeElement.dataset : null;
  const key = f?.a && JSON.stringify(f);
  $('main').innerHTML = VIEWS[view](r.id).s;
  const parent = PARENT[view] || view;
  $('nav').hidden = view === 'entreno';
  $('nav').innerHTML = h`${TABS.map(([id, t]) => h`<a href="#${id}" ${id === parent ? h`aria-current="page"` : ''}>${icon(id)}<span>${t}</span></a>`)}`.s;
  if (shown !== location.hash) { shown = location.hash; scrollTo(0, 0); }
  if (key) [...$('main').querySelectorAll('button')].find(b => JSON.stringify(b.dataset) === key)?.focus({ preventScroll: true });
  AFTER[view]?.();
}

const head = (title, back, extra) => h`<header class="top">${back && h`<a class="iconbtn" href="#${back}" aria-label="Volver">${icon('back')}</a>`}<h1>${title}</h1>${extra}</header>`;
const empty = (t, btn) => h`<div class="empty"><p>${t}</p>${btn}</div>`;

/* ================= Hoy ================= */

const VIEWS = {
  hoy() {
    const a = S.active, goal = S.settings.goal, days = C.daysInWeek(S.sessions, C.weekStart(dayKey())), st = C.streak(S.sessions, goal);
    const next = C.nextRoutine(S.routines, S.sessions), routines = next ? [next, ...S.routines.filter(r => r !== next)] : [];
    const recent = [...S.sessions].sort(C.byDate).reverse().slice(0, 5);
    const sinceBackup = S.sessions.filter(s => (s.saved || s.start) > S.settings.lastBackup).length;
    const backup = sinceBackup >= 5 && Date.now() - S.settings.lastBackup > 14 * 864e5;
    return h`<header class="home"><p>${cap(new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }))}</p><h1>${a ? 'Tienes uno abierto' : days >= goal ? 'Semana cumplida' : '¿Qué entrenas hoy?'}</h1></header>${iosCard()}
    <section class="card hero"><div class="week">${weekPlate(days, goal)}<div><p class="figure"><b>${days}</b> de ${goal}</p><p class="sub">días esta semana</p>${st > 0 && h`<p class="streak">${st} ${st === 1 ? 'semana seguida' : 'semanas seguidas'}</p>`}</div></div>
      ${a ? h`<button class="btn primary big" data-a="goto" data-to="entreno">${a.isNew ? 'Seguir registrando' : a.editing ? 'Seguir editando' : 'Continuar'}: ${a.name || (a.editing ? longDate(a.date) : 'entrenamiento de hoy')}</button>`
    : h`<button class="btn primary big" data-a="start">Empezar entrenamiento</button><button class="btn big" data-a="past">Registrar uno anterior</button>`}</section>
    ${!a && routines.length > 0 && h`<section class="from"><h2>O parte de una rutina</h2><div class="chips">${routines.map(r => h`<button class="chip" data-a="start" data-id="${r.id}">${r.name}</button>`)}</div></section>`}
    ${profileCard()}
    ${backup && h`<section class="card warn"><p><b>Guarda una copia.</b> Tienes ${sinceBackup} entrenamientos sin respaldo.</p><button class="btn" data-a="export">Hacer copia</button></section>`}
    ${rankCard()}
    ${calendar()}
    ${recent.length > 0 && h`<section class="card"><h2>Últimos entrenamientos</h2><div class="list">${recent.map(sessionRow)}</div></section>`}`;
  },

  /* ================= Ranking ================= */
  ranking() {
    const me = S.settings.rank;
    if (!Cloud.ready()) return h`${head('Ranking', 'hoy')}${empty('El ranking todavía no está conectado en esta versión.')}`;
    if (!me) {
      T = T?.join ? T : { join: true, name: '', code: '' };
      return h`${head('Ranking', 'hoy')}${iosCard()}<p>Compite en fuerza con tu familia o tus amigos. Se comparan en los ejercicios que tengan en común, sean los que sean, con un ajuste aproximado por peso corporal, sexo y edad.</p>
        <label class="field">Tu nombre en el ranking<input data-i="rName" value="${T.name}" maxlength="30" autocomplete="off"></label>
        <section class="card"><h2>Empezar un grupo</h2><p class="sub">Recibirás un código para pasarles a los demás.</p><button class="btn primary big" data-a="rankCreate">Crear grupo</button></section>
        <section class="card"><h2>Entrar a uno</h2><label class="field">Código del grupo<input data-i="rCode" value="${T.code}" placeholder="XXXX-XXXX-XXXX" autocapitalize="characters" autocomplete="off" spellcheck="false"></label><button class="btn big" data-a="rankJoin">Entrar</button></section>
        <p class="sub">Al participar, el grupo verá tu nombre, tus puntos, tus ejercicios con una marca de fuerza ajustada, tus días y tu meta de la semana, tu mejora del mes, cuándo se actualizó y hasta qué fecha vale tu último peso. Se guardan en Firebase, un servicio de Google. Tu peso, tu edad y tus notas no se envían, pero quien conozca tus series podría calcular tu peso aproximado. Tus entrenamientos tampoco se envían, salvo que lo actives después.</p>`;
    }
    if (!me.ok) return h`${head('Ranking', 'hoy')}<section class="card"><h2>El ranking cambió</h2><p>Ahora vale cualquier ejercicio que tengan en común, y se comparan entre ustedes.</p><p class="sub">Para eso, el grupo verá qué ejercicios hiciste en los últimos ${K.WINDOW} días y tu índice en cada uno, también los que hayas creado. Tu peso corporal, tu edad y tus notas no se envían, pero quien conozca tus series podría calcular tu peso aproximado.</p><button class="btn primary big" data-a="rankOk">Entendido, seguir</button><button class="btn big danger" data-a="rankLeave">Salir del grupo</button></section>`;
    const today = dayKey(), l = R.list ? K.standings(R.list, today) : null, mine = l?.find(m => m.id === me.uid), my = monthNow();
    return h`${head('Ranking', 'hoy', h`<button class="iconbtn" data-a="rankSync" aria-label="Actualizar">${icon('sync')}</button>`)}
      ${R.err && h`<p class="sub">${R.err}</p>`}
      ${!l ? empty(R.err ? 'Aquí verás a tu grupo cuando haya conexión.' : 'Cargando…') : h`
      ${mine?.why && h`<section class="card warn"><p><b>Aún no tienes puesto.</b> ${myAdvice(mine.card)}</p>${!['h', 'm'].includes(S.settings.sex) ? h`<button class="btn" data-a="profile">Completar perfil</button>` : (!mine.card.until || mine.card.until < today) && h`<button class="btn" data-a="bodyNew">Registrar peso</button>`}</section>`}
      <section class="card"><h2>Fuerza</h2><p class="sub">En cada ejercicio que tengan en común, el mejor vale 100 y los demás su proporción. Cuenta tu mejor serie de los últimos ${K.WINDOW} días, con un ajuste aproximado por peso corporal, sexo y edad.</p><div class="list">${l.map(m => { const link = m.log && m.id !== me.uid; return h`<${link ? h`a href="#miembro/${m.id}"` : h`div`} class="item place"><b class="pos">${m.place || '–'}</b><div class="grow"><b>${m.name}${m.id === me.uid && ' (tú)'}</b><small>${m.why || (m.gap ? `A ${m.gap} ${m.gap === 1 ? 'punto' : 'puntos'} del primero` : 'En primer lugar')}${link && ' · ver entrenamientos'}</small>
        ${m.s != null && h`<div class="blocks">${K.BLOCKS.map(([t], i) => (i < 3 || m.b[i] != null) && h`<span>${t} ${m.b[i] ?? '–'}<i class="meter"><i style="width:${m.b[i] || 0}%"></i></i></span>`)}</div>`}</div><b class="pts">${m.s ?? '–'}</b></${link ? h`a` : h`div`}>`; })}</div>
        <details><summary>Cómo se calculan los puntos</summary><p class="sub">Vale cualquier ejercicio que hagan al menos dos del grupo, con su peso anotado. Si crean uno propio, usen el mismo nombre, músculo y forma de registro. Lo que solo hace una persona no da ni quita. Se promedian los ejercicios de empuje, los de tirón y los de pierna, y luego esos resultados.</p><p class="sub">Si son tres o más, cada quien puntúa solo en los ejercicios que comparte con alguien. Con más de 10 repeticiones el cálculo es menos preciso. En ejercicios por tiempo cuentan los segundos y el peso agregado, sin ajuste por sexo ni edad, salvo en el paseo del granjero.</p><p class="sub">Para que sea justo, usen la misma máquina y anoten igual: en hack y prensas, solo los discos, sin el carro. A una pierna o un brazo se compara aparte.</p></details></section>
      ${K.versus(l).map(([t, xs], i, all) => h`${i === 0 && h`<h2>Ejercicio por ejercicio</h2>`}<section class="card"><h2>${t}</h2><div class="list">${xs.map(x => h`<div class="item versus"><b>${x.name}</b>${x.l.map(p => h`<div class="vs"><span>${p.name}${p.id === me.uid && ' (tú)'}</span><i class="meter"><i style="width:${p.v}%"></i></i><b>${p.v}</b></div>`)}</div>`)}</div></section>`)}
      <section class="card"><h2>Constancia de la semana</h2><div class="list">${K.weekly(R.list, C.weekStart(today)).map(m => h`<div class="item"><b>${m.name}${m.id === me.uid && ' (tú)'}</b><span>${m.days} de ${m.goal} días</span></div>`)}</div></section>
      <section class="card"><h2>Mejora del mes</h2><p class="sub">Cuánto sube cada quien frente a sus propias marcas, con cualquier ejercicio. No cambia los puntos de fuerza.</p><div class="list">${K.gains(R.list, today).map(m => h`<div class="item"><b>${m.name}${m.id === me.uid && ' (tú)'}</b><span>${m.up == null ? 'Falta actualizar su app' : `+${m.up} %`}</span></div>`)}</div>
        <p class="sub">${my.top.length ? `Lo tuyo: ${my.top.map(x => `${x.name} +${round(x.gain * 100)} %`).join(', ')}.` : my.measured ? 'Este mes todavía no superas tu punto de partida.' : 'Repite un ejercicio este mes para empezar a medirla.'} Es el promedio de los 3 ejercicios que más suben, frente a lo mejor de los 60 días anteriores o a tu primera vez del mes.</p></section>`}
      <section class="card"><h2>Lo que compartes</h2><label class="switch"><input type="checkbox" data-i="rShare" ${me.share ? h`checked` : ''}>Mostrar también mis entrenamientos</label><p class="sub">${me.share ? 'El grupo ve la fecha, el nombre, la duración, los ejercicios, los pesos y las repeticiones de tus últimos 15 entrenamientos.' : 'El grupo ve tu nombre, tus puntos, tus ejercicios con una marca de fuerza ajustada, tus días y tu meta de la semana, tu mejora del mes, cuándo se actualizó y hasta qué fecha vale tu último peso.'} Tu peso corporal, tu edad y tus notas no se envían, pero quien conozca tus series podría calcular tu peso aproximado.</p>${R.pending && R.err && h`<p class="sub">Hay cambios sin subir: el grupo sigue viendo lo anterior hasta que haya conexión.</p>`}</section>
      <section class="card"><h2>Invitar</h2><p class="sub">Pasa este código solo a quien quieras en el grupo.</p><p class="code">${K.showCode(me.code)}</p><button class="btn" data-a="rankCopy">Copiar código</button></section>
      <div class="stack">${l?.some(m => m.id !== me.uid) && h`<button class="btn big" data-a="rankPeople">Quitar a alguien</button>`}<button class="btn big danger" data-a="rankLeave">Salir del grupo</button></div>`;
  },
  miembro(id) {
    const m = R.list?.find(x => x.id === id), l = K_log(m?.log);
    if (!l.length) return h`${head(m?.name || 'Entrenamientos', 'ranking')}${empty('No comparte entrenamientos por ahora.')}`;
    return h`${head(m.name, 'ranking')}${l.map(s => h`<section class="card"><div><h2>${s.n}</h2><small>${longDate(s.d)} · ${s.m} min</small></div>${s.e.map(e => h`<div><b>${e.n}</b><p class="sub">${e.s.map(x => setText({ type: e.t }, x)).join(', ')}</p></div>`)}</section>`)}`;
  },

  /* ================= Rutinas ================= */
  rutinas: () => h`${head('Rutinas')}
    ${S.routines.length ? h`<div class="list card">${S.routines.map((r, i) => h`<div class="row line"><a class="item" href="#rutina/${r.id}"><div><b>${r.name}</b><small>${r.items.length} ejercicios · ${r.items.reduce((n, i) => n + i.sets, 0)} series</small></div></a><button class="iconbtn" data-a="moveRoutine" data-n="${i}" data-d="-1" aria-label="Subir ${r.name}" ${i === 0 ? h`disabled` : ''}>${icon('up')}</button><button class="iconbtn" data-a="moveRoutine" data-n="${i}" data-d="1" aria-label="Bajar ${r.name}" ${i === S.routines.length - 1 ? h`disabled` : ''}>${icon('down')}</button></div>`)}</div><p class="sub">Toca una para editarla. En Hoy aparece primero la que sigue.</p>`
    : empty('Las rutinas son opcionales. Sirven para no volver a elegir los ejercicios que repites. También puedes guardar una desde un entrenamiento ya hecho.')}
    <div class="stack"><button class="btn primary big" data-a="newRoutine">Crear rutina</button></div>`,

  rutina(id) {
    const r = S.routines.find(x => x.id === id);
    if (!r) return h`${head('Rutina', 'rutinas')}${empty('Esta rutina ya no existe.')}`;
    return h`${head('Editar rutina', 'rutinas')}
      <label class="field">Nombre<input data-i="routineName" data-id="${id}" value="${r.name}" maxlength="60"></label>
      ${r.items.map((it, i) => { const ex = exById(it.exId); return h`<section class="card"><div class="row"><div class="grow"><h2>${ex.name}</h2><small>${ex.muscle}</small></div>
        ${groupsOf(ex).length > 0 && h`<button class="btn small" data-a="variant" data-for="item" data-id="${id}" data-n="${i}">Variante</button>`}
        <button class="iconbtn" data-a="moveItem" data-id="${id}" data-n="${i}" data-d="-1" aria-label="Subir ${ex.name}" ${i === 0 ? h`disabled` : ''}>${icon('up')}</button>
        <button class="iconbtn" data-a="moveItem" data-id="${id}" data-n="${i}" data-d="1" aria-label="Bajar ${ex.name}" ${i === r.items.length - 1 ? h`disabled` : ''}>${icon('down')}</button>
        <button class="iconbtn" data-a="delItem" data-id="${id}" data-n="${i}" aria-label="Quitar ${ex.name}">${icon('x')}</button></div>
        <div class="grid4">${[['sets', 'Series'], ['repMin', ex.type === 'time' ? 'Seg. mín' : 'Reps mín'], ['repMax', ex.type === 'time' ? 'Seg. máx' : 'Reps máx']].map(([k, t]) => h`<label class="field">${t}<input inputmode="numeric" data-i="itemField" data-id="${id}" data-n="${i}" data-k="${k}" value="${it[k]}"></label>`)}<label class="field">Descanso<select data-i="itemField" data-id="${id}" data-n="${i}" data-k="rest">${restOptions(it.rest)}</select></label></div></section>`; })}
      <div class="stack"><button class="btn primary big" data-a="pick" data-for="routine" data-id="${id}">Agregar ejercicio</button>
      <button class="btn big danger" data-a="delRoutine" data-id="${id}">Eliminar rutina</button></div>`;
  },

  /* ================= Entrenamiento ================= */
  entreno() {
    const a = S.active;
    return h`<header class="top work"><a class="iconbtn" href="#hoy" aria-label="Volver sin terminar">${icon('back')}</a><div class="grow"><h1>${a.name || (a.isNew ? 'Entrenamiento anterior' : 'Entrenamiento')}</h1><small id="clock">${a.editing ? longDate(a.date) : ''}</small></div><button class="btn primary" data-a="finish">${a.editing ? 'Guardar' : 'Terminar'}</button></header>
      ${a.editing && h`<section class="card"><div class="grid2"><label class="field">Fecha<input type="date" data-i="aDate" value="${a.date}" max="${dayKey()}"></label><label class="field">Duración (min)<input inputmode="numeric" data-i="aDur" value="${a.dur}"></label></div>${a.isNew && h`<p class="sub">Las series se guardan todas. Desmarca o quita las que no hiciste.</p>`}<label class="field" id="oldW" ${C.askWeight(S.body, a.date) ? '' : h`hidden`}>¿Cuánto pesabas en esa época? (${U()})<input inputmode="decimal" data-i="aWeight" value="${oldText(a)}"><small id="oldWHint">${oldHint(a)}</small></label></section>`}
      ${a.entries.map(entryCard)}
      ${!a.entries.length && empty(a.isNew ? 'Agrega los ejercicios que hiciste ese día.' : 'Agrega el primer ejercicio de hoy. Los demás los vas sumando sobre la marcha.')}
      <div class="stack"><button class="btn big ${a.entries.length ? '' : 'primary'}" data-a="pick" data-for="active">Agregar ejercicio</button>
      <label class="field">Nombre (opcional)<input data-i="aName" value="${a.name}" maxlength="60" placeholder="Se pone solo según los músculos"></label>
      <label class="field">Notas del entrenamiento<textarea data-i="sessionNote" rows="2" placeholder="Cómo te sentiste, molestias…">${a.note}</textarea></label>
      <button class="btn big danger" data-a="discard">${a.isNew ? 'Descartar registro' : a.editing ? 'Cancelar edición' : 'Descartar entrenamiento'}</button></div>`;
  },

  sesion(id) {
    const s = S.sessions.find(x => x.id === id);
    if (!s) return h`${head('Entrenamiento', 'hoy')}${empty('Este entrenamiento ya no existe.')}`;
    return h`${head(s.name, 'hoy')}<p class="sub">${cap(C.fromKey(s.date).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</p>
      <div class="stats three"><div class="card stat"><span>Duración</span><b>${s.dur} min</b></div><div class="card stat"><span>Series</span><b>${C.sessionSets(s)}</b></div><div class="card stat"><span>Volumen</span><b>${thousands(C.fromKg(C.sessionVolume(s), U()))} ${U()}</b></div></div>
      ${s.entries.map(e => h`<section class="card"><h2>${e.name}</h2><ol class="sets">${C.doneSets(e).map(x => h`<li><b>${setText(e, x)}</b>${x.rpe > 0 && h` <small>RPE ${x.rpe}</small>`}${x.load.mode === 'bar' && h`<small class="block">${[x, ...(x.drops || [])].map(p => describeLoad(p.load)).join(' → ')}</small>`}</li>`)}</ol>${(r => r && (r.step > 0) && h`<p class="badge">${praise(r)}${r.approx && ' (estimado)'}</p>`)(rankSets(e, s))}${e.note && h`<p class="note">${e.note}</p>`}</section>`)}
      ${s.note && h`<section class="card"><h2>Notas</h2><p>${s.note}</p></section>`}
      <div class="stack"><button class="btn primary big" data-a="repeat" data-id="${id}">Repetir hoy</button><div class="grid2"><button class="btn" data-a="past" data-src="s:${id}">Copiar a otra fecha</button><button class="btn" data-a="toRoutine" data-id="${id}">Guardar como rutina</button><button class="btn" data-a="editSession" data-id="${id}">Editar</button><button class="btn danger" data-a="delSession" data-id="${id}">Eliminar</button></div></div>`;
  },

  /* ================= Progreso ================= */
  progreso() {
    const used = usedExercises();
    if (!used.length) return h`${head('Progreso')}${empty('Cuando termines tu primer entrenamiento verás aquí tus gráficas y récords.', h`<button class="btn primary" data-a="goto" data-to="hoy">Ir a entrenar</button>`)}`;
    if (!used.some(e => e.id === V.exId)) V.exId = used[0].id;
    const ex = used.find(e => e.id === V.exId), ms = metricsFor(ex.type);
    if (!ms.some(m => m[0] === V.metric)) V.metric = ms[0][0];
    const pts = exercisePoints(ex), delta = pts.length > 1 ? pts[pts.length - 1].y - pts[0].y : null;
    const mu = metricUnit(ex.type), wk = C.setsByMuscle(S.sessions, V.week), top = Math.max(1, ...Object.values(wk));
    const vol = volumePoints();
    return h`${head('Progreso')}
      <div class="filters"><select data-i="exId" aria-label="Ejercicio">${used.map(e => h`<option value="${e.id}" ${e.id === V.exId ? h`selected` : ''}>${e.name}</option>`)}</select>
      <select data-i="range" aria-label="Periodo">${[[30, '30 días'], [90, '3 meses'], [365, '1 año'], [0, 'Todo']].map(([v, t]) => h`<option value="${v}" ${v === V.range ? h`selected` : ''}>${t}</option>`)}</select></div>
      <section class="card"><h2>${ex.name}</h2>${seg('metric', ms, V.metric)}
        ${delta != null && h`<p class="sub">${delta >= 0 ? '+' : '−'}${thousandsOr(Math.abs(delta))} ${mu} en el periodo</p>`}
        ${pts.length ? h`<div class="chart" id="c1"></div>${table(['Fecha', ms.find(m => m[0] === V.metric)[1]], pts.map(p => [longDate(p.d), `${thousandsOr(p.y)} ${mu}`]))}` : empty('Sin registros en este periodo.')}</section>
      ${strengthCard()}
      <section class="card"><h2>Volumen por ${byMonth() ? 'mes' : 'semana'}</h2><p class="sub">Series × reps × peso</p><select data-i="volMuscle" aria-label="Músculo del volumen"><option value="">Todos los músculos</option>${MUSCLES.map(m => h`<option ${m === V.volMuscle ? h`selected` : ''}>${m}</option>`)}</select>${seg('volKind', [['line', 'Curva'], ['bar', 'Barras']], V.volKind)}<div class="chart" id="c2"></div>${V.volKind === 'line' && vol.length > 1 && h`<p class="sub">El tramo punteado es ${byMonth() ? 'el mes' : 'la semana'} en curso, que aún no termina.</p>`}${compareBox()}${table([byMonth() ? 'Mes' : 'Semana', 'Volumen'], vol.map(p => [p.label, `${thousands(p.y)} ${U()}`]))}</section>
      <section class="card"><div class="row"><h2 class="grow">Series por músculo</h2><button class="iconbtn" data-a="week" data-d="-7" aria-label="Semana anterior">${icon('back')}</button><button class="iconbtn flip" data-a="week" data-d="7" aria-label="Semana siguiente" ${V.week >= C.weekStart(dayKey()) ? h`disabled` : ''}>${icon('back')}</button></div>
        <p class="sub">Semana del ${shortDate(V.week)}</p>
        <div class="hbars">${MUSCLES.filter(m => m !== 'Otro' || wk.Otro).map(m => h`<span>${m}</span><div><i style="width:${(wk[m] || 0) / top * 100}%"></i></div><b>${wk[m] || 0}</b>`)}</div></section>
      <section class="card"><h2>Récords personales</h2><div class="list">${used.map(e => { const b = C.mergeBest(C.history(S.sessions, e.id).map(x => x.best)); return h`<button class="item" data-a="showEx" data-id="${e.id}"><div><b>${e.name}</b><small>${e.muscle}</small></div><div class="right"><b>${e.type === 'time' ? `${b.reps} s` : e.type === 'bw' ? `${b.reps} reps${b.kg ? ` · +${kgs(b.kg)}` : ''}` : kgs(b.kg)}</b>${b.e1 > 0 && h`<small>1RM est. ${kgs(b.e1)}${e.type === 'bw' && ' con tu peso'}</small>`}</div></button>`; })}</div></section>`;
  },

  /* ================= Cuerpo ================= */
  cuerpo() {
    const w = lastBody('weightKg'), i = C.bmi(w?.weightKg, S.settings.height);
    const ms = MEASURES.filter(m => S.body.some(b => b[m[0]]));
    if (ms.length && !ms.some(m => m[0] === V.body)) V.body = ms[0][0];
    const pts = bodyPoints(), mu = V.body === 'weightKg' ? U() : MEASURES.find(m => m[0] === V.body)[2];
    return h`${head('Cuerpo')}
      <div class="stats three"><div class="card stat"><span>Peso</span><b>${w ? kgs(w.weightKg) : '—'}</b>${w && h`<small>${C.fmtKg(w.weightKg, other(U()))}</small>`}</div>
        <button class="card stat" data-a="height"><span>Altura</span><b>${S.settings.height ? `${S.settings.height} cm` : 'Agregar'}</b><small>Tocar para editar</small></button>
        <div class="card stat"><span>IMC</span><b>${i ? round(i) : '—'}</b><small>Orientativo</small></div></div>
      ${i > 0 && h`<p class="sub">Referencia para adultos: 18.5 a 24.9. El IMC no distingue músculo de grasa.</p>`}
      <button class="btn primary big" data-a="bodyNew">Registrar peso o medidas</button>
      <button class="btn big" data-a="profile">Perfil: ${{ h: 'hombre', m: 'mujer', n: 'sin comparación' }[S.settings.sex] || 'sin completar'}${S.settings.birth > 0 && `, nacimiento ${S.settings.birth}`}</button>
      ${ms.length > 0 && h`<section class="card"><h2>Evolución</h2>${seg('body', ms, V.body)}<div class="chart" id="c3"></div></section>
      <section class="card"><h2>Historial</h2><div class="list">${[...S.body].sort((a, b) => b.date.localeCompare(a.date)).map(b => h`<button class="item" data-a="bodyEdit" data-id="${b.id}"><div><b>${longDate(b.date)}</b><small>${MEASURES.filter(m => b[m[0]]).map(m => m[0] === 'weightKg' ? kgs(b.weightKg) : `${m[1]} ${b[m[0]]} ${m[2]}`).join(' · ')}</small></div></button>`)}</div></section>`}
      ${!ms.length && empty('Pésate siempre en condiciones parecidas, por ejemplo al despertar, para comparar bien.')}
      ${pts.length > 0 && h`<p class="sub">Mostrando ${pts.length} ${pts.length === 1 ? 'registro' : 'registros'} en ${mu}.</p>`}`;
  },

  /* ================= Más ================= */
  mas() {
    const s = S.settings;
    return h`${head('Más')}
      <div class="card list"><a class="item" href="#discos"><div><b>Calculadora de discos</b><small>Qué poner a cada lado, mezclando kg y lb</small></div></a>${Cloud.ready() && h`<a class="item" href="#ranking"><div><b>Ranking</b><small>Tu grupo, tus puntos y lo que compartes</small></div></a>`}<a class="item" href="#ejercicios"><div><b>Ejercicios</b><small>Ver la biblioteca y agregar los tuyos</small></div></a></div>
      <section class="card"><h2>Preferencias</h2>
        <p class="label">Apariencia</p>${seg('theme', [['dark', 'Oscura'], ['light', 'Clara'], ['auto', 'Del celular']], s.theme)}
        <p class="label">Unidad principal</p>${seg('unit', [['kg', 'Kilos'], ['lb', 'Libras']], s.unit)}
        <p class="label">Barra habitual</p>${barChips(s.bar, 'setBar')}
        <div class="grid2"><label class="field">Meta de días por semana<select data-i="goal">${[1, 2, 3, 4, 5, 6, 7].map(n => h`<option ${n === s.goal ? h`selected` : ''}>${n}</option>`)}</select></label>
        <label class="field">Descanso habitual<select data-i="restDef">${restOptions(s.rest)}</select></label></div>
        <label class="switch"><input type="checkbox" data-i="sound" ${s.sound ? h`checked` : ''}>Sonido al terminar el descanso</label>
        <label class="switch"><input type="checkbox" data-i="wake" ${s.wake ? h`checked` : ''}>Mantener la pantalla encendida al entrenar</label><p class="sub">En iPhone necesita iOS 18.4 o posterior. El aviso de descanso solo es seguro con la app abierta en pantalla.</p></section>
      <section class="card"><h2>Discos de tu gym</h2><p class="sub">La calculadora solo usará los marcados.</p>${plateChips('togglePlate', p => s.plates.some(x => x.v === p.v && x.u === p.u))}</section>
      <section class="card"><h2>Copia de seguridad</h2><p class="sub">Tus registros se guardan en este celular${s.rank ? '; solo sale lo que compartes en el ranking' : ''}. ${s.rank ? 'La copia incluye tu acceso al ranking: no se la pases a nadie. ' : ''}${s.lastBackup ? `Última copia: ${longDate(dayKey(s.lastBackup))}.` : 'Aún no has hecho ninguna copia.'}</p>
        <div class="stack"><button class="btn primary big" data-a="export">Hacer copia</button><label class="btn big">Restaurar una copia<input type="file" accept=".json,application/json" data-i="import" class="hide"></label><label class="btn big">Agregar entrenamientos de un archivo<input type="file" accept=".json,application/json" data-i="addFrom" class="hide"></label></div></section>
      <p class="sign">Mi Gym ${APP}<br>Creada por <b>${AUTHOR}</b></p>`;
  },

  ejercicios: () => h`${head('Ejercicios', 'mas')}<button class="btn primary big" data-a="newEx">Crear ejercicio</button><div class="card">${pickerBody('editEx')}</div>
    ${S.exercises.some(e => e.archived) && h`<section class="card"><h2>Ocultos</h2><div class="list">${S.exercises.filter(e => e.archived).map(e => h`<div class="item"><b>${e.name}</b><button class="btn small" data-a="unhide" data-id="${e.id}">Restaurar</button></div>`)}</div></section>`}`,

  discos() {
    T = T?.calc ? T : { calc: true, target: '', u: U(), bar: { ...S.settings.bar } };
    return h`${head('Calculadora de discos', 'mas')}<section class="card"><div class="row"><label class="field grow">Peso total que quieres<input inputmode="decimal" data-i="calcTarget" value="${T.target}" placeholder="Ej. 80"></label><div>${seg('calcU', [['kg', 'kg'], ['lb', 'lb']], T.u)}</div></div>
      <p class="label">Barra</p>${barChips(T.bar, 'calcBar')}</section><div id="calcOut">${calcOut()}</div>`;
  },
};

const AFTER = {
  progreso() {
    const ex = usedExercises().find(e => e.id === V.exId);
    if ($('c1')) chart($('c1'), { points: exercisePoints(ex), unit: metricUnit(ex.type), name: ex.name });
    if ($('c2')) chart($('c2'), { points: volumePoints(), unit: U(), name: `Volumen por ${byMonth() ? 'mes' : 'semana'}`, kind: V.volKind, smooth: true, partial: true });
  },
  cuerpo() {
    const m = MEASURES.find(x => x[0] === V.body);
    if ($('c3')) chart($('c3'), { points: bodyPoints(), unit: V.body === 'weightKg' ? U() : m[2], name: m[1] });
  },
  entreno: () => tick(),
  ranking() { if (S.settings.rank && !R.busy && Date.now() - R.at > 60000) syncRank(); },
};

/* ================= Piezas ================= */

// Descanso en minutos; conserva cualquier valor guardado que no esté en la lista.
const restOptions = cur => [...new Set([0, 30, 60, 90, 120, 150, 180, 210, 240, 300, cur])].sort((a, b) => a - b).map(s => h`<option value="${s}" ${s === cur ? h`selected` : ''}>${s ? `${mmss(s)} min` : 'Sin descanso'}</option>`);

// El nombre con el que cada quien entró al ranking; si no cabe en el arco, solo la primera palabra.
const plateName = () => { const n = S.settings.rank?.name || '', fit = [...n].length <= 13 ? n : [...n.split(/\s+/)[0]].slice(0, 13).join(''); return fit.toUpperCase(); };
// La semana como un disco de gym: el aro tiene un tramo por cada día de la meta.
function weekPlate(days, goal) {
  const r = 53, c = 2 * Math.PI * r, part = c / goal, gap = goal > 1 ? 5 : 0;
  return h`<svg class="plate-week" viewBox="0 0 128 128" role="img" aria-label="${days} de ${goal} días esta semana"><circle cx="64" cy="64" r="62" class="pw-body"/>
    ${Array.from({ length: goal }, (_, i) => h`<circle cx="64" cy="64" r="${r}" class="pw-seg ${i < days ? 'on' : ''}" stroke-dasharray="${round(part - gap, 2)} ${round(c - part + gap, 2)}" stroke-dashoffset="${round(-i * part - gap / 2, 2)}" transform="rotate(-90 64 64)"/>`)}
    <circle cx="64" cy="64" r="38" class="pw-groove"/><circle cx="64" cy="64" r="27" class="pw-groove"/><path id="pwText" d="M34 64a30 30 0 0 1 60 0" fill="none"/><text class="pw-name" aria-hidden="true"><textPath href="#pwText" startOffset="50%" text-anchor="middle">${plateName()}</textPath></text><circle cx="64" cy="64" r="17" class="pw-hub"/><circle cx="64" cy="64" r="8" class="pw-hole"/></svg>`;
}

/* ================= Comparación con otras personas ================= */

const ageOn = date => (S.settings.birth ? +date.slice(0, 4) - S.settings.birth : 0);
// Manda el historial de Cuerpo: si se corrige un peso mal escrito, el índice se corrige solo.
const bwOf = s => C.bodyWeightAt(S.body, s.date) || s.bwKg;
const rankSets = (e, s, sets = C.doneSets(e)) => sets.map(x => rankSet({ base: baseId(e.exId), uni: codesOf(e.exId).includes('uni'), kg: loadKg(x.load), reps: x.reps, bw: bwOf(s), sex: S.settings.sex, age: ageOn(s.date) })).reduce(better, null);
// Lo mejor de los últimos 6 meses en cada ejercicio con datos, juntando sus agarres.
function strength(days = 182) {
  const min = C.addDays(dayKey(), -days), m = new Map();
  S.sessions.filter(s => s.date >= min).forEach(s => s.entries.forEach(e => { const r = rankSets(e, s); if (r) m.set(r.base, better(m.get(r.base), r)); }));
  return [...m.values()].sort((a, b) => (b.p ?? -1) - (a.p ?? -1));
}
const upTo = kg => `${Math.ceil(C.fromKg(kg, U()) * 2 - 1e-6) / 2} ${U()}`; // hacia arriba, de 0.5 en 0.5: la meta siempre alcanza
const nextText = n => n && `Para el ${n.goal} %: ${n.kg ? `${n.plus ? '+' : ''}${upTo(n.kg)} × ${n.reps}` : `${n.reps} reps`}`;
const weightAge = () => { const w = lastBody('weightKg'); return w ? Math.round((C.fromKey(dayKey()) - C.fromKey(w.date)) / 864e5) : null; };
function profileCard() {
  const d = weightAge(), w = lastBody('weightKg');
  if (!S.settings.sex) return h`<section class="card"><h2>Compárate con gente como tú</h2><p class="sub">Con tu sexo, tu año de nacimiento y tu peso, la app te dice a cuántas personas superas en cada ejercicio.</p><button class="btn" data-a="profile">Completar perfil</button></section>`;
  if (S.settings.sex === 'n' || (d !== null && d < K.ASK)) return '';
  return h`<section class="card"><h2>${w ? 'Actualiza tu peso' : 'Registra tu peso'}</h2><p class="sub">${w ? `El último es ${kgs(w.weightKg)}, de hace ${d} días. ` : ''}La app lo usa para calcular tu índice en los próximos entrenamientos.</p><button class="btn" data-a="bodyNew">Registrar peso</button></section>`;
}
function strengthCard() {
  const { sex, birth } = S.settings, l = strength(), ps = l.filter(r => r.p != null), d = weightAge();
  const top = h`<div class="row"><h2 class="grow">Tu fuerza frente a otros</h2><button class="btn small" data-a="sources">De dónde sale</button></div>`;
  if (!['h', 'm'].includes(sex)) return h`<section class="card">${top}<p class="sub">Indica si eres hombre o mujer para compararte con personas como tú.</p><button class="btn" data-a="profile">Completar perfil</button></section>`;
  if (!l.length && !birth) return h`<section class="card">${top}<p class="sub">Agrega tu año de nacimiento para comparar sentadilla, hack, peso muerto y flexiones.${lastBody('weightKg') ? ' Los demás aparecerán cuando los registres.' : ' Para los demás ejercicios hace falta tu peso corporal.'}</p><div class="grid2"><button class="btn" data-a="profile">Completar perfil</button>${!lastBody('weightKg') && h`<button class="btn" data-a="bodyNew">Registrar peso</button>`}</div></section>`;
  if (!l.length) return h`<section class="card">${top}<p class="sub">${!lastBody('weightKg') ? 'Registra tu peso corporal para calcularla.' : 'Aparecerá cuando registres press de banca, inclinado, militar o de hombro, jalón, curl, prensa inclinada, hack, sentadilla, peso muerto, dominadas o flexiones, también de rodillas en mujeres.'}</p>${!lastBody('weightKg') && h`<button class="btn" data-a="bodyNew">Registrar peso</button>`}</section>`;
  return h`<section class="card">${top}
    ${ps.some(r => !r.low) && h`<div class="total"><b>${Math.round(ps.reduce((a, r) => a + r.p, 0) / ps.length)}</b><span>de 100, índice de fuerza</span></div><p class="sub">Promedio de ${ps.length} ${ps.length === 1 ? 'ejercicio' : 'ejercicios'} en los últimos 6 meses. 50 es la mitad de la gente con la que te comparas.${d >= K.ASK ? ` Tu peso es de hace ${d} días: actualízalo.` : ''}</p>`}
    <div class="list">${l.map(r => h`<div class="item rank"><div class="grow"><b>${exById(r.base).name}</b><small>${r.low ? 'Vas empezando: cada kilo cuenta' : praise(r)}${r.approx && ' (estimado)'}</small>${r.p != null && h`<div class="meter"><i style="width:${r.p}%"></i></div>`}${r.next && h`<small>${nextText(r.next)}</small>`}</div></div>`)}</div>
    ${!birth && h`<p class="sub">Agrega tu año de nacimiento para incluir sentadilla, hack, peso muerto y flexiones.</p><button class="btn" data-a="profile">Completar perfil</button>`}</section>`;
}
/* ================= Ranking: datos y conexión ================= */

const R = { list: null, at: 0, busy: false, err: '', pending: false, leaving: false, joining: false, restoring: false, job: null };
const shareLog = () => [...S.sessions].sort(C.byDate).reverse().slice(0, 15).map(s => ({ d: s.date, n: s.name, m: s.dur, e: s.entries.map(e => ({ n: e.name, t: e.type, s: C.doneSets(e).map(x => [round(loadKg(x.load), 2), x.reps, ...(x.drops ? [x.drops.map(p => [round(loadKg(p.load), 2), p.reps])] : [])]) })) }));
const K_log = l => (Array.isArray(l) ? l : []).slice(0, 15).filter(s => typeof s?.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.d)).map(s => ({ d: s.d, n: String(s.n ?? ''), m: Math.round(C.pos(s.m, 1440)), e: (Array.isArray(s.e) ? s.e : []).map(e => ({ n: String(e?.n ?? ''), t: ['bw', 'time'].includes(e?.t) ? e.t : 'weight', s: (Array.isArray(e?.s) ? e.s : []).map(x => ({ ...K_part(x), drops: (Array.isArray(x?.[2]) ? x[2] : []).slice(0, 5).map(K_part) })) })) }));
const K_part = x => ({ load: { mode: 'direct', kg: C.pos(x?.[0]), lb: 0 }, reps: Math.round(C.pos(x?.[1], 9999)) });
const monthNow = () => K.monthGain(S.sessions, dayKey(), lastBody('weightKg')?.weightKg);
const myCard = share => K.makeCard({ ex: K.marks(S.sessions, dayKey(), { bwOf, ageOn, sex: S.settings.sex }), days: C.daysInWeek(S.sessions, C.weekStart(dayKey())), goal: S.settings.goal, week: C.weekStart(dayKey()), weightDate: lastBody('weightKg')?.date, today: dayKey(), up: monthNow().up, share });
function myAdvice(c) {
  if (!['h', 'm'].includes(S.settings.sex)) return 'Indica en tu perfil si te comparas con hombres o con mujeres.';
  if (!c.until || c.until < dayKey()) return 'Registra tu peso corporal para calcular tus puntos.';
  return Object.keys(c.ex || {}).length ? 'Falta que alguien más del grupo registre alguno de tus ejercicios, con la app actualizada.' : 'Registra un entrenamiento: vale cualquier ejercicio.';
}
// Sube lo propio y trae al grupo. Si algo cambió mientras tanto, vuelve a subirlo. Sin internet, se reintenta después.
let again = false;
const syncRank = () => {
  if (!S.settings.rank?.ok || !Cloud.ready() || R.leaving || R.restoring) return;
  R.pending = true;
  if (R.busy) again = true; else R.job = runSync();
};
async function runSync() {
  const me = S.settings.rank;
  R.busy = true; again = false;
  const was = me.refresh;
  try {
    await Cloud.publish(me, myCard(me.share), me.share ? shareLog() : null);
    const l = (await Cloud.members(me)).map(m => ({ ...m, card: K.cleanCard(m.card) }));
    if (S.settings.rank === me) { R.list = l; R.err = ''; R.pending = again; }
  } catch (e) {
    console.warn('Ranking:', e);
    if (S.settings.rank === me) R.err = navigator.onLine === false || !e.status ? 'Sin conexión. Se actualizará cuando vuelva.' : 'No se pudo actualizar. Inténtalo más tarde.';
  }
  R.at = Date.now(); R.busy = false;
  if (S.settings.rank === me && me.refresh !== was) saveSettings();
  if (R.leaving) return;
  if (['ranking', 'hoy', 'miembro'].includes(route().name)) render();
  if (again) syncRank();
}
// Para distinguir filas con el mismo nombre al quitar a alguien.
function rowInfo(m) {
  const n = m.card.ex && Object.keys(m.card.ex).length, me = K.standings(R.list, dayKey()).find(x => x.id === m.id);
  return [n == null ? 'Con una versión anterior' : n ? `${n} ${n === 1 ? 'ejercicio' : 'ejercicios'} en ${K.WINDOW} días` : 'Sin ejercicios para el ranking', me?.s != null && `${me.s} puntos`, m.card.on ? `se conectó el ${longDate(m.card.on)}` : 'sin fecha de conexión'].filter(Boolean).join(' · ');
}
// En iPhone, lo que se anota en el navegador no pasa a la app instalada.
const iosTab = () => !N && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) && !(navigator.standalone || matchMedia('(display-mode: standalone)').matches);
const iosCard = () => iosTab() && h`<section class="card warn"><h2>Primero agrégala a Inicio</h2><p>Lo que anotes aquí en el navegador no pasará a la app instalada.</p><p class="sub">En Safari toca Compartir (si no lo ves, está en los tres puntos), luego "Agregar a Inicio", y usa la app desde el ícono.${S.sessions.length > 0 && ' Para llevar lo que ya anotaste aquí: en Más toca "Hacer copia" y, en la app instalada, "Restaurar una copia".'}</p></section>`;
function rankCard() {
  if (!Cloud.ready()) return '';
  const me = S.settings.rank;
  if (!me) return h`<section class="card"><h2>Ranking</h2><p class="sub">Compite en fuerza con tu familia o tus amigos.</p><a class="btn" href="#ranking">Ver cómo funciona</a></section>`;
  const l = R.list && K.standings(R.list, dayKey()), mine = l?.find(m => m.id === me.uid);
  return h`<a class="card rankcard" href="#ranking"><div class="grow"><h2>Ranking</h2><p class="sub">${!me.ok ? 'El ranking cambió: ábrelo para seguir' : !l ? 'Ver a tu grupo' : mine?.place ? `Vas en el puesto ${mine.place} de ${l.length}` : 'Aún no tienes puesto'}</p></div>${mine?.s != null && h`<b class="pts">${mine.s}</b>`}</a>`;
}
async function enterRank(code, mustExist) {
  const name = String(T.name).trim().slice(0, 30);
  if (!name) return toast('Escribe tu nombre para el ranking.', 'bad');
  if (T.busy || R.joining || R.restoring) return;
  const t = T, me = { code, name, uid: '', refresh: '', share: false, ok: true };
  t.busy = R.joining = true;
  try {
    if (mustExist && !(await Cloud.members(me)).length) return toast('No encontré ese grupo. Revisa el código.', 'bad');
    await Cloud.publish(me, myCard(false), null);
    if (S.settings.rank) { Cloud.remove(me).catch(() => {}); return; } // se restauró una copia mientras tanto
    S.settings.rank = me;
  } catch (e) {
    console.warn('Ranking:', e);
    if (me.uid) Cloud.remove(me).catch(() => {}); // por si la fila alcanzó a escribirse
    return toast(e.status ? 'No se pudo entrar. Inténtalo más tarde.' : 'Sin conexión. Inténtalo cuando tengas internet.', 'bad');
  } finally { t.busy = R.joining = false; }
  if (T === t) T = null;
  saveSettings(); syncRank();
  if (['ranking', 'hoy'].includes(route().name)) render(); else toast('Ya estás en el ranking');
}

const profileSheet = () => h`<div class="sheethead"><h2>Tu perfil</h2><button class="iconbtn" data-a="close" aria-label="Cerrar">${icon('x')}</button></div>
  <p class="label">Compararme con</p>${seg('pSex', [['h', 'Hombres'], ['m', 'Mujeres'], ['n', 'Nadie']], T.sex)}
  <label class="field">Año de nacimiento<input inputmode="numeric" data-i="pBirth" value="${T.birth}" maxlength="4" placeholder="Ej. 1998"></label>
  <p class="sub">La edad importa en sentadilla, hack, peso muerto y flexiones, y desde los 41 años en los demás. En el ranking se ajusta desde los 41 años. Estos datos no se envían a nadie.</p><button class="btn primary big" data-a="saveProfile">Guardar</button>`;

const MEASURES = [['weightKg', 'Peso', ''], ['waist', 'Cintura', 'cm'], ['chest', 'Pecho', 'cm'], ['arm', 'Brazo', 'cm'], ['thigh', 'Pierna', 'cm'], ['hip', 'Cadera', 'cm'], ['fat', 'Grasa', '%']];
const seg = (k, opts, cur) => h`<div class="seg">${opts.map(([v, t]) => h`<button data-a="seg" data-k="${k}" data-v="${v}" aria-pressed="${String(v === cur)}">${t}</button>`)}</div>`;
const table = (cols, rows) => h`<details><summary>Ver tabla</summary><table><tr>${cols.map(c => h`<th>${c}</th>`)}</tr>${[...rows].reverse().map(r => h`<tr>${r.map(c => h`<td>${c}</td>`)}</tr>`)}</table></details>`;
const thousandsOr = v => (v >= 1000 ? thousands(v) : round(v));
const sessionRow = s => h`<a class="item" href="#sesion/${s.id}"><div><b>${s.name}</b><small>${longDate(s.date)} · ${C.sessionSets(s)} series · ${s.dur} min</small></div></a>`;
const setText = (e, s) => [s, ...(s.drops || [])].map(p => partText(e, p)).join(' + ');
const partText = (e, s) => e.type === 'time' ? `${s.reps} s${loadKg(s.load) ? ` con ${kgs(loadKg(s.load))}` : ''}` : e.type === 'bw' ? `${s.reps} reps${loadKg(s.load) ? ` con +${kgs(loadKg(s.load))}` : ''}` : `${kgs(loadKg(s.load))} × ${s.reps}`;

function calendar() {
  const [y, m] = V.month.split('-').map(Number), first = new Date(y, m - 1, 1, 12), n = new Date(y, m, 0).getDate(), pad = (first.getDay() + 6) % 7;
  const by = {};
  S.sessions.forEach(s => { (by[s.date] ??= []).push(s); });
  return h`<section class="card"><div class="row"><h2 class="grow">${cap(first.toLocaleDateString('es', { month: 'long', year: 'numeric' }))}</h2><button class="iconbtn" data-a="month" data-d="-1" aria-label="Mes anterior">${icon('back')}</button><button class="iconbtn flip" data-a="month" data-d="1" aria-label="Mes siguiente">${icon('back')}</button></div>
    <div class="cal">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => h`<span class="dow">${d}</span>`)}${Array.from({ length: pad }, () => h`<span></span>`)}
    ${Array.from({ length: n }, (_, i) => { const k = `${V.month}-${String(i + 1).padStart(2, '0')}`, t = k === dayKey() ? 'today' : ''; return by[k] ? h`<button class="day on ${t}" data-a="day" data-k="${k}" aria-label="${longDate(k)}, entrenaste">${i + 1}</button>` : k <= dayKey() ? h`<button class="day ${t}" data-a="past" data-k="${k}" aria-label="${longDate(k)}, registrar entrenamiento">${i + 1}</button>` : h`<span class="day off">${i + 1}</span>`; })}</div><p class="sub">Toca un día sin marcar para registrar lo que hiciste.</p></section>`;
}

const usedExercises = () => {
  const m = new Map();
  [...S.sessions].sort(C.byDate).reverse().forEach(s => s.entries.forEach(e => { if (C.doneSets(e).length && !m.has(e.exId)) m.set(e.exId, { ...exById(e.exId, e), type: e.type }); }));
  return [...m.values()];
};
const metricsFor = t => t === 'time' ? [['reps', 'Tiempo']] : t === 'bw' ? [['reps', 'Reps'], ['kg', 'Lastre'], ['vol', 'Volumen']] : [['kg', 'Peso máx.'], ['e1', '1RM est.'], ['vol', 'Volumen']];
const metricUnit = t => (V.metric === 'reps' ? repUnit(t) : U());
const exercisePoints = ex => {
  const min = V.range ? C.addDays(dayKey(), -V.range) : '';
  return C.history(S.sessions, ex.id).filter(x => x.session.date >= min && (V.metric !== 'e1' || x.best.e1 > 0))
    .map(x => ({ d: x.session.date, y: V.metric === 'reps' ? x.best.reps : C.fromKg(x.best[V.metric], U()), note: C.doneSets(x.entry).map(s => setText(x.entry, s)).slice(0, 4).join(', ') }));
};
const weeksOfData = () => {
  const oldest = S.sessions.reduce((a, s) => (s.date < a ? s.date : a), dayKey());
  return Math.round((C.fromKey(C.weekStart(dayKey())) - C.fromKey(C.weekStart(oldest))) / 6048e5) + 1;
};
const byMonth = () => !V.range && weeksOfData() > 53;
const volumePoints = () => {
  // No muestra semanas vacías anteriores al primer entrenamiento.
  const n = Math.max(V.volKind === 'bar' ? 4 : 1, Math.min(weeksOfData(), V.range ? Math.ceil(V.range / 7) + 1 : 53));
  const list = byMonth() ? C.monthlyVolume(S.sessions, dayKey(), V.volMuscle) : C.weeklyVolume(S.sessions, n, dayKey(), V.volMuscle);
  return list.map(p => ({ d: p.d, y: C.fromKg(p.y, U()), label: byMonth() ? cap(C.fromKey(p.d).toLocaleDateString('es', { month: 'long', year: 'numeric' })) : `Semana del ${shortDate(p.d)}` }));
};
const change = (a, b) => (b > 0 ? `${a >= b ? '+' : '−'}${Math.abs(Math.round((a / b - 1) * 100))} %` : '');
const compareBox = () => {
  const c = C.compareWeeks(S.sessions, V.volMuscle), v = kg => `${thousands(C.fromKg(kg, U()))} ${U()}`;
  return h`<div class="compare"><div><span>Esta semana</span><b>${v(c.now)}</b><small>${c.same > 0 ? `${change(c.now, c.same)} frente a estas alturas de la anterior` : 'Sin datos para comparar'}</small></div>
    <div><span>Semana pasada</span><b>${v(c.last)}</b><small>${c.before > 0 ? `${change(c.last, c.before)} frente a la anterior` : 'Sin datos para comparar'}</small></div></div>`;
};
const bodyPoints = () => [...S.body].filter(b => b[V.body]).sort((a, b) => a.date.localeCompare(b.date)).map(b => ({ d: b.date, y: V.body === 'weightKg' ? C.fromKg(b.weightKg, U()) : b[V.body] }));

const BARS = [{ v: 20, u: 'kg' }, { v: 45, u: 'lb' }, { v: 15, u: 'kg' }, { v: 35, u: 'lb' }, { v: 10, u: 'kg' }, { v: 0, u: 'kg' }];
const same = (a, b) => a.v === b.v && a.u === b.u;
function barChips(cur, act) {
  const list = BARS.some(b => same(b, cur)) ? BARS : [cur, ...BARS];
  return h`<div class="chips">${list.map(b => h`<button class="chip" data-a="${act}" data-v="${b.v}" data-u="${b.u}" aria-pressed="${String(same(b, cur))}">${b.v ? `${b.v} ${b.u}` : 'Sin barra'}</button>`)}</div>`;
}
const plateChips = (act, on) => ['lb', 'kg'].map(u => h`<div class="chips plates">${C.ALL_PLATES.filter(p => p.u === u).map(p => h`<button class="chip ${u}" data-a="${act}" data-v="${p.v}" data-u="${u}" ${on ? h`aria-pressed="${String(on(p))}"` : ''}>${!on && '+'}${p.v} ${u}</button>`)}</div>`);

// Dibujo de un lado de la barra: azul = kg, naranja = lb.
function barbell(l) {
  const all = l.plates.flatMap(p => Array(p.n).fill(p));
  return h`<div class="barbell" role="img" aria-label="${describeLoad(l)}"><i class="sleeve"></i>${all.map(p => h`<i class="plate ${p.u}" style="height:${28 + Math.min(1, C.toKg(p.v, p.u) / 25) * 44}px"><span>${p.v}</span></i>`)}<i class="tipbar"></i></div>`;
}
const totals = l => { const kg = loadKg(l); return h`<div class="total"><b>${C.fmtKg(kg, U())}</b><span>${C.fmtKg(kg, other(U()))}</span></div>`; };

function calcOut() {
  const t = C.toKg(C.pos(T.target, 1500), T.u);
  if (!t) return h`<p class="sub">Escribe el peso total, contando la barra.</p>`;
  const r = C.solvePlates(t, T.bar, S.settings.plates), off = C.fromKg(r.diff, T.u);
  return h`<section class="card">${totals(r.load)}${barbell(r.load)}<p><b>${describeLoad(r.load)}</b></p><p class="sub">${Math.abs(off) < 0.05 ? 'Exacto.' : `${round(Math.abs(off), 2)} ${T.u} ${off > 0 ? 'más' : 'menos'} que tu objetivo.`}</p></section>`;
}

/* ================= Entrenamiento ================= */

const prevEntry = exId => { const x = C.history(S.sessions.filter(s => !S.active?.editing || s.start < S.active.start), exId, S.active?.id); return x[x.length - 1]; };

function makeEntry(exId, t) {
  // Al registrar hacia atrás, si no hay nada anterior se parte del entrenamiento posterior más cercano.
  const ed = !!S.active?.editing, ex = exById(exId), last = (prevEntry(exId) || (ed && C.history(S.sessions, exId, S.active.id)[0]))?.entry;
  const target = { sets: t.sets, repMin: t.repMin, repMax: t.repMax, rest: t.rest };
  const old = last ? C.doneSets(last) : [];
  const base = ex.mode === 'bar' && ex.type === 'weight' ? { mode: 'bar', bar: { ...S.settings.bar }, plates: [] } : { mode: 'direct', kg: 0, lb: 0 };
  return {
    exId, name: ex.name, muscle: ex.muscle, type: ex.type, target, note: '', ...(ex.x2 ? { x2: true } : {}),
    sets: Array.from({ length: target.sets }, (_, i) => { const p = old[Math.min(i, old.length - 1)]; return { load: C.clone(p?.load || base), reps: p?.reps || target.repMin, rpe: 0, done: ed }; }),
  };
}

const lastText = (e, prev) => prev && h`<b>Última vez</b> (${shortDate(prev.session.date)}): ${C.doneSets(prev.entry).map(s => setText(e, s)).join(', ')}${prev.entry.note && h`<br>Nota: ${prev.entry.note}`}`;

function entryCard(e, n) {
  const prev = prevEntry(e.exId), sg = S.active.editing || e.applied || e.sets.some(s => s.done) ? null : C.suggest(prev?.entry, e.target, exById(e.exId, e), U(), S.settings.plates);
  return h`<section class="card entry"><div class="row"><div class="grow"><h2>${e.name}</h2><small>${e.target.sets}×${e.target.repMin === e.target.repMax ? e.target.repMax : `${e.target.repMin}–${e.target.repMax}`} ${repUnit(e.type)}${codesOf(e.exId).includes('uni') ? ' por lado' : ''} · descanso ${mmss(e.target.rest)}</small></div><button class="iconbtn" data-a="entryMenu" data-n="${n}" aria-label="Opciones de ${e.name}">${icon('opciones')}</button></div>
    <p class="last" ${prev ? '' : h`hidden`}>${lastText(e, prev)}</p>
    ${sg && h`<div class="suggest ${sg.kind}"><span>${sg.text}</span>${sg.kind === 'up' && h`<button class="btn small" data-a="applyUp" data-n="${n}">Aplicar</button>`}</div>`}
    ${e.sets.map((s, i) => h`<div class="set ${s.done ? 'done' : ''}"><span class="no">${i + 1}</span>
      <button class="load" data-a="load" data-n="${n}" data-i-n="${i}" aria-label="Serie ${i + 1}, peso ${kgs(loadKg(s.load))}. Cambiar">${e.type !== 'weight' && !loadKg(s.load) ? h`<b>${e.type === 'bw' ? 'Corporal' : 'Sin peso'}</b><small>+ peso</small>` : h`<b>${e.type === 'bw' ? '+' : ''}${kgs(loadKg(s.load))}</b><small>${C.fmtKg(loadKg(s.load), other(U()))}</small>`}</button>
      <div class="step"><button data-a="rep" data-n="${n}" data-i-n="${i}" data-d="${e.type === 'time' ? -5 : -1}" aria-label="Menos">${icon('minus')}</button><input inputmode="numeric" data-i="reps" data-n="${n}" data-i-n="${i}" value="${s.reps}" aria-label="${e.type === 'time' ? 'Segundos' : 'Repeticiones'}, serie ${i + 1}"><button data-a="rep" data-n="${n}" data-i-n="${i}" data-d="${e.type === 'time' ? 5 : 1}" aria-label="Más">${icon('plus')}</button></div>
      <select class="rpe" data-i="rpe" data-n="${n}" data-i-n="${i}" aria-label="Esfuerzo RPE, serie ${i + 1}"><option value="0">RPE</option>${[6, 7, 7.5, 8, 8.5, 9, 9.5, 10].map(r => h`<option ${r === s.rpe ? h`selected` : ''}>${r}</option>`)}</select>
      <button class="tick" data-a="done" data-n="${n}" data-i-n="${i}" aria-pressed="${String(s.done)}" aria-label="Serie ${i + 1} completada">${icon('check')}</button></div>${dropRows(e, n, s, i)}`)}
    <div class="row"><button class="btn small" data-a="addSet" data-n="${n}">+ Serie</button>${e.sets.length > 1 && h`<button class="btn small" data-a="delSet" data-n="${n}">Quitar última</button>`}</div>
    <input class="noteinput" data-i="entryNote" data-n="${n}" value="${e.note}" placeholder="Nota del ejercicio" aria-label="Nota de ${e.name}"></section>`;
}

// Bajadas de peso sin descanso: siguen siendo la misma serie.
function dropRows(e, n, s, i) {
  const drops = s.drops || [], near = i === e.sets.findIndex(x => !x.done) || i === e.sets.findLastIndex(x => x.done);
  return h`${drops.map((p, k) => h`<div class="set drop ${s.done ? 'done' : ''}"><span class="no" aria-hidden="true">↳</span>
      <button class="load" data-a="load" data-n="${n}" data-i-n="${i}" data-p="${k}" aria-label="Serie ${i + 1}, bajada ${k + 1}, peso ${kgs(loadKg(p.load))}. Cambiar">${e.type === 'bw' && !loadKg(p.load) ? h`<b>Corporal</b><small>+ peso</small>` : h`<b>${e.type === 'bw' ? '+' : ''}${kgs(loadKg(p.load))}</b><small>${C.fmtKg(loadKg(p.load), other(U()))}</small>`}</button>
      <div class="step"><button data-a="rep" data-n="${n}" data-i-n="${i}" data-p="${k}" data-d="-1" aria-label="Menos">${icon('minus')}</button><input inputmode="numeric" data-i="reps" data-n="${n}" data-i-n="${i}" data-p="${k}" value="${p.reps}" aria-label="Repeticiones, serie ${i + 1}, bajada ${k + 1}"><button data-a="rep" data-n="${n}" data-i-n="${i}" data-p="${k}" data-d="1" aria-label="Más">${icon('plus')}</button></div>
      <button class="iconbtn" data-a="dropDel" data-n="${n}" data-i-n="${i}" data-p="${k}" aria-label="Quitar bajada ${k + 1} de la serie ${i + 1}">${icon('x')}</button></div>`)}
    ${e.type !== 'time' && drops.length < 5 && loadKg((drops[drops.length - 1] || s).load) > 0 && (S.active.editing || near) && h`<button class="dropadd" data-a="drop" data-n="${n}" data-i-n="${i}" aria-label="Bajar peso en la serie ${i + 1}">↳ Bajar peso en la serie ${i + 1}</button>`}`;
}

function loadSheet() {
  const l = T.load, bar = l.mode === 'bar';
  return h`<div class="sheethead"><h2>${T.p == null ? 'Peso' : `Bajada ${T.p + 1}`} · serie ${T.i + 1}</h2><button class="iconbtn" data-a="close" aria-label="Cerrar">${icon('x')}</button></div>
    ${seg('loadMode', [['bar', 'Barra + discos'], ['direct', 'Peso directo']], l.mode)}<div id="tot">${totals(l)}</div>
    ${bar ? h`${barbell(l)}
      ${l.plates.length ? h`<div class="platelist">${l.plates.map(p => h`<div class="row"><span class="key ${p.u}"></span><b class="grow">${p.v} ${p.u}</b><button class="iconbtn" data-a="plate" data-v="${p.v}" data-u="${p.u}" data-d="-1" aria-label="Quitar uno de ${p.v} ${p.u}">${icon('minus')}</button><span class="qty">${p.n}</span><button class="iconbtn" data-a="plate" data-v="${p.v}" data-u="${p.u}" data-d="1" aria-label="Agregar uno de ${p.v} ${p.u}">${icon('plus')}</button></div>`)}</div>` : ''}
      <p class="label">Agregar discos <b>por lado</b></p>${plateChips('plate')}
      <p class="label">Barra</p>${barChips(l.bar, 'loadBar')}
      <details class="calc"><summary>Calcular discos para un peso total</summary><div class="row"><input inputmode="decimal" id="goalW" placeholder="Total" aria-label="Peso total"><button class="btn" data-a="solve" data-u="kg">en kg</button><button class="btn" data-a="solve" data-u="lb">en lb</button></div></details>`
    : h`<p class="sub">Si mezclas unidades, escribe las dos: se suman. En mancuernas y poleas dobles, anota el peso de una.${codesOf(S.active.entries[T.n].exId).includes('uni') ? ' Es unilateral: anota el peso de un solo lado.' : ''}${['hack', 'prensa', 'prensa-horiz', 'sentadilla-pendulo'].includes(baseId(S.active.entries[T.n].exId)) ? ' Anota solo los discos, sin el peso del carro.' : ''}</p>${['kg', 'lb'].map(u => { const d = u === 'kg' ? 2.5 : 5; return h`<div class="direct"><span class="key ${u}"></span><b>${u}</b><button class="iconbtn" data-a="dir" data-u="${u}" data-d="${-d}" aria-label="Menos ${d} ${u}">${icon('minus')}</button><input inputmode="decimal" data-i="dir" data-u="${u}" value="${l[u] || ''}" placeholder="0" aria-label="Peso en ${u}"><button class="iconbtn" data-a="dir" data-u="${u}" data-d="${d}" aria-label="Más ${d} ${u}">${icon('plus')}</button></div>`; })}`}
    ${T.p == null && h`<label class="switch"><input type="checkbox" data-i="toRest" ${T.toRest ? h`checked` : ''}>Usar también en las series ${S.active.isNew ? 'siguientes' : 'que faltan'}</label>`}
    <button class="btn primary big" data-a="saveLoad">Guardar peso</button>`;
}

const filterEx = () => [...exMap().values()].filter(e => !e.archived && (!V.muscle || e.muscle === V.muscle) && matches(e, V.q)).sort((a, b) => a.name.localeCompare(b.name, 'es'));
const pickList = act => { const l = filterEx(); return l.length ? l.map(e => h`<button class="item" data-a="${act}" data-id="${e.id}"><div><b>${e.name}</b><small>${e.muscle}</small></div></button>`) : empty('No hay coincidencias. Puedes crear el ejercicio.'); };
const pickerBody = act => h`<div class="filters"><input type="search" data-i="q" data-act="${act}" value="${V.q}" placeholder="Buscar" aria-label="Buscar ejercicio"><select data-i="muscle" data-act="${act}" aria-label="Músculo"><option value="">Todos</option>${MUSCLES.map(m => h`<option ${m === V.muscle ? h`selected` : ''}>${m}</option>`)}</select></div><div class="list" id="picklist">${pickList(act)}</div>`;
const pickerSheet = () => h`<div class="sheethead"><h2>${T.dest === 'swap' ? 'Cambiar por otro' : 'Agregar ejercicio'}</h2><button class="iconbtn" data-a="close" aria-label="Cerrar">${icon('x')}</button></div><button class="btn" data-a="newEx">Crear uno nuevo</button>${pickerBody('picked')}`;

// Variantes: parte de lo escrito en el buscador o, si no, de la última que se usó.
function guessCodes(ex) {
  const named = codesFrom(ex, V.q);
  if (named) return named;
  const last = [...S.sessions].sort(C.byDate).reverse().flatMap(s => s.entries).find(e => baseId(e.exId) === ex.id);
  return last ? codesOf(last.exId) : [];
}
const variantSheet = () => {
  const ex = exById(T.base);
  return h`<div class="sheethead"><h2>${ex.name}</h2><button class="iconbtn" data-a="close" aria-label="Cerrar">${icon('x')}</button></div>
    <p class="sub">Marca solo lo que quieras distinguir. Cada combinación lleva su propio progreso.</p>
    ${groupsOf(ex).map(g => h`<p class="label">${GROUPS[g].title}</p><div class="chips">${GROUPS[g].none && h`<button class="chip" data-a="code" data-g="${g}" data-c="" aria-pressed="${String(!GROUPS[g].opts.some(o => T.codes.includes(o[0])))}">${GROUPS[g].none}</button>`}${GROUPS[g].opts.map(([c, t]) => h`<button class="chip" data-a="code" data-g="${g}" data-c="${c}" aria-pressed="${String(T.codes.includes(c))}">${t}</button>`)}</div>`)}
    <p><b>${variantOf(ex, T.codes).name}</b></p><button class="btn primary big" data-a="saveVariant">${['entry', 'item', 'swap'].includes(T.dest) ? 'Guardar' : 'Agregar'}</button>`;
};

const isDirect = () => T.ex.id.startsWith('x-') && (T.isNew ? T.kind === 'direct' : T.ex.type === 'weight' && T.ex.mode === 'direct');
const exSheet = () => h`<div class="sheethead"><h2>${T.isNew ? 'Nuevo ejercicio' : 'Editar ejercicio'}</h2><button class="iconbtn" data-a="close" aria-label="Cerrar">${icon('x')}</button></div>
  <label class="field">Nombre<input data-i="draft" data-k="name" value="${T.ex.name}" maxlength="80"></label>
  <label class="field">Músculo principal<select data-i="draft" data-k="muscle">${MUSCLES.map(m => h`<option ${m === T.ex.muscle ? h`selected` : ''}>${m}</option>`)}</select></label>
  ${T.isNew && h`<p class="label">Cómo se registra</p>${seg('exKind', [['bar', 'Barra'], ['direct', 'Peso'], ['bw', 'Corporal'], ['time', 'Tiempo']], T.kind)}`}
  ${isDirect() && h`<label class="switch"><input type="checkbox" data-i="exDumb" ${T.ex.dumb ? h`checked` : ''}>Es con mancuernas (anotas el peso de una)</label>`}
  <div class="row"><label class="field grow">Subir de a (vacío = automático)<input inputmode="decimal" data-i="draft" data-k="incV" value="${T.incV}" placeholder="2.5"></label><div>${seg('exIncU', [['kg', 'kg'], ['lb', 'lb']], T.incU)}</div></div>
  <div class="stack"><button class="btn primary big" data-a="saveEx">Guardar</button>${!T.isNew && h`<button class="btn big danger" data-a="hideEx">Quitar de la lista</button>`}</div>`;

const bodySheet = () => h`<div class="sheethead"><h2>${T.edit ? 'Editar registro' : 'Nuevo registro'}</h2><button class="iconbtn" data-a="close" aria-label="Cerrar">${icon('x')}</button></div>
  <label class="field">Fecha<input type="date" data-i="b" data-k="date" value="${T.b.date}" max="${dayKey()}"></label>
  <div class="row"><label class="field grow">Peso corporal<input inputmode="decimal" data-i="b" data-k="weight" value="${T.b.weight}"></label><div>${seg('bodyU', [['kg', 'kg'], ['lb', 'lb']], T.u)}</div></div>
  <div class="grid2">${MEASURES.slice(1).map(([k, t, u]) => h`<label class="field">${t} (${u})<input inputmode="decimal" data-i="b" data-k="${k}" value="${T.b[k] || ''}"></label>`)}</div><p class="sub">Llena solo lo que mediste.</p>
  <div class="stack"><button class="btn primary big" data-a="saveBody">Guardar</button>${T.edit && h`<button class="btn big danger" data-a="delBody">Eliminar</button>`}</div>`;

const bodyDraft = (b, date = b?.date || dayKey(), u = U()) => { const o = { date, weight: b?.weightKg ? round(C.fromKg(b.weightKg, u), 2) : '' }; MEASURES.slice(1).forEach(([k]) => { o[k] = b?.[k] || ''; }); return o; };

const addToActive = (exId, t) => { S.active.entries.push(makeEntry(exId, t)); };
const defaultItem = ex => ({ exId: ex.id, sets: 3, repMin: ex.type === 'time' ? 30 : 8, repMax: ex.type === 'time' ? 60 : 12, rest: S.settings.rest });

/* ================= Descanso, sonido y pantalla ================= */

let audio, lock;
const wakeAudio = () => { try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state !== 'running') audio.resume(); } catch { /* sin audio */ } };
function alarm() {
  if (N) N.vibrate(); else navigator.vibrate?.([250, 120, 250, 120, 400]);
  toast('Descanso terminado. A la siguiente serie.');
  if (!S.settings.sound || !audio) return;
  [0, 0.25, 0.5].forEach((d, i) => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + d; o.frequency.value = i === 2 ? 1175 : 880; g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.24); });
}
function startRest(sec) { rest = sec > 0 ? { end: Date.now() + sec * 1000, total: sec } : null; persistRest(); tick(); }
const persistRest = () => { try { rest ? localStorage.setItem('gym-rest', JSON.stringify(rest)) : localStorage.removeItem('gym-rest'); } catch { /* opcional */ } };
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
function tick() {
  const a = S.active, bar = $('rest');
  if (a && !a.editing && $('clock')) { const m = Math.floor((Date.now() - a.start) / 60000); $('clock').textContent = `${m} min · ${C.sessionSets(a)} hechas`; }
  if (rest) {
    const left = Math.ceil((rest.end - Date.now()) / 1000);
    if (left <= 0) { rest = null; persistRest(); alarm(); } else { $('restT').textContent = mmss(left); $('restP').style.width = `${Math.min(100, left / rest.total * 100)}%`; }
  }
  bar.hidden = !rest;
  document.body.classList.toggle('resting', !!rest);
}
async function syncLock() {
  const want = S.active && !S.active.editing && S.settings.wake && document.visibilityState === 'visible';
  if (N) return N.keepOn(!!want);
  try {
    if (want && (!lock || lock.released)) lock = await navigator.wakeLock?.request('screen');
    else if (!want && lock) { await lock.release(); lock = null; }
  } catch { /* no disponible o batería baja */ }
}

/* ================= Acciones ================= */

const nextOrder = () => S.routines.reduce((n, r) => Math.max(n, r.order + 1), 0);
const E = d => S.active.entries[+d.n];
const SET = d => E(d).sets[+d.iN];
const PART = d => (d.p == null ? SET(d) : SET(d).drops[+d.p]); // la serie o una de sus bajadas
const newSession = (name, routineId) => ({ id: C.uid(), date: dayKey(), start: Date.now(), dur: 0, routineId, name, note: '', bwKg: lastBody('weightKg')?.weightKg || 0, entries: [] });
const applyTheme = () => {
  const t = S.settings.theme;
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('gym-theme', t); } catch { /* opcional */ }
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor;
  if (N) N.bars(...getComputedStyle(document.body).backgroundColor.match(/\d+/g).slice(0, 3).map(Number));
};
// Hora interna de un registro anterior: después de lo que ya haya ese día y nunca en el futuro.
const startOn = date => {
  const l = S.sessions.filter(s => s.date === date).map(s => s.start);
  return Math.min(Date.now(), l.length ? Math.max(...l) + 60000 : C.fromKey(date).getTime());
};
const pastSheet = () => h`<div class="sheethead"><h2>Registrar un día anterior</h2><button class="iconbtn" data-a="close" aria-label="Cerrar">${icon('x')}</button></div>
  <label class="field">¿Qué día entrenaste?<input type="date" data-i="pastDate" value="${T.date}" max="${dayKey()}"></label>
  <label class="field">Empezar con<select data-i="pastSrc"><option value="">En blanco</option>${S.routines.map(r => h`<option value="r:${r.id}" ${T.src === `r:${r.id}` ? h`selected` : ''}>Rutina: ${r.name}</option>`)}${pastSources().map(s => h`<option value="s:${s.id}" ${T.src === `s:${s.id}` ? h`selected` : ''}>Copiar: ${s.name}, ${shortDate(s.date)}</option>`)}</select></label>
  <p class="sub">Si copias un entrenamiento, luego cambias solo lo que fue distinto.</p><button class="btn primary big" data-a="beginPast">Continuar</button>`;
const pastSources = () => {
  const l = [...S.sessions].sort(C.byDate).reverse(), top = l.slice(0, 15), s = T.src.startsWith('s:') && l.find(x => `s:${x.id}` === T.src);
  return s && !top.includes(s) ? [s, ...top] : top;
};

const SEG = {
  pSex: v => { T.sex = v; drawSheet(); },
  theme: v => { S.settings.theme = v; saveSettings(); applyTheme(); render(); },
  volKind: v => { V.volKind = v; render(); }, metric: v => { V.metric = v; render(); }, body: v => { V.body = v; render(); }, unit: v => { S.settings.unit = v; saveSettings(); render(); },
  calcU: v => { T.u = v; render(); }, exKind: v => { T.kind = v; drawSheet(); }, exIncU: v => { T.incU = v; drawSheet(); },
  // Lo escrito a mano no se convierte: solo cambia la unidad.
  bodyU: v => { if (v !== T.u) { const n = num(T.b.weight); if (n && !T.dirty.has('weight')) T.b.weight = round(C.fromKg(C.toKg(n, T.u), v), 2); T.u = v; } drawSheet(); },
  loadMode: v => {
    if (v === T.load.mode) return;
    [T.load, T.alt] = [T.alt || (v === 'bar' ? { mode: 'bar', bar: { ...S.settings.bar }, plates: [] } : { mode: 'direct', kg: 0, lb: 0 }), T.load];
    drawSheet();
  },
};

const A = {
  close: closeSheet,
  goto: d => go(d.to),
  seg: d => SEG[d.k](d.v),
  month: d => { const [y, m] = V.month.split('-').map(Number); V.month = dayKey(new Date(y, m - 1 + +d.d, 1, 12)).slice(0, 7); render(); },
  week: d => { V.week = C.addDays(V.week, +d.d); render(); },
  day(d) {
    const l = S.sessions.filter(s => s.date === d.k);
    if (l.length === 1) go(`sesion/${l[0].id}`);
    else openSheet(() => h`<div class="sheethead"><h2>${longDate(d.k)}</h2><button class="iconbtn" data-a="close" aria-label="Cerrar">${icon('x')}</button></div><div class="list">${l.map(sessionRow)}</div>`);
  },
  past(d) {
    if (S.active) return toast('Primero termina el entrenamiento que tienes abierto.', 'bad');
    T = { date: d.k || C.addDays(dayKey(), -1), src: d.src || '' };
    openSheet(pastSheet);
  },
  beginPast() {
    const { date, src } = T;
    if (!date || date > dayKey()) return toast('Elige una fecha de hoy o anterior.', 'bad');
    const id = src.slice(2), r = src.startsWith('r:') && S.routines.find(x => x.id === id), s = src.startsWith('s:') && S.sessions.find(x => x.id === id);
    S.active = { ...newSession(r ? r.name : s ? s.name : '', (r || s)?.id && (r ? r.id : s.routineId) || null), date, start: startOn(date), dur: s ? s.dur : 60, bwKg: C.bodyWeightAt(S.body, date), editing: true, isNew: true };
    if (r) r.items.forEach(i => addToActive(i.exId, i));
    if (s) S.active.entries = C.clone(s.entries).map(e => ({ ...e, note: '', sets: C.doneSets(e).map(x => ({ ...x, rpe: 0 })) }));
    saveActive(); navigator.storage?.persist?.(); go('entreno');
  },
  repeat(d) {
    if (S.active) return toast('Primero termina el entrenamiento que tienes abierto.', 'bad');
    const s = S.sessions.find(x => x.id === d.id);
    wakeAudio();
    S.active = newSession(s.name, s.routineId);
    s.entries.forEach(e => addToActive(e.exId, { ...e.target, sets: C.doneSets(e).length }));
    saveActive(); syncLock(); go('entreno');
  },
  async toRoutine(d) {
    const s = S.sessions.find(x => x.id === d.id);
    const r = { id: C.uid(), name: s.name, order: nextOrder(), items: s.entries.map(e => ({ exId: e.exId, ...e.target, sets: C.doneSets(e).length })) };
    await save(DB.put('routines', r)); S.routines.push(r); go(`rutina/${r.id}`); toast('Rutina guardada');
  },
  showEx: d => { V.exId = d.id; render(); scrollTo({ top: 0, behavior: 'smooth' }); },

  async newRoutine() {
    const r = { id: C.uid(), name: `Rutina ${S.routines.length + 1}`, order: nextOrder(), items: [] };
    await save(DB.put('routines', r)); S.routines.push(r); go(`rutina/${r.id}`);
  },
  async delRoutine(d) {
    const r = S.routines.find(x => x.id === d.id);
    if (!await ask('Eliminar rutina', `Se eliminará "${r.name}". Tus entrenamientos registrados se conservan.`, 'Eliminar', true)) return;
    await save(DB.del('routines', d.id)); S.routines = S.routines.filter(x => x !== r); go('rutinas');
  },
  moveRoutine(d) { const [x] = S.routines.splice(+d.n, 1); S.routines.splice(+d.n + +d.d, 0, x); S.routines.forEach((r, i) => { r.order = i; }); quiet(DB.putMany('routines', S.routines)); render(); },
  moveItem(d) { const r = S.routines.find(x => x.id === d.id), [x] = r.items.splice(+d.n, 1); r.items.splice(+d.n + +d.d, 0, x); saveRoutine(r); render(); },
  delItem(d) { const r = S.routines.find(x => x.id === d.id); r.items.splice(+d.n, 1); saveRoutine(r); render(); },

  pick: d => { T = { dest: d.for, id: d.id, n: +d.n }; V.q = ''; V.muscle = ''; openSheet(pickerSheet); },
  picked(d) {
    const base = exById(d.id);
    if (!d.ready && groupsOf(base).length) { T = { ...T, base: base.id, codes: guessCodes(base) }; return openSheet(variantSheet); }
    const ex = base, item = defaultItem(ex);
    if (T.dest === 'swap') {
      const e = S.active.entries[T.n];
      if (ex.type !== e.type) return toast('Ese ejercicio se anota de otra forma. Agrégalo aparte.', 'bad');
      Object.assign(e, { exId: ex.id, name: ex.name, muscle: ex.muscle }); delete e.x2; delete e.applied; if (ex.x2) e.x2 = true;
      saveActive(); closeSheet(); return render();
    }
    if (T.dest === 'routine') { const r = S.routines.find(x => x.id === T.id); r.items.push(item); saveRoutine(r); } else { addToActive(ex.id, item); saveActive(); }
    closeSheet(); render();
  },
  code(d) {
    const all = GROUPS[d.g].opts.map(o => o[0]), on = T.codes.includes(d.c);
    T.codes = T.codes.filter(c => !all.includes(c));
    if (d.c && !on) T.codes.push(d.c);
    drawSheet();
  },
  variant(d) {
    const id = d.for === 'item' ? S.routines.find(r => r.id === d.id).items[+d.n].exId : E(d).exId;
    T = { dest: d.for || 'entry', id: d.id, n: +d.n, base: baseId(id), codes: codesOf(id) };
    openSheet(variantSheet);
  },
  saveVariant() {
    const id = variantId(exById(T.base), T.codes), ex = exById(id);
    if (T.dest === 'item') { const r = S.routines.find(x => x.id === T.id); r.items[T.n].exId = id; saveRoutine(r); }
    else if (T.dest === 'entry') {
      const l = S.active.entries, e = l[T.n];
      if (e.exId !== id) {
        // Sin series hechas se cargan los pesos de esa variante, si ya se usó; en otro caso no se toca lo escrito.
        if (!S.active.editing && !e.sets.some(s => s.done) && prevEntry(id)) l[T.n] = { ...makeEntry(id, { ...e.target, sets: e.sets.length }), note: e.note };
        else { e.exId = id; e.name = ex.name; delete e.x2; delete e.applied; if (ex.x2) e.x2 = true; }
        saveActive();
      }
    } else return A.picked({ id, ready: true });
    closeSheet(); render();
  },
  newEx: () => { T = { dest: $('sheet').open ? T?.dest : null, id: T?.id, n: T?.n, isNew: true, kind: 'direct', incV: '', incU: U(), ex: { id: 'x-' + C.uid(), name: V.q, muscle: V.muscle || 'Otro' } }; openSheet(exSheet); },
  editEx: d => { const ex = exById(d.id); T = { isNew: false, ex: { ...ex }, incV: ex.inc?.v || '', incU: ex.inc?.u || U() }; openSheet(exSheet); },
  async saveEx() {
    const ex = T.ex, t = T;
    ex.name = ex.name.trim();
    if (!ex.name) return toast('Escribe un nombre.', 'bad');
    if (t.isNew) { ex.type = t.kind === 'bw' || t.kind === 'time' ? t.kind : 'weight'; ex.mode = t.kind === 'bar' ? 'bar' : 'direct'; }
    if (!isDirect()) delete ex.dumb;
    ex.chosen = true; // el músculo lo eligió la persona
    const v = C.pos(t.incV, 100);
    if (v) ex.inc = { v, u: t.incU }; else delete ex.inc;
    await storeEx(ex);
    if (t.isNew && t.dest) { T = t; return A.picked({ id: ex.id }); }
    closeSheet(); render(); toast('Ejercicio guardado');
  },
  async hideEx() {
    if (!await ask('Quitar ejercicio', 'Dejará de aparecer en la lista. Tu historial se conserva y puedes restaurarlo en Más, Ejercicios.', 'Quitar', true)) return;
    await storeEx({ ...exById(T.ex.id), archived: true }); closeSheet(); render();
  },

  async unhide(d) { await storeEx({ ...S.exercises.find(e => e.id === d.id), archived: false }); render(); },

  start(d) {
    if (S.active) return go('entreno');
    wakeAudio();
    const r = S.routines.find(x => x.id === d.id);
    S.active = newSession(r?.name || '', r?.id || null);
    r?.items.forEach(i => addToActive(i.exId, i));
    saveActive(); syncLock(); navigator.storage?.persist?.(); go('entreno');
  },
  rep(d) { const s = PART(d); s.reps = Math.max(0, s.reps + +d.d); saveActive(); render(); },
  async done(d) {
    const e = E(d), s = SET(d);
    wakeAudio();
    if (!s.done && !(s.reps > 0)) return toast(e.type === 'time' ? 'Escribe los segundos.' : 'Escribe las repeticiones.', 'bad');
    if (!s.done && e.type === 'weight' && !loadKg(s.load) && !await ask('Serie sin peso', 'Esta serie tiene 0 kg. ¿Registrarla así?', 'Registrar')) return;
    s.done = !s.done;
    if (s.done && !S.active.editing) {
      const hist = C.history(S.sessions, e.exId, S.active.id).map(x => x.best);
      const before = hist.length ? C.mergeBest([...hist, C.bestOf(e, S.active.bwKg, C.doneSets(e).filter(x => x !== s))]) : null;
      const pr = C.newRecords(before, C.bestOf(e, S.active.bwKg, [s]), e.type);
      const msg = pr.length ? [`¡Récord en ${e.name}! ${pr.map(p => ({ peso: 'Más peso', '1RM': 'Mejor 1RM estimado', reps: 'Más repeticiones', tiempo: 'Más tiempo' })[p]).join(' y ')}.`] : [];
      if (hasData(baseId(e.exId))) {
        // Felicita solo al subir de escalón (50, 60, 70, 80, 90 y 95 %).
        const same = x => baseId(x.exId) === baseId(e.exId), a = S.active, now = rankSets(e, a, [s]);
        const was = [...S.sessions.flatMap(x => x.entries.filter(same).map(y => rankSets(y, x))), ...a.entries.filter(same).map(y => rankSets(y, a, C.doneSets(y).filter(x => x !== s)))].reduce(better, null);
        if (now && now.step > (was?.step || 0)) msg.push(`${pr.length ? '' : '¡Muy bien! '}${praise(now)}${now.approx ? ' (estimado)' : ''}.`);
      }
      if (msg.length) toast(msg.join(' '), 'pr');
      startRest(e.target.rest);
    }
    saveActive(); render();
  },
  addSet(d) { const e = E(d), { drops, ...l } = e.sets[e.sets.length - 1]; e.sets.push({ ...C.clone(l), done: !!S.active.editing, rpe: 0 }); saveActive(); render(); },
  async delSet(d) {
    const e = E(d);
    if (!S.active.isNew && e.sets[e.sets.length - 1].done && !await ask('Quitar serie', 'La última serie ya está completada. ¿Quitarla?', 'Quitar', true)) return;
    e.sets.pop(); saveActive(); render();
  },
  applyUp(d) {
    const e = E(d), sg = C.suggest(prevEntry(e.exId)?.entry, e.target, exById(e.exId, e), U(), S.settings.plates);
    if (sg?.kind !== 'up') return;
    e.sets.forEach(s => { if (sg.addReps) s.reps += sg.addReps; else { s.load = C.addIncrement(s.load, sg.inc, S.settings.plates); s.reps = e.target.repMin; } });
    e.applied = true; saveActive(); render();
  },
  entryMenu: d => openSheet(() => h`<div class="sheethead"><h2>${E(d).name}</h2><button class="iconbtn" data-a="close" aria-label="Cerrar">${icon('x')}</button></div><label class="field">Descanso entre series<select data-i="entryRest" data-n="${d.n}">${restOptions(E(d).target.rest)}</select></label><div class="stack">
    ${groupsOf(exById(baseId(E(d).exId), E(d))).length > 0 && h`<button class="btn big primary" data-a="variant" data-n="${d.n}">Cambiar agarre o variante</button>`}<button class="btn big" data-a="pick" data-for="swap" data-n="${d.n}">Cambiar por otro ejercicio</button><button class="btn big" data-a="moveEntry" data-n="${d.n}" data-d="-1" ${+d.n === 0 ? h`disabled` : ''}>Mover arriba</button><button class="btn big" data-a="moveEntry" data-n="${d.n}" data-d="1" ${+d.n === S.active.entries.length - 1 ? h`disabled` : ''}>Mover abajo</button><button class="btn big danger" data-a="delEntry" data-n="${d.n}">Quitar de este entrenamiento</button></div>`),
  moveEntry(d) { const l = S.active.entries, [x] = l.splice(+d.n, 1); l.splice(+d.n + +d.d, 0, x); saveActive(); closeSheet(); render(); },
  async delEntry(d) {
    if (C.doneSets(E(d)).length && !await ask('Quitar ejercicio', 'Se perderán las series que ya completaste.', 'Quitar', true)) return;
    S.active.entries.splice(+d.n, 1); saveActive(); closeSheet(); render();
  },

  load: d => { T = { n: +d.n, i: +d.iN, p: d.p == null ? null : +d.p, load: C.clone(PART(d).load), toRest: d.p == null }; openSheet(loadSheet); },
  drop(d) { const s = SET(d), l = s.drops || []; T = { n: +d.n, i: +d.iN, p: l.length, isDrop: true, load: C.clone((l[l.length - 1] || s).load), toRest: false }; openSheet(loadSheet); },
  dropDel(d) { const s = SET(d); s.drops.splice(+d.p, 1); if (!s.drops.length) delete s.drops; saveActive(); render(); },
  plate: d => { T.load = C.addPlate(T.load, +d.v, d.u, +(d.d || 1)); drawSheet(); },
  loadBar: d => { T.load.bar = { v: +d.v, u: d.u }; drawSheet(); },
  dir: d => { T.load[d.u] = Math.max(0, round(T.load[d.u] + +d.d, 2)); drawSheet(); },
  solve(d) {
    const t = C.toKg(C.pos($('goalW').value, 1500), d.u);
    if (!t) return toast('Escribe el peso total.', 'bad');
    const r = C.solvePlates(t, T.load.bar, S.settings.plates);
    T.load = r.load; drawSheet();
    if (Math.abs(r.diff) >= 0.05) toast(`Lo más cercano: ${C.fmtKg(r.total, d.u, 2)}`);
  },
  saveLoad() {
    const e = S.active.entries[T.n];
    if (T.p != null) {
      const s = e.sets[T.i], l = s.drops || [], prev = T.p ? l[T.p - 1] : s;
      if (loadKg(T.load) >= loadKg(prev.load)) return toast(`Pon menos de ${kgs(loadKg(prev.load))}: es una bajada de peso.`, 'bad');
      if (e.type === 'weight' && !loadKg(T.load)) return toast('Escribe el peso.', 'bad');
      if (!T.isDrop && l[T.p + 1] && loadKg(T.load) <= loadKg(l[T.p + 1].load)) return toast('La bajada siguiente pesa igual o más. Cámbiala primero.', 'bad');
      if (T.isDrop) s.drops = [...l, { load: C.clone(T.load), reps: s.reps || e.target.repMin }]; else l[T.p].load = C.clone(T.load);
      saveActive(); closeSheet(); return render();
    }
    const hit = e.sets.filter((s, i) => i === T.i || (T.toRest && i > T.i && (S.active.isNew || !s.done)));
    if (hit.some(s => s.drops && loadKg(s.drops[0].load) >= loadKg(T.load))) return toast('Una bajada pesa igual o más que eso. Cámbiala o quítala primero.', 'bad');
    hit.forEach(s => { s.load = C.clone(T.load); });
    saveActive(); closeSheet(); render();
  },

  async finish() {
    const a = S.active, clean = { ...a, entries: a.entries.map(({ applied, ...e }) => ({ ...e, sets: C.doneSets(e) })).filter(e => e.sets.length) };
    if (a.entries.some(e => e.sets.some(s => s.done && [s, ...(s.drops || [])].some(p => !(p.reps > 0))))) return toast('Hay series marcadas con 0 repeticiones. Corrígelas o desmárcalas.', 'bad');
    if (!clean.entries.length) return toast('Marca al menos una serie como completada.', 'bad');
    // Se mira lo que muestra el campo: una fecha vacía o futura no se guarda con la anterior.
    if (a.editing && (a.date > dayKey() || document.querySelector('[data-i=aDate]')?.value !== a.date)) return toast('Revisa la fecha: no puede estar vacía ni ser futura.', 'bad');
    if (a.editing && !(a.dur > 0)) return toast('Escribe cuántos minutos duró.', 'bad');
    // Entrenamiento de hace más de un mes sin peso cercano: el que se escriba queda también en el historial de Cuerpo.
    let oldKg = 0;
    if (a.editing && C.askWeight(S.body, a.date)) {
      const moved = !a.isNew && S.sessions.find(s => s.id === a.id)?.date !== a.date;
      if (a.oldW && String(a.oldW.v).trim()) {
        oldKg = oldKgOf(a);
        if (oldKg < 20 || oldKg > 400) return toast('Revisa cuánto pesabas en esa época.', 'bad');
      } else if ((a.isNew || moved) && !C.weightKnown(S.body, a.date) && !await ask('Falta tu peso de esa época', a.bwKg ? `Sin él se usará ${kgs(a.bwKg)}, y el índice de ese día puede salir mal.` : 'Sin él, ese día no contará para tu índice.', 'Guardar así')) return;
    }
    const zero = a.isNew ? clean.entries.filter(e => e.type === 'weight' && e.sets.some(s => !loadKg(s.load))).map(e => e.name) : [];
    if (zero.length && !await ask('Hay series con 0 kg', `Falta el peso en ${zero.join(', ')}. ¿Guardar así?`, 'Guardar')) return;
    const missing = a.entries.reduce((n, e) => n + e.sets.length, 0) - C.sessionSets(clean);
    if (missing && !await ask(a.editing ? 'Guardar cambios' : 'Terminar entrenamiento', `${missing === 1 ? 'Queda 1 serie' : `Quedan ${missing} series`} sin marcar. No se guardarán.`, a.editing ? 'Guardar' : 'Terminar')) return;
    if (!a.editing) clean.dur = Math.min(600, Math.max(1, Math.round((Date.now() - a.start) / 60000)));
    clean.name = clean.name.trim() || C.autoName(clean.entries);
    clean.saved = Date.now();
    clean.start = Math.min(clean.start, clean.saved);
    if (oldKg) clean.bwKg = oldKg;
    delete clean.editing; delete clean.isNew; delete clean.oldW;
    finishing = true;
    try { await save(DB.finishSession(clean)); } finally { finishing = false; }
    if (oldKg) {
      const r = { ...S.body.find(b => b.id === clean.date), id: clean.date, date: clean.date, weightKg: oldKg };
      S.body = [...S.body.filter(b => b.id !== r.id), r]; quiet(DB.put('body', r));
    }
    const old = S.sessions.filter(s => s.id !== a.id);
    const prs = a.editing ? [] : clean.entries.filter(e => C.newRecords(C.mergeBest(C.history(old, e.exId).map(x => x.best)), C.bestOf(e, clean.bwKg), e.type).length);
    S.sessions = [...old, clean]; S.active = null; mirror(); startRest(0); syncLock(); syncRank(); go(`sesion/${clean.id}`);
    if (a.isNew) toast(`Guardado con fecha ${longDate(clean.date)}`);
    if (!a.editing) addEventListener('hashchange', () => openSheet(() => h`<div class="sheethead"><h2>Entrenamiento guardado</h2><button class="iconbtn" data-a="close" aria-label="Cerrar">${icon('x')}</button></div>
      <div class="stats three"><div class="stat"><span>Duración</span><b>${clean.dur} min</b></div><div class="stat"><span>Series</span><b>${C.sessionSets(clean)}</b></div><div class="stat"><span>Volumen</span><b>${thousands(C.fromKg(C.sessionVolume(clean), U()))} ${U()}</b></div></div>
      ${prs.length > 0 && h`<p><b>Récords de hoy:</b> ${prs.map(e => e.name).join(', ')}</p>`}<button class="btn primary big" data-a="close">Listo</button>`), { once: true });
  },
  async discard() {
    const ed = S.active.editing && !S.active.isNew;
    if (!await ask(ed ? 'Cancelar edición' : 'Descartar entrenamiento', ed ? 'La sesión quedará como estaba.' : 'Se perderá lo registrado en este entrenamiento.', ed ? 'Cancelar edición' : 'Descartar', true)) return;
    await save(DB.setKV('active', null)); S.active = null; mirror(); startRest(0); syncLock(); go('hoy');
  },
  editSession(d) {
    if (S.active) return toast('Primero termina el entrenamiento en curso.', 'bad');
    S.active = { ...C.clone(S.sessions.find(s => s.id === d.id)), editing: true }; saveActive(); go('entreno');
  },
  async delSession(d) {
    if (S.active?.id === d.id) return toast('Primero termina la edición.', 'bad');
    if (!await ask('Eliminar entrenamiento', 'Se borrará del historial, las gráficas y los récords. No se puede deshacer.', 'Eliminar', true)) return;
    await save(DB.del('sessions', d.id)); S.sessions = S.sessions.filter(s => s.id !== d.id); syncRank(); go('hoy');
  },

  rankCreate: () => enterRank(K.newCode(), false),
  rankJoin() { const c = K.cleanCode(T.code); return c ? enterRank(c, true) : toast('El código tiene 12 letras y números.', 'bad'); },
  rankOk() { S.settings.rank.ok = true; saveSettings(); syncRank(); render(); },
  rankSync: () => { R.err = ''; syncRank(); toast('Actualizando…'); },
  async rankCopy() {
    try { await navigator.clipboard.writeText(K.showCode(S.settings.rank.code)); toast('Código copiado'); } catch { toast('Mantén presionado el código para copiarlo.'); }
  },
  async rankLeave() {
    if (R.restoring || R.leaving) return;
    if (!await ask('Salir del grupo', 'Se borrarán de internet tu nombre, tus ejercicios con sus marcas y los entrenamientos que compartiste. Los de este celular se conservan.', 'Salir', true)) return;
    // Primero termina lo que se esté subiendo: si no, podría volver a escribir la fila después de borrarla.
    const me = S.settings.rank;
    R.leaving = true; again = false; toast('Saliendo…');
    try { await R.job; await Cloud.remove(me); } catch (e) { console.warn('Ranking:', e); R.leaving = false; syncRank(); return toast('No se pudo salir. Inténtalo con internet.', 'bad'); }
    S.settings.rank = null; Object.assign(R, { list: null, at: 0, err: '', pending: false, leaving: false }); saveSettings(); go('hoy'); toast('Saliste del grupo');
  },
  rankPeople: () => openSheet(() => h`<div class="sheethead"><h2>Quitar a alguien</h2><button class="iconbtn" data-a="close" aria-label="Cerrar">${icon('x')}</button></div><p class="sub">Sirve para limpiar filas viejas, como la de un celular perdido. Si dos se llaman igual, fíjate en los ejercicios y la fecha. No se borran entrenamientos de ningún celular, y si esa persona sigue usando la app, volverá a aparecer.</p><div class="list">${R.list.filter(m => m.id !== S.settings.rank.uid).map(m => h`<div class="item"><div class="grow"><b>${m.name}</b><small>${rowInfo(m)}</small></div><button class="btn small danger" data-a="rankKick" data-id="${m.id}">Quitar</button></div>`)}</div>`),
  async rankKick(d) {
    const m = R.list.find(x => x.id === d.id);
    if (!m || !await ask('Quitar del ranking', `Se borrará la fila de "${m.name}": ${rowInfo(m)}.`, 'Quitar', true)) return;
    try { await Cloud.remove(S.settings.rank, m.id); } catch (e) { console.warn('Ranking:', e); return toast('No se pudo quitar. Inténtalo con internet.', 'bad'); }
    R.list = R.list.filter(x => x !== m); closeSheet(); render();
  },
  profile: () => { T = { sex: S.settings.sex, birth: S.settings.birth || '' }; openSheet(profileSheet); },
  saveProfile() {
    const y = num(T.birth), age = new Date().getFullYear() - y;
    if (!T.sex) return toast('Elige con quién compararte.', 'bad');
    if (String(T.birth).trim() && !(age >= 10 && age <= 100)) return toast('Revisa el año de nacimiento.', 'bad');
    S.settings.sex = T.sex; S.settings.birth = y || 0; saveSettings(); closeSheet(); render(); syncRank();
  },
  sources: () => openSheet(() => h`<div class="sheethead"><h2>De dónde sale</h2><button class="iconbtn" data-a="close" aria-label="Cerrar">${icon('x')}</button></div>
    <p>Te comparas con gente común, no con atletas de élite, y siempre con personas de tu mismo sexo. Es una referencia aproximada: las máquinas, la técnica y los grupos medidos cambian de un estudio a otro.</p>
    ${SOURCES.map(s => h`<div class="source"><b>${s.what}</b><p>${s.who}</p><small>${s.cite}. ${s.url}</small></div>`)}
    <p class="sub">Tu serie se convierte a un máximo equivalente con la fórmula de Epley, contando como mucho 12 repeticiones. "Estimado" significa que el ejercicio se parece al del estudio pero no es el mismo, que la muestra fue pequeña o que la prueba se midió distinto, como las flexiones en un minuto.</p>`),
  height: () => { T = { h: S.settings.height || '' }; openSheet(() => h`<div class="sheethead"><h2>Altura</h2><button class="iconbtn" data-a="close" aria-label="Cerrar">${icon('x')}</button></div><label class="field">Centímetros<input inputmode="decimal" data-i="height" value="${T.h}" placeholder="175"></label><button class="btn primary big" data-a="saveHeight">Guardar</button>`); },
  saveHeight() {
    let n = num(T.h);
    if (n > 0 && n < 3) n = round(n * 100); // escribió metros
    if (n < 80 || n > 250) return toast('Escribe tu altura en centímetros.', 'bad');
    S.settings.height = n; saveSettings(); closeSheet(); render();
  },
  bodyNew: () => { T = { u: U(), b: bodyDraft(S.body.find(b => b.date === dayKey())), edit: null, dirty: new Set() }; openSheet(bodySheet); },
  bodyEdit: d => { T = { u: U(), b: bodyDraft(S.body.find(b => b.id === d.id)), edit: d.id, dirty: new Set() }; openSheet(bodySheet); },
  async saveBody() {
    const { b, u, edit } = T, date = b.date;
    if (!date || date > dayKey()) return toast('Elige una fecha válida.', 'bad');
    const r = { id: date, date };
    const w = C.toKg(C.pos(b.weight, 1000), u);
    if (w && (w < 20 || w > 400)) return toast('Revisa el peso y la unidad.', 'bad');
    // Solo reescribe el peso si cambió, para no perder decimales al convertir.
    const prev = S.body.find(x => x.id === (edit || date))?.weightKg;
    if (w) r.weightKg = prev && Math.abs(prev - w) < 0.006 ? prev : w;
    MEASURES.slice(1).forEach(([k]) => { const v = C.pos(b[k], k === 'fat' ? 80 : 300); if (v) r[k] = v; });
    if (Object.keys(r).length < 3) return toast('Escribe al menos un dato.', 'bad');
    if ((edit ? edit !== date && S.body.some(x => x.id === date) : T.conflict) && !await ask('Ya hay un registro ese día', `Se reemplazarán datos del ${longDate(date)}.`, 'Reemplazar', true)) return;
    await save(DB.moveBody(r, edit));
    S.body = [...S.body.filter(x => x.id !== date && x.id !== edit), r];
    syncWeight(); syncRank();
    closeSheet(); render();
  },
  async delBody() {
    const id = T.edit;
    if (!await ask('Eliminar registro', 'No se puede deshacer.', 'Eliminar', true)) return;
    await save(DB.del('body', id)); S.body = S.body.filter(b => b.id !== id); syncWeight(); syncRank(); closeSheet(); render();
  },

  setBar: d => { S.settings.bar = { v: +d.v, u: d.u }; saveSettings(); render(); },
  calcBar: d => { T.bar = { v: +d.v, u: d.u }; render(); },
  togglePlate(d) {
    const p = { v: +d.v, u: d.u }, on = S.settings.plates.some(x => same(x, p));
    if (on && S.settings.plates.length === 1) return toast('Deja al menos un disco.', 'bad');
    S.settings.plates = C.ALL_PLATES.filter(x => (same(x, p) ? !on : S.settings.plates.some(y => same(x, y)))); saveSettings(); render();
  },
  async export() {
    const data = { app: 'gym-log', version: 1, exported: new Date().toISOString(), exercises: S.exercises, routines: S.routines, sessions: S.sessions, body: S.body, settings: { ...S.settings, lastBackup: Date.now() } };
    const file = new File([JSON.stringify(data)], `gym-copia-${dayKey()}.json`, { type: 'application/json' });
    const touch = matchMedia('(pointer: coarse)').matches;
    if (N) {
      const r = await new Promise(ok => { window.gymSaved = ok; N.save(file.name, JSON.stringify(data)); });
      if (r === 'cancel') return;
      if (r !== 'ok') return toast('No se pudo guardar la copia. Prueba en otra carpeta.', 'bad');
    } else try {
      if (touch && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else download(file);
    } catch (e) { if (e.name === 'AbortError') return; download(file); }
    S.settings.lastBackup = Date.now(); saveSettings(); render(); toast(S.active ? 'Copia hecha. El entrenamiento en curso no va incluido.' : 'Copia hecha. Guárdala en Drive, iCloud o tu correo.');
  },
  restAdd: d => { if (!rest) return; rest.end += +d.d * 1000; rest.total = Math.max(rest.total, Math.ceil((rest.end - Date.now()) / 1000)); persistRest(); tick(); },
  restSkip: () => startRest(0),
  update: () => { waiting?.postMessage('skip'); },
};

function download(file) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
// Agrega entrenamientos de un archivo. Los días con algo registrado a mano no se tocan; los que ya vinieron de un archivo
// solo se reemplazan si la persona lo confirma aparte.
async function addFile(list) {
  const { fresh, update, skip } = C.planAdd(S.sessions, list), days = l => l.map(s => shortDate(s.date)).join(', ');
  const kept = skip.length ? ` No se tocarán los días que ya tienes: ${days(skip)}.` : '';
  if (!fresh.length && !update.length) return toast('No hay días nuevos en ese archivo.', 'bad');
  if (!lastBody('weightKg') && list.some(s => s.entries.some(e => e.type === 'bw')) && !await ask('Falta tu peso corporal', 'Sin él, las dominadas y similares no sumarán tu peso en el volumen. Puedes cancelar, registrarlo en Cuerpo y volver.', 'Seguir así')) return;
  const ready = [];
  if (fresh.length && await ask('Agregar entrenamientos', `Se agregarán ${fresh.length} ${fresh.length === 1 ? 'entrenamiento' : 'entrenamientos'}: ${days(fresh)}.${kept}`, 'Agregar')) ready.push(...fresh);
  if (update.length && await ask('Reemplazar los ya importados', `Estos días ya vinieron de un archivo: ${days(update)}. Si los reemplazas, se perderán los cambios que les hayas hecho.${fresh.length ? '' : kept}`, 'Reemplazar', true)) ready.push(...update);
  if (!ready.length) return;
  const done = ready.map(s => ({ ...s, saved: Date.now(), bwKg: C.bodyWeightAt(S.body, s.date) || s.bwKg, entries: s.entries.map(e => { const x = exById(e.exId, e), { x2, ...rest } = e; return { ...rest, name: x.name, muscle: x.muscle, type: x.type, ...(x.x2 ? { x2: true } : {}) }; }) }));
  await save(DB.putMany('sessions', done));
  const ids = new Set(done.map(s => s.id));
  S.sessions = [...S.sessions.filter(s => !ids.has(s.id)), ...done];
  render(); toast(`Listo: ${done.length} ${done.length === 1 ? 'entrenamiento guardado' : 'entrenamientos guardados'}`); syncRank();
}
// El volumen unilateral sigue siempre la ficha actual del ejercicio, también en lo ya registrado.
function syncSides() {
  const m = exMap();
  [...S.sessions, S.active].forEach(s => s?.entries.forEach(e => {
    if (['aductor', 'adu-polea'].includes(e.exId)) e.muscle = m.get(e.exId).muscle; // antes estaban en Glúteo
    const base = codesOf(e.exId).includes('uni') && m.get(baseId(e.exId));
    if (!base) return;
    if (variantOf(base, codesOf(e.exId)).x2) e.x2 = true; else delete e.x2;
  }));
}
// Peso escrito para una fecha vieja: guarda su unidad, por si se cambia entre kg y lb a medio registro.
const oldKgOf = a => (a.oldW && String(a.oldW.v).trim() ? C.toKg(C.pos(a.oldW.v, 1000), a.oldW.u) : 0);
const oldText = a => (!a.oldW ? '' : a.oldW.u === U() ? a.oldW.v : oldKgOf(a) ? round(C.fromKg(oldKgOf(a), U()), 1) : '');
const oldHint = a => (bwOf(a) ? `Si lo dejas vacío se usa ${kgs(bwOf(a))}.` : 'Sin él, ese día no contará para tu índice.');
const syncWeight = () => { if (S.active) { S.active.bwKg = C.bodyWeightAt(S.body, S.active.date) || S.active.bwKg; saveActive(); } };
async function storeEx(ex) { await save(DB.put('exercises', ex)); S.exercises = [...S.exercises.filter(e => e.id !== ex.id), ex]; syncSides(); }
const setNum = (v, max) => Math.round(C.pos(v, max));

const I = {
  routineName: (v, d) => { const r = S.routines.find(x => x.id === d.id); r.name = v.trim() || 'Rutina'; saveRoutine(r); },
  itemField(v, d) {
    const r = S.routines.find(x => x.id === d.id), it = r.items[+d.n], n = setNum(v, { sets: 20, rest: 1800 }[d.k] || 999);
    if (!n && d.k !== 'rest') return; // campo vacío mientras escribe
    it[d.k] = n; saveRoutine(r);
  },
  aWeight: v => { S.active.oldW = { v, u: U() }; saveActive(); },
  aName: v => { S.active.name = v; saveActive(); },
  aDur: v => { S.active.dur = setNum(v, 1440); saveActive(); },
  aDate(v) {
    const a = S.active;
    if (!v || v > dayKey()) return;
    a.start = a.isNew ? startOn(v) : a.start + (C.fromKey(v) - C.fromKey(a.date)); a.date = v;
    a.bwKg = C.bodyWeightAt(S.body, v) || a.bwKg;
    $('oldW').hidden = !C.askWeight(S.body, v);
    $('oldWHint').textContent = oldHint(a);
    $('clock').textContent = longDate(v);
    document.querySelectorAll('.entry .last').forEach((p, i) => { const e = a.entries[i], prev = prevEntry(e.exId); p.hidden = !prev; p.innerHTML = prev ? lastText(e, prev).s : ''; });
    saveActive();
  },
  pastDate: v => { T.date = v; },
  pastSrc: v => { T.src = v; },
  entryRest: (v, d) => { E(d).target.rest = +v; saveActive(); render(); },
  sessionNote: v => { S.active.note = v; saveActive(); },
  entryNote: (v, d) => { E(d).note = v; saveActive(); },
  reps: (v, d) => { PART(d).reps = setNum(v, 9999); saveActive(); },
  rpe: (v, d) => { SET(d).rpe = num(v); saveActive(); },
  exId: v => { V.exId = v; render(); },
  range: v => { V.range = +v; render(); },
  volMuscle: v => { V.volMuscle = v; render(); },
  dir: (v, d) => { T.load[d.u] = C.pos(v); $('tot').innerHTML = totals(T.load).s; },
  toRest: (v, d, el) => { T.toRest = el.checked; },
  calcTarget: v => { T.target = v; $('calcOut').innerHTML = calcOut().s; },
  q: (v, d) => { V.q = v; $('picklist').innerHTML = h`${pickList(d.act)}`.s; },
  muscle: (v, d) => { V.muscle = v; $('picklist').innerHTML = h`${pickList(d.act)}`.s; },
  exDumb: (v, d, el) => { T.ex.dumb = el.checked; },
  draft: (v, d) => { if (d.k === 'incV') T.incV = v; else T.ex[d.k] = v; },
  b: (v, d) => {
    T.b[d.k] = v;
    if (d.k !== 'date') { T.dirty.add(d.k); return; }
    if (T.edit) return;
    // Registro nuevo: lo que no se ha escrito se toma del día elegido.
    const o = bodyDraft(S.body.find(b => b.date === v), v, T.u);
    T.dirty.forEach(k => { if (!String(T.b[k]).trim()) T.dirty.delete(k); });
    T.conflict = [...T.dirty].some(k => o[k] !== '' && num(o[k]) !== num(T.b[k]));
    Object.keys(o).forEach(k => { if (k !== 'date' && !T.dirty.has(k)) { T.b[k] = o[k]; const el = $('sheet').querySelector(`[data-i=b][data-k=${k}]`); if (el) el.value = o[k]; } });
  },
  height: v => { T.h = v; },
  pBirth: v => { T.birth = v; },
  rName: v => { T.name = v; },
  rCode: v => { T.code = v; },
  async rShare(v, d, el) {
    const me = S.settings.rank;
    if (el.checked && !await ask('Compartir entrenamientos', 'El grupo verá la fecha, el nombre, la duración, los ejercicios, los pesos y las repeticiones de tus últimos 15 entrenamientos. Combinando eso con tus puntos, alguien podría calcular más o menos tu peso corporal.', 'Compartir')) return render();
    if (S.settings.rank !== me) return;
    me.share = el.checked; saveSettings(); render(); syncRank();
  },
  goal: v => { S.settings.goal = +v; saveSettings(); syncRank(); },
  restDef: v => { S.settings.rest = setNum(v, 1800); saveSettings(); },
  sound: (v, d, el) => { S.settings.sound = el.checked; saveSettings(); },
  wake: (v, d, el) => { S.settings.wake = el.checked; saveSettings(); syncLock(); },
  async addFrom(v, d, el) {
    const file = el.files[0];
    el.value = '';
    if (!file) return;
    if (S.active) return toast('Primero termina el entrenamiento en curso.', 'bad');
    let o;
    try { o = JSON.parse(await file.text()); } catch { return toast('El archivo está dañado o no es de la app.', 'bad'); }
    if (!C.isAddFile(o)) return toast('Este archivo no es para agregar entrenamientos. Si es una copia, usa Restaurar una copia.', 'bad');
    await addFile(C.cleanAdd(o));
  },
  async import(v, d, el) {
    const file = el.files[0];
    if (R.leaving || R.joining || R.restoring) { el.value = ''; return toast('Espera a que termine de conectarse el ranking.', 'bad'); }
    el.value = '';
    if (!file) return;
    if (S.active) return toast('Primero termina el entrenamiento en curso.', 'bad');
    let data;
    try { const o = JSON.parse(await file.text()); if (C.isAddFile(o)) return addFile(C.cleanAdd(o)); data = C.cleanBackup(o); } catch (e) { return toast(e instanceof SyntaxError ? 'El archivo está dañado o no es una copia.' : e.message, 'bad'); }
    if (!await ask('Restaurar copia', `La copia tiene ${data.sessions.length} entrenamientos y ${data.routines.length} rutinas. Reemplazará todo lo que hay en este celular (${S.sessions.length} entrenamientos).`, 'Reemplazar', true)) return;
    // Una copia ajena traería el lugar de otra persona en el ranking: se confirma antes de usarlo.
    const now = S.settings.rank, his = data.settings.rank;
    R.restoring = true;
    try {
      await R.job;
      let back = null;
      if (!now && his && Cloud.ready() && await ask('Volver al ranking', `Esta copia tiene el lugar de "${his.name}" en un grupo. Si eres tú, puedes recuperarlo. Tus entrenamientos no se compartirán hasta que lo actives.`, 'Soy yo, volver')) back = { ...his, share: false };
      data.settings.rank = S.settings.rank || back; // se lee al final: pudo entrar o salir de un grupo mientras se preguntaba
      await save(DB.replaceAll(data)); await load(); R.list = null; render(); toast('Copia restaurada');
    } finally { R.restoring = false; }
    syncRank();
  },
};

/* ================= Arranque ================= */

const run = (fn, ...a) => { try { Promise.resolve(fn(...a)).catch(e => console.error(e)); } catch (e) { console.error(e); toast('Algo salió mal. Intenta de nuevo.', 'bad'); } };
document.addEventListener('click', () => { if (rest) wakeAudio(); }); // tras recargar, el sonido necesita un toque
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) run(A[b.dataset.a], b.dataset, b); });
document.addEventListener('input', e => { const b = e.target.closest('[data-i]'); if (b) run(I[b.dataset.i], b.value, b.dataset, b); });
document.addEventListener('change', e => {
  // Al salir del campo se corrige el rango (máx nunca menor que mín).
  const d = e.target.dataset;
  if (d.i !== 'itemField') return;
  const r = S.routines.find(x => x.id === d.id), it = r?.items[+d.n];
  if (!it) return;
  if (it.repMax < it.repMin) { if (d.k === 'repMin') it.repMax = it.repMin; else it.repMin = it.repMax; saveRoutine(r); }
  $('main').querySelectorAll(`[data-i=itemField][data-n="${d.n}"]`).forEach(x => { x.value = it[x.dataset.k]; });
});
document.addEventListener('focusin', e => { if (e.target.matches('.step input')) e.target.select(); });
$('sheet').addEventListener('click', e => { if (e.target !== $('sheet')) return; const r = $('sheet').getBoundingClientRect(); if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right) closeSheet(); });
addEventListener('hashchange', () => { closeSheet(); if ((route().name !== 'discos' && T?.calc) || (route().name !== 'ranking' && T?.join)) T = null; render(); });
addEventListener('online', () => syncRank());
document.addEventListener('visibilitychange', () => { syncLock(); if (document.visibilityState !== 'visible') return; tick(); if (R.pending || Date.now() - R.at > 6e5) syncRank(); });
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => AFTER[route().name]?.(), 150); });
setInterval(tick, 500);

async function load() {
  const d = await DB.loadAll();
  try { const m = JSON.parse(localStorage.getItem('gym-active')); if (m?.entries && ((m.editing && !m.isNew) || !d.sessions.some(s => s.id === m.id))) d.active = m; } catch { /* sin respaldo */ }
  // Un entrenamiento ya guardado nunca vuelve como "en curso".
  if (d.active && (!d.active.editing || d.active.isNew) && d.sessions.some(s => s.id === d.active.id)) { d.active = null; try { localStorage.removeItem('gym-active'); } catch { /* opcional */ } quiet(DB.setKV('active', null)); }
  Object.assign(S, { exercises: d.exercises, routines: d.routines.sort((a, b) => a.order - b.order), sessions: d.sessions, body: d.body, settings: C.cleanSettings(d.settings || { ...C.DEFAULTS, v: 0 }), active: d.active || null });
  if (C.upgradeRest(S.settings, S.routines, S.active ? [...S.sessions, S.active] : S.sessions)) {
    if (S.routines.length) await save(DB.putMany('routines', S.routines));
    if (S.sessions.length) await save(DB.putMany('sessions', S.sessions));
    if (S.active) saveActive();
    saveSettings(); // al final: si algo falla antes, se reintenta al abrir
  }
  syncSides();
  applyTheme();
}

let waiting;
async function registerSW() {
  if (N || !('serviceWorker' in navigator)) return;
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); });
  try {
    const reg = await navigator.serviceWorker.register('sw.js');
    const ready = w => { waiting = w; $('update').hidden = false; };
    if (reg.waiting && had) ready(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ready(w); }); });
  } catch (e) { console.warn('Sin modo offline:', e); }
}

try {
  await load();
  try { rest = JSON.parse(localStorage.getItem('gym-rest')); if (rest && !(rest.end > Date.now())) { rest = null; persistRest(); } } catch { rest = null; }
  render(); tick(); syncLock(); syncRank();
} catch (e) {
  console.error(e);
  $('main').innerHTML = h`${empty('No se pudieron abrir tus datos. Cierra la app y vuelve a abrirla. Si usas navegación privada, ábrela en modo normal.')}`.s;
}
registerSW();
