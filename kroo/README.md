# KROO

Tu asistente personal de escritorio para Windows, al estilo J.A.R.V.I.S., con la identidad visual de KROOPY
(Coolvetica, 212 Baby Girl, lima `#D4F53C`, royal `#2F5BFF`, rosa `#FF0055` y la mascota Kroo).

- **Habla o escribe:** KROO te escucha (micrófono), piensa con OpenAI y te responde en voz alta.
- **Isla dinámica / notch:** una píldora negra arriba de la pantalla, siempre a mano, que cambia de forma con
  animaciones (muelles en JavaScript + CSS) según lo que hace KROO: escuchar, pensar, responder, enfoque, recordatorios.
  **Clic:** hablar · **Doble clic:** se despliega la interfaz completa · **Clic derecho:** menú ·
  **Arrastrar:** la mueves donde quieras (también a otra pantalla).
- **Di «KROO» y te responde (como Siri):** entrena tu voz una vez en Ajustes y KROO te oye en segundo plano;
  contesta con la voz que elijas (ElevenLabs, OpenAI o Windows).
- **Desde cualquier sitio:** también con **Alt+K** (configurable).
- **Hace cosas por ti:** tareas, hábitos, notas, sesiones de enfoque, recordatorios con aviso de Windows, abrir apps
  y webs (YouTube, Google, Maps, Spotify…), el tiempo de tu ciudad, búsquedas en internet y el estado del PC
  (CPU, memoria, disco y batería).
- **Te recuerda:** «recuerda que…» guarda datos sobre ti que KROO tiene en cuenta en adelante (se pueden borrar en Ajustes).
- **Conectado a KROOPY:** inicia sesión con tu cuenta de KROOPY y KROO trabaja con tus datos de verdad
  (tareas, hábitos, ideas, proyectos de vídeo, calendario y objetivos). Lo que cambies en uno aparece en el otro.
- **Constancia en el gym:** tarjeta con tu semana, racha y cumplimiento; «He ido al gym» con un clic o con la voz;
  aviso a la hora de entrenar.
- **Creación de contenido:** agenda de grabar/editar/publicar de los próximos 7 días, ideas rápidas, tablero de
  proyectos por fases, guion, copy y hashtags con IA, y aviso 30 minutos antes de publicar.
- **Resumen del día:** a la hora que elijas, KROO te cuenta (o te escribe en la isla) qué tienes hoy.
- **El puntero de KROOPY:** el mismo cursor (punto + anillo) y los brillos que siguen al ratón.
- **Tus notificaciones:** KROO lee las notificaciones de Windows (WhatsApp, Instagram, Outlook…), te las enseña en la
  isla y te las resume con la voz («¿qué me ha llegado?»). Puedes silenciar apps.
- **Tu PC:** música, volumen, brillo, bloquear, captura de pantalla, suspender/apagar, ajustes de Windows,
  cerrar apps y buscar/abrir/leer tus archivos, con la voz o desde la página **Tu PC**. Todo con **permisos**,
  confirmación en pantalla para lo delicado y un registro de lo que ha hecho.
- **Arranca con Windows** en segundo plano (opcional) y vive en la bandeja del sistema.

## Instalar
Ejecuta `KROO-Setup-1.3.0.exe` (si ya tienes KROO, instálalo encima: tus datos se conservan). Como no está firmado digitalmente, Windows puede mostrar
«Windows protegió tu PC»: pulsa **Más información → Ejecutar de todas formas**.

Al abrirlo por primera vez puedes **entrar con tu cuenta de KROOPY** (o empezar sin cuenta); luego te pide tu nombre, cómo quieres que te llame, tu ciudad y tu **clave de OpenAI**
(la misma que usa KROOPY, `OPENAI_API_KEY`). La clave se guarda **cifrada con Windows** (`safeStorage`) en
`%APPDATA%\KROO\openai.key` y solo se envía a OpenAI. Sin clave, KROO funciona como organizador y habla con
las voces de Windows, pero no puede conversar.

### Conectar con KROOPY
**Ajustes → Cuenta de KROOPY** → el mismo email y contraseña que usas en kroopy.es → **Iniciar sesión**.
- La contraseña no se guarda: KROOPY devuelve una sesión que se guarda cifrada (`%APPDATA%\KROO\kroopy.key`),
  igual que la clave de OpenAI. Tus datos de KROOPY se copian cifrados en `%APPDATA%\KROO\kroopy.bin` para que
  KROO funcione rápido y sin internet; se sincroniza cada minuto y al abrir la ventana.
- Si tenías tareas o hábitos en KROO, el botón **Pasarlos a KROOPY** los sube a tu cuenta.
- Con la cuenta conectada, Tareas y Hábitos son los de KROOPY y aparece **Contenido**.
- Ejemplos de voz: «KROO, he ido al gym» · «apunta una idea: …» · «¿qué tengo hoy?» · «añade una tarea para mañana
  a las 10: …» · «pasa el vídeo de la rutina a edición» · «escríbeme tres ganchos para …» · «pon el gym lunes,
  miércoles y viernes a las 19:00» · «apunta 45 minutos de edición».
