// Biblioteca inicial: id|nombre|tipo|variantes.
// Tipo: b = barra + discos, d = peso directo, m = mancuernas o poleas dobles (se anota una), w = peso corporal, t = por tiempo.
// Los id no se cambian nunca: el historial de cada celular depende de ellos.
export const MUSCLES = ['Pecho', 'Espalda', 'Hombro', 'Bíceps', 'Tríceps', 'Antebrazo', 'Cuádriceps', 'Femoral', 'Glúteo', 'Aductores', 'Pantorrilla', 'Core', 'Otro'];

// Cada variante elegida se agrega al id (jalon~ce~su~uni) y lleva su propio historial.
export const GROUPS = {
  A: { title: 'Ancho del agarre', opts: [['ab', 'Abierto'], ['me', 'Medio'], ['ce', 'Cerrado']] },
  T: { title: 'Tipo de agarre', opts: [['pr', 'Prono'], ['su', 'Supino'], ['ne', 'Neutro']] },
  C: { title: 'Accesorio', opts: [['ba', 'Barra recta'], ['bz', 'Barra Z'], ['cu', 'Cuerda'], ['vb', 'Triángulo'], ['ma', 'Maneral']] },
  P: { title: 'Pies en la plataforma', opts: [['pa', 'Pies altos'], ['pb', 'Pies bajos'], ['pj', 'Pies juntos'], ['ps', 'Pies separados']] },
  W: { title: 'Separación de pies', opts: [['pj', 'Pies juntos'], ['ps', 'Pies separados']] },
  S: { title: 'Posición', opts: [['se', 'Sentado'], ['dp', 'De pie']] },
  L: { title: 'Lados', none: 'Bilateral', opts: [['uni', 'Unilateral']] },
};

