/* ============================================================
   js/google-sync.js — FASE 2: Google OAuth + Calendar + Drive
   - OAuth 2.0 con Google Identity Services (flujo de token en
     el navegador: no requiere client secret ni API key).
   - Calendar API: próximos eventos + crear eventos desde
     proyectos/hábitos (con recurrencia semanal opcional).
   - Drive API con scope MÍNIMO `drive.file`: solo ve/edita los
     archivos que crea esta app. Backup automático + restaurar.
   Principios:
   - La app funciona 100% offline; Drive es respaldo, nunca la
     única fuente de verdad.
   - Sin conexión o sin sesión: todo degrada con avisos claros
     y el backup queda pendiente hasta reconectar.
   ============================================================ */

import { state, save, importJSON } from './storage.js';
import { bus, $, esc, toast, modal, confirmAsk, todayKey } from './ui.js';

/* Permisos que pide la app (los mínimos necesarios) */
const SCOPES = [
  'openid', 'email', 'profile',                              // saber quién sos
  'https://www.googleapis.com/auth/calendar.events',         // leer/crear eventos
  'https://www.googleapis.com/auth/drive.file',              // SOLO archivos creados por la app
].join(' ');

const BACKUP_NAME = 'vida-dashboard-backup.json';
const AUTO_BACKUP_DELAY = 45000; // 45s después del último cambio

/* Estado en memoria de la sesión (el token nunca se persiste) */
let accessToken = null;
let tokenExpiry = 0;
let tokenClient = null;
let backupTimer = null;
let pendingBackup = false; // quedó un backup sin subir (offline / sin sesión)
let suppressDirty = false; // evita que el propio backup dispare otro backup
let dirty = false;         // hubo cambios desde el último backup

/* ---------- Consultas de estado ---------- */
export const isConfigured = () => !!(state.settings.googleClientId || '').trim();
export const isConnected = () => !!(state.google && state.google.email);
export const hasSession = () => !!accessToken && Date.now() < tokenExpiry - 30000;
export const isOnline = () => navigator.onLine;

const gisReady = () => typeof google !== 'undefined' && !!google.accounts?.oauth2;

/* ============================================================
   OAuth: obtención de tokens
   ============================================================ */

function waitForGis(timeout = 8000) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    (function poll() {
      if (gisReady()) resolve();
      else if (Date.now() - t0 > timeout) reject(new Error('No cargó la librería de Google (¿sin internet?).'));
      else setTimeout(poll, 200);
    })();
  });
}

function ensureClient() {
  if (!gisReady()) throw new Error('La librería de Google todavía no cargó. Probá de nuevo en unos segundos.');
  if (tokenClient) return tokenClient;
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: state.settings.googleClientId.trim(),
    scope: SCOPES,
    callback: () => {}, // se reemplaza en cada pedido
  });
  return tokenClient;
}

/** Si el usuario cambia el Client ID hay que recrear el cliente. */
export function resetClient() {
  tokenClient = null;
  accessToken = null;
  tokenExpiry = 0;
}

/**
 * Pide un access token.
 * promptMode '' = silencioso si ya diste permiso; 'consent' = primera vez.
 */
function getToken(promptMode = '') {
  if (hasSession()) return Promise.resolve(accessToken);
  return new Promise((resolve, reject) => {
    let client;
    try { client = ensureClient(); } catch (e) { reject(e); return; }
    client.callback = (resp) => {
      if (resp.error) { reject(new Error(resp.error)); return; }
      accessToken = resp.access_token;
      tokenExpiry = Date.now() + (Number(resp.expires_in) || 3600) * 1000;
      bus.emit('google-session');
      resolve(accessToken);
    };
    client.error_callback = (err) => reject(new Error(err?.type || 'Ventana de Google cerrada.'));
    try { client.requestAccessToken({ prompt: promptMode }); }
    catch (e) { reject(e); }
  });
}

