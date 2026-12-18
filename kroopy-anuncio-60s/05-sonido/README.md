# Sonido del anuncio de 60 s

Todo el audio sale de cuatro scripts. Los archivos de audio (`*.wav`, `*.mp3`) no van al repositorio: se regeneran.
Comandos desde `kroopy-anuncio-60s/`.

| Pista | Script | Resultado |
|---|---|---|
| Voz (GUILLE, narrador y KROO) | `voz/colocar.py` | `voz/voz-master.wav` + `voz/voz-master.tsv` |
| Música («Berlín», K4OS) | `montar-musica.py` | `musica/musica-60s.wav` |
| Efectos (sintetizados) | `efectos.py` | `efectos-60s.wav` |
| Mezcla | `mezclar.py` | `mezcla-60s.wav` y `stems/` |

```bash
python3 -I 05-sonido/voz/colocar.py 05-sonido/voz/originales AAAAAAAAAAAAAAAAAA 05-sonido/voz/voz-master.wav 05-sonido/voz/voz-master.tsv
python3 -I 05-sonido/montar-musica.py "05-sonido/musica/K4OS - Berlín.mp3" 05-sonido/musica/musica-60s.wav
python3 -I 07-produccion/animacion/preparar-datos.py        # tiempos de las palabras → datos.js y subtítulos
python3 -I 05-sonido/efectos.py 05-sonido/efectos-60s.wav
python3 -I 05-sonido/mezclar.py 05-sonido/voz/voz-master.wav 05-sonido/musica/musica-60s.wav 05-sonido/efectos-60s.wav \
        05-sonido/mezcla-60s.wav 05-sonido/stems
```

## La rejilla

Todo va al compás de «Berlín» (139,98 BPM, un compás = 1,71453 s). El compás 22 de la canción cae en el segundo 0,5 del
anuncio, y a partir de ahí `c(n, tiempo) = 0,5 + (n − 22) · 1,71453 + tiempo · 0,42863`. Los momentos clave:

| Segundo | Qué pasa |
|---|---|
| 0,50 | Empieza la canción (compás 22) y el tambor de palabras |
| 6,07 | Se rompe el tambor |
| 7,36 | Corte a blanco: el caos en tema Ice |
| 12,93 | «Hasta hoy.»: la música se calla y todo se congela |
| 14,22 | Vuelve la música (compás 30): sale KROOPY |
| 22,79 · 26,22 · 29,65 · 33,08 · 36,51 | Ideas · Content Studio · Calendario · Analítica · Hábitos |
| 39,94 | La isla de KROO |
| 45,94 · 46,79 · 47,65 · 48,51 | «Crea. Planifica. Publica. Crece.» |
| 51,94 | Corte seco: la música para |
| 53,66 | Entra el final de la canción (compás 113): «Todo en su sitio.» |
| 57,08 | Último golpe: kroopy.es |

El guion v2 y el storyboard se escribieron a 120 BPM; los tiempos que valen son estos (y los de `voz/voz-master.tsv`).

## Voz

- Voz **GUILLE** (la tuya) en ElevenLabs, modelo `eleven_v4`, para el narrador y para KROO. Indicaciones de tono
  cercanas y naturales (`[friendly]`, `[confident]`, `[upbeat]`…), sin susurros ni nada íntimo, para que no suene robótica
  ni sensual. El texto exacto enviado de cada frase está en `voz/sesiones.tsv`.
- 18 frases × 2 tomas (A y B), unos **780 créditos**. Los originales están en `voz/originales/` (fuera del repositorio),
  con la alineación palabra a palabra que da ElevenLabs en `voz/originales/palabras.json`.
- Se usan las **tomas A** de las 18 frases. Las comprobé por medida (duración, volumen, que la entonación se mueva), pero
  **no las he escuchado**. Para cambiar una frase a la toma B, cambia su letra en el segundo argumento de `colocar.py`
  (la posición 3 es la frase 3: `AABAAAAAAAAAAAAAAA`) y vuelve a lanzar los pasos siguientes.
- `colocar.py` pone la primera palabra de cada frase en su tiempo de la rejilla; las frases 1 y 15 se cortan palabra a
  palabra para que cada una caiga en su golpe. Cada frase se normaliza a −20 dB RMS. Salida a 48 kHz, 24 bits.

## Música

«Berlín» de K4OS, el MP3 que pusiste. Se usan los compases 22–51 (0,5–51,94 s) y el final de la canción desde el
compás 113 (53,66 s), con la música callada entre «Hasta hoy.» y el drop. Cortes 30 ms antes del tiempo con fundidos de
20 ms. Ver la cabecera de `montar-musica.py`.

**Derechos:** es una canción de terceros. Este montaje sirve para uso personal o para enseñarlo; para publicarlo como
anuncio hace falta la licencia de la canción (o cambiarla por una con derechos comerciales). Por eso la música va en su
propia pista (`stems/stem-musica.wav`): se puede cambiar sin tocar la voz ni los efectos.

## Efectos

158 sonidos sintetizados en `efectos.py` (nuestros, sin bancos de terceros), colocados en los mismos instantes que la
animación: el tambor y su carraca, el cristal que se rompe, el corte a blanco, cada tarjeta que encaja, las seis piezas de
KROOPY con notas que suben, el aire de cada cambio de función, los sonidos de cada interfaz, la campanita de KROO, el
tecleo, los checks, el remolino, un golpe por palabra en «Crea…», la subida y el corte seco.
La firma **«en su sitio»** (un clic y dos notas, mi y si) suena cuando algo queda ordenado: al encajar las tarjetas
(13,6 s), cuando la tarjeta se vuelve el icono (52,7 s) y en el último golpe (57,1 s).

Tras el pulido de la animación, los efectos se rehicieron con los mismos tiempos que la versión final: los tres saltos
de la tarjeta del estudio (con su aire justo antes de cada caída) y «✓ Publicado»; en analítica, los ticks del contador
y el trazo de la línea suenan a la vez y frenan con la cifra; las tarjetas de «qué te funciona»; la isla de KROO, que
suena cuando aparece (0,14 s antes del golpe); y el aire de la composición final, que empieza 0,3 s antes del cierre.
La música no se ha tocado.

## Mezcla

- La voz manda. La música, sin voz, queda 3,5 LU por debajo del volumen medio de la voz; bajo la voz baja 9 dB por
  encima de 200 Hz y 5 dB en los graves (el bombo se sigue notando). +2 dB en el clímax (45,6–51,9 s).
- Los efectos bajan 4 dB más mientras se habla.
- Resultado: −14 LUFS integrados, pico real −1,7 dBTP, 48 kHz / 24 bits. Mientras se habla, la voz queda de mediana
  10 LU por encima de la música.
- `stems/`: voz, música y efectos por separado, con la misma subida de volumen (sin el limitador final).