const SEED = {
  Pecho: `press-banca|Press banca|b|A;press-inclinado|Press inclinado con barra|b|A;press-declinado|Press declinado|b|A;press-smith|Press banca en Smith|b|A;press-inc-smith|Press inclinado en Smith|b|A
    press-manc|Press con mancuernas|m|TL;press-inc-manc|Press inclinado con mancuernas|m|TL;press-dec-manc|Press declinado con mancuernas|m|TL;press-maquina|Press en máquina|d|ATL;press-inc-maq|Press inclinado en máquina|d|ATL;press-dec-maq|Press declinado en máquina|d|ATL;press-polea|Press en polea|m|L
    aperturas|Aperturas con mancuernas|m;aperturas-inc|Aperturas inclinadas con mancuernas|m;cruce-poleas|Cruce en poleas|m|L;cruce-alto|Cruce de polea alta a baja|m|L;cruce-bajo|Cruce de polea baja a alta|m|L;peck-deck|Peck deck|d|L;pullover-manc|Pullover con mancuerna|m
    flexiones|Flexiones|w|A;flexiones-rodillas|Flexiones de rodillas|w|A;flexiones-inc|Flexiones con manos elevadas|w|A;flexiones-dec|Flexiones con pies elevados|w|A;fondos-pecho|Fondos para pecho|w`,
  Espalda: `dominadas|Dominadas|w|ATL;dominadas-banda|Dominadas asistidas con banda|w|AT;jalon|Jalón al pecho|d|ATCL;jalon-neutro|Jalón agarre neutro|d|AL;jalon-nuca|Jalón tras nuca|d|A;pullover-polea|Pullover en polea|d|CL
    remo-barra|Remo con barra|b|AT;remo-pendlay|Remo Pendlay|b|AT;remo-smith|Remo en Smith|b|AT;remo-t|Remo en T|d|AT;remo-t-pecho|Remo en T con pecho apoyado|d|AT;remo-manc|Remo con mancuerna|m;remo-manc-pecho|Remo con mancuernas y pecho apoyado|m|T
    remo-polea|Remo en polea baja|d|ATCL;remo-polea-alta|Remo en polea alta|d|ATCL;remo-maquina|Remo en máquina|d|ATL;remo-invertido|Remo invertido|w|AT;rack-pull|Rack pull|b
    encogimientos|Encogimientos|d;encog-barra|Encogimientos con barra|b;encog-maq|Encogimientos en máquina|d;hiperextension|Hiperextensiones|w`,
  Hombro: `press-militar|Press militar|b|AS;press-hombro-smith|Press de hombro en Smith|b|A;push-press|Push press|b;press-hombro-manc|Press de hombro con mancuernas|m|TSL;press-arnold|Press Arnold|m|SL;press-hombro-maq|Press de hombro en máquina|d|ATL;press-landmine|Press landmine|d|SL
    elev-laterales|Elevaciones laterales|m|SL;elev-lat-polea|Elevación lateral en polea|m|L;elev-lat-maq|Elevación lateral en máquina|d|L;elev-frontales|Elevaciones frontales|m|TL;elev-frontal-polea|Elevación frontal en polea|d|CL
    pajaros|Pájaros (deltoide posterior)|m;pajaros-polea|Pájaros en polea|m|L;pajaros-maq|Pájaros en máquina (peck deck inverso)|d|TL;face-pull|Face pull|d|C;remo-menton|Remo al mentón con barra|b|A;remo-menton-polea|Remo al mentón en polea|d|AC;rot-externa|Rotación externa en polea|d;rot-interna|Rotación interna en polea|d`,
  Bíceps: `curl-barra|Curl con barra|b|A;curl-z|Curl con barra Z|b|A;curl-manc|Curl con mancuernas|m|SL;curl-martillo|Curl martillo|m|SL;curl-martillo-cuerda|Curl martillo con cuerda|d;curl-predicador|Curl predicador|d|AL;curl-pred-manc|Curl predicador con mancuerna|m;curl-pred-maq|Curl predicador en máquina|d|L
    curl-inclinado|Curl inclinado|m|L;curl-concentrado|Curl concentrado|m;curl-arana|Curl araña|m;curl-polea|Curl en polea|d|ACL;curl-bayesian|Curl bayesian en polea|m|L;curl-maquina|Curl en máquina|d|L`,
  Tríceps: `ext-polea|Extensión en polea|d|TCL;ext-cuerda|Extensión con cuerda|d;ext-sobre-cabeza|Extensión sobre la cabeza|d|CL;ext-sobre-manc|Extensión sobre la cabeza con mancuerna|m|SL;ext-tri-maq|Extensión de tríceps en máquina|d|L;press-frances|Press francés|b|A;press-frances-manc|Press francés con mancuernas|m|L
    patada-triceps|Patada de tríceps con mancuerna|m;patada-tri-polea|Patada de tríceps en polea|d;press-cerrado|Press banca agarre cerrado|b;fondos|Fondos para tríceps|w;fondos-banco|Fondos en banco|w;fondos-maq|Fondos en máquina|d;flexiones-diamante|Flexiones diamante|w`,
  Antebrazo: 'curl-inverso|Curl inverso con barra|b|A;curl-muneca|Curl de muñeca con mancuerna|m|L;ext-muneca|Extensión de muñeca con mancuerna|m|L;paseo-granjero|Paseo del granjero|t;colgarse|Colgarse de la barra|t|T',
  Cuádriceps: `sentadilla|Sentadilla|b|W;sentadilla-frontal|Sentadilla frontal|b|W;sentadilla-smith|Sentadilla en Smith|b|W;hack|Sentadilla hack|d|P;sentadilla-pendulo|Sentadilla péndulo|d|P;sentadilla-cinturon|Sentadilla con cinturón|d|W;goblet|Sentadilla goblet|m|W;prensa|Prensa de piernas inclinada|d|PL;prensa-horiz|Prensa horizontal o sentado|d|PL;ext-cuadriceps|Extensión de cuádriceps|d|L
    zancadas|Zancadas con mancuernas|m;zancadas-cam|Zancadas caminando|m;zancada-inversa|Zancada inversa|m;zancadas-barra|Zancadas con barra|b;bulgara|Sentadilla búlgara|m;bulgara-smith|Sentadilla búlgara en Smith|b;step-up|Subida al cajón|m;sentadilla-libre|Sentadilla sin peso|w|W;pistol|Sentadilla a una pierna|w;sissy|Sentadilla sissy|w;sentadilla-pared|Sentadilla en pared|t`,
  Femoral: `peso-muerto|Peso muerto|b;peso-muerto-sumo|Peso muerto sumo|b;peso-muerto-hex|Peso muerto con barra hexagonal|b;peso-muerto-rig|Peso muerto piernas rígidas|b;rumano|Peso muerto rumano|b;rumano-smith|Peso muerto rumano en Smith|b;rumano-manc|Peso muerto rumano con mancuernas|m|L;buenos-dias|Buenos días|b
    curl-femoral-tumb|Curl femoral tumbado|d|L;curl-femoral-sent|Curl femoral sentado|d|L;curl-femoral-pie|Curl femoral de pie|d;curl-nordico|Curl nórdico|w`,
  Glúteo: 'hip-thrust|Hip thrust|b|W;hip-thrust-maq|Hip thrust en máquina|d|WL;hip-thrust-smith|Hip thrust en Smith|b|W;puente-gluteo|Puente de glúteo|w|L;patada-gluteo|Patada de glúteo en polea|d;patada-glu-maq|Patada de glúteo en máquina|d;pull-through|Pull through en polea|d;swing|Swing con pesa rusa|m;abductor|Abductores en máquina|d;abd-polea|Abducción de cadera en polea|d',
  Aductores: 'aductor|Aductores en máquina|d;adu-polea|Aducción de cadera en polea|d',
  Pantorrilla: 'pantorrilla-pie|Pantorrilla de pie|d|L;pantorrilla-sent|Pantorrilla sentado|d|L;pantorrilla-prensa|Pantorrilla en prensa|d|L;pantorrilla-smith|Pantorrilla en Smith|b;pantorrilla-libre|Pantorrilla con peso corporal|w|L;tibial|Tibial anterior|d|L',
  Core: `plancha|Plancha|t;plancha-lateral|Plancha lateral|t;hollow|Hollow hold|t;crunch|Crunch|w;crunch-polea|Crunch en polea|d;crunch-maq|Crunch en máquina|d;crunch-inv|Crunch inverso|w;crunch-bici|Crunch bicicleta|w;elev-piernas|Elevación de piernas|w;elev-piernas-colg|Elevación de piernas colgado|w;elev-rodillas|Elevación de rodillas colgado|w
    rueda|Rueda abdominal|w;dead-bug|Dead bug|w;giro-ruso|Giro ruso|d;lenador|Leñador en polea|d;pallof|Press Pallof|d`,
};

