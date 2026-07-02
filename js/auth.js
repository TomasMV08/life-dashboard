/* ============================================================
   js/auth.js — Login local con PIN
   Protege la app de miradas casuales. El PIN se guarda como
   hash SHA-256; nunca en texto plano. OJO: al ser 100% cliente
   no es seguridad "fuerte" — en la Fase 2 se suma Google OAuth.
   ============================================================ */

import { state, save } from './storage.js';
import { $, esc } from './ui.js';

/** SHA-256 → string hexadecimal. */
async function sha256(text) {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** SVG chiquito del blob para la pantalla de login. */
const LOGIN_BLOB = `
  <svg class="blob-svg mood-feliz" viewBox="0 0 240 250" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="120" cy="212" rx="58" ry="9" fill="#26263a" opacity="0.1"/>
    <g class="blob-body">
      <path d="M 120 62 C 163 61 194 90 195 130 C 196 168 163 196 120 196 C 77 196 44 168 45 130 C 46 90 77 63 120 62 Z"
            fill="#8fe3c9" stroke="#5cbfa0" stroke-width="3"/>
      <ellipse cx="96" cy="93" rx="26" ry="13" fill="#fff" opacity="0.38" transform="rotate(-16 96 93)"/>
      <g class="blob-eyes">
        <circle cx="95" cy="126" r="11" fill="#2d2a33"/><circle cx="145" cy="126" r="11" fill="#2d2a33"/>
        <circle cx="91" cy="122" r="4" fill="#fff"/><circle cx="141" cy="122" r="4" fill="#fff"/>
      </g>
      <ellipse cx="71" cy="150" rx="11" ry="6.5" fill="#ff9db5" opacity="0.8"/>
      <ellipse cx="169" cy="150" rx="11" ry="6.5" fill="#ff9db5" opacity="0.8"/>
      <path d="M 105 148 A 15 13 0 0 0 135 148 Z" fill="#66404e"/>
    </g>
  </svg>`;

/**
 * Muestra login o creación de PIN según corresponda.
 * Resuelve cuando el usuario entró.
 */
export function requireAuth() {
  return new Promise((resolve) => {
    // Si ya se autenticó en esta pestaña, pasa directo
    if (sessionStorage.getItem('vida-auth') === '1' || !needsSetupOrLogin()) {
      resolve();
      return;
    }

    const screen = $('#login-screen');
    screen.classList.remove('hidden');
    const isSetup = !state.settings.pinHash;

    screen.innerHTML = `
      <div class="login-card">
        <div class="login-blob">${LOGIN_BLOB}</div>
        <h1>${isSetup ? '¡Hola! Soy tu blob 👋' : `Hola de nuevo${state.settings.userName ? ', ' + esc(state.settings.userName) : ''} 💚`}</h1>
        <p style="color:var(--muted);font-size:0.88rem;margin:0.4rem 0 1rem">
          ${isSetup
            ? 'Elegí un PIN de 4+ dígitos para proteger tu espacio (o continuá sin PIN).'
            : 'Ingresá tu PIN para entrar.'}
        </p>
        ${isSetup ? `<div class="form-row"><input id="login-name" type="text" placeholder="Tu nombre (opcional)" style="letter-spacing:normal;font-size:1rem"></div>` : ''}
        <div class="form-row">
          <input id="login-pin" type="password" inputmode="numeric" placeholder="••••" maxlength="8" autofocus>
        </div>
        <button class="btn" id="login-go" style="width:100%">${isSetup ? 'Crear y entrar' : 'Entrar'}</button>
        ${isSetup ? `<button class="btn ghost" id="login-skip" style="width:100%;margin-top:0.5rem">Continuar sin PIN</button>` : ''}
        <div class="login-error" id="login-error"></div>
      </div>`;

    const pinInput = $('#login-pin');
    const errorEl = $('#login-error');

    const enter = () => {
      sessionStorage.setItem('vida-auth', '1');
      if (!state.meta.setupDone) { state.meta.setupDone = true; save(); }
      screen.classList.add('hidden');
      resolve();
    };

    const submit = async () => {
      const pin = pinInput.value.trim();
      if (isSetup) {
        const name = $('#login-name')?.value.trim() || '';
        if (pin.length > 0 && pin.length < 4) {
          errorEl.textContent = 'El PIN necesita al menos 4 dígitos.';
          return;
        }
        state.settings.pinHash = pin ? await sha256(pin) : null;
        state.settings.userName = name;
        save();
        enter();
      } else {
        if (await sha256(pin) === state.settings.pinHash) {
          enter();
        } else {
          errorEl.textContent = 'PIN incorrecto, probá de nuevo.';
          pinInput.value = '';
          pinInput.focus();
        }
      }
    };

    $('#login-go').addEventListener('click', submit);
    pinInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    $('#login-skip')?.addEventListener('click', () => {
      state.settings.pinHash = null;
      state.settings.userName = $('#login-name')?.value.trim() || '';
      save();
      enter();
    });
  });
}

function needsSetupOrLogin() {
  // Con PIN configurado siempre pide login; sin PIN solo la primera vez (setup)
  return state.settings.pinHash !== null || !state.meta.setupDone;
}

/** Cambiar / quitar el PIN desde Ajustes. */
export async function changePin(newPin) {
  state.settings.pinHash = newPin ? await sha256(newPin) : null;
  save();
}
