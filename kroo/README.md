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
- **Entrenos:** series, repeticiones y kilos, con gráficas de progreso, récords y volumen por semana.
- **Tu semana:** la revisión del domingo (qué cumpliste, rachas y qué toca la semana siguiente).
- **Google Calendar:** tus eventos en Hoy, en el resumen, en Tu semana y con aviso en la isla.
- **Ideas al vuelo:** **Alt+I** guarda como idea lo que tengas copiado; **Alt+Mayús+I**, una captura de pantalla.
- **Teleprompter** para leer tus guiones mientras grabas (sigue tu voz si quieres).
- **Métricas de tus redes:** importa lo que exportan TikTok, Instagram y YouTube y mira qué funciona mejor.
- **Responder desde la isla** a WhatsApp, Instagram y otros mensajes con respuestas sugeridas.
- **Organízame el día:** tu agenda, tareas importantes, grabaciones y gym en bloques desde ahora, con aviso al empezar cada uno.
- **Rutinas por frase:** «modo grabar», «me voy al gym»… hacen varias cosas seguidas al instante, sin gastar IA.
- **Música en la isla:** lo que suena en Spotify (o cualquier app), con controles y la letra en tiempo real
  (letras de lrclib.net: solo se envía título, artista, álbum y duración; se puede apagar).
- **Portapapeles:** **Alt+Mayús+V** enseña lo último que has copiado (solo en memoria, sin contraseñas ni claves).
- **Enfoque sin distracciones:** si te vas a YouTube o Instagram durante el enfoque, la isla te lo pregunta.
- **Estudio:** modo grabación, aviso al exportar un vídeo, subtítulos .srt y copy con tu estilo.
- **Gasto del mes** de OpenAI (estimado) y ElevenLabs, con límite y avisos.
- **Copias de seguridad automáticas** una vez al día, con restaurar en un clic.
- **Se actualiza sola** desde las Releases de tu repositorio de GitHub.
- **Arranca con Windows** en segundo plano (opcional) y vive en la bandeja del sistema.

## Instalar
Ejecuta `KROO-Setup-1.5.0.exe` (si ya tienes KROO, instálalo encima: tus datos se conservan). Desde la 1.4.0,
las siguientes versiones se instalan solas desde **Ajustes → Actualizaciones**. Como no está firmado digitalmente, Windows puede mostrar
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

### Gasto del mes
En **Ajustes → Gasto del mes** ves cuánto lleva KROO gastado de OpenAI este mes (conversaciones, búsquedas web,
voz a texto, subtítulos y voz), por día y los meses anteriores. Es una **estimación** hecha en tu PC con precios
aproximados que puedes cambiar; lo que te cobran de verdad está en platform.openai.com/usage. Puedes poner un
**límite al mes**: KROO te avisa en la isla al 80 % y al 100 % y, si quieres, deja de usar OpenAI hasta el día 1
(habla con la voz de Windows). También muestra los caracteres de ElevenLabs que ha usado y, si tu clave tiene el
permiso «User: Read», cuánto te queda del plan. KROO en el móvil (KROOPY) usa la clave del servidor y no cuenta aquí.
Solo se guardan cuentas (tokens, segundos, caracteres), nunca lo que dices.

### Voz con ElevenLabs (opcional)
1. En elevenlabs.io (con la cuenta de pago) → tu perfil → **API Keys** → **Create API Key**
   (permisos: Text to Speech, Voices (Read), Models (Read)).
2. En KROO → **Ajustes → Voz** → **ElevenLabs** → pega la clave → **Guardar**.
3. Elige la voz y pulsa **Probar voz**. Para usar una voz de la *Voice Library*, pulsa en ElevenLabs
   «Add to my voices» y luego actualiza la lista en KROO.

La clave se guarda cifrada (`%APPDATA%\KROO\elevenlabs.key`) y solo se envía a `api.elevenlabs.io`.
Si ElevenLabs falla (sin créditos o sin internet), KROO habla con la voz de OpenAI y, si no, con la de Windows.

### Entrenos, Tu semana e ideas
- **Entrenos:** «Nuevo entreno» → ejercicio, series, repeticiones y kilos (o con la voz: «apunta press banca 3×8 a
  60 kilos»). Cada ejercicio tiene su gráfica (mejor serie y peso estimado a 1 repetición) y sus récords. Al apuntar
  un entreno se marca el gym (en KROOPY si está conectado). Se guardan en este PC.
- **Tu semana:** tareas hechas, días de gym, entrenos, publicaciones, minutos creando y objetivos, comparados con la
  semana anterior, y lo que viene. **Ajustes → Resumen del día y avisos** elige la hora del domingo (por defecto 19:00)
  y si te la cuenta con voz, solo en la isla o no.
