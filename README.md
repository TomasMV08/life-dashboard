# 🌱 Mi Centro de Vida

Dashboard personal de crecimiento con un blob kawaii que evoluciona según tu progreso
en 4 áreas de vida: **Espiritual 🧘, Mental 🧠, Física 💪 y Económica 💰**.

**Privacidad primero**: tus datos viven únicamente en tu navegador/dispositivo.
El servidor solo entrega los archivos de la app; nadie más ve tu información.
Cada persona que use la app tiene su propio espacio con su propio PIN.

## Cómo ejecutarla

La app usa módulos ES, que los navegadores no cargan abriendo el archivo con doble clic
(`file://`). Necesitás un mini servidor local (una sola línea):

```bash
# Opción 1: Python (viene con Windows si lo instalaste alguna vez)
cd life-dashboard
python -m http.server 8123

# Opción 2: Node.js
npx serve .
```

Después abrí **http://localhost:8123** en el navegador. Listo.

> 💡 Tus datos se guardan en el navegador (IndexedDB). Usá siempre el mismo navegador
> y el mismo puerto para encontrar tus datos. Exportá backups desde **Ajustes**.

## Estructura

```
index.html            Punto de entrada (SPA)
css/
  themes.css          Colores y modo claro/oscuro (variables CSS)
  styles.css          Layout y componentes
  animations.css      Animaciones del blob y micro-interacciones
js/
  app.js              Arranque, router, dashboard, áreas, logros, ajustes
  storage.js          IndexedDB + fallback localStorage, export/import
  auth.js             Login local con PIN (hash SHA-256)
  ui.js               Helpers DOM, bus de eventos, toasts, modales
  evolution.js        Motor de XP, niveles, etapas, forma Equilibrio
  character.js        Render del blob por capas SVG + estados de ánimo
  gamification.js     Logros, confeti, sonidos WebAudio
  habits.js           Hábitos, rachas, checklist diaria
  goals.js            Metas SMART
  projects.js         Kanban de proyectos con hitos
  journal.js          Diario con calendario y ánimos
  notes.js            Notas con categorías y búsqueda
  finance.js          Presupuesto, ahorro, patrimonio
  areas.js            Extras por área (lecturas, entrenos, sueño, agua...)
  review.js           Revisión semanal guiada
  charts.js           Gráficos (Chart.js)
  google-sync.js      FASE 2: OAuth + Calendar + Drive (pendiente)
assets/blob/
  base.js             Cuerpo, ojos y bocas del blob (por ánimo)
  traits.js           Rasgos evolutivos: 4 áreas × 3 etapas
  accessories.js      Accesorios cosméticos desbloqueables
```

## Cómo funciona el blob

- **XP**: hábitos (+10), rachas de 7 días (+20), hitos de proyecto (+15), proyecto
  completado (+40), meta cumplida (+50), entrenamientos, lecturas, ahorro, diario...
  Todo pasa por `addXP()` en `evolution.js` (ahí podés ajustar los valores).
- **Etapas por área**: 100 / 300 / 700 XP desbloquean 3 rasgos visuales acumulables.
- **Forma dominante**: el área con más XP tiñe al blob. Si las 4 áreas superan 100 XP
  y la brecha entre la mayor y la menor es ≤30%, aparece la forma **Equilibrio ✨**
  (iridiscente, la más deseable).
- **Ánimos**: feliz (hábitos de hoy completos), neutral, cansado (3+ días inactivo),
  durmiendo (7+), celebrando (transitorio). El ánimo del diario lo matiza.
- **Accesorios**: se desbloquean por nivel general y se equipan en *Logros y galería*.

## Personalizar

- **Colores**: todo en `css/themes.css`.
- **Rasgos nuevos del blob**: agregá una entrada en `assets/blob/traits.js` o
  `accessories.js` (son fragmentos SVG en coordenadas 240×250).
- **Valores de XP y umbrales**: constantes al inicio de cada módulo y
  `STAGE_THRESHOLDS` en `evolution.js`.
