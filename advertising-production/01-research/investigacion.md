# KROO: qué es y cómo se ve (investigación para el anuncio)

Fuentes: el código y la documentación de KROO (`kroo/README.md`, `kroo/NOVEDADES.md`, `kroo/src`), la página de KROO en KROOPY
(`src/pages/Kroo.tsx`), los tokens de diseño (`kroo/src/styles/tokens.css`) y las capturas reales de la app con datos de demostración
(`../06-assets/screens`, hojas en `referencias/`). Todo lo que sale en el anuncio tiene que estar aquí; si no está, no se enseña.

## 1. Propósito
KROO es un asistente personal de escritorio para Windows. Vive en una **isla dinámica / notch** negra arriba de la pantalla, siempre delante
de las demás ventanas. Le hablas («KROO…») o le escribes y **hace cosas**: organiza el día, apunta tareas, ideas y entrenos, te avisa,
te enseña tus notificaciones y tu música, controla el PC con permisos. Está conectado a **KROOPY** (la app de creación de contenido del
mismo ecosistema) y desde la 1.5.0 también vive **en el móvil, dentro de KROOPY** (kroopy.es), donde se le habla por voz.

## 2. A quién va dirigido
Creadores de contenido que se organizan solos (graban, editan, publican, contestan a marcas) y que además quieren ser constantes en el
gym. Trabajan en un PC con Windows y llevan el móvil encima. Hablan español (la app está en español de España). 18–35 años, mucho
TikTok/Instagram/YouTube, poca paciencia para apps complicadas.

## 3. Propuesta de valor
Un asistente que **siempre está a la vista** (arriba de tu pantalla, no en otra ventana), que **entiende tu voz** y que **hace las cosas
por ti** en tu PC, en KROOPY y en el móvil, para que tu día de creador se parezca a lo que habías planeado.

## 4. Funciones que pueden salir en el anuncio (todas reales)
| Función | Qué hace de verdad | Pantalla real |
|---|---|---|
| Isla / notch | Píldora negra arriba de la pantalla, siempre delante. Clic: hablar · doble clic: interfaz completa · arrastrar: moverla | `screens/isla/*` |
| «KROO» por voz | Palabra de activación entrenada con tu voz y comprobada en tu PC. Si solo dices «KROO», contesta **«¿Sí?»** y te escucha. Responde con voz (ElevenLabs, OpenAI o Windows) | (estado «escuchando»: se captura en producción) |
| Organízame el día | Reparte agenda, tareas importantes, grabaciones y gym en bloques desde ahora, con aviso al empezar cada uno | `escritorio/tu-dia.png` |
| Ideas al vuelo | «Apunta una idea…» o Alt+I: se guarda como idea en KROOPY y la isla lo confirma | `isla/isla-idea-guardada.png` |
| Teleprompter | Lee tu guion mientras grabas; con «Seguir mi voz» solo avanza cuando hablas | `escritorio/teleprompter.png` |
| Modo grabación | KROO se calla y guarda los avisos; la isla muestra «Grabando 0:02» | `isla/isla-grabando.png` |
| Gym | «He ido al gym», racha y semana; entrenos con series, kilos y gráficas; el descanso entre series, en la isla | `escritorio/entrenos.png`, `isla/isla-descanso-gym.png` |
| Notificaciones | Lee tus notificaciones de Windows (con permiso), te las enseña en la isla y propone respuestas | `isla/isla-mensaje.png`, `isla/isla-responder.png` |
| Música | Lo que suena (Spotify u otra app) en la isla, con controles y letra en tiempo real | `isla/isla-musica-*.png`, `escritorio/musica-letra.png` |
| Enfoque | Si te vas a YouTube o Instagram en una sesión de enfoque, la isla te pregunta si vuelves a lo tuyo | `isla/isla-enfoque-youtube.png` |
| Tu semana | La revisión del domingo: qué cumpliste, rachas y qué toca | `escritorio/tu-semana.png` |
| En el móvil | Dentro de KROOPY: le hablas («hice tres series de ocho de banca con sesenta») y lo apunta, con Deshacer | `movil/kroo-voz-*.png` |
| Además (no protagonistas) | Rutinas por frase, control del PC con permisos, métricas de redes, Google Calendar, portapapeles, gasto del mes, copias, actualizaciones | `escritorio/metricas.png`, `escritorio/rutina-modo-edicion.png` |

## 5. Lo que lo hace distinto
1. **No es otra ventana:** vive arriba de la pantalla, como el notch de un móvil, y no se esconde.
2. **Una palabra basta:** di «KROO» y te escucha. Hasta entonces, nada sale de tu PC.
3. **Hecho para creadores:** contenido, gym y tareas en el mismo sitio.
4. **Conectado:** PC, KROOPY y móvil con los mismos datos.
5. **Seguro:** permisos por grupo, confirmación para lo delicado y registro de todo lo que hace.

## 6. Experiencia de uso
Oscura, tranquila y con energía: superficies de cristal, muelles (spring) en cada movimiento, la isla que cambia de forma según lo que
hace KROO (escuchar, pensar, responder, enfoque, avisos), la mascota Kroo que reacciona con estados (escuchando, contento, pensando…)
y el puntero de KROOPY (punto + anillo).

## 7. Identidad visual (la del anuncio)
- **Colores** (tokens reales): tinta `#0B0F14` (fondo), navy `#0B1A5C`, royal `#2F5BFF` (luz y acento de interfaz),
  **lima `#D4F53C` (la señal de KROO: brillo de la isla, checks, punto final de los titulares)**, rosa `#FF0055` (grabando, urgente),
  hielo `#EFF8FF`, neón lima `#BBEF1F`.
- **Tipografías:** Coolvetica (titulares), 212 Baby Girl (acento, con mucha moderación), Inter (interfaz y textos pequeños).
- **Firma tipográfica de KROOPY:** titular corto en Coolvetica con el **punto final en color** («Tu semana.», «Buenos días, jefe.»).
- **Logotipo:** KROO© con la doble O enlazada (`06-assets/brand/kroo-wordmark*.png`); símbolo OO de KROOPY.
- **Mascota:** Kroo, bolita lima con orejas y contorno tinta, definida en `kroo.avatar.json` (esfera 240×228 + dos orejas de 54).
  Se puede llevar a 3D fielmente.
- **Forma héroe:** la píldora negra de la isla con borde y halo lima.
- **Movimiento:** curvas `cubic-bezier(0.16, 1, 0.3, 1)` y muelles con rebote suave; nada brusco salvo los golpes rítmicos.
- **Sonido propio:** el aviso de KROO son tres notas en seno, 660 → 880 → 1320 Hz, separadas 180 ms (`kroo/src/focus.ts`).
  Será el logo sonoro del anuncio.

## 8. Referencias internas
Los vídeos de KROOPY de `motion/` (showreel de 60 s, dispositivos de 45 s, lanzamiento de 80 s) usan interfaz plana sobre tinta,
titulares grandes con punto lima y cierre con el logo. El anuncio de KROO mantiene ese ADN y sube un nivel: profundidad 3D, cámara,
luz, la mascota en 3D y diálogo con voz.

## 9. Cuidados
- No se inventan funciones, cifras ni testimonios. Los datos de las pantallas son de demostración (nombres ficticios como «Alex» o «Laura»)
  y la canción de la isla es inventada.
- Sin logos de terceros (WhatsApp, Spotify, YouTube…). Sus nombres solo aparecen donde la app los muestra como texto.
- No se usa «J.A.R.V.I.S.» (es una marca de Marvel) ni nada de Troko.
