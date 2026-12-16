# Animación del anuncio (90 s)

La imagen del anuncio está hecha en **HTML, CSS y JavaScript** y se renderiza fotograma a fotograma con Chromium (Playwright) y ffmpeg.
**No se ha usado After Effects** (no está disponible en esta sesión); lo que sería la composición de After Effects es `anuncio.html`.

| Archivo | Qué hace |
|---|---|
| `preparar-datos.py` | Lee la voz master y escribe `datos.js` (frases, quién habla, nivel de voz por fotograma, compases de la canción) y los subtítulos `../10-final-delivery/KROO-anuncio-90s.srt` |
| `anuncio.html` | La composición: 14 escenas, la isla de KROO y la línea de tiempo. `?f=h` es 16:9 y `?f=v` es 9:16 (recompuesto, no recortado). `window.render(t)` pinta el instante `t` |
| `fotogramas-prueba.cjs` | Saca fotogramas sueltos en JPG para revisar sin renderizar todo |
| `render.cjs` | Renderiza los 2700 fotogramas (30 fps) y los codifica en H.264; admite tramos para repartir el trabajo |
| `subtitulos-ass.py` → `subtitulos-9x16.ass` | Los subtítulos con estilo para quemarlos en el vídeo vertical |

## Cómo se hace

- **La isla de KROO** está redibujada en vectores a partir del código de la app (`kroo/src/pages/Island.tsx` y `styles/island.css`): sus estados, los colores y el halo. Por eso sale nítida en 4K.
- **Los paneles grandes** son capturas reales de la app (`06-assets/screens`) con datos de demostración. Están a 1×, así que en 4K se ven algo menos nítidas que la isla y los textos. Se pueden volver a capturar a 3× si hace falta.
- **Sincronía:** cada frase aparece palabra a palabra con los tiempos medidos en la voz master; las barras de la isla siguen el nivel real de la voz; los golpes de imagen caen en los compases de la canción (139 BPM).
- **El reproductor de música** de la escena «Tus mensajes y tu música» muestra la misma canción que suena de fondo: «Ain't In LA», de ADÉLA, con el tiempo y la barra de progreso sincronizados con lo que suena. La letra aparece como líneas desenfocadas: no se ha copiado ni inventado ninguna letra. «Spotify» sale solo como texto, sin logo, y la portada es un degradado genérico (no la portada oficial).
- **Llamada a la acción:** «Pruébalo en kroopy.es». Se cambia en la escena 14 de `anuncio.html`.

## Regenerar

Desde `advertising-production/`, con Playwright (Chromium) y ffmpeg:

```bash
python3 -I animacion/preparar-datos.py                       # datos.js + subtítulos
node animacion/fotogramas-prueba.cjs h /tmp/prueba 12.5 54.3  # fotogramas sueltos

# 16:9 en 4K (unos 2 s por fotograma: en tres tramos a la vez)
for i in 0 1 2; do node animacion/render.cjs h 09-renders/horizontal/tramos/h-$i.mp4 $((i*900)) $(((i+1)*900)) & done; wait
printf "file 'h-%s.mp4'\n" 0 1 2 > 09-renders/horizontal/tramos/lista.txt
ffmpeg -f concat -safe 0 -i 09-renders/horizontal/tramos/lista.txt -c copy 09-renders/horizontal/KROO-anuncio-16x9-video.mp4

# 9:16
node animacion/render.cjs v 09-renders/vertical/KROO-anuncio-9x16-video.mp4

# unir con la mezcla v2 (ya está a −14 LUFS: no se vuelve a normalizar)
ffmpeg -i 09-renders/horizontal/KROO-anuncio-16x9-video.mp4 -i 09-renders/audio/KROO-anuncio-mezcla-v2.wav \
  -map 0:v -map 1:a -c:v copy -c:a aac -b:a 320k -ar 48000 -movflags +faststart 10-final-delivery/KROO-anuncio-16x9-4K.mp4
```

Para la versión vertical con subtítulos:

```bash
python3 -I animacion/subtitulos-ass.py
ffmpeg -i 09-renders/vertical/KROO-anuncio-9x16-video.mp4 -i 10-final-delivery/KROO-anuncio-9x16.mp4 -map 0:v -map 1:a \
  -vf subtitles=animacion/subtitulos-9x16.ass -c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p -c:a copy -movflags +faststart \
  10-final-delivery/KROO-anuncio-9x16-subtitulado.mp4
```

**Cambiar solo un trozo:** hay un fotograma clave cada segundo (cada 30 fotogramas), así que se puede volver a renderizar
un tramo que empiece y acabe en múltiplos de 30 (`render.cjs h tramo.mp4 2040 2160`), partir el vídeo completo en esos
fotogramas con `ffmpeg -c copy -f segment -segment_frames 2040,2160` y volver a unirlo con `-f concat -c copy`.

`datos.js` se genera y no hace falta editarlo a mano (se guarda en el repositorio para que la composición funcione sin el audio).