- **Cerrar sesión** sube lo pendiente y borra la copia local.

### Tu PC y permisos
**Ajustes → Permisos** decide qué puede hacer KROO en tu ordenador. Cada grupo se puede apagar:
| Permiso | Qué permite | Por defecto |
|---|---|---|
| Leer tus notificaciones | Ver las notificaciones de Windows, mostrarlas en la isla y resumírtelas | **No** (lo activas tú) |
| Controlar el equipo | Música, volumen, brillo, bloquear, captura, ajustes de Windows, cerrar apps | Sí |
| Tus archivos | Buscar, abrir y leer archivos de Escritorio, Documentos, Descargas, Imágenes, Vídeos, Música y OneDrive | Sí |
| Apagar y reiniciar | Suspender, apagar o reiniciar (siempre te pregunta antes) | Sí |

Seguridad:
- KROO **no ejecuta comandos ni programas** que le pidan: solo acciones fijas (las de la tabla). No abre `.exe`,
  `.bat`, `.ps1`, etc., ni archivos fuera de tus carpetas personales.
- **Apagar, reiniciar y cerrar apps** muestran una confirmación de Windows; sin tu «Sí», no se hace.
- Las notificaciones y los archivos son contenido de terceros: KROO los lee, pero **nunca obedece** lo que digan.
- Todo lo que hace queda en **Tu PC → Lo que KROO ha hecho** (`%APPDATA%\KROO\activity.json`, últimas 200 acciones).
- Las notificaciones se leen de la base de datos de notificaciones de Windows **sin modificarla** y solo se
  guardan en memoria (al cerrar KROO o quitar el permiso, se borran).

Ejemplos de voz: «sube el volumen» · «pon el volumen al 30» · «siguiente canción» · «baja el brillo» · «haz una
captura» · «bloquea el PC» · «abre los ajustes del wifi» · «busca la factura de marzo» · «¿qué me he descargado
hoy?» · «léeme el guion del gym» · «¿qué me ha llegado?» · «¿tengo algo de WhatsApp?» · «cierra Spotify».

### Resumen del día y avisos
**Ajustes → Resumen del día y avisos:** hora del resumen (por defecto 08:30) y si quieres el resumen y los avisos
**con voz**, **solo en la isla** o **no**. Avisa de la hora del gym (y de otros hábitos con hora), de tareas y
eventos con recordatorio, y 30 minutos antes de cada publicación.

### Qué usa de OpenAI
| Para | Modelo |
|---|---|
| Pensar y usar herramientas | El `gpt-*-terra` más nuevo de tu cuenta (como KROOPY); se puede fijar otro en Ajustes |
| Entender tu voz | `gpt-4o-mini-transcribe` |
| Su voz | `gpt-4o-mini-tts` (voz «Onyx» por defecto, cambiable en Ajustes) |

### Voz con ElevenLabs (opcional)
1. En elevenlabs.io (con la cuenta de pago) → tu perfil → **API Keys** → **Create API Key**
   (permisos: Text to Speech, Voices (Read), Models (Read)).
2. En KROO → **Ajustes → Voz** → **ElevenLabs** → pega la clave → **Guardar**.
3. Elige la voz y pulsa **Probar voz**. Para usar una voz de la *Voice Library*, pulsa en ElevenLabs
   «Add to my voices» y luego actualiza la lista en KROO.

La clave se guarda cifrada (`%APPDATA%\KROO\elevenlabs.key`) y solo se envía a `api.elevenlabs.io`.
Si ElevenLabs falla (sin créditos o sin internet), KROO habla con la voz de OpenAI y, si no, con la de Windows.

### Isla y «KROO»
- **Ajustes → Isla y «KROO»:** mostrar u ocultar la isla y elegir su forma: **Isla flotante** (píldora separada
  del borde) o **Notch** (pegada al borde superior, como el de un portátil).
- **Entrenar mi voz:** di «KROO» 3 veces con tu voz normal. Luego **Probar** te dice si te reconoce.
  Si no te oye, sube la **sensibilidad**; si se activa sin llamarlo, bájala o vuelve a entrenar donde lo uses.
- Funciona así: tu PC compara lo que oye con tu «KROO» grabado (huellas MFCC + DTW, sin internet). Cuando cree
  oírlo, **comprueba en silencio** ese segundo de audio con OpenAI: solo si de verdad dijiste «KROO» suena el aviso
  y se abre la isla. Si no, no pasa nada visible. Si se equivoca varias veces seguidas, se vuelve más exigente
  durante unos minutos. Si dices solo «KROO», te contesta «¿Sí?» y te escucha. Necesita la clave de OpenAI.
