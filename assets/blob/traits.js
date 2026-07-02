/* ============================================================
   assets/blob/traits.js — Rasgos evolutivos por área (3 etapas)
   Cada rasgo declara:
     - layer: 'back' (detrás del cuerpo) | 'front' (encima) | 'over' (encima de todo, no se anima con el squish)
     - slot:  'head' compite por la cabeza (solo se dibuja uno; gana la prioridad más alta)
     - svg:   string SVG, o función ({fill, stroke}) => string si necesita el color del cuerpo
   Para agregar un rasgo nuevo: sumá una entrada al array del área. Listo.
   ============================================================ */

export const TRAITS = {
  /* ---------- ESPIRITUAL: aura → partículas → halo ---------- */
  espiritual: [
    { // Etapa 1: aura tenue punteada que gira despacio
      name: 'Aura tenue',
      layer: 'back',
      svg: `<circle class="spin-slow" cx="120" cy="128" r="86" fill="none"
              stroke="#f6c453" stroke-width="2" stroke-dasharray="2 8" opacity="0.55"/>`,
    },
    { // Etapa 2: partículas doradas flotantes
      name: 'Partículas doradas',
      layer: 'back',
      svg: `
        <g fill="#f6c453">
          <circle class="particle" cx="38" cy="98" r="4"/>
          <circle class="particle" cx="204" cy="118" r="3"/>
          <circle class="particle" cx="52" cy="180" r="2.5"/>
          <circle class="particle" cx="196" cy="176" r="3.5"/>
          <circle class="particle" cx="120" cy="34" r="2.5"/>
        </g>`,
    },
    { // Etapa 3: halo dorado (además, character.js activa la levitación)
      name: 'Halo zen',
      layer: 'front',
      svg: `<ellipse cx="120" cy="48" rx="27" ry="7" fill="none"
              stroke="#f6c453" stroke-width="4.5" opacity="0.95"/>`,
    },
  ],

  /* ---------- MENTAL: chispa → anteojos → birrete ---------- */
  mental: [
    { // Etapa 1: chispa de idea sobre la cabeza
      name: 'Chispa de idea',
      layer: 'front',
      svg: `<path class="particle" d="M 120 28 L 123 37 L 132 40 L 123 43 L 120 52 L 117 43 L 108 40 L 117 37 Z"
              fill="#ffd166" stroke="#e0a800" stroke-width="1.2"/>`,
    },
    { // Etapa 2: anteojos redondos
      name: 'Anteojos',
      layer: 'front',
      svg: `
        <g stroke="#2d2a33" stroke-width="3.5" fill="none">
          <circle cx="95" cy="126" r="16" fill="#ffffff" fill-opacity="0.14"/>
          <circle cx="145" cy="126" r="16" fill="#ffffff" fill-opacity="0.14"/>
          <line x1="111" y1="126" x2="129" y2="126"/>
          <line x1="79" y1="124" x2="66" y2="118"/>
          <line x1="161" y1="124" x2="174" y2="118"/>
        </g>`,
    },
    { // Etapa 3: birrete de graduado (slot cabeza)
      name: 'Birrete de graduado',
      layer: 'front',
      slot: 'head',
      priority: 2,
      svg: `
        <g transform="translate(120 52)">
          <rect x="-15" y="-4" width="30" height="11" rx="3" fill="#3c3c4e"/>
          <polygon points="-36,-4 0,-19 36,-4 0,10" fill="#2f2f3d"/>
          <line x1="34" y1="-3" x2="41" y2="16" stroke="#f6c453" stroke-width="2.5"/>
          <circle cx="41" cy="19" r="3.5" fill="#f6c453"/>
        </g>`,
    },
  ],

  /* ---------- FÍSICA: vincha → bracitos fuertes → medalla ---------- */
  fisica: [
    { // Etapa 1: vincha deportiva
      name: 'Vincha deportiva',
      layer: 'front',
      svg: `<path d="M 60 99 Q 120 80 180 99" stroke="#ff8c42" stroke-width="11"
              fill="none" stroke-linecap="round"/>`,
    },
    { // Etapa 2: bracitos fornidos con muñequeras (usa el color del cuerpo)
      name: 'Bracitos fuertes',
      layer: 'front',
      svg: ({ fill, stroke }) => `
        <g>
          <ellipse cx="38" cy="146" rx="15" ry="11" fill="${fill}" stroke="${stroke}" stroke-width="3" transform="rotate(-30 38 146)"/>
          <ellipse cx="202" cy="146" rx="15" ry="11" fill="${fill}" stroke="${stroke}" stroke-width="3" transform="rotate(30 202 146)"/>
          <rect x="26" y="132" width="9" height="8" rx="3" fill="#ff8c42" transform="rotate(-30 30 136)"/>
          <rect x="205" y="132" width="9" height="8" rx="3" fill="#ff8c42" transform="rotate(30 210 136)"/>
        </g>`,
    },
    { // Etapa 3: medalla de campeón
      name: 'Medalla de campeón',
      layer: 'front',
      svg: `
        <g>
          <path d="M 104 172 L 120 190 L 136 172" stroke="#e05b5b" stroke-width="6" fill="none"/>
          <circle cx="120" cy="191" r="11" fill="#ffd166" stroke="#d9a437" stroke-width="2.5"/>
          <text x="120" y="196" text-anchor="middle" font-size="12" font-weight="800"
                fill="#8a6510" font-family="system-ui">1</text>
        </g>`,
    },
  ],

  /* ---------- ECONÓMICA: moneda → monóculo → galera ---------- */
  economica: [
    { // Etapa 1: moneda orbitando
      name: 'Moneda orbitante',
      layer: 'over',
      svg: `
        <g class="orbit">
          <g transform="translate(120 34)">
            <g class="coin-inner">
              <circle r="9" fill="#ffd166" stroke="#d9a437" stroke-width="2"/>
              <text y="4" text-anchor="middle" font-size="11" font-weight="800"
                    fill="#8a6510" font-family="system-ui">$</text>
            </g>
          </g>
        </g>`,
    },
    { // Etapa 2: monóculo elegante
      name: 'Monóculo',
      layer: 'front',
      svg: `
        <g>
          <circle cx="145" cy="126" r="16" fill="#ffffff" fill-opacity="0.16"
                  stroke="#6b4f14" stroke-width="3.5"/>
          <path d="M 156 138 Q 165 148 161 160" stroke="#6b4f14" stroke-width="2" fill="none"/>
        </g>`,
    },
    { // Etapa 3: galera de magnate (slot cabeza, gana sobre el birrete)
      name: 'Galera de magnate',
      layer: 'front',
      slot: 'head',
      priority: 3,
      svg: `
        <g transform="translate(120 44)">
          <rect x="-33" y="4" width="66" height="9" rx="4.5" fill="#2f2f3d"/>
          <rect x="-23" y="-26" width="46" height="31" rx="4" fill="#2f2f3d"/>
          <rect x="-23" y="-4" width="46" height="8" fill="#e0b23c"/>
        </g>`,
    },
  ],
};

/**
 * Nombres visibles de las etapas (para el panel del personaje).
 * getStageNames('mental') → ['Chispa de idea', 'Anteojos', 'Birrete de graduado']
 */
export function getStageNames(areaKey) {
  return (TRAITS[areaKey] || []).map((t) => t.name);
}
