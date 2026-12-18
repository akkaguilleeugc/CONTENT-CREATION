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
# solo unos tramos, tras una corrección (uno por archivo: /tmp/h-660.mp4, /tmp/h-750.mp4), calentando desde el 600
NODE_PATH=$(npm root -g) node 07-produccion/animacion/render.cjs h /tmp/h.mp4 660-720,750-810 600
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
- **Tarjeta → fondo Ice (9:16, 6,3–7,3 s):** la cara de la tarjeta se tiñe del color del fondo dentro de su propia
  silueta y, ya plana, el fondo crece desde su rectángulo exacto con sus mismas esquinas. Antes el relleno salía de la
  caja que contiene la tarjeta (más grande mientras gira) y durante unos fotogramas asomaba un halo rectangular.
- **Tarjetas que cruzan (22–30 s):** el recorrido se calcula con el tamaño de cada tarjeta para que entre y salga entera
  por fuera del cuadro. Antes la diagonal (las dos versiones) y la horizontal de 9:16 asomaban quietas en una esquina al
  empezar y desaparecían de golpe a medio salir.
- **Estelas de esas tarjetas:** un brillo suave, más grueso y desenfocado a la par que la tarjeta, que se apaga en cuanto
  la tarjeta sale del cuadro. Antes era una línea fina y nítida que se quedaba colgando sola del borde.
- **Calendario, orden de capas:** el móvil va en una capa 3D propia por encima de la del portátil, con la misma cámara.
  Compartiendo capa, Chromium no siempre sabía ordenarlos (el portátil lleva desenfoque y no se puede partir por el
  plano del móvil) y en el render salía el portátil delante: en 16:9 tapaba la primera columna del calendario y en 9:16
  la cabecera del móvil, aunque en una prueba suelta saliera bien.
- **Calendario, captura:** «Evento · Día de grabación» (la app pone en mayúscula cada palabra de ese subtítulo; la
  captura lo corrige igual que ya corregía otros textos, ver `06-assets/capturar-pantallas.cjs`).
- **Tarjetas que cruzan, orden:** van por delante de las cinco escenas de función. Su capa se creaba antes que ellas y el
  móvil o el portátil se pintaban encima: tapaban la tarjeta a mitad del cruce (22,8, 26,2 y 29,6 s) y en los dos cruces
  en profundidad la escondían casi entera (la de analítica era solo un cuadrado gris junto al móvil del calendario; de
  la de hábitos, que viene hacia cámara, solo asomaba el icono por un lado del móvil).
- **Cruces en profundidad (33,1 y 36,5 s):** la tarjeta que se aleja se disuelve en el desenfoque de la escena nueva
  (antes se quedaba diminuta flotando sobre la analítica ya nítida); la que se acerca aparece cuando la analítica ya se
  desenfoca (en 9:16 nacía encima de «Tema: Lifestyle») y se va antes de cubrir todo el plano.
- **«224,1K visualizaciones»:** la tarjeta crece si el título no cabe; salía «224,1K visualizacion…» por medio píxel.
  `revisar-textos.cjs` mide ahora con decimales (con `scrollWidth`, que es un número entero, no lo veía).
- **Zonas seguras del vertical (17–22,8 s):** en «Tu estudio de creador» los dos chips y la pastilla «Hoy: 5 tareas,
  1 grabación» suben 100–130 px y quedan por encima de los 420 px de abajo, donde TikTok y Reels ponen el texto y los
  botones (la pastilla estaba entera dentro y el chip de Kroo entraba 100 px). La pastilla, que ahora queda sobre el
  móvil, lleva en 9:16 fondo opaco como las tarjetas: con el cristal translúcido se transparentaba el icono de Kroo.
  `revisar-textos.cjs` comprueba ahora esas zonas en 9:16 (arriba 220 px, abajo 420 px).

Lo que los revisores aún señalan y se deja así a propósito: el móvil que entra desde abajo (17 s y cierre), el portátil
y el móvil del remolino, que sangran por las esquinas mientras giran las tarjetas, y en 9:16 la segunda tarjeta de
analítica, que entra 3 px en la franja de abajo (34,7–36,5 s).

## Detalles del render

- 16:9 se pinta a 1920×1080 CSS con escala 2 → 3840×2160. 9:16 a 1080×1920 con escala 1.
- Chromium se lanza con más memoria de teselas (`--force-gpu-mem-available-mb`): con el límite por defecto, en las escenas
  con muchas capas 3D dejaba franjas sin pintar y el resultado cambiaba de una ejecución a otra. Con el ajuste, dos
  renders 4K del mismo instante salen idénticos píxel a píxel.
- Antes de cada captura se esperan dos `requestAnimationFrame`, para que el fotograma esté pintado entero.
- H.264 High, BT.709, yuv420p, CRF 16, un fotograma clave por segundo (los trozos se pueden unir sin recodificar).
- En esta máquina (4 núcleos) el 4K tardó unos 40 min con los tres trozos a la vez (el remolino es el tramo más lento);
  el vertical, unos 10 min por mitad.
- Para una corrección no hace falta repintarlo todo: se compara fotograma a fotograma la versión anterior con la nueva
  (a media escala), se repintan solo los segundos que cambian, empezando y acabando en un fotograma clave (múltiplo de
  30), y se empalman sin recodificar (el render anterior se parte en sus fotogramas clave con `-f segment` y se une con
  `-f concat … -c copy`; no con `outpoint`, que corta por tiempo de decodificación y con fotogramas B se cuela uno).
  Entre dos ejecuciones, el suavizado del texto puede variar 1–3 niveles en algún fotograma suelto: no se ve.
- Al repintar un tramo hay que **calentar** (quinto argumento de `render.cjs`): Chromium fija la resolución de cada capa
  con `will-change` al crearla, y si el tramo empieza a mitad de escena las capas nacen en otro momento y los bordes
  salen algo distintos (en el empalme se notaría un pequeño salto de nitidez). Se calienta desde el fotograma donde
  empezó el trozo original (16:9: 0, 600 o 1200; 9:16: 0 o 900) y el tramo nuevo sale igual que el anterior salvo en lo
  corregido.
- Varios tramos del mismo trozo van en **una sola pasada** (`render.cjs h salida.mp4 660-720,960-1020 600`): entre uno y
  otro se pinta sin grabar, así que cada tramo sale como en el render seguido y no se pagan los ~2 s por fotograma 4K de
  lo que no cambia.
