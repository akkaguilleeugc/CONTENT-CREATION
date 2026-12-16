# Entrega final · anuncio de KROO (90 s)

| Archivo | Formato |
|---|---|
| `KROO-anuncio-16x9-4K.mp4` | 16:9 · 3840×2160 · 30 fps · H.264 High · BT.709 · ~29 Mbit/s · AAC 48 kHz estéreo · 324 MB |
| `KROO-anuncio-9x16.mp4` | 9:16 · 1080×1920, recompuesto (no recortado) · 30 fps · H.264 High · BT.709 · ~9 Mbit/s · AAC 48 kHz · 103 MB |
| `KROO-anuncio-9x16-subtitulado.mp4` | Igual que el anterior, con los subtítulos dentro de la imagen (para verlo sin sonido en el móvil) |
| `KROO-anuncio-90s.srt` | Subtítulos: 23 frases, con los tiempos medidos en la voz |

Los vídeos no se suben al repositorio (`.gitignore`). Los de la mezcla v2 se guardan en `../09-renders/entregas-v2/`. La música es «Ain't In LA», de ADÉLA, **solo para uso personal**: no la subas a redes ni a ningún sitio público.

## Control de calidad (hecho)
- **Duración:** 90,000 s exactos en los tres; 2700 fotogramas; audio y vídeo empiezan y acaban a la vez.
- **Sonido (mezcla v3):** −14,1 LUFS integrados, pico real −1,6 dBTP, rango 4,5 LU; la voz queda 15,3 LU por encima de la música mientras se habla (13,5 LU contando también los efectos).
- **Imagen:** hojas de contacto de cada segundo de los dos formatos revisadas; nada se corta ni se pisa; en 9:16 los textos quedan por encima de y = 1480 (zona segura para la interfaz de las redes).
- **Tramos rehechos:** la revelación (5,0–13,0 s: Kroo flota encima del portátil sin tapar la isla ni la pantalla), la escena del móvil (posición del teléfono) y el reproductor (66,0–69,0 s, minuto de la canción) se volvieron a renderizar y se empalmaron; comprobado fotograma a fotograma, sin errores de decodificación.

## Qué hay que saber
- **Sin After Effects:** la animación es HTML/CSS/JS renderizada fotograma a fotograma (ver `../animacion/README.md`).
- **Nitidez:** la isla de KROO, los textos y los paneles redibujados son vectoriales; los paneles grandes son capturas de la app a 1×, así que en 4K se ven algo más suaves.
- **Música:** «Ain't In LA» (ADÉLA), en su parte más movida (estribillos y post-estribillos), 2,5 dB más alta que en la v2 y siempre por debajo del diálogo.
- **Reproductor de música:** muestra la canción que suena, sincronizada con el minuto real (2:20 a 67,8 s); la letra está desenfocada a propósito (no se ha copiado ni inventado).
- **Efectos de sonido y transiciones:** 125 sonidos sintetizados con código (sin bancos de terceros), en el fotograma exacto de cada cambio de escena, aviso de la isla, toque o golpe de música; siempre por debajo de la voz. Detalle en `../05-music-and-sound/README.md`.
- **Llamada a la acción:** «Pruébalo en kroopy.es» (se puede cambiar).