/* ============================================================
   Helper de llamadas a las APIs de Google
   ============================================================ */

async function api(url, { method = 'GET', body, headers = {}, raw = false, rawBody = false } = {}) {
  if (!isOnline()) {
    const e = new Error('Sin conexión a internet.');
    e.offline = true;
    throw e;
  }
  if (!hasSession()) await getToken(''); // requiere gesto del usuario si no hay sesión

  const resp = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(body && !rawBody ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body ? (rawBody ? body : JSON.stringify(body)) : undefined,
  });

  if (resp.status === 401) {
    accessToken = null; // token vencido/revocado: la próxima llamada re-autentica
    const e = new Error('La sesión de Google expiró. Volvé a conectar.');
    e.auth = true;
    throw e;
  }
  if (!resp.ok) {
    let detail = '';
    try { detail = (await resp.json()).error?.message || ''; } catch { /* sin json */ }
    const e = new Error(`Google respondió ${resp.status}${detail ? ': ' + detail : ''}`);
    e.status = resp.status;
    throw e;
  }
  if (raw) return resp.text();
  return resp.status === 204 ? null : resp.json();
}

/** Traduce errores a un mensaje amigable y lo muestra. */
function reportError(e, context) {
  console.warn(`[google-sync] ${context}:`, e);
  if (e.offline) toast('📡 Sin conexión. Se reintenta cuando vuelva internet.', 'achievement');
  else if (e.auth) toast('🔑 Sesión de Google expirada. Tocá "Conectar" de nuevo.', 'achievement');
  else toast(`⚠️ Google: ${esc(e.message)}`, 'achievement', 4500);
}

/* ============================================================
   Conectar / desconectar
   ============================================================ */

export async function connectGoogle() {
  if (!isConfigured()) { toast('Primero pegá tu Client ID en Ajustes → Google.', 'achievement'); return false; }
  if (!isOnline()) { toast('📡 Necesitás internet para conectar con Google.', 'achievement'); return false; }
  try {
    await waitForGis();
    // 'consent' solo la primera vez; después alcanza con el modo silencioso
    await getToken(isConnected() ? '' : 'consent');
    const info = await api('https://www.googleapis.com/oauth2/v3/userinfo');
    state.google = { email: info.email, name: info.name || '' };
    save();
    toast(`✅ Conectado como <b>${esc(info.email)}</b>`);
    bus.emit('google-changed');
    // Si quedó un backup pendiente, aprovechamos la sesión fresca
    if (pendingBackup) runAutoBackup();
    return true;
  } catch (e) {
    reportError(e, 'connect');
    return false;
  }
}

export function disconnectGoogle() {
  try {
    if (accessToken && gisReady()) google.accounts.oauth2.revoke(accessToken, () => {});
  } catch { /* revocación es best-effort */ }
  accessToken = null;
  tokenExpiry = 0;
  state.google = { email: '', name: '' };
  save();
  toast('Sesión de Google cerrada.');
  bus.emit('google-changed');
}

/* ============================================================
   GOOGLE CALENDAR
   ============================================================ */

