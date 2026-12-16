# Música y sonido

## Música: «Which One» (JYT), para uso personal
- Decisión: el anuncio es **para uso personal** (verlo tú y enseñarlo a tus amigos, sin subirlo a ninguna plataforma). Con esa condición se
  monta sobre la canción que elegiste.
- La canción se guarda aquí como `musica/<nombre-original>` y **no se sube al repositorio** (`.gitignore`): es música de terceros.
- **Si algún día quieres publicarlo** (YouTube, TikTok, Instagram, web): la música va en una pista aparte (`stems/musica.wav`), así que se
  cambia por una con licencia (Eleven Music, una original hecha aquí o una de biblioteca) y se vuelve a exportar sin tocar nada más.
- El montaje se ajusta a su ritmo: compás, golpes y el clímax (≈01:15.5) caen en la música. Si dura más de 90 s, se edita en un punto
  musical (no se corta a lo bruto); si dura menos, se alarga con una sección repetida.
- La música baja sola bajo la voz de KROO (ducking) y la mezcla final va a −14 LUFS integrados, −1 dBTP.
- Estado (16 dic 2026): el archivo que llegó (por el chat y en Drive) **está vacío (4 bytes)**. Falta una copia que funcione.

## Efectos
Se crean aquí con código (síntesis en Python): avisos, tics, golpes, succión, obturador y el logo sonoro de KROO (660 → 880 → 1320 Hz).
Sin muestras de terceros.