export const LIBRARY = Object.entries(SEED).flatMap(([muscle, s]) => s.split(/;|\n\s*/).map(row => {
  const [id, name, k, groups = ''] = row.split('|');
  return { id, name, muscle, type: k === 'w' ? 'bw' : k === 't' ? 'time' : 'weight', mode: k === 'b' ? 'bar' : 'direct', groups, dumb: k === 'm' };
}));

// Los ejercicios creados por la persona ofrecen agarre y lado; por tiempo, ninguno.
export const groupsOf = ex => [...(ex.groups ?? (ex.type === 'time' ? '' : 'ATL'))];
export const baseId = id => id.split('~')[0];
export const codesOf = id => id.split('~').slice(1);

const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const SKIP = ['con', 'de', 'del', 'en', 'el', 'la', 'al', 'a', 'y', 'para'];
const words = q => norm(q).split(/[^a-z0-9]+/).filter(w => w && !SKIP.includes(w));

// Cada palabra puede estar en el nombre o en una variante: "jalon agarre cerrado".
export function matches(ex, q) {
  // En las variantes solo vale el inicio de la palabra: "lateral" no debe traer todo lo "unilateral".
  const gs = groupsOf(ex), name = norm(ex.name);
  const opts = words([gs.some(g => 'AT'.includes(g)) && 'agarre', ...gs.flatMap(g => [GROUPS[g].none, ...GROUPS[g].opts.map(o => o[1])])].filter(Boolean).join(' '));
  return words(q).every(w => name.includes(w) || opts.some(o => o.startsWith(w)));
}

// Variantes que nombra la búsqueda: en cada grupo, la que más palabras comparte; con empate, ninguna. null = no nombra variantes.
export function codesFrom(ex, q) {
  const own = words(ex.name), ws = words(q).filter(w => !own.some(o => o.startsWith(w))), out = [];
  const said = word => ws.some(w => w === word || (w.length > 3 && word.startsWith(w))); // vale a medio escribir: "cerr"
  let named = false;
  for (const g of groupsOf(ex)) {
    if (GROUPS[g].none && said(norm(GROUPS[g].none))) named = true;
    const sc = GROUPS[g].opts.map(o => [o[0], words(o[1]).filter(said).length]).sort((a, b) => b[1] - a[1]);
    if (sc[0][1] && sc[0][1] > (sc[1]?.[1] || 0)) { out.push(sc[0][0]); named = true; }
  }
  return named ? out : null;
}

// Orden fijo, para que la misma combinación tenga siempre el mismo id.
export const variantId = (ex, codes) => [ex.id, ...groupsOf(ex).flatMap(g => GROUPS[g].opts.map(o => o[0]).filter(c => codes.includes(c)))].join('~');

export function variantOf(ex, codes) {
  const label = g => GROUPS[g].opts.find(o => codes.includes(o[0]))?.[1].toLowerCase();
  const gs = groupsOf(ex), pick = l => l.filter(g => gs.includes(g)).map(label).filter(Boolean);
  const grip = pick(['A', 'T']).join(' ');
  const parts = [grip && `agarre ${grip}`, ...pick(['C', 'P', 'W', 'S', 'L'])].filter(Boolean);
  // Con un lado a la vez, el volumen cuenta los dos. En mancuernas no: ya se cuenta una sola también al hacerlo bilateral.
  return { ...ex, id: variantId(ex, codes), name: [ex.name, ...parts].join(', '), uni: codes.includes('uni'), x2: codes.includes('uni') && !ex.dumb };
}