- **Ideas al vuelo:** copia un texto, un enlace o una imagen y pulsa **Alt+I** (configurable): se guarda como idea en
  KROOPY (o en Notas sin KROOPY). **Alt+Mayús+I** guarda una captura de pantalla. Con la clave de OpenAI, KROO le pone
  un título claro.
- **Enfoque:** las sesiones terminadas se apuntan en KROOPY como «minutos creando», con su actividad.
- **Teleprompter:** en un proyecto de **Contenido** → **Teleprompter**. Espacio: empezar/parar · ↑/↓: velocidad ·
  +/−: tamaño · M: espejo · V: seguir mi voz (el micro se analiza en tu PC, no se graba) · R: al principio · Esc: cerrar.

### Google Calendar
1. En Google Calendar (en el ordenador) → ⚙ **Configuración** → en «Configuración de mis calendarios», tu calendario →
   **Integrar el calendario**.
2. Copia la **Dirección secreta en formato iCal** y pégala en **Ajustes → Calendario**.

KROO la guarda cifrada (`%APPDATA%\KROO\gcal.key`) y descarga tus eventos cada 15 minutos (solo lectura). Te avisa en
la isla unos minutos antes (configurable). Para añadir eventos, KROO abre Google Calendar con el evento ya rellenado y
tú lo guardas. Esa dirección da acceso a tu calendario: no la compartas; si se filtra, en Google puedes restablecerla.

### Métricas de tus redes
Página **Métricas** → arrastra el archivo que exporta cada red:
- **TikTok:** TikTok Studio en el ordenador → Analíticas → Contenido → descargar o exportar los datos.
- **YouTube:** YouTube Studio → Analytics → Modo avanzado → «Exportar vista actual» → CSV (o el .zip tal cual).
- **Instagram:** Meta Business Suite → Estadísticas → Contenido → Exportar datos (CSV).

KROO reconoce las columnas (en español o inglés, CSV, Excel o .zip), te enseña una vista previa y, al importar, enlaza
cada vídeo con su proyecto de KROOPY si el título coincide. Importar dos veces el mismo archivo no duplica nada.
Verás el total del periodo, la evolución por semanas, lo más visto, qué día y franja te funcionan mejor y cada
plataforma por separado. «Coméntamelas, KROO» le pide un análisis.

### Responder desde la isla
Cuando llega un mensaje (WhatsApp, Instagram, Messenger, Telegram…), la isla muestra **Responder**: KROO propone tres
respuestas (o escribes la tuya), la copia y abre la app en esa conversación si la notificación trae el enlace.
Windows no deja que otra app envíe mensajes por ti, así que el último paso es tuyo: **Ctrl+V** y **Enter**.

### Actualizaciones
**Ajustes → Actualizaciones** busca una versión nueva al abrir KROO y cada 6 horas (se puede apagar) y avisa con una
notificación. **Descargar** baja el instalador, comprueba su huella SHA-256 (si no coincide, lo borra) y
**Reiniciar y actualizar** lo instala en silencio y vuelve a abrir KROO. Tus datos no se tocan.
- Las versiones salen de las **Releases** de `akkaguilleeugc/CONTENT-CREATION` (se puede cambiar en «De dónde salen
  las versiones»). Si el repositorio es **privado**, pega un token de GitHub de solo lectura
  (GitHub → Settings → Developer settings → Fine-grained tokens → solo ese repositorio, «Contents: Read-only»).
  Se guarda cifrado (`%APPDATA%\KROO\github.key`) y solo se envía a `api.github.com`.
- **Publicar una versión:** sube `version` en `kroo/package.json`, añade su sección en `kroo/NOVEDADES.md`, haz commit y
  sube una etiqueta `kroo-v<versión>` (por ejemplo `git tag kroo-v1.4.1 && git push origin kroo-v1.4.1`).
  El flujo `.github/workflows/kroo-release.yml` compila el instalador en Windows y crea la Release con el `.exe` y su
  `.sha256`, que es lo que busca KROO.

### Isla y «KROO»
- **Ajustes → Isla y «KROO»:** mostrar u ocultar la isla y elegir su forma: **Isla flotante** (píldora separada
  del borde) o **Notch** (pegada al borde superior, como el de un portátil).
- **Entrenar mi voz:** di «KROO» 5 veces con tu voz normal. Luego **Probar** te dice si te reconoce.
  Si no te oye, sube la **sensibilidad**; si se activa sin llamarlo, bájala o vuelve a entrenar donde lo uses.
