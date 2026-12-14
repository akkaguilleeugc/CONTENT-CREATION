# KROO

Tu asistente personal de escritorio para Windows, al estilo J.A.R.V.I.S., con la identidad visual de KROOPY
(Coolvetica, 212 Baby Girl, lima `#D4F53C`, royal `#2F5BFF`, rosa `#FF0055` y la mascota Kroo).

- **Habla o escribe:** KROO te escucha (micrófono), piensa con OpenAI y te responde en voz alta.
- **Isla dinámica / notch:** una píldora negra arriba de la pantalla, siempre a mano, que cambia de forma con
  animaciones (muelles en JavaScript + CSS) según lo que hace KROO: escuchar, pensar, responder, enfoque, recordatorios.
  **Clic:** hablar · **Doble clic:** se despliega la interfaz completa · **Clic derecho:** menú.
- **Di «KROO» y te responde (como Siri):** entrena tu voz una vez en Ajustes y KROO te oye en segundo plano;
  contesta con la voz que elijas (ElevenLabs, OpenAI o Windows).
- **Desde cualquier sitio:** también con **Alt+K** (configurable).
- **Hace cosas por ti:** tareas, hábitos, notas, sesiones de enfoque, recordatorios con aviso de Windows, abrir apps
  y webs (YouTube, Google, Maps, Spotify…), el tiempo de tu ciudad, búsquedas en internet y el estado del PC
  (CPU, memoria, disco y batería).
- **Te recuerda:** «recuerda que…» guarda datos sobre ti que KROO tiene en cuenta en adelante (se pueden borrar en Ajustes).
- **Arranca con Windows** en segundo plano (opcional) y vive en la bandeja del sistema.

## Instalar
Ejecuta `KROO-Setup-1.2.0.exe`. Como no está firmado digitalmente, Windows puede mostrar
«Windows protegió tu PC»: pulsa **Más información → Ejecutar de todas formas**.

Al abrirlo por primera vez te pide tu nombre, cómo quieres que te llame, tu ciudad y tu **clave de OpenAI**
(la misma que usa KROOPY, `OPENAI_API_KEY`). La clave se guarda **cifrada con Windows** (`safeStorage`) en
`%APPDATA%\KROO\openai.key` y solo se envía a OpenAI. Sin clave, KROO funciona como organizador y habla con
las voces de Windows, pero no puede conversar.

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
- Funciona así: tu PC compara lo que oye con tu «KROO» grabado (huellas MFCC + DTW, sin internet). Solo cuando
  cree oírlo, envía esa frase a OpenAI para transcribirla; si de verdad empieza por «KROO», responde con tu voz
  elegida. Si dices solo «KROO», te contesta «¿Sí?» y te escucha. Necesita la clave de OpenAI.
- Mientras escucha «KROO», Windows muestra el icono del micrófono en la barra de tareas.

## Privacidad
Tareas, hábitos, notas, memoria, recordatorios y conversación se guardan solo en este PC (`%APPDATA%\KROO`).
Lo que le dices a KROO (y el contexto necesario: tus tareas pendientes, hábitos y memoria) se envía a OpenAI
para poder responderte. La palabra «KROO» se detecta en el PC: el micrófono no se envía a ningún sitio salvo la
frase que sigue a un «KROO» detectado. Tu «KROO» grabado se guarda solo en este PC. El tiempo se consulta en Open-Meteo con el nombre de tu ciudad.

## Desarrollo
Requisitos: Node.js 22+. KROO vive en la carpeta `kroo/` del repositorio de KROOPY y es un proyecto aparte
(sus propias dependencias): todos los comandos se ejecutan dentro de `kroo/`.

```bash
cd kroo
npm install
npm run build          # interfaz (dist/) + proceso principal (dist-electron/)
npx electron .         # abre KROO
KROO_MOCK=1 npx electron .   # modo de prueba sin clave: respuestas y voz simuladas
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
| `electron/key.ts` | Claves de OpenAI y ElevenLabs cifradas |
| `electron/eleven.ts` | Voz con ElevenLabs |
| `src/assistant.ts` | Conversación, escucha y habla en la interfaz |
| `src/tools.ts` | Herramientas que tocan tus datos (tareas, hábitos, notas, enfoque, memoria) |
| `src/components/Core.tsx` | El núcleo HUD animado con Kroo en el centro |
| `src/pages/` | KROO, Panel, Tareas, Hábitos, Enfoque, Notas, Ajustes, bienvenida e isla (`Island.tsx`) |
| `src/island/spring.ts` | Muelles físicos que animan la forma de la isla |
| `src/wake/` | Palabra «KROO»: detección local (`engine.ts`) y micrófono/entrenamiento (`listener.ts`) |
| `src/styles/` | Tokens y estilos con la identidad KROOPY |
| `installer/kroo.nsi` | Script del instalador (NSIS) |
