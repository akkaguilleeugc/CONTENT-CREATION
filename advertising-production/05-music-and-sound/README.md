# Música y sonido

## Música: «Ain't In LA» (ADÉLA), para uso personal
- **Uso personal:** el anuncio es para verlo tú y enseñarlo a tus amigos, sin subirlo a ninguna plataforma. Con esa condición se
  monta sobre la canción que elegiste.
  - «Which One» (JYT) se descartó: el archivo llegó vacío (4 bytes), tanto por el chat como en Drive.
- **Archivo en uso (desde la mezcla v2):** `musica/ADELA - Ain't In LA (VEVO).mp3`, el que enviaste por el chat (320 kbps, 219 s).
  El primero, `musica/ADELA - Ain't In LA.mp3` (Drive), se guarda para poder repetir la mezcla v1.
  **Ninguno se sube al repositorio** (`.gitignore`): es música de terceros.
- **Si algún día quieres publicarlo** (YouTube, TikTok, Instagram, web):
  - la música va en una pista aparte (`stems/musica-vevo.wav`);
  - se cambia por una con licencia: Eleven Music, una original hecha aquí o una de biblioteca;
  - se vuelve a exportar sin tocar nada más.

### Análisis del archivo VEVO
- Es la misma grabación que el de Drive (alineadas al milisegundo), pero **otra mezcla**: mucho más fuerte (−11,3 LUFS frente a −20),
  con bajo y batería casi todo el rato y menos contrastes (rango 6 LU). Por eso tiene su propia rejilla y su propio plan de cortes.
- **Tempo y compás:** 139,00 BPM; un compás dura 1,727 s; el compás 1 suena en 2,695 s. Los golpes reales caen entre 10 y 30 ms
  después de la rejilla, así que cada corte entra justo antes del golpe.
- Después del final de la canción (182,3 s) el archivo trae casi 40 s más de otra cosa; el montaje no llega ahí.

**Estructura (compases):**

| Compases | Sección |
|---|---|
| 1–16 | Estrofa |
| 17–30 | Sección B |
| 31–32 | Se van el bajo y el bombo (antes del estribillo) |
| 33–48 | Estribillo 1 |
| 49–56 | Post-estribillo |
| 57–70 | Estrofa 2 y sección B |
| 71–72 | Se van el bajo y el bombo |
| 73–88 | Estribillo 2 |
| 89–96 | Post-estribillo |
| 97–104 | Final sin batería; acaba en 182,3 s |

### Montaje de 90 s (`montar-musica.py` → `stems/musica-vevo.wav`)
3 cortes, siempre al principio de un compás y respetando los pares de compases. Sin clics en las uniones (comprobado con los agudos
por encima de 9 kHz: quedan dentro de lo normal de la canción).

| Anuncio | Canción | Qué pasa |
|---|---|---|
| 00:00.0–05.9 | — | Gancho: solo voz (y efectos) |
| 00:05.9 | compás 1 | Entra la canción con «Soy KROO» |
| 00:05.9–40.4 | compases 1–20 | Mañana, idea, guion, subtítulos, modo estudio |
| 00:40.4–54.3 | compases 25–32 | «Vale, vale», la factura, Tu PC; en 31–32 se quedan sin bajo |
| 00:54.3–68.1 | compases 33–40 | **Estribillo 1**: gym, hábitos, mensajes y música |
| 00:68.1–75.0 | compases 67–70 | Más calma: el móvil y «¿qué tal la semana?» |
| 00:75.0–78.4 | compases 71–72 | Sin bajo: «Tú pones las ganas; yo me acuerdo del resto» |
| **00:78.42** | **compás 73** | **Estribillo 2 (clímax)** justo al acabar esa frase: «Una palabra… y todo en orden» y el logo |
| 00:85.3–88.8 | compases 103–104 | Final real de la canción; su cola llega al 90,0 |

```
python3 -I 05-music-and-sound/montar-musica.py "05-music-and-sound/musica/ADELA - Ain't In LA (VEVO).mp3" 05-music-and-sound/stems/musica-vevo.wav vevo
```

### Mezcla v2 (`mezclar.py`, perfil `v2`)
Pediste la música más baja para que el diálogo sobresalga, pero que se siga notando la canción.
- **Voz:** filtro de graves a 80 Hz y compresión suave (igual que en la v1).
- **Música:**
  - su nivel se calcula respecto al de la voz (sirve con cualquier archivo): sin voz queda 9 LU por debajo;
  - bajo la voz, lo que está por encima de 200 Hz baja 11 dB y el bajo y el bombo solo 6 dB: la voz queda limpia y el ritmo se sigue notando;
  - empieza a bajar 100 ms antes de la palabra y **no vuelve a subir en las pausas de menos de 0,7 s**
    (en la v1 subía en cada pausa del diálogo y por eso parecía tan alta);
  - en el estribillo 2 (78,42 s) sube 3 dB, para el logo.
- **Medido (volumen como lo oye la gente, ventanas de 400 ms):**

| | v1 | v2 |
|---|---|---|
| Voz por encima de la música mientras se habla (mediana) | 11,4 LU | **17,5 LU** |
| Música en las pausas, por debajo de la voz | 1,7 LU | **10,7 LU** |
| Música en el logo (81,4–88,8 s), respecto a la voz | 4,0 LU **por encima** | **6,5 LU por debajo** |

- **Volumen final:** −14,0 LUFS integrados, pico −1,6 dBTP (MP3: −1,5), rango 5,4 LU. El limitador solo toca el 0,3 % del tiempo.
- **Escucha v2** (voz + música, aún sin efectos): `09-renders/audio/KROO-anuncio-mezcla-v2.wav` y `.mp3`. No se sube a git.

```
python3 -I 05-music-and-sound/mezclar.py 04-voiceover/kroo-anuncio-voz-master.wav 05-music-and-sound/stems/musica-vevo.wav 09-renders/audio/KROO-anuncio-mezcla-v2.wav
```

### Versiones anteriores (se pueden repetir igual, comprobado byte a byte)
- **Mezcla v1:** archivo de Drive, plan `drive` (compases 1–20, 25–43 y 96–final, clímax en el compás 99 a 78,45 s), perfil `v1`
  (música a −3 dB, baja 11 dB bajo la voz y vuelve en 450 ms).

```
python3 -I 05-music-and-sound/montar-musica.py "05-music-and-sound/musica/ADELA - Ain't In LA.mp3" 05-music-and-sound/stems/musica.wav drive
python3 -I 05-music-and-sound/mezclar.py 04-voiceover/kroo-anuncio-voz-master.wav 05-music-and-sound/stems/musica.wav 09-renders/audio/KROO-anuncio-mezcla-v1.wav v1
```

## Efectos (pendiente)
- Se crean aquí con código (síntesis en Python): avisos, tics, golpes, succión, obturador y el logo sonoro de KROO (660 → 880 → 1320 Hz).
  Sin muestras de terceros.
- Irán en su propia pista (`stems/efectos.wav`) y se sumarán en la mezcla.
- El gancho (0–5,9 s) los necesita, porque ahí todavía no hay canción.
