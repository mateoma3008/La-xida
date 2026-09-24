# Life · tu centro de control personal

Dashboard personal para abrir cada día y ver de un vistazo: qué tienes hoy, qué viene después, tus tareas, estudio, entrenamientos, Fitbit, inversiones y correos importantes.

- **Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Drizzle ORM · Postgres (Supabase) o PGlite en local · SWR · Zod.
- **Fuentes de datos reales:** Google Calendar API, Gmail API (solo metadatos), Google Health API (Fitbit), Alpha Vantage (precios), Frankfurter/BCE (divisas).
- **Coste:** todo funciona en capas gratuitas (Vercel Hobby, Supabase Free, Alpha Vantage Free, APIs de Google gratis). La IA es opcional y está desactivada por defecto.

---

## Índice

1. [Ejecutar en local](#1-ejecutar-en-local)
2. [Variables de entorno](#2-variables-de-entorno)
3. [Configurar Google OAuth](#3-configurar-google-oauth-paso-a-paso)
4. [Conectar Calendar, Gmail y Fitbit](#4-conectar-calendar-gmail-y-fitbit)
5. [Precios de mercado (Apple, VWCE)](#5-precios-de-mercado-apple-vwce)
6. [IA opcional](#6-ia-opcional)
7. [Desplegar (Supabase + Vercel)](#7-desplegar-supabase--vercel)
8. [Arquitectura](#8-arquitectura)
9. [Seguridad y privacidad](#9-seguridad-y-privacidad)
10. [Estado del proyecto](#10-estado-del-proyecto)

---

## 1. Ejecutar en local

Requisitos: Node.js 20.9 o superior.

```bash
cd life-dashboard
npm install
cp .env.example .env.local   # opcional para empezar: todo puede quedarse vacío
npm run dev
```

Abre http://localhost:3000.

Sin configurar nada ya funciona:

- Base de datos **PGlite** (Postgres real embebido) en `.data/pglite`. Las migraciones se aplican solas.
- Secretos de sesión y cifrado generados automáticamente en `.data/dev-secrets.json` (carpeta ignorada por Git).
- Sin contraseña (modo abierto **solo en desarrollo**; verás un aviso en la barra lateral).
- El calendario muestra **eventos de ejemplo claramente marcados** («Ejemplo», fondo rayado) hasta que conectes Google. Se pueden desactivar en Configuración → General.

Scripts útiles:

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` / `npm start` | Build y servidor de producción |
| `npm run check` | TypeScript + ESLint + tests |
| `npm test` | Tests (parser de lenguaje natural, resumen, métricas, cifrado, precios, Gmail) |

Atajos: **⌘K / Ctrl+K** abre el Command Center · **N** abre «Agregar».

---

## 2. Variables de entorno

Todas son **solo de servidor** (no hay ninguna `NEXT_PUBLIC_`), así que ninguna clave llega al navegador. Lista completa y comentada en [`.env.example`](.env.example).

| Variable | Obligatoria | Para qué |
|---|---|---|
| `APP_URL` | En producción | URL pública (p. ej. `https://life-mateo.vercel.app`). Se usa para el redirect de OAuth. |
| `APP_PASSWORD` | Producción (o Google login) | Contraseña para entrar en la app. |
| `ALLOWED_EMAILS` | Para «Continuar con Google» | Emails de Google autorizados, separados por comas. |
| `SESSION_SECRET` | Producción | Firma de la cookie de sesión. `openssl rand -base64 32` |
| `ENCRYPTION_KEY` | Producción | Cifra los tokens de Google en la base de datos. `openssl rand -base64 32` |
| `DATABASE_URL` | Producción | Postgres (Supabase, pooler de transacciones, puerto 6543). |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Para Google | Cliente OAuth «Aplicación web». |
| `ALPHA_VANTAGE_API_KEY` | Para precios | Clave gratuita de Alpha Vantage. |
| `PRICE_CACHE_MINUTES` | No | Minutos de caché por precio (defecto 60, mínimo 5). |
| `AI_PROVIDER` + `GEMINI_API_KEY` / `OPENAI_API_KEY` | No | IA opcional. |
| `AI_MODEL`, `AI_DAILY_LIMIT` | No | Modelo y tope diario de llamadas (defecto 50). |

> ⚠️ Si cambias `ENCRYPTION_KEY`, los tokens guardados dejan de poder leerse: solo tendrás que volver a conectar Google.

---

## 3. Configurar Google OAuth (paso a paso)

Todo es gratis. Se hace una vez.

### 3.1 Proyecto y APIs

1. Entra en https://console.cloud.google.com → **Crear proyecto** (p. ej. `life-dashboard`).
2. **APIs y servicios → Biblioteca**, activa:
   - **Google Calendar API** (necesaria)
   - **Gmail API** (solo si quieres la sección «Importante»)
   - **Google Health API** (solo si quieres los datos de Fitbit)

### 3.2 Pantalla de consentimiento (Google Auth Platform)

1. **Branding / Pantalla de consentimiento** → tipo de usuario **Externo**. Nombre: `Life`, tu email de soporte.
2. **Público / Usuarios de prueba** → añade **tu cuenta de Google** (la del calendario y el Fitbit).
3. **Acceso a datos / Scopes** → añade exactamente estos (la app no pide nada más):

| Función | Scope | Tipo |
|---|---|---|
| Identidad | `openid`, `email`, `profile` | básico |
| Calendar: leer/crear/editar/borrar eventos | `https://www.googleapis.com/auth/calendar.events` | sensible |
| Calendar: listar tus calendarios | `https://www.googleapis.com/auth/calendar.calendarlist.readonly` | sensible |
| Gmail (opcional): solo asunto/remitente/fecha | `https://www.googleapis.com/auth/gmail.metadata` | restringido |
| Fitbit (opcional) | `https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly` | restringido |
| Fitbit (opcional) | `https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly` | restringido |
| Fitbit (opcional) | `https://www.googleapis.com/auth/googlehealth.sleep.readonly` | restringido |

**Estado de publicación** (importante):

- **Testing (Prueba):** funciona al instante con tus usuarios de prueba, pero Google hace **caducar el acceso cada 7 días**. La app lo detecta y te muestra «Reconectar Google» (un clic).
- **In production (En producción) sin verificar:** para uso personal no hace falta pasar la verificación; verás la pantalla «Google no ha verificado esta aplicación» → *Configuración avanzada → Ir a Life*. Así el acceso no caduca cada semana. Los scopes restringidos (Gmail y Health) pueden tener más limitaciones sin verificación; si Google los bloquea, vuelve a *Testing* y reconecta cuando caduque.

### 3.3 Cliente OAuth

1. **Clientes → Crear cliente → Aplicación web**.
2. **Orígenes de JavaScript autorizados:** `http://localhost:3000` (y tu URL de producción, p. ej. `https://life-mateo.vercel.app`).
3. **URIs de redirección autorizados:**
   - `http://localhost:3000/api/auth/google/callback`
   - `https://TU-DOMINIO/api/auth/google/callback`
4. Copia el **ID de cliente** y el **secreto** a `.env.local`:

```bash
GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxxx
APP_URL=http://localhost:3000
```

5. Reinicia `npm run dev`.

> Si Google Cloud no te deja crear el proyecto con tu cuenta (por ejemplo por restricciones de edad de la cuenta), un adulto puede crear el proyecto y el cliente OAuth y añadir tu email como usuario de prueba. Todo lo demás es igual.

### 3.4 (Opcional) Entrar con Google en vez de contraseña

Pon tu email en `ALLOWED_EMAILS=tu@gmail.com`. En la pantalla de login aparecerá «Continuar con Google». Solo esos emails pueden entrar.

---

## 4. Conectar Calendar, Gmail y Fitbit

**Configuración → Integraciones → Google Calendar → Conectar Google.** Google te pide permiso solo para Calendar. Después verás:

- ● Conectado · cuenta conectada · calendario principal
- **Sincronizar ahora** · **Desconectar** (revoca el permiso en Google y borra los tokens)
- Casillas para elegir qué calendarios aparecen en el dashboard y en qué calendario se crean los eventos nuevos.

**Gmail (opcional):** Integraciones → Gmail → *Conectar Gmail*. Permiso `gmail.metadata`: la app **no puede leer el contenido** de ningún correo, solo cabeceras. Revisa únicamente asunto/remitente/fecha de tus **30 correos más recientes** de la bandeja de entrada, los clasifica en el servidor con reglas (citas, reservas, confirmaciones, eventos, facturas) y no guarda nada. Puedes pausarlo con un interruptor.

**Fitbit:** ver sección siguiente.

### Fitbit: qué integración se usa y por qué

Investigación (septiembre 2026):

- La **Fitbit Web API antigua se retira en septiembre de 2026**. Su sustituta oficial es la **Google Health API** (`https://health.googleapis.com/v4`), con OAuth de Google.
- **Google Fit no es la solución:** sus APIs dejan de funcionar a finales de 2026.
- La Google Health API da pasos, distancia, calorías, minutos en zona activa, frecuencia cardíaca en reposo, sueño y entrenamientos. La app usa `dataPoints:dailyRollUp` (agregados diarios) y `dataPoints.list` (sueño, ejercicios, FC en reposo). Todo en solo lectura.
- Requisitos: tu Fitbit debe estar **vinculado a una cuenta de Google** (las cuentas Fitbit «legacy» no tienen acceso), la **Google Health API activada** en tu proyecto y los 3 scopes `googlehealth.*` añadidos. Son scopes **restringidos**: para uso personal funcionan como usuario de prueba.

Para conectar: **Fitness → Conectar Fitbit**. Si algún tipo de dato no está disponible (permiso no concedido o tu reloj no lo mide), la app lo indica en vez de inventar números.

---

## 5. Precios de mercado (Apple, VWCE)

Fuente elegida: **Alpha Vantage** (API oficial, clave gratuita, 25 consultas/día).

1. Pide la clave gratis: https://www.alphavantage.co/support/#api-key
2. `ALPHA_VANTAGE_API_KEY=tu_clave` en `.env.local` (o en Vercel). Nunca llega al navegador.
3. En **Finanzas → Añadir posición** usa los atajos «Apple (AAPL)» y «Vanguard FTSE All-World (VWCE)» e introduce tu **cantidad** y **precio medio de compra**.

| Posición | Símbolo del proveedor | Divisa |
|---|---|---|
| Apple | `AAPL` | USD |
| VWCE (Xetra) | `VWCE.DEX` | EUR |

- El valor total se muestra en EUR (o USD). Apple se convierte con el tipo de referencia del **BCE** (API Frankfurter, sin clave).
- **Caché:** cada precio se guarda en la base de datos 60 min (configurable). Con 2 posiciones son como mucho ~2 consultas por hora de uso. «Actualizar precios» fuerza la consulta como mucho cada 5 min.
- **Si el proveedor falla** (límite diario, sin conexión), se muestra el último precio conocido marcado como «Último conocido». **Nunca se inventan precios**: sin clave o sin datos verás «—».
- Los datos gratuitos son de cierre o con retraso: es un panel informativo (no hay compra/venta).

---

## 6. IA opcional

Por defecto la app **no usa IA**. Todo el lenguaje natural («Estudiar matemáticas mañana de 17:00 a 18:30», «Fútbol el viernes a las 19», «Qué tengo mañana») lo interpreta un parser local en español: gratis, instantáneo y privado. El resumen del día también son reglas locales.

Si quieres un plan B para frases raras:

```bash
AI_PROVIDER=gemini          # o openai
GEMINI_API_KEY=...          # Google AI Studio (tiene capa gratuita)
AI_DAILY_LIMIT=50
```

y activa **Configuración → Integraciones → IA**. Solo aparece un botón «Interpretar con IA» cuando el parser local no está seguro, y solo se envía **ese texto y la fecha de hoy**. Nunca calendario, correos, salud ni finanzas.

---

## 7. Desplegar (Supabase + Vercel)

### 7.1 Base de datos (Supabase, gratis)

1. https://supabase.com → **New project** (región Europa, p. ej. Frankfurt). Guarda la contraseña de la base de datos.
2. **Connect → Connection string → Transaction pooler** (puerto **6543**). Sustituye `[YOUR-PASSWORD]`:
   `postgresql://postgres.xxxx:PASSWORD@aws-0-eu-central-1.pooler.supabase.com:6543/postgres`
3. No tienes que crear tablas: se crean solas en la primera petición (migraciones con bloqueo, idempotentes). Todas las tablas tienen **RLS activado sin políticas**, así la API pública de Supabase (clave `anon`) no puede leer nada; solo tu servidor.

> El plan gratuito de Supabase pausa proyectos tras ~1 semana sin actividad; se reactivan desde el panel.

### 7.2 Vercel (gratis)

1. Sube el repo a GitHub (ya lo está).
2. https://vercel.com → **Add New → Project** → importa el repositorio.
3. **Root Directory:** `life-dashboard` (importante: la app está en esta carpeta).
4. **Environment Variables:** `APP_URL`, `APP_PASSWORD` (y/o `ALLOWED_EMAILS`), `SESSION_SECRET`, `ENCRYPTION_KEY`, `DATABASE_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ALPHA_VANTAGE_API_KEY`.
5. **Deploy.** Después:
   - Pon `APP_URL` con la URL final (p. ej. `https://life-mateo.vercel.app`) y vuelve a desplegar.
   - En Google Cloud añade el origen `https://life-mateo.vercel.app` y la redirect URI `https://life-mateo.vercel.app/api/auth/google/callback`.
6. Entra con tu contraseña → Configuración → Integraciones → Conectar Google.

En Vercel la app **se niega a arrancar sin `DATABASE_URL`** (el disco no es persistente) y sin `SESSION_SECRET`/`ENCRYPTION_KEY`, para no perder datos ni usar secretos débiles.

---

## 8. Arquitectura

```
life-dashboard/src
├── app/
│   ├── (app)/            páginas: inicio, hoy, calendario, tareas, estudio, fitness, finanzas, timeline, ajustes
│   ├── api/              route handlers (auth, agenda, calendar, tasks, study, workouts, portfolio, gmail, fitness, ai…)
│   └── login/            pantalla de acceso
├── components/
│   ├── ui/               primitivas (Card, Button, Modal, Segmented, Toggle…)
│   ├── shell/            sidebar, bottom nav, command center, contexto de UI
│   ├── forms/            «Agregar» (lenguaje natural + formulario), evento, tarea
│   └── views/            una vista por sección
├── hooks/                SWR (datos + caché en cliente), useNow
├── lib/                  parser de lenguaje natural, resumen, métricas, formato, fechas (cliente y servidor)
├── server/               solo servidor: env, sesión, cifrado, base de datos, Google (OAuth, Calendar, Gmail, Health), finanzas, IA
├── types/                tipos compartidos
└── proxy.ts              protección de rutas + defensa CSRF (en Next 16 «middleware» se llama «proxy»)
```

Decisiones clave:

- **Google Calendar es la fuente de verdad** de los eventos: no se copian a la base de datos. La categoría que eliges en la app se guarda en el propio evento (`extendedProperties.private`).
- **Agenda unificada** (`/api/agenda`): mezcla en el servidor eventos de Google + tareas con fecha + sesiones de estudio + entrenamientos. La usan Inicio, Hoy, Timeline y Calendario.
- **Planificado vs. hecho:** lo que planificas vive en Calendar; lo que realmente haces (sesión de estudio, entreno) se registra en la base de datos. Un evento de estudio/entreno pasado tiene el botón «Marcar como hecho», que lo enlaza sin duplicarlo.
- **Tablas:** `users`, `tasks`, `study_subjects`, `study_sessions`, `workouts`, `portfolio_positions`, `settings`, `integrations`, `cache_entries`, `schema_migrations`. SQL en `src/server/db/migrations.ts`.
- **Cachés:** Calendar 60 s (servidor) + SWR; Gmail 10 min; Health 15 min; precios 60 min en BD; divisas 12 h. Nada corre en segundo plano.

---

## 9. Seguridad y privacidad

- Tokens OAuth **cifrados con AES-256-GCM** en la base de datos; nunca en el navegador ni en `localStorage` (localStorage solo guarda el tema claro/oscuro).
- OAuth con **PKCE (S256)** + `state` firmado en cookie httpOnly de 10 min; `id_token` validado (audiencia, emisor, caducidad).
- Sesión en cookie **httpOnly + Secure + SameSite=Lax** firmada (HS256), 30 días.
- Todas las rutas protegidas en `proxy.ts` **y** cada API vuelve a comprobar la sesión.
- **CSRF:** las peticiones que modifican datos deben venir del mismo origen y ser JSON.
- Validación de todas las entradas con Zod; errores sin trazas internas.
- Límite de intentos de contraseña; comparación en tiempo constante.
- Cabeceras: `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`; sin `X-Powered-By`.
- Scopes mínimos por función (puedes conectar Calendar sin Gmail ni salud). Desconectar revoca el permiso en Google.
- `.env*` y `.data/` están en `.gitignore`.

---

## 10. Estado del proyecto

### Implementado y probado

- Dashboard: saludo + fecha + frase contextual, «Resumen de hoy», Hoy, Próximo, Pendiente, Estudio semanal, Portfolio, Importante, Métricas (hoy/semana/mes).
- «+ Agregar» con lenguaje natural en español, previsualización y formulario completo (título, fecha, horas, descripción, ubicación, calendario, recordatorio, categoría).
- Tareas: crear, completar, editar, borrar, prioridad, fecha/hora, categorías, filtros, arrastrar para reordenar, convertir en evento de Calendar.
- Calendario Día/Semana/Mes con clic en hueco para crear; Timeline cronológico con huecos libres y línea de «ahora».
- Estudio: materias, examen, objetivo de horas, progreso, sesiones registradas/planificadas, gráfico semanal, tareas académicas.
- Entrenamientos manuales con resumen semanal por deporte.
- Portfolio: posiciones, valor, variación diaria, rentabilidad total, conversión de divisa, caché y modo degradado.
- Command Center (⌘K) con comandos, navegación y creación.
- Login con contraseña y/o Google, protección de rutas, cifrado de tokens, modo claro/oscuro, responsive (móvil con barra inferior).
- 23 tests automáticos; TypeScript, ESLint y build de producción sin errores.

### Implementado, pendiente de probar con tus credenciales

Estas partes usan las APIs oficiales y están verificadas contra su especificación, pero necesitan tus claves para probarse de extremo a extremo:

- OAuth de Google y Calendar (listar calendarios, leer, crear, editar y borrar eventos).
- Gmail «Importante».
- Fitbit vía Google Health API.
- Precios de Alpha Vantage (el parser está probado con respuestas de ejemplo).
- IA opcional (Gemini/OpenAI).

### Limitaciones de APIs externas

- **Google en modo Testing:** el acceso caduca cada 7 días (reconexión con un clic).
- **Gmail y Google Health** usan scopes restringidos: sin verificación de Google, solo para uso personal/usuarios de prueba.
- **Fitbit:** las cuentas Fitbit antiguas (sin migrar a Google) no pueden usar la Google Health API. Los datos llegan cuando el reloj sincroniza con la app de Fitbit.
- **Alpha Vantage gratis:** 25 consultas/día y precios de cierre o diferidos. Si `VWCE.DEX` no devolviera datos, cambia el símbolo en la posición (la app mostrará el error en vez de un precio falso).
- **Push/tiempo real:** los cambios hechos en Google Calendar desde otro dispositivo aparecen al volver a la pestaña o como mucho en 1 minuto (no hay webhooks, para no tener procesos en segundo plano).