export async function listUpcomingEvents(max = 6) {
  const timeMin = encodeURIComponent(new Date().toISOString());
  const data = await api(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events` +
    `?maxResults=${max}&orderBy=startTime&singleEvents=true&timeMin=${timeMin}`
  );
  return data.items || [];
}

/**
 * Crea un evento en el calendario principal.
 * Sin `time` crea un evento de día completo. Con `recurrenceDays`
 * (array 0=domingo..6=sábado) se repite semanalmente esos días.
 */
export async function createCalendarEvent({ summary, description = '', date, time = '', durationMin = 60, recurrenceDays = null }) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const pad = (n) => String(n).padStart(2, '0');
  let start, end;

  if (time) {
    const endD = new Date(`${date}T${time}:00`);
    endD.setMinutes(endD.getMinutes() + durationMin);
    start = { dateTime: `${date}T${time}:00`, timeZone: tz };
    end = { dateTime: `${endD.getFullYear()}-${pad(endD.getMonth() + 1)}-${pad(endD.getDate())}T${pad(endD.getHours())}:${pad(endD.getMinutes())}:00`, timeZone: tz };
  } else {
    // Evento de día completo: el fin es el día siguiente (así lo pide la API)
    const [y, m, d] = date.split('-').map(Number);
    const next = new Date(y, m - 1, d + 1, 12);
    start = { date };
    end = { date: `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}` };
  }

  const event = { summary, description, start, end };
  if (recurrenceDays?.length) {
    const BY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
    event.recurrence = [`RRULE:FREQ=WEEKLY;BYDAY=${recurrenceDays.map((d) => BY[d]).join(',')}`];
  }
  return api('https://www.googleapis.com/calendar/v3/calendars/primary/events', { method: 'POST', body: event });
}

/**
 * Modal para crear un evento (lo usan proyectos y hábitos).
 * prefill: { summary, description, date, time, recurrenceDays }
 */
export function openEventModal(prefill = {}) {
  if (!isConnected()) { toast('Conectá tu cuenta de Google en Ajustes primero.', 'achievement'); return; }
  const p = { summary: '', description: '', date: todayKey(), time: '', recurrenceDays: null, ...prefill };
  const DOW = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

  modal('📅 Crear evento en Google Calendar', `
    <div class="form-row"><label>Título</label><input id="ge-title" type="text" value="${esc(p.summary)}"></div>
    <div class="form-cols">
      <div class="form-row"><label>Fecha</label><input id="ge-date" type="date" value="${p.date}"></div>
      <div class="form-row"><label>Hora (vacío = todo el día)</label><input id="ge-time" type="time" value="${p.time}"></div>
    </div>
    <div class="form-row"><label>Duración (minutos, si tiene hora)</label><input id="ge-dur" type="number" min="5" step="5" value="60"></div>
    ${p.recurrenceDays?.length ? `
      <div class="form-row">
        <label style="display:flex;align-items:center;gap:0.4rem">
          <input type="checkbox" id="ge-recur" checked>
          Repetir semanalmente: ${p.recurrenceDays.map((d) => DOW[d]).join(', ')}
        </label>
      </div>` : ''}
    <div class="modal-actions"><button class="btn" id="ge-save">Crear evento</button></div>`,
    (el, close) => {
      $('#ge-save', el).addEventListener('click', async () => {
        const summary = $('#ge-title', el).value.trim();
        const date = $('#ge-date', el).value;
        if (!summary || !date) return;
        const btn = $('#ge-save', el);
        btn.disabled = true;
        btn.textContent = 'Creando...';
        try {
          const ev = await createCalendarEvent({
            summary,
            description: p.description,
            date,
            time: $('#ge-time', el).value,
            durationMin: Number($('#ge-dur', el).value) || 60,
            recurrenceDays: $('#ge-recur', el)?.checked ? p.recurrenceDays : null,
          });
          toast(`📅 Evento creado ✓ ${ev.htmlLink ? `<a href="${ev.htmlLink}" target="_blank" rel="noopener">Verlo en Calendar ↗</a>` : ''}`, 'xp', 5000);
          close();
        } catch (e) {
          reportError(e, 'createEvent');
          btn.disabled = false;
          btn.textContent = 'Crear evento';
        }
      });
    });
}

/** Widget de próximos eventos para el dashboard. */
export async function renderCalendarWidget(container) {
  if (!container) return;

  if (!isConfigured() || !isConnected()) {
    container.innerHTML = `
      <div style="font-size:0.82rem;color:var(--muted);padding-top:0.5rem;border-top:1px dashed var(--border);margin-top:0.5rem">
        📅 <a href="#/ajustes" style="color:var(--primary)">Conectá tu Google Calendar</a> para ver tus eventos acá.
      </div>`;
    return;
  }
  if (!isOnline()) {
    container.innerHTML = `<p class="empty-note" style="margin-top:0.5rem">📡 Sin conexión: tu Calendar aparece cuando vuelva internet.</p>`;
    return;
  }
  if (!hasSession()) {
    // Sin token: pedirlo necesita un clic (los popups requieren gesto del usuario)
    container.innerHTML = `
      <div style="padding-top:0.5rem;border-top:1px dashed var(--border);margin-top:0.5rem">
        <button class="btn small ghost" id="gcal-load">📅 Cargar eventos de Google</button>
      </div>`;
    $('#gcal-load', container).addEventListener('click', async () => {
      try {
        await waitForGis();
        await getToken('');
        renderCalendarWidget(container);
      } catch (e) { reportError(e, 'widget-token'); }
    });
    return;
  }

  container.innerHTML = `<p class="empty-note" style="margin-top:0.5rem">Cargando tu Calendar...</p>`;
  try {
    const events = await listUpcomingEvents(6);
    if (!events.length) {
      container.innerHTML = `<p class="empty-note" style="margin-top:0.5rem">📅 Google Calendar: sin eventos próximos.</p>`;
      return;
    }
    container.innerHTML = `
      <div style="font-size:0.75rem;color:var(--muted);text-transform:uppercase;letter-spacing:0.05em;padding-top:0.6rem;border-top:1px dashed var(--border);margin-top:0.5rem">📅 Google Calendar</div>
      ${events.map((ev) => {
        let when;
        if (ev.start?.dateTime) {
          when = new Date(ev.start.dateTime).toLocaleString('es-AR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
        } else {
          const [y, m, d] = (ev.start?.date || todayKey()).split('-').map(Number);
          when = new Date(y, m - 1, d, 12).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' }) + ' · todo el día';
        }
        return `
          <div style="display:flex;justify-content:space-between;gap:0.5rem;font-size:0.86rem;padding:0.3rem 0">
            <a href="${ev.htmlLink || '#'}" target="_blank" rel="noopener" style="color:var(--text);text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(ev.summary || '(sin título)')}</a>
            <span style="color:var(--muted);flex-shrink:0">${when}</span>
          </div>`;
      }).join('')}`;
  } catch (e) {
    container.innerHTML = `<p class="empty-note" style="margin-top:0.5rem">⚠️ No pude leer tu Calendar (${esc(e.message)}).</p>`;
  }
}

/* ============================================================
   GOOGLE DRIVE — backup del JSON (scope drive.file)
   ============================================================ */

async function findBackupFile() {
  if (state.meta.driveFileId) return state.meta.driveFileId;
  const q = encodeURIComponent(`name='${BACKUP_NAME}' and trashed=false`);
  const data = await api(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,modifiedTime)`);
  const file = (data.files || [])[0];
  if (file) {
    state.meta.driveFileId = file.id;
    quietSave();
  }
  return file?.id || null;
}

