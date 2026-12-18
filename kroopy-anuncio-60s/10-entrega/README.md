# Entrega · KROOPY «Todo en su sitio» (60 s)

Los vídeos y el audio no van al repositorio (pesan mucho y la canción es de terceros). Se regeneran con los scripts.

| Archivo | Qué es |
|---|---|
| `KROOPY-60s-16x9-4K.mp4` | Máster 16:9 · 3840×2160 · 30 fps · H.264 High (CRF 16, ~28 Mb/s) · BT.709 · AAC 320 kb/s 48 kHz |
| `KROOPY-60s-9x16.mp4` | Vertical recompuesto · 1080×1920 · 30 fps · H.264 High (~8 Mb/s) · AAC 320 kb/s |
| `KROOPY-60s-16x9-1080p.mp4` | Copia ligera del 16:9 para verlo o enviarlo (1920×1080, CRF 19) |
| `KROOPY-60s-mezcla.wav` | Mezcla final, 48 kHz / 24 bits |
| `KROOPY-60s.srt` | Subtítulos de las 18 frases (los textos grandes de pantalla ya siguen a la voz, por eso no van quemados) |

Las pistas separadas (voz, música, efectos) están en `05-sonido/stems/`.

## Repaso fino (18 dic 2026)

La música, la voz y el ritmo no se han tocado. Se corrigió la imagen (detalle en `07-produccion/animacion/README.md`,
apartado «Pulido»):

- Hábitos: las casillas y los ticks van dentro de su rejilla.
- Analítica: la línea mantiene el brillo de punta a punta y ya no atraviesa el portátil.
- Encuadre: ningún portátil ni móvil toca el borde sin querer; los títulos de las cinco funciones salen en el mismo sitio.
- Calendario: el móvil siempre delante del portátil, las tarjetas se posan en su celda y se lee «Día de grabación».
- Transiciones: las tarjetas que cruzan en cada cambio de función pasan siempre por delante, entran y salen enteras con
  una estela suave, y en los cruces en profundidad ya no tapan textos nítidos. «224,1K visualizaciones» sale completo.
- Vertical: la tarjeta del principio se convierte en el fondo claro sin halo, y en «Tu estudio de creador» las
  tarjetas suben por encima de la franja de abajo, donde TikTok y Reels ponen el texto y los botones.
- Pantallas de KROOPY recapturadas en español; efectos de sonido ajustados a los cortes nuevos.

## Control de calidad (18 dic 2026)

- Duración exacta: 60,000 s y 1800 fotogramas en los tres vídeos.
- Sonoridad: −14,2 LUFS integrados, LRA 2,7 LU, pico −1,7 dBFS (medido sobre el AAC de los tres vídeos).
- Voz por encima de la música: 10,2 LU de mediana mientras se habla (8,7 LU por encima de música + efectos).
- Render repetible: dos renders 4K del mismo instante salen idénticos píxel a píxel.
- Correcciones sin recodificar lo demás: cada tramo corregido se repintó (calentando desde el inicio de su trozo) y se
  empalmó en fotogramas clave por copia directa. Fuera de lo corregido, el tramo nuevo coincide con el anterior
  (diferencia media por debajo de 1 nivel de 255) y en los empalmes no hay saltos. Cada fotograma del vídeo final se
  comparó con su origen (tramo nuevo o vídeo anterior): 0 distintos en las dos versiones.
- Detector de fotogramas raros (saltos de brillo, fotogramas negros, congelados o sueltos): 0 sospechosos en las dos
  versiones. Los saltos más grandes son los cortes y destellos previstos (7,2, 14,2 y 51,9 s).
- Textos (`07-produccion/animacion/revisar-textos.cjs`, cada 0,25 s en las dos versiones): ningún título ni texto
  cortado o fuera del encuadre. En el vertical, todo lo que se lee queda dentro de las zonas seguras (arriba 220 px,
  abajo 420 px), salvo una tarjeta de analítica que entra 3 px. Aparte, solo señala el móvil que entra desde abajo, que
  es a propósito.
- Hojas de contacto cada 2 s de las dos versiones y tiras fotograma a fotograma de los cinco cruces de tarjetas,
  revisadas.
- Revisado por medida y por fotogramas: **no he podido escuchar ni ver el vídeo en movimiento**.

## Montaje

Desde `kroopy-anuncio-60s/`, después de generar el audio (`05-sonido/README.md`) y el vídeo
(`07-produccion/animacion/README.md`):

```bash
ffmpeg -i h.mp4 -i 05-sonido/mezcla-60s.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 320k -ar 48000 \
       -movflags +faststart 10-entrega/KROOPY-60s-16x9-4K.mp4
ffmpeg -i v.mp4 -i 05-sonido/mezcla-60s.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 320k -ar 48000 \
       -movflags +faststart 10-entrega/KROOPY-60s-9x16.mp4
ffmpeg -i 10-entrega/KROOPY-60s-16x9-4K.mp4 -vf scale=1920:1080:flags=lanczos -c:v libx264 -preset slow -crf 19 \
       -pix_fmt yuv420p -c:a copy -movflags +faststart 10-entrega/KROOPY-60s-16x9-1080p.mp4
```

Para corregir solo unos segundos sin repintar todo, ver «Detalles del render» en `07-produccion/animacion/README.md`.

## Antes de publicarlo

- **Música:** «Berlín» de K4OS es de terceros. Para usarlo como anuncio hace falta su licencia o cambiar la música
  (va en su propia pista).
- **Voz:** todas las frases usan la toma A; si alguna no te convence, se cambia a la B sin gastar créditos
  (`05-sonido/README.md`).
- **App:** en el anuncio no se lee ningún texto en inglés: el script de capturas (`06-assets/capturar-pantallas.cjs`)
  los corrige al hacer las fotos. En la propia app de KROOPY siguen así:
  - «of 6» bajo los anillos de Progreso semanal (`src/pages/Overview.tsx:459`; también la etiqueta accesible de la
    línea 453).
  - «creating» bajo las horas de la semana en Inicio (`src/pages/Overview.tsx:476`; `src/i18n/es.json` ya tiene
    «creando»). Es el único que no corrige la captura: en el anuncio solo asoma, cortado e ilegible, en el borde del
    portátil del remolino.
  - «+N more» en el calendario (`src/pages/Calendar.tsx:400`).
  - La prioridad de las tareas en inglés (`src/components/ui.tsx:351` y `357`).
  - «Día De Grabación»: el subtítulo de la agenda pone en mayúscula cada palabra (`src/pages/Calendar.tsx:459`).
