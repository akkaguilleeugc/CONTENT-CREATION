# Plan técnico de producción

## Herramientas: lo que hay y lo que no
| Pedido | ¿Disponible aquí? | Qué se hace en su lugar |
|---|---|---|
| **Adobe After Effects** | **No.** Esta sesión corre en Linux en la nube y tu PC con Windows no se puede conectar a ella (comprobado: tu cuenta no lo permite desde una sesión en la nube) | La animación y composición se hacen **en código**: escenas HTML/CSS + WebGL (Three.js) con una línea de tiempo exacta, renderizadas fotograma a fotograma en Chromium y codificadas con ffmpeg. Es el mismo sistema con el que se hicieron los vídeos de KROOPY de `motion/`. **No diré que algo se ha hecho en After Effects si no es así.** |
| Proyecto editable de After Effects | Solo como script, sin probar | Opcional: un script `.jsx` (API oficial de scripting de AE) que monta en tu After Effects un proyecto con las capas renderizadas por separado (con transparencia), los textos como capas de texto editables, cámara y marcadores de voz. No puedo ejecutarlo aquí: la primera vez puede necesitar algún ajuste. |
| **Blender** | **Sí:** Blender 5.3 como módulo de Python (`bpy`), sin pantalla, render Cycles por CPU (4 núcleos) | Kroo en 3D (a partir de su definición real), el portátil y el móvil genéricos con las pantallas reales como textura, luz de estudio, reflejos y suelo brillante. El render por CPU es lento: Blender solo para los planos héroe; el resto, WebGL. Se entregan los `.blend`. |
| Cinema 4D | No | Blender. |
| Premiere Pro | No | Montaje, color y codificación con ffmpeg; proyecto de montaje como lista de cortes + scripts. |
| Audio profesional | Python (síntesis y procesado) + ffmpeg | Ecualización, compresión, la música baja sola bajo la voz, sonoridad final −14 LUFS integrados y −1 dBTP (lo que piden YouTube, TikTok e Instagram). |
| Voz | ElevenLabs con **tu** cuenta | Ver `04-voiceover/README.md`. |
| Ver el vídeo entero | No puedo verlo en tiempo real | Reviso fotogramas cada 0,5 s y hojas de contacto, la sincronía de voz e imagen con marcadores, la sonoridad y los picos, y la codificación con ffprobe. Te paso un corte de revisión antes del final para que lo veas tú. |

## Música (decisión tuya)
- **A. Original, compuesta aquí con código** (como `motion/soundtrack.py`). Gratis, 100 % tuya, cero problemas de derechos. Sincronización perfecta.
  Calidad buena en electrónica minimalista; menos rica que una producción de estudio.
- **B. Eleven Music (ElevenLabs).** Más rica y musical. Necesita el **conector completo** de ElevenLabs (el actual no hace música),
  gasta créditos y hay que confirmar en las condiciones de tu plan que permite uso comercial.
- **C. Una pista con licencia que ya tengas** (Artlist, Epidemic…), con su licencia comercial.

Recomendación: **B** si añades el conector completo y tu plan lo permite; si no, **A**. Los efectos de sonido se crean aquí en cualquier caso.

## Especificaciones de entrega
| | Versión A · horizontal | Versión B · vertical |
|---|---|---|
| Resolución | 3840 × 2160 (16:9) | 1080 × 1920 (9:16) |
| Fotogramas | 30 fps, 60,0 s (1.800) | 30 fps, 60,0 s (1.800) |
| Vídeo | H.264 High, 2 pasadas, ~50 Mbit/s, yuv420p, BT.709 | H.264 High, 2 pasadas, ~20 Mbit/s, yuv420p, BT.709 |
| Audio | AAC 48 kHz 320 kbit/s estéreo, −14 LUFS, −1 dBTP | Igual |
| Contenedor | MP4 con *faststart* | MP4 con *faststart* |
| Extras | Subtítulos `.srt` (la gente ve muchos anuncios sin sonido) | `.srt` + versión con subtítulos quemados |

## Pasos después de tu aprobación
1. **ElevenLabs:** conectas tu cuenta → te enseño las voces de tu cuenta con sus muestras → KROO usa la misma voz que tu app y eliges la de la persona → prueba corta → me confirmas el gasto.
2. **Voz final** por frases (para sincronizar mejor), en la mejor calidad de tu plan; se guardan los originales y un máster.
3. **Animatic:** una primera versión en baja resolución con la voz y la música provisional, para aprobar ritmo y planos.
4. **Capturas reales a 3×** de KROO con datos de demostración que cuadren con el guion.
5. **3D** en Blender (Kroo, portátil, móvil) y escenas en HTML/WebGL.
6. **Música, sonido y mezcla.**
7. **Render** 4K horizontal y 1080×1920 vertical, control de calidad y entrega.

## Organización
```
advertising-production/
  01-research/        qué es KROO, identidad y referencias
  02-storyboard/      storyboard, fotogramas clave y su fuente editable
  03-script/          guion por versiones
  04-voiceover/       voces de ElevenLabs: originales por frase + máster
  05-music-and-sound/ música, efectos y mezcla (fuentes + audio)
  06-assets/          marca, tipografías, mascota y capturas reales
  07-after-effects/   script .jsx para montar el proyecto en tu AE (si lo quieres)
  08-3d-assets/       escenas .blend y texturas
  09-renders/         renders intermedios (horizontal / vertical)
  10-final-delivery/  los dos MP4 finales, subtítulos y documentación
```
Los vídeos y audios pesados no se suben al repositorio (`.gitignore`); te los envío como archivos.
