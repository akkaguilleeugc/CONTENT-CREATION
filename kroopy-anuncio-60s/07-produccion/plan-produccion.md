# Plan de producción v2 · KROOPY «Todo en su sitio»

## Con qué se hace (y qué no)
Este entorno es un contenedor Linux en la nube: **no tiene After Effects, Cinema 4D ni GPU**. Lo digo claro para que sepas cómo se hace la
imagen y qué recibes.

| Pide el encargo | Cómo lo hago aquí |
|---|---|
| Animación por fotogramas clave, editor de gráficas, curvas propias | Una **línea de tiempo en código** (HTML/CSS/JS) con curvas Bézier y muelles por propiedad, la misma técnica del anuncio de KROO. Cada valor y cada clave se pueden editar en un solo archivo. |
| 3D (móvil realista, tarjetas de cristal, montaje isométrico, cámaras) | **three.js (WebGL)**: materiales físicos, reflejos con mapa de entorno, sombras, profundidad de campo, brillo, cámara 3D con lente de 50 mm. El móvil se modela por código (marco de aluminio, cristal, cámara) con las pantallas reales de KROOPY. |
| Desenfoque de movimiento | Real: cada fotograma mezcla varios subfotogramas (acumulación), no un filtro. |
| Partículas, luz, cristal líquido, máscaras animadas | Sistemas propios en WebGL y Canvas (partículas, tarjetas con física y estela, barridos líquidos, máscaras). |
| Render | Fotograma a fotograma en Chromium sin pantalla, a **3840×2160** y **1080×1920**, 30 fps; después **ffmpeg** (H.264 High, MP4). |
| Proyecto editable de After Effects | **No puedo crear un .aep real** sin After Effects. Opciones: (a) el **proyecto en código** (regenera todo); (b) **pases por capas** (fondo, 3D, interfaz, tipografía, efectos) en secuencias PNG con transparencia para montarlos en AE; (c) un **script .jsx** que reconstruye en AE las composiciones de tipografía y las claves (sin probar, porque aquí no hay AE). |
| Proyecto de Blender o Cinema 4D | Entrego los modelos en **.glb** (móvil, portátil, tarjeta de cristal, icono 3D), que se abren en Blender y Cinema 4D. No renderizo en Blender: sin GPU, 3.600 fotogramas a 4K tardarían días. |

## Fases y aprobaciones
| Fase | Qué | Espera tu aprobación |
|---|---|---|
| 1–5 | Análisis, dirección, guion, storyboard y este plan (**esta propuesta**) | **Sí: ahora** |
| 6 | Elegir el narrador: escuchas las muestras gratuitas de las voces candidatas (y, si quieres, una frase de prueba con cada una, ~25 créditos por voz) | Sí: eliges la voz |
| 7 | Generar la voz (~900 créditos) y la música (~3.410) | Sí: confirmas el gasto antes |
| 8 | Animación, 3D y composiciones (primero un **montaje de prueba a baja resolución** con la voz y la música) | Sí: revisas el montaje de prueba |
| 9 | Ajuste fino, sincronización y mezcla | — |
| 10 | Render final 16:9 4K y 9:16 | — |
| 11 | Control de calidad de los dos vídeos y entrega de todo | Revisión final |

## Entregables (carpeta `kroopy-anuncio-60s/`)
```
01-analisis/        análisis de referencias y de la identidad
02-direccion/       dirección creativa
03-guion/           guion con tiempos y dirección de voz
04-storyboard/      storyboard + fotogramas clave 16:9 y 9:16
05-sonido/          plan de sonido, voz (tomas y máster), música, efectos, pistas y mezcla
06-assets/          pantallas reales, logo, mascota, tipografías, modelos .glb
07-produccion/      este plan; el proyecto de animación en código y cómo regenerarlo
08-capas/           (opcional) pases por capas para After Effects
10-entrega/         KROOPY-60s-16x9-4K.mp4, KROOPY-60s-9x16.mp4, subtítulos .srt, pistas de audio
propuesta/          esta propuesta en PDF
```
Los vídeos, el audio y los PDF **no se suben al repositorio**: se quedan en la carpeta. El código, los documentos y los fotogramas del storyboard sí.

## Especificaciones de salida
| | Horizontal | Vertical |
|---|---|---|
| Resolución | 3840×2160 (16:9) | 1080×1920 (9:16); si quieres, también 2160×3840 |
| Fotogramas | 30 fps | 30 fps |
| Vídeo | H.264 High, 4:2:0, ~45 Mb/s | H.264 High, 4:2:0, ~16 Mb/s |
| Audio | AAC 320 kb/s, 48 kHz, −14 LUFS, −1 dBTP | igual |
| Duración | 60,0 s | 60,0 s |

## Tiempos aproximados (de trabajo, no tuyos)
Montaje de prueba: después de la voz y la música. Render final: varias horas por formato (el 3D por software y el desenfoque de movimiento
real son lentos), sin intervención tuya.

## Lo que no hago
- No invento funciones: todo lo que sale existe en KROOPY hoy y se ve con sus pantallas reales.
- No uso logos de otras apps (en el problema, las «otras apps» son genéricas: notas, hoja de cálculo, carpeta).
- No gasto créditos sin tu confirmación ni toco archivos de la app.
