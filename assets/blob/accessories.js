/* ============================================================
   assets/blob/accessories.js — Accesorios cosméticos
   Se desbloquean por NIVEL GENERAL del blob y se equipan desde
   la galería (vista Logros). Dos tipos:
     - type 'head': sombreros (slot cabeza, prioridad máxima)
     - type 'bg':   fondos decorativos detrás del blob
   Para agregar uno nuevo: sumá una entrada con id único.
   ============================================================ */

export const ACCESSORIES = [
  {
    id: 'mono-lazo',
    name: 'Moño coqueto',
    emoji: '🎀',
    type: 'head',
    unlockLevel: 2,
    svg: `
      <g transform="translate(120 58) rotate(-8)">
        <path d="M 0 0 L -18 -10 L -18 10 Z" fill="#ff6f9c" stroke="#d94f7e" stroke-width="2"/>
        <path d="M 0 0 L 18 -10 L 18 10 Z" fill="#ff6f9c" stroke="#d94f7e" stroke-width="2"/>
        <circle r="4.5" fill="#ffd166"/>
      </g>`,
  },
  {
    id: 'fondo-estrellas',
    name: 'Noche estrellada',
    emoji: '🌌',
    type: 'bg',
    unlockLevel: 3,
    svg: `
      <g fill="#a78bfa">
        <path class="sparkle" d="M 30 40 L 32 46 L 38 48 L 32 50 L 30 56 L 28 50 L 22 48 L 28 46 Z"/>
        <path class="sparkle" d="M 208 52 L 209.5 56.5 L 214 58 L 209.5 59.5 L 208 64 L 206.5 59.5 L 202 58 L 206.5 56.5 Z"/>
        <path class="sparkle" d="M 24 150 L 25.5 154.5 L 30 156 L 25.5 157.5 L 24 162 L 22.5 157.5 L 18 156 L 22.5 154.5 Z"/>
        <circle class="particle" cx="212" cy="140" r="2.5"/>
        <circle class="particle" cx="44" cy="90" r="2"/>
        <circle class="particle" cx="200" cy="96" r="2"/>
      </g>`,
  },
  {
    id: 'gorro-fiesta',
    name: 'Gorro de fiesta',
    emoji: '🥳',
    type: 'head',
    unlockLevel: 4,
    svg: `
      <g transform="translate(120 42) rotate(10)">
        <polygon points="0,-30 -16,14 16,14" fill="#ff6f9c" stroke="#d94f7e" stroke-width="2"/>
        <circle cy="-31" r="5" fill="#ffd166"/>
        <circle cx="-5" cy="0" r="2.5" fill="#7cc4f8"/>
        <circle cx="6" cy="7" r="2.5" fill="#7ed491"/>
        <circle cx="-2" cy="-12" r="2.5" fill="#f6c453"/>
      </g>`,
  },
  {
    id: 'fondo-nubes',
    name: 'Cielo soñador',
    emoji: '☁️',
    type: 'bg',
    unlockLevel: 5,
    svg: `
      <g fill="#7cc4f8" opacity="0.5">
        <ellipse class="particle" cx="36" cy="70" rx="20" ry="9"/>
        <ellipse class="particle" cx="52" cy="64" rx="14" ry="7"/>
        <ellipse class="particle" cx="200" cy="110" rx="18" ry="8"/>
        <ellipse class="particle" cx="212" cy="104" rx="12" ry="6"/>
        <ellipse class="particle" cx="42" cy="168" rx="16" ry="7"/>
      </g>`,
  },
  {
    id: 'corona',
    name: 'Corona real',
    emoji: '👑',
    type: 'head',
    unlockLevel: 6,
    svg: `
      <g transform="translate(120 50)">
        <path d="M -26 8 L -26 -12 L -13 -2 L 0 -18 L 13 -2 L 26 -12 L 26 8 Z"
              fill="#ffd166" stroke="#d9a437" stroke-width="2.5" stroke-linejoin="round"/>
        <circle cx="-13" cy="2" r="3" fill="#e05b5b"/>
        <circle cx="0" cy="0" r="3" fill="#55b3f3"/>
        <circle cx="13" cy="2" r="3" fill="#58c98b"/>
      </g>`,
  },
  {
    id: 'alitas',
    name: 'Alitas celestiales',
    emoji: '🕊️',
    type: 'bg',
    unlockLevel: 8,
    svg: `
      <g fill="#ffffff" stroke="#cfd2ea" stroke-width="2" opacity="0.9">
        <path class="particle" d="M 48 120 Q 8 96 6 128 Q 22 124 18 142 Q 34 136 32 152 Q 46 144 52 138 Z"/>
        <path class="particle" d="M 192 120 Q 232 96 234 128 Q 218 124 222 142 Q 206 136 208 152 Q 194 144 188 138 Z"/>
      </g>`,
  },
  {
    id: 'fondo-arcoiris',
    name: 'Arcoíris legendario',
    emoji: '🌈',
    type: 'bg',
    unlockLevel: 10,
    svg: `
      <g fill="none" stroke-width="7" opacity="0.55" stroke-linecap="round">
        <path d="M 20 200 A 100 100 0 0 1 220 200" stroke="#e05b5b"/>
        <path d="M 30 200 A 90 90 0 0 1 210 200" stroke="#f6c453"/>
        <path d="M 40 200 A 80 80 0 0 1 200 200" stroke="#7ed491"/>
        <path d="M 50 200 A 70 70 0 0 1 190 200" stroke="#7cc4f8"/>
      </g>`,
  },
];

export function getAccessory(id) {
  return ACCESSORIES.find((a) => a.id === id) || null;
}