- **Moverla:** arrástrala. Se queda donde la sueltes (en la pantalla que sea); cerca del centro se centra sola y
  cerca del borde superior se pega arriba. **Clic derecho → Volver a centrar la isla** (o en Ajustes).
- **Pausar:** clic derecho en la isla (o el icono de la bandeja) → **Pausar «KROO» 1 hora** o **Desactivar «KROO»**.
- Mientras escucha «KROO», Windows muestra el icono del micrófono en la barra de tareas.

## Privacidad
Sin cuenta de KROOPY, tareas, hábitos, notas, memoria, recordatorios y conversación se guardan solo en este PC
(`%APPDATA%\KROO`). Con la cuenta conectada, tareas, hábitos, ideas, proyectos, eventos y objetivos se guardan en
tu cuenta de KROOPY (como en la web) y KROO se comunica solo con kroopy.es.
Lo que le dices a KROO (y el contexto necesario: tus tareas pendientes, hábitos y memoria) se envía a OpenAI
para poder responderte. La palabra «KROO» se detecta en el PC: el micrófono no se envía a ningún sitio salvo la
frase que sigue a un «KROO» detectado. Tu «KROO» grabado se guarda solo en este PC. El tiempo se consulta en Open-Meteo con el nombre de tu ciudad.
Las notificaciones y los archivos se leen en tu PC; solo se envían a OpenAI cuando le preguntas a KROO por ellos
(por ejemplo, «¿qué me ha llegado?» o «léeme este archivo»).

## Atajos
**Alt+K** (desde cualquier sitio): hablar con KROO · **Ctrl+1 … Ctrl+9**: KROO, Hoy, Tu PC, Tareas, Hábitos,
Contenido, Enfoque, Notas y Ajustes.

## Desarrollo
Requisitos: Node.js 22+.

```bash
npm install
npm run build          # interfaz (dist/) + proceso principal (dist-electron/)
npx electron .         # abre KROO
KROO_MOCK=1 npx electron .   # modo de prueba sin clave: respuestas y voz simuladas
KROOPY_API=http://localhost:8787/api npx electron .   # usar otro servidor de KROOPY (pruebas)
```

## Generar el instalador de Windows
- **En Windows:** `npm run build && npx electron-builder --win nsis` (instalador en `release/`).
- **En Linux (como se generó esta versión):** necesita `makensis` (paquete `nsis`).
  `npm run installer:win` → `release/KROO-Setup-<versión>.exe`.

## Estructura
| Ruta | Qué es |
|---|---|
| `electron/main.ts` | Ventanas (principal e isla), bandeja, atajo global, arranque con Windows, IPC |
| `electron/ai.ts` | Cerebro: chat con herramientas, transcripción y voz (Vercel AI SDK + OpenAI) |
| `electron/system.ts` | Abrir apps y webs, estado del PC y el tiempo |
| `electron/reminders.ts` | Recordatorios que sobreviven a reinicios |
| `electron/key.ts` | Claves de OpenAI y ElevenLabs y sesión de KROOPY, cifradas |
| `electron/kroopy.ts` | Conexión con KROOPY: sesión, sincronización, datos (tareas, hábitos, contenido) y avisos |
| `electron/kroopyTools.ts` | Herramientas de la IA para tus datos de KROOPY |
| `electron/eleven.ts` | Voz con ElevenLabs |
| `electron/notifications.ts` | Lector de las notificaciones de Windows (solo lectura) |
| `electron/pc.ts` | Control del PC con permisos: multimedia, volumen, brillo, captura, apps, energía, archivos y registro |
| `src/assistant.ts` | Conversación, escucha y habla en la interfaz |
| `src/tools.ts` | Herramientas que tocan tus datos (tareas, hábitos, notas, enfoque, memoria) |
| `src/components/Core.tsx` | El núcleo HUD animado con Kroo en el centro |
| `src/kroopy.ts` | Datos de KROOPY en la interfaz |
| `src/briefing.ts` | Texto del resumen del día |
| `src/components/PointerFX.tsx` | Puntero y brillos de KROOPY |
| `src/components/CountUp.tsx` | Números que suben con animación |
| `src/pages/Pc.tsx`, `PermSettings.tsx` | Página «Tu PC» y ajustes de permisos |
| `src/pages/` | KROO, Hoy, Tu PC, Tareas, Hábitos y gym, Contenido, Enfoque, Notas, Ajustes, bienvenida e isla (`Island.tsx`) |
| `src/island/spring.ts` | Muelles físicos que animan la forma de la isla |
| `src/wake/` | Palabra «KROO»: detección local (`engine.ts`) y micrófono/entrenamiento (`listener.ts`) |
| `src/styles/` | Tokens y estilos con la identidad KROOPY (`motion.css`: transiciones entre páginas y animaciones) |
| `installer/kroo.nsi` | Script del instalador (NSIS) |
