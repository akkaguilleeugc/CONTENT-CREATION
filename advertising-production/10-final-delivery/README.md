# Entrega final · anuncio de KROO (90 s)

| Archivo | Formato |
|---|---|
| `KROO-anuncio-16x9-4K.mp4` | 16:9 · 3840×2160 · 30 fps · H.264 High · BT.709 · ~29 Mbit/s · AAC 48 kHz estéreo · 310 MB |
| `KROO-anuncio-9x16.mp4` | 9:16 · 1080×1920, recompuesto (no recortado) · 30 fps · H.264 High · BT.709 · ~9 Mbit/s · AAC 48 kHz · 99 MB |
| `KROO-anuncio-9x16-subtitulado.mp4` | Igual que el anterior, con los subtítulos dentro de la imagen (para verlo sin sonido en el móvil) |
| `KROO-anuncio-90s.srt` | Subtítulos: 23 frases, con los tiempos medidos en la voz |

Los vídeos no se suben al repositorio (`.gitignore`). La música es «Ain't In LA», de ADÉLA, **solo para uso personal**: no la subas a redes ni a ningún sitio público.

## Control de calidad (hecho)
- **Duración:** 90,000 s exactos en los tres; 2700 fotogramas; audio y vídeo empiezan y acaban a la vez.
- **Sonido:** −14,0 LUFS integrados, pico real −1,6 dBTP, rango 5,4 LU (mezcla v2: la voz 17,5 LU por encima de la música mientras se habla).
- **Imagen:** hojas de contacto de cada segundo de los dos formatos revisadas; nada se corta ni se pisa; en 9:16 los textos quedan por encima de y = 1480 (zona segura para la interfaz de las redes).
- **Escena del móvil (68,9–71,7 s):** se volvió a renderizar tras corregir la posición del teléfono; el empalme se comprobó fotograma a fotograma (sin errores de decodificación).

## Qué hay que saber
- **Sin After Effects:** la animación es HTML/CSS/JS renderizada fotograma a fotograma (ver `../animacion/README.md`).
- **Nitidez:** la isla de KROO, los textos y los paneles redibujados son vectoriales; los paneles grandes son capturas de la app a 1×, así que en 4K se ven algo más suaves.
- **Reproductor de música:** muestra la canción que suena («Ain't In LA», ADÉLA), sincronizada; la letra está desenfocada a propósito (no se ha copiado ni inventado).
- **Sin efectos de sonido añadidos:** solo voz y música.
- **Llamada a la acción:** «Pruébalo en kroopy.es» (se puede cambiar).
