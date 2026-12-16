# Música y sonido

## Música: «Ain't In LA» (ADÉLA), para uso personal
- **Uso personal:** el anuncio es para verlo tú y enseñarlo a tus amigos, sin subirlo a ninguna plataforma. Con esa condición se
  monta sobre la canción que elegiste.
  - «Which One» (JYT) se descartó: el archivo llegó vacío (4 bytes), tanto por el chat como en Drive.
- La canción está en `musica/ADELA - Ain't In LA.mp3` (Drive, 320 kbps). **No se sube al repositorio** (`.gitignore`): es música de terceros.
- **Si algún día quieres publicarlo** (YouTube, TikTok, Instagram, web):
  - la música va en una pista aparte (`stems/musica.wav`);
  - se cambia por una con licencia: Eleven Music, una original hecha aquí o una de biblioteca;
  - se vuelve a exportar sin tocar nada más.

### Análisis de la canción
- **Tempo y compás:** 139 BPM (138,95); un compás dura 1,727 s; el primer compás suena en 2,666 s.
- **Rejilla comprobada:** en los puntos de corte coincide con los golpes reales a unos 10 ms.
- **Volumen original:** −20 LUFS integrados, rango 11 LU, pico −7,3 dBTP.

**Estructura (compases):**

| Compases | Sección |
|---|---|
| 1–16 | Estrofa con bajo |
| 17–24 | Sección B con melodía |
| 25–31 | Pre-estribillo |
| 32–48 | Estribillo 1 |
| 49–56 | Estrofa 2 |
| 57–68 | Pre-estribillo 2 |
| 69–88 | Estribillo 2 |
| 89–98 | Puente, que acaba casi en silencio |
| 99–104 | Estribillo final; final en 182,3 s |

### Montaje de 90 s (`montar-musica.py` → `stems/musica.wav`)
Solo 2 cortes, siempre al principio de un compás. No hay clics en las uniones (comprobado).

| Anuncio | Canción | Qué pasa |
|---|---|---|
| 00:00.0–05.9 | — | Gancho: solo voz y efectos |
| 00:05.9 | compás 1 | Entra la canción con la revelación de KROO |
| 00:05.9–40.4 | compases 1–20 | Mañana, contenido, publicar, estudio |
| 00:40.4–52.5 | compases 25–31 | Pre-estribillo: baja con el aviso de las 16:20 y sube hasta el gym |
| 00:52.5–73.3 | compases 32–43 | Estribillo 1: gym, trackers, todo el día, móvil |
| 00:73.3–78.5 | compases 96–98 | Fin del puente, casi en silencio, bajo «Tú pones las ganas; yo me acuerdo del resto» |
| **00:78.45** | **compás 99** | **Estribillo final (clímax)**, justo al acabar esa frase; «Una palabra… y todo en orden» y el logo |
| 00:88.8–90.0 | final real | Cierre de la canción con fundido |

### Mezcla (`mezclar.py`)
- **Voz:** filtro de graves a 80 Hz y compresión suave.
- **Música:**
  - baja 11 dB cuando hay voz: empieza 80 ms antes de la palabra, baja en 60 ms y vuelve en 450 ms;
  - sube 2 dB en el estribillo final.
- **Volumen final:** −14 LUFS integrados, pico −1,6 dBTP, rango 4,5 LU. Se consigue con una subida exacta y un limitador suave, sin normalización dinámica.
- **Escucha v1** (voz + música, aún sin efectos): `09-renders/audio/KROO-anuncio-mezcla-v1.wav` y `.mp3`. No se sube a git.

```
python3 -I 05-music-and-sound/montar-musica.py "05-music-and-sound/musica/ADELA - Ain't In LA.mp3" 05-music-and-sound/stems/musica.wav
python3 -I 05-music-and-sound/mezclar.py 04-voiceover/kroo-anuncio-voz-master.wav 05-music-and-sound/stems/musica.wav 09-renders/audio/KROO-anuncio-mezcla-v1.wav
```

## Efectos (pendiente)
- Se crean aquí con código (síntesis en Python): avisos, tics, golpes, succión, obturador y el logo sonoro de KROO (660 → 880 → 1320 Hz).
  Sin muestras de terceros.
- Irán en su propia pista (`stems/efectos.wav`) y se sumarán en la mezcla.
- El gancho (0–5,9 s) los necesita, porque ahí todavía no hay canción.
