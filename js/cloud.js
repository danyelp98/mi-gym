// Conexión con Firebase, solo para el ranking. Sin estos dos datos la app funciona igual, sin ranking.
// No son secretos: identifican el proyecto. Lo que protege los datos son las reglas de Firestore (en LEEME.md). Si copias esta app, pon aquí tu propio proyecto.
export const CLOUD = { project: 'mi-gym-7c074', key: 'AIzaSyD4SQDP6LyXAH8l_TkxbHJmWCSo3YDv2Y0' };
export const ready = () => !!(CLOUD.project && CLOUD.key);

const url = (host, path) => (CLOUD.base ? `${CLOUD.base}/${host}/${path}` : `https://${host}.googleapis.com/${path}`);
const docs = path => url('firestore', `v1/projects/${CLOUD.project}/databases/(default)/documents/${path}`);
const row = (code, uid = '') => docs(`groups/${code}/members${uid && `/${encodeURIComponent(uid)}`}`);

async function call(u, opt = {}) {
  const r = await fetch(u, { ...opt, cache: 'no-store', signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error?.message || `HTTP ${r.status}`), { status: r.status });
  return j;
}

// Identidad anónima: la crea Firebase la primera vez y se renueva sola. "me" se actualiza con lo necesario para volver a entrar.
let tok = null;
async function token(me) {
  if (tok && tok.uid === me.uid && tok.end > Date.now()) return tok.id;
  const keep = (id, uid, refresh, sec) => { me.uid = uid; me.refresh = refresh; tok = { id, uid, end: Date.now() + (Number(sec) - 120) * 1000 }; return id; };
  if (me.refresh) {
    try {
      const j = await call(url('securetoken', `v1/token?key=${CLOUD.key}`), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: me.refresh }) });
      return keep(j.id_token, j.user_id, j.refresh_token, j.expires_in);
    } catch (e) { if (!/TOKEN_EXPIRED|USER_NOT_FOUND|INVALID_REFRESH_TOKEN/.test(e.message)) throw e; }
  }
  const j = await call(url('identitytoolkit', `v1/accounts:signUp?key=${CLOUD.key}`), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"returnSecureToken":true}' });
  return keep(j.idToken, j.localId, j.refreshToken, j.expiresIn);
}
const auth = async me => ({ Authorization: `Bearer ${await token(me)}`, 'Content-Type': 'application/json' });

// Escribe la fila completa: si se dejan de compartir los entrenamientos, desaparecen de internet.
export async function publish(me, card, log) {
  const headers = await auth(me), str = v => ({ stringValue: v });
  const fields = { name: str(me.name), card: str(JSON.stringify(card)), log: str(log ? JSON.stringify(log) : '') };
  await call(row(me.code, me.uid), { method: 'PATCH', headers, body: JSON.stringify({ fields }) });
}
export async function members(me) {
  const j = await call(`${row(me.code)}?pageSize=50`, { headers: await auth(me) });
  const json = s => { try { return JSON.parse(s); } catch { return null; } };
  return (j.documents || []).map(d => ({ id: decodeURIComponent(d.name.split('/').pop()), name: String(d.fields?.name?.stringValue || 'Sin nombre').slice(0, 30), card: json(d.fields?.card?.stringValue), log: json(d.fields?.log?.stringValue || 'null') }));
}
export const remove = async (me, uid) => { const headers = await auth(me); await call(row(me.code, uid || me.uid), { method: 'DELETE', headers }); };