- **Logros nuevos**: sumá una entrada al catálogo en `gamification.js`.

## Uso offline

Funciona 100% offline salvo los gráficos, que cargan Chart.js por CDN. Para tenerlos
sin internet: descargá `https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js`
a `assets/vendor/chart.umd.min.js` y cambiá el `<script>` de `index.html` para apuntar ahí.

## Fase 2: Google (Calendar + Drive) ✅

Con la cuenta conectada la app puede:

- **Ver tus próximos eventos** de Google Calendar en el dashboard.
- **Crear eventos** desde un proyecto (botón "📅 Agendar" en su detalle) o desde un
  hábito (botón "📅 Calendar" en su formulario, crea un recordatorio semanal con los
  días del hábito).
- **Backup automático en Drive**: sube `vida-dashboard-backup.json` ~45 segundos
  después de cada cambio (configurable en Ajustes), con botones de backup manual y
  restaurar. Usa el scope mínimo `drive.file`: la app solo ve los archivos que ella
  misma crea.
- **Sin conexión / sin sesión**: la app sigue funcionando 100% local; los backups
  quedan pendientes y se suben solos cuando vuelve internet o renovás la sesión.

### Obtener credenciales (Google Cloud Console)

La misma guía está dentro de la app: **Ajustes → Google → "📖 Guía paso a paso"**.

1. **Proyecto**: en [console.cloud.google.com](https://console.cloud.google.com),
   selector de proyectos → *New project* → nombre `life-dashboard` → *Create*.
2. **APIs**: *APIs & Services → Library* → habilitá **Google Calendar API** y
   **Google Drive API**.
3. **Consentimiento**: *APIs & Services → OAuth consent screen* → tipo **External** →
   completá nombre y emails de contacto. En *Audience → Test users* agregá **tu propio
   Gmail**. Dejá la app en modo **Testing** (para uso personal alcanza; Google puede
   volver a pedir consentimiento cada ~7 días).
4. **Client ID**: *Credentials → + Create credentials → OAuth client ID* → tipo
   **Web application** → en *Authorized JavaScript origins* agregá exactamente
   `http://localhost:8123` (tu puerto). No hace falta redirect URI.
5. **Copiá el Client ID** (`...apps.googleusercontent.com`) y pegalo en la app:
   **Ajustes → Google**. No se necesita API key ni client secret.

Si cambiás el puerto o la URL, agregá el nuevo origen en el paso 4.

## App instalable (PWA) y versión pública

La app es una **PWA**: servida por https (o localhost) se puede **instalar** desde el
ícono que ofrece el navegador en la barra de direcciones, y funciona **100% offline**
gracias al service worker (`sw.js`), que cachea todos los archivos.

### Publicar en GitHub Pages

```bash
cd life-dashboard
git init -b main            # si todavía no es un repo
git add -A && git commit -m "Mi Centro de Vida"
gh repo create life-dashboard --public --source . --push
gh api repos/{owner}/life-dashboard/pages -f "source[branch]=main" -f "source[path]=/"
```

En 1-2 minutos queda en `https://<tu-usuario>.github.io/life-dashboard/`.
(También funciona en Netlify/Vercel arrastrando la carpeta, o en cualquier hosting estático.)

Notas para la versión pública:

- **Datos por usuario**: cada visitante guarda sus datos en su propio navegador,
  automáticamente aislados. No hay servidor de datos.
- **Google Calendar/Drive**: cada usuario debe crear su propio Client ID (guía dentro
  de la app) y registrar el origen público (ej. `https://tuusuario.github.io`).
  Para ofrecer Google "de fábrica" a desconocidos haría falta publicar la app OAuth
  y pasar la verificación de Google (dominio propio + política de privacidad).
- **Actualizaciones**: al subir cambios, el service worker los toma en la siguiente
  visita (la navegación usa red-primero). Si tocás la lista de archivos de `sw.js`,
  subí también el número de `CACHE` (ej. `vida-dashboard-v2`) para forzar la limpieza.
