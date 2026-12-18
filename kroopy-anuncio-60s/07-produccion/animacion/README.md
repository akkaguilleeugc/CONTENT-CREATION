# Animación del anuncio de 60 s

`anuncio.html` es la composición entera: una página que pinta cualquier instante con `window.render(t)`. No hay reloj ni
animaciones CSS: el fotograma n es siempre `render(n / 30)`, y por eso se puede renderizar en trozos y en paralelo.
`?f=h` es la versión 16:9 y `?f=v` la 9:16 (recompuesta: otra composición, no un recorte).

| Archivo | Para qué |
|---|---|
| `anuncio.html` | La animación (HTML + CSS 3D + un lienzo para las partículas) |
| `datos.js` | Generado por `preparar-datos.py`: tiempos de cada palabra, nivel de la voz por fotograma, golpes de la canción |
| `preparar-datos.py` | Lee `05-sonido/voz/voz-master.tsv` y escribe `datos.js` y los subtítulos `10-entrega/KROOPY-60s.srt` |
| `fotogramas-prueba.cjs` | Saca fotogramas sueltos para revisar sin renderizar todo |
| `render.cjs` | Render fotograma a fotograma con Chromium sin ventana → ffmpeg (H.264) |
| `revisar-textos.cjs` | Recorre el anuncio y avisa de títulos cortados con «…» y de textos que se salen del encuadre |
| `revisar-bordes.cjs` | Avisa de dispositivos, imágenes y pastillas que se salen del encuadre o se quedan pegados a un borde |

Comandos desde `kroopy-anuncio-60s/` (Playwright instalado globalmente):

```bash
python3 -I 07-produccion/animacion/preparar-datos.py
NODE_PATH=$(npm root -g) node 07-produccion/animacion/fotogramas-prueba.cjs h /tmp/pruebas 14.5 29.5 53.2
# 4K en tres trozos a la vez (fotogramas 0–599, 600–1199, 1200–1799) y luego se unen sin recodificar
for k in 0 1 2; do NODE_PATH=$(npm root -g) node 07-produccion/animacion/render.cjs h /tmp/h-$k.mp4 $((k*600)) $((k*600+600)) & done; wait
printf "file '/tmp/h-%s.mp4'\n" 0 1 2 > /tmp/lista.txt && ffmpeg -f concat -safe 0 -i /tmp/lista.txt -c copy /tmp/h.mp4
NODE_PATH=$(npm root -g) node 07-produccion/animacion/render.cjs v /tmp/v.mp4
```

Después se une el audio (ver `10-entrega/README.md`).

## Cómo está hecha

- **Seis escenas** sobre la rejilla de «Berlín» (`c(compás, tiempo)`) y las palabras de la voz (`wt(frase, palabra)`):
  tambor de palabras que se rompe → caos en tema Ice y «Hasta hoy.» → las tarjetas montan KROOPY → cinco funciones (dos
  compases cada una) → KROO ordena el día y el remolino «Crea. Planifica. Publica. Crece.» → la tarjeta se vuelve el icono
  y el cierre «Todo en su sitio.».
- **3D con CSS** (perspectiva y `preserve-3d`), no con three.js. Cada escena pone su contenido 3D en una capa propia y los
  títulos en una capa plana encima, para que los planos inclinados no corten el texto.
- **Desenfoque de movimiento simulado**: copias fantasma que siguen al objeto unos milisegundos por detrás y una estela
  según la velocidad. No es acumulación real de subfotogramas.
- Curva de la marca `cubic-bezier(.16,1,.3,1)`, muelles con rebote para lo que aterriza, grano que cambia cada fotograma.
- Las pantallas son capturas reales de KROOPY (`06-assets/screens/`) con datos de ejemplo («Alex»).

## Pulido (revisión fotograma a fotograma, 18 dic 2026)

Se revisaron las dos versiones fotograma a fotograma (hojas de contacto cada 0,25 s, y cada 0,1 s en las transiciones) y
con los dos revisores automáticos. Lo que se corrigió:

- **Hábitos:** las casillas van dentro de su celda (antes se salían de la rejilla).
- **Analítica:** la línea ya no atraviesa el portátil ni pierde el brillo a mitad: va en la capa plana, mide lo mismo que
  la cifra y crece a la vez que ella. El portátil es más pequeño y queda detrás de las tarjetas, entero dentro del encuadre.
- **Recortes:** ningún portátil toca ya el borde (estudio, calendario y analítica, en las dos versiones): antes la base del
  calendario rozaba el borde de abajo, la de analítica se salía por la derecha y en 9:16 se salían por los lados. En el
  calendario 16:9 el móvil tapa con claridad el canto del portátil (antes coincidían justo). En el remolino el portátil
  sangra a propósito por la esquina (antes su canto caía justo en el borde y parecía un error).
- **Calendario:** las tarjetas se posan en sus celdas (16:9, en el portátil; 9:16, dentro del móvil, en la columna del
  jueves), con su anillo centrado.
- **Estudio:** en 9:16 la tarjeta acaba centrada bajo «Publicado» con el mismo margen que el título.
- **Escena 2:** posiciones fijas y tarjetas opacas; en 9:16 «Hasta hoy.» ya no cae encima de las tarjetas, y las que
  bajan a la columna pasan desenfocadas por detrás del título (como un cambio de foco) para que se lea limpio.
- **KROO:** las cuatro tareas llegan desde posiciones fijas repartidas (antes eran aleatorias: tapaban a Kroo y se pisaban).
- **Transiciones:** salida de la escena 3, zooms centrados, estela desde el objeto, destello radial en el corte, la
  tarjeta pasa a icono sin salto, el logotipo vertical sube desde su línea base.
- **Títulos:** misma posición en las cinco funciones; la viñeta ya no los oscurece.
- **Cierre 16:9:** el móvil deja a la derecha el mismo aire que el texto a la izquierda.
- **Pantallas:** recapturadas de la app en español, con datos de ejemplo limpios («Alex»).

Lo que los revisores aún señalan y se deja así a propósito: el móvil que entra desde abajo (17 s y cierre), y el portátil
y el móvil del remolino, que sangran por las esquinas mientras giran las tarjetas.

## Detalles del render

- 16:9 se pinta a 1920×1080 CSS con escala 2 → 3840×2160. 9:16 a 1080×1920 con escala 1.
- Chromium se lanza con más memoria de teselas (`--force-gpu-mem-available-mb`): con el límite por defecto, en las escenas
  con muchas capas 3D dejaba franjas sin pintar y el resultado cambiaba de una ejecución a otra. Con el ajuste, dos
  renders 4K del mismo instante salen idénticos píxel a píxel.
- Antes de cada captura se esperan dos `requestAnimationFrame`, para que el fotograma esté pintado entero.
- H.264 High, BT.709, yuv420p, CRF 16, un fotograma clave por segundo (los trozos se pueden unir sin recodificar).
- En esta máquina (4 núcleos) el 4K tardó unos 40 min con los tres trozos a la vez (el remolino es el tramo más lento);
  el vertical, unos 10 min por mitad.