- Funciona así, en dos pasos y sin internet:
  1. Tu PC compara lo que oye con tu «KROO» grabado (huellas MFCC + DTW).
  2. Cuando cree oírlo, **lo comprueba en silencio** con un modelo pequeño que se entrena en tu PC con tus 5
     muestras. Usa los rasgos de voz `speech_embedding` (Apache 2.0) y un clasificador diminuto.

  Solo si los dos están de acuerdo suena el aviso y se abre la isla. No cuesta nada y no sale nada de tu PC hasta
  que dices la orden.
- Si aun así salta sin llamarlo, al transcribir la orden ve que no empezaba por «KROO»: no contesta y **aprende de
  esa falsa alarma**. También aprende de los aciertos.
- **Dónde se comprueba:** «En tu PC» (por defecto) o «Con OpenAI», que es como en la 1.3: algo más preciso con mucho
  ruido, pero envía ese segundo de audio y cuesta un poco.
- Si entrenaste con la 1.3 (3 muestras), vuelve a entrenar para activar la comprobación en tu PC. Mientras tanto,
  se usa OpenAI.
- Si dices solo «KROO», te contesta «¿Sí?» y te escucha. Para entender la orden necesita la clave de OpenAI.
- **Moverla:** arrástrala. Se queda donde la sueltes (en la pantalla que sea); cerca del centro se centra sola y
  cerca del borde superior se pega arriba. **Clic derecho → Volver a centrar la isla** (o en Ajustes).
- **Pausar:** clic derecho en la isla (o el icono de la bandeja) → **Pausar «KROO» 1 hora** o **Desactivar «KROO»**.
- Mientras escucha «KROO», Windows muestra el icono del micrófono en la barra de tareas.

## Privacidad
Sin cuenta de KROOPY, tareas, hábitos, notas, memoria, recordatorios y conversación se guardan solo en este PC
(`%APPDATA%\KROO`). Con la cuenta conectada, tareas, hábitos, ideas, proyectos, eventos y objetivos se guardan en
tu cuenta de KROOPY (como en la web) y KROO se comunica solo con kroopy.es. Los entrenos se guardan en este PC.
Lo que le dices a KROO (y el contexto necesario: tus tareas pendientes, hábitos y memoria) se envía a OpenAI
para poder responderte. La palabra «KROO» se detecta en el PC: el micrófono no se envía a ningún sitio salvo la
frase que sigue a un «KROO» detectado. Tu «KROO» grabado y su modelo (`%APPDATA%\KROO\wake-local.json`) se guardan
solo en este PC: son números, no audio. El tiempo se consulta en Open-Meteo con el nombre de tu ciudad.
Las notificaciones y los archivos se leen en tu PC; solo se envían a OpenAI cuando le preguntas a KROO por ellos
(por ejemplo, «¿qué me ha llegado?» o «léeme este archivo»).
- **Ideas al vuelo:** con la clave de OpenAI, el texto o la imagen que guardas con Alt+I se envía a OpenAI para
  ponerle título. Sin clave se guarda tal cual.
- **Responder:** para proponer respuestas se envía a OpenAI el mensaje recibido (remitente y texto). KROO nunca
  envía el mensaje por ti.
- **Google Calendar:** la dirección secreta se guarda cifrada y solo se usa para descargar tu calendario de Google.
  Los títulos de tus eventos solo se envían a OpenAI cuando le preguntas a KROO por tu agenda.
- **Métricas:** los archivos se leen en tu PC; las cifras se guardan en KROOPY (o en tu PC sin KROOPY) y solo se
  envían a OpenAI si pulsas «Coméntamelas» o preguntas por ellas.
- **Actualizaciones:** KROO consulta `api.github.com` (sin datos tuyos) y descarga el instalador de GitHub.
- **Música:** lo que suena se lee de Windows, sin conectarte a Spotify. Para la letra se envía a lrclib.net solo el
  título, el artista, el álbum y la duración (se guarda en caché en tu PC y se puede apagar en Ajustes).
- **Portapapeles:** el historial vive solo en memoria (se borra al cerrar KROO o al apagarlo) y no guarda lo que los
  gestores de contraseñas marcan como privado ni lo que parece una contraseña, una clave, un token, una tarjeta o un IBAN.
  Solo se envía a OpenAI si le preguntas a KROO por algo que copiaste.
- **Enfoque sin distracciones:** durante el enfoque KROO mira qué ventana tienes delante; no se guarda ni sale del PC.
- **Gasto del mes:** se guardan solo cuentas (tokens, segundos, caracteres) en `%APPDATA%\KROO\usage.json`.
- **Copias de seguridad:** una vez al día (y cuando pulses «Hacer copia ahora») KROO guarda tus datos en
  `Documentos\KROO\Copias` (las 14 últimas automáticas). Incluyen tareas, notas, hábitos, rutinas, memoria,
  conversación, ajustes y recordatorios; **no** incluyen tus claves. Al restaurar una, antes guarda otra de lo que
  tienes ahora, por si quieres deshacerlo. Si tu carpeta Documentos se sincroniza con OneDrive, las copias también.

