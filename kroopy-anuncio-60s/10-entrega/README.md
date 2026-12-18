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

## Control de calidad (18 dic 2026)

- Duración exacta: 60,000 s y 1800 fotogramas en los tres vídeos.
- Sonoridad: −14,1 LUFS integrados, LRA 2,6 LU, pico −1,7 dBFS (medido sobre el AAC de los vídeos).
- Voz por encima de la música: 10 LU de mediana mientras se habla.
- Render repetible: dos renders 4K del mismo instante salen idénticos píxel a píxel. Los empalmes entre tramos caen en
  fotogramas clave y se comprobaron contra un render nuevo del mismo instante.
- Hojas de contacto cada 2,5 s de las dos versiones revisadas: los títulos y subtítulos de pantalla del vertical quedan
  dentro de las zonas seguras (arriba 220 px, abajo 420 px) y ningún plano 3D corta un texto.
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

## Antes de publicarlo

- **Música:** «Berlín» de K4OS es de terceros. Para usarlo como anuncio hace falta su licencia o cambiar la música
  (va en su propia pista).
- **Voz:** todas las frases usan la toma A; si alguna no te convence, se cambia a la B sin gastar créditos
  (`05-sonido/README.md`).
- **App:** en las capturas se ven dos cosas de KROOPY sin traducir: «of 6» en un contador y nombres de hábitos en inglés
  («Record content», «Read 20 pages», «Workout»). Son de la app, no del anuncio.