/** save() sin marcar datos "sucios" (para metadatos del propio backup). */
function quietSave() {
  suppressDirty = true;
  save();
  // save() emite data-changed en el mismo tick; liberamos después
  setTimeout(() => { suppressDirty = false; }, 0);
}

export async function backupToDrive({ quiet = false } = {}) {
  const content = JSON.stringify(state, null, 2);
  let fileId = await findBackupFile();

  if (fileId) {
    try {
      await api(`https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`, {
        method: 'PATCH', body: content, rawBody: true,
        headers: { 'Content-Type': 'application/json' },
      });
    } catch (e) {
      if (e.status === 404) { state.meta.driveFileId = null; fileId = null; } // lo borraron de Drive
      else throw e;
    }
  }
  if (!fileId) {
    // Crear el archivo: subida multipart (metadatos + contenido en un request)
    const boundary = 'vida' + Date.now().toString(36);
    const metadata = { name: BACKUP_NAME, mimeType: 'application/json' };
    const body =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\nContent-Type: application/json\r\n\r\n${content}\r\n--${boundary}--`;
    const data = await api(`https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id`, {
      method: 'POST', body, rawBody: true,
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    });
    state.meta.driveFileId = data.id;
  }

  state.meta.lastBackupAt = new Date().toISOString();
  pendingBackup = false;
  dirty = false;
  quietSave();
  bus.emit('google-backup');
  if (!quiet) toast('☁️ Backup subido a tu Google Drive ✓');
}

export async function restoreFromDrive() {
  const fileId = await findBackupFile();
  if (!fileId) { toast('No encontré ningún backup en tu Drive todavía.', 'achievement'); return; }

  const text = await api(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, { raw: true });
  const ok = await confirmAsk('Restaurar desde Drive reemplaza TODOS los datos locales por los del backup. ¿Seguimos?', 'Sí, restaurar');
  if (!ok) return;
  if (await importJSON(text)) {
    toast('✅ Datos restaurados desde Drive. Recargando...');
    setTimeout(() => location.reload(), 900);
  } else {
    toast('❌ El backup de Drive no tiene un formato válido.', 'achievement');
  }
}

/* ---------- Backup automático ---------- */

function scheduleAutoBackup() {
  if (!state.settings.googleAutoBackup || !isConnected()) return;
  clearTimeout(backupTimer);
  backupTimer = setTimeout(runAutoBackup, AUTO_BACKUP_DELAY);
}

async function runAutoBackup() {
  if (!dirty && !pendingBackup) return;
  // Sin internet o sin sesión activa: queda pendiente (sin popups molestos)
  if (!isOnline() || !hasSession()) { pendingBackup = true; return; }
  try {
    await backupToDrive({ quiet: true });
    console.info('[google-sync] backup automático OK');
  } catch (e) {
    pendingBackup = true;
    console.warn('[google-sync] backup automático falló, queda pendiente:', e.message);
  }
}

/* ============================================================
   Inicialización
   ============================================================ */

export function initGoogleSync() {
  // Cada cambio de datos programa un backup automático (con debounce)
  bus.on('data-changed', () => {
    if (suppressDirty) return;
    dirty = true;
    scheduleAutoBackup();
  });

  // Al volver la conexión, subir lo pendiente
  window.addEventListener('online', () => {
    toast('📡 ¡Volvió internet!');
    if (pendingBackup) runAutoBackup();
  });
  window.addEventListener('offline', () => {
    toast('📡 Sin conexión: la app sigue funcionando en local.', 'achievement');
  });

  // Si ya estaba conectado, intentar renovar sesión sin molestar.
  // Si el navegador lo bloquea, no pasa nada: el primer clic en un
  // botón de Google vuelve a pedir el token.
  if (isConfigured() && isConnected() && isOnline()) {
    waitForGis()
      .then(() => getToken(''))
      .then(() => {
        bus.emit('google-changed');
        if (pendingBackup || dirty) runAutoBackup();
      })
      .catch(() => { /* silencioso: se reintenta con el próximo gesto */ });
  }
}

/* ============================================================
   UI de Ajustes (tarjeta Google) + guía de credenciales
   ============================================================ */

export function renderGoogleSettings(container) {
  if (!container) return;
  const s = state.settings;

  const statusHTML = () => {
    if (!isConfigured()) return '';
    if (!isConnected()) return `<span class="chip">⚪ Sin conectar</span>`;
    return `
      <span class="chip" style="background:var(--c-fisica-soft);color:var(--c-fisica)">🟢 ${esc(state.google.email)}</span>
      ${hasSession() ? '' : '<span class="chip">🔑 sesión en pausa — se renueva al usar Google</span>'}
      ${!isOnline() ? '<span class="chip">📡 offline</span>' : ''}`;
  };

  container.innerHTML = `
    <div class="card">
      <div class="card-title">
        <h2>🔗 Google (Calendar + Drive)</h2>
        <button class="btn small ghost" id="gg-guide">📖 Guía paso a paso</button>
      </div>
      <div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.8rem">${statusHTML()}</div>

      ${!isConfigured() ? `
        <p style="font-size:0.85rem;color:var(--muted);margin-bottom:0.6rem">
          Pegá acá el <b>Client ID</b> de OAuth que creaste en Google Cloud Console
          (termina en <code>.apps.googleusercontent.com</code>). Si todavía no lo tenés,
          tocá "Guía paso a paso" arriba. 👆
        </p>
        <div style="display:flex;gap:0.6rem;flex-wrap:wrap">
          <input id="gg-clientid" type="text" placeholder="xxxxxxx.apps.googleusercontent.com" style="flex:1;min-width:240px">
          <button class="btn" id="gg-save-id">Guardar</button>
        </div>`
      : `
        <div style="display:flex;gap:0.6rem;flex-wrap:wrap;margin-bottom:0.8rem">
          ${!isConnected()
            ? `<button class="btn" id="gg-connect">🔗 Conectar con Google</button>`
            : `<button class="btn ghost" id="gg-disconnect">Cerrar sesión de Google</button>`}
          <button class="btn small ghost" id="gg-edit-id" title="Cambiar Client ID">⚙️ Client ID</button>
        </div>

        ${isConnected() ? `
        <div style="border-top:1px solid var(--border);padding-top:0.8rem">
          <h3>☁️ Backup en Drive</h3>
          <p style="font-size:0.8rem;color:var(--muted);margin-bottom:0.6rem">
            La app guarda <code>${BACKUP_NAME}</code> en tu Drive (solo puede tocar sus propios archivos).
            Tus datos siguen viviendo en este navegador: Drive es el respaldo.
          </p>
          <label style="display:flex;align-items:center;gap:0.4rem;margin-bottom:0.7rem;font-size:0.88rem">
            <input type="checkbox" id="gg-auto" ${s.googleAutoBackup ? 'checked' : ''}>
            Backup automático (sube los cambios ~1 min después de editar)
          </label>
          <div style="display:flex;gap:0.6rem;flex-wrap:wrap;align-items:center">
            <button class="btn" id="gg-backup">☁️ Backup ahora</button>
            <button class="btn ghost" id="gg-restore">⬇️ Restaurar desde Drive</button>
            <span style="font-size:0.78rem;color:var(--muted)" id="gg-last">
              ${state.meta.lastBackupAt ? 'Último backup: ' + new Date(state.meta.lastBackupAt).toLocaleString('es-AR') : 'Todavía sin backups.'}
            </span>
          </div>
        </div>` : ''}
      `}
    </div>`;

  /* --- eventos --- */
  $('#gg-guide', container).addEventListener('click', openCredentialsGuide);

  $('#gg-save-id', container)?.addEventListener('click', () => {
    const id = $('#gg-clientid', container).value.trim();
    if (!id.endsWith('.apps.googleusercontent.com')) {
      toast('Eso no parece un Client ID de Google (debe terminar en .apps.googleusercontent.com).', 'achievement', 4500);
      return;
    }
    state.settings.googleClientId = id;
    resetClient();
    save();
    renderGoogleSettings(container);
    toast('Client ID guardado ✓ Ahora tocá "Conectar con Google".');
  });

  $('#gg-edit-id', container)?.addEventListener('click', () => {
    modal('Cambiar Client ID', `
      <div class="form-row"><label>Client ID de OAuth</label>
        <input id="gg-newid" type="text" value="${esc(state.settings.googleClientId)}">
      </div>
      <div class="modal-actions"><button class="btn" id="gg-newid-save">Guardar</button></div>`,
      (el, close) => {
        $('#gg-newid-save', el).addEventListener('click', () => {
          state.settings.googleClientId = $('#gg-newid', el).value.trim();
          resetClient();
          save();
          close();
          renderGoogleSettings(container);
        });
      });
  });

  $('#gg-connect', container)?.addEventListener('click', async () => {
    const ok = await connectGoogle();
    if (ok) renderGoogleSettings(container);
  });

  $('#gg-disconnect', container)?.addEventListener('click', () => {
    disconnectGoogle();
    renderGoogleSettings(container);
  });

  $('#gg-auto', container)?.addEventListener('change', (e) => {
    state.settings.googleAutoBackup = e.target.checked;
    save();
    toast(e.target.checked ? '☁️ Backup automático activado' : 'Backup automático desactivado');
  });

  $('#gg-backup', container)?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = 'Subiendo...';
    try { await backupToDrive(); }
    catch (err) { reportError(err, 'backup'); }
    btn.disabled = false;
    btn.textContent = '☁️ Backup ahora';
    renderGoogleSettings(container);
  });

  $('#gg-restore', container)?.addEventListener('click', async () => {
    try { await restoreFromDrive(); }
    catch (err) { reportError(err, 'restore'); }
  });
}

/** Guía completa para crear las credenciales en Google Cloud Console. */
function openCredentialsGuide() {
  modal('📖 Credenciales de Google, paso a paso', `
    <ol style="font-size:0.88rem;line-height:1.55;padding-left:1.2rem;display:flex;flex-direction:column;gap:0.7rem">
      <li><b>Creá un proyecto:</b> entrá a
        <a href="https://console.cloud.google.com" target="_blank" rel="noopener">console.cloud.google.com</a>,
        arriba a la izquierda tocá el selector de proyectos → <b>New project</b> →
        nombre <code>life-dashboard</code> → <b>Create</b> (y seleccionalo).</li>
      <li><b>Habilitá las 2 APIs:</b> menú ☰ → <b>APIs & Services → Library</b>.
        Buscá <b>"Google Calendar API"</b> → <b>Enable</b>. Repetí con <b>"Google Drive API"</b>.</li>
      <li><b>Pantalla de consentimiento:</b> <b>APIs & Services → OAuth consent screen</b>
        (puede aparecer como "Google Auth Platform"). Elegí <b>External</b> → completá
        nombre de la app (<code>Mi Centro de Vida</code>) y tu email en los 2 campos de contacto → guardá.
        Después andá a <b>Audience → Test users → + Add users</b> y agregá <b>tu propio Gmail</b>.
        Dejá la app en modo <b>Testing</b>: para uso personal alcanza y evita la verificación de Google.
        <i>(Detalle: en modo Testing, Google puede volver a pedirte consentimiento cada ~7 días. Es un clic.)</i></li>
      <li><b>Creá el Client ID:</b> <b>APIs & Services → Credentials → + Create credentials → OAuth client ID</b>.
        Tipo: <b>Web application</b>. Nombre: <code>life-dashboard-web</code>.
        En <b>Authorized JavaScript origins</b> agregá EXACTAMENTE la dirección donde usás la app:
        <code>${esc(location.origin)}</code> (esta misma) — y si también la corrés en otro lado
        (ej. <code>http://localhost:8123</code>), agregá ese origen además.
        No hace falta ningún "redirect URI". → <b>Create</b>.</li>
      <li><b>Copiá el Client ID</b> (termina en <code>.apps.googleusercontent.com</code>)
        y pegalo acá en <b>Ajustes → Google</b>. ¡No necesitás API key ni client secret!</li>
    </ol>
    <p style="font-size:0.8rem;color:var(--muted);margin-top:0.8rem">
      💡 Si algún día corrés la app en otro puerto u otra URL, volvé al paso 4 y agregá ese origen.
      El permiso de Drive es <code>drive.file</code>: la app solo puede ver y tocar los archivos que ella misma crea.
    </p>`);
}