## Atajos
**Alt+K** (desde cualquier sitio): hablar con KROO · **Alt+I**: guardar lo copiado como idea · **Alt+Mayús+I**:
guardar una captura como idea · **Alt+Mayús+V**: lo último que has copiado · **Ctrl+1 … Ctrl+9**: KROO, Hoy, Tu PC, Tareas, Hábitos, Contenido, Enfoque, Notas y
Ajustes · **Ctrl+0**: Entrenos.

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

### Firma digital (opcional)
Sin firma, Windows SmartScreen avisa al instalar. Para quitar el aviso hace falta **tu propio certificado de firma de
código** (de una autoridad como Sectigo, DigiCert o SSL.com, o el servicio Trusted Signing de Azure); KROO no trae
ninguno. Con el certificado `.pfx`:

```bash
CSC_LINK=/ruta/al/certificado.pfx CSC_KEY_PASSWORD='…' npm run installer:win
```

electron-builder firma `KROO.exe` y `installer/sign.mjs` firma el instalador (con `signtool` en Windows u
`osslsigncode` en Linux). La contraseña va en una variable de entorno: no la escribas en el repositorio. Sin
`CSC_LINK`, el instalador sale sin firmar, como hasta ahora. Para que las versiones que publica GitHub salgan
firmadas, añade en el repositorio (Settings → Secrets and variables → Actions) los secretos `KROO_CERT_PFX_BASE64`
(tu `.pfx` en base64) y `KROO_CERT_PASSWORD`. Con un certificado normal (OV), SmartScreen deja de
avisar cuando el certificado gana reputación con las descargas; con uno EV, desde el principio.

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
| `electron/kws.ts`, `kws-worker.ts`, `wakelocal.ts` | Comprobación de «KROO» en tu PC: modelo de rasgos de voz en TypeScript, clasificador, hilo aparte y aprendizaje |
| `electron/assets/` | Pesos del modelo de rasgos y ejemplos de entrenamiento (origen y licencias en `LEEME.md`) |
| `electron/updater.ts` | Actualizaciones desde las Releases de GitHub (descarga con huella SHA-256) |
| `electron/gcal.ts`, `src/gcal.ts` | Google Calendar (iCal secreto) |
| `electron/capture.ts` | Ideas al vuelo (portapapeles y capturas) |
| `electron/replies.ts` | Respuestas sugeridas a notificaciones |
| `src/workouts.ts`, `src/review.ts`, `src/metrics*.ts` | Entrenos, Tu semana y métricas de redes (importación y análisis) |
| `src/pages/` (1.4) | `Workouts.tsx`, `Review.tsx`, `Metrics.tsx`, `Prompter.tsx`, `CalendarSettings.tsx`, `UpdateSettings.tsx` |
| `src/gym.ts`, `src/rest.ts` | Entrenos en tu cuenta de KROOPY (objetivo de cada serie) y descanso entre series |
| `src/dayplan.ts`, `src/components/DayPlan.tsx` | «Organízame el día» |
| `src/routines.ts`, `src/pages/Routines.tsx` | Rutinas por frase |
| `src/focusGuard.ts`, `electron/foreground.ts` | Avisos si te distraes durante el enfoque |
| `electron/clipHistory.ts` | Historial del portapapeles (solo en memoria, sin contraseñas) |
| `electron/media.ts`, `electron/lyrics.ts`, `src/music.ts`, `src/island/MusicIsle.tsx` | Música en la isla y letra sincronizada |
| `electron/studio.ts`, `electron/captions.ts`, `src/recording.ts`, `src/subtitles.ts` | Modo grabación, carpeta de exportados y subtítulos |
| `src/whatWorks.ts`, `src/content.ts` | Qué te funciona y plan de publicaciones |
| `electron/usage.ts`, `electron/backup.ts`, `src/pages/CareSettings.tsx` | Gasto del mes y copias de seguridad |
| `installer/sign.mjs` | Firma digital opcional del instalador |
| `NOVEDADES.md` | Novedades de cada versión (las notas de las Releases salen de aquí) |
| `.github/workflows/kroo-release.yml` | Flujo que publica una versión (va en la raíz del repositorio) |
| `src/styles/` | Tokens y estilos con la identidad KROOPY (`motion.css`: transiciones entre páginas y animaciones) |
| `installer/kroo.nsi` | Script del instalador (NSIS) |
