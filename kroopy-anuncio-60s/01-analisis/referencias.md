# Análisis de las cuatro referencias y de KROOPY

Los cuatro vídeos se han analizado fotograma a fotograma (hojas de contacto, tiras densas en las transiciones), con detección de cortes
y medición de sonoridad y tempo. Los vídeos no se guardan en el repositorio: son de terceros y solo sirven de referencia.

| | Archivo | Duración | Formato | Sonido |
|---|---|---|---|---|
| **A** · Minimalista | `1a3e708b…` | 76 s | 736×414, 30 fps | −20 LUFS, ~103 BPM, música suave |
| **B** · Tipografía cinética | `1c9fbb08…` | 9 s | 736×414, 30 fps | sin audio |
| **C** · Motion abstracto | `b0ee55e3…` | 47 s | 736×414, 30 fps | −12,8 LUFS, ~144 BPM |
| **D** · Escaparate de app | `63263bbd…` | 83 s | 736×414, 30 fps | −8 LUFS, ~76/152 BPM, muy alta |

Lo que más se repite en las cuatro: **casi no hay cortes secos.** En A hay 8 cambios bruscos en 76 s, y en D 28 en 83 s, la mayoría dentro de
un mismo movimiento. Todo pasa con **transiciones guiadas por un objeto**: una forma, una lente, un anillo o el propio logo lleva al
siguiente plano. Esa es la lección principal.

## A · Minimalista (blanco, cristal, producto)
- **Espacio:** gris muy claro (#EFEFEF), composición centrada, mucho aire. Tipografía sans negra, 1 o 2 pesos, frases cortas.
- **Transición firma:** las letras se **estiran como un barrido líquido** (desenfoque direccional con desplazamiento) y se recomponen en la
  siguiente palabra («new era», «Discover», «Connect»).
- **Lente de cristal:** una esfera refractiva pasa por encima del texto y lo deforma; luego se convierte en botón «+».
- **Interfaz como protagonista:** tarjetas blancas redondeadas con sombra muy suave que flotan; burbujas de texto que se escriben con cursor;
  interruptores que cambian («privado → compartir»); mosaico de miniaturas que se aleja.
- **Detalle con humor:** pegatinas y emojis que sustituyen letras («Create Any»).
- **Ritmo:** pausado y elegante; cada idea dura 3–5 s.
- **Para KROOPY:** KROOPY ya usa **cristal líquido** en su interfaz (diálogos, menús, toasts) y tiene **tema claro (Ice #EFF8FF)**. La lente de
  cristal y el espacio claro salen de la propia app, no son un adorno ajeno.

## B · Tipografía cinética (negro, tambor de palabras)
- **Mecánica:** una columna de palabras gira como un **tambor** alrededor de una flecha «→» fija a la izquierda. La palabra activa está nítida,
  blanca y gruesa; las vecinas se desenfocan, se oscurecen y se inclinan con la curvatura del cilindro.
- **Tiempo:** una palabra cada ~0,45 s, con parada suave y un pequeño rebote; la frase se lee al pasar («program → improve → their → focus…»).
- **Para KROOPY:** el tambor es perfecto para el **bucle infinito del creador** (idea → guion → grabar → editar → publicar → otra vez) y para el clímax
  (crea → planifica → publica → crece), con Coolvetica y el punto rosa de la marca.

## C · Motion abstracto (verde, anillos, brillo)
- **Espacio:** degradados radiales verde profundo → turquesa, **anillos enormes desenfocados** (toros de luz), arcos finos que cruzan el plano,
  chispas pequeñas.
- **Guía:** un pequeño objeto (una flor/chispa amarilla) **conduce la cámara** de escena en escena; las palabras se escriben sobre curvas
  («Sketch» doblándose sobre un arco); letras que se transforman (Ide → a).
- **Objetos:** cubo de cristal con bordes iluminados, panel de interfaz en **isométrico** con tarjetas que se separan del plano, una línea que se
  dibuja como un camino («Clear actions»).
- **Contraste:** pasa de oscuro a claro en los momentos de respiro («GROWTH», «Ready to grow?»). Titulares apilados al final.
- **Para KROOPY:** de C tomamos el **panel en isométrico** (las tarjetas montan la interfaz de KROOPY en 3D), el objeto que guía la cámara
  (una tarjeta) y la luz. Cambiamos el verde por la paleta de la marca: tinta y navy con luz royal, y el lima como luz de acción.
  Los anillos se descartaron en la v2 de la propuesta.

## D · Escaparate cinemático (móviles 3D, neón)
- **Espacio:** negro → oliva con un **charco de luz lima abajo**; el móvil sale de ese charco.
- **Movimientos:** el móvil sube desde abajo, gira en perspectiva (±25°), la cámara empuja despacio; **reflejos** que barren el cristal y el
  marco; varios móviles en abanico; tarjetas con vídeo real flotando al lado (estilo de vida).
- **Transiciones de forma:** el logo-moneda gira en 3D, se reduce a un punto, el punto **dibuja** el logo, un iris circular abre el plano y el
  logo **se convierte** en el anillo de la interfaz del móvil (corte por coincidencia).
- **Tipografía:** una línea, peso medio, palabra clave en lima, entra con desenfoque.
- **Para KROOPY:** revelación del producto y demostraciones. Los cortes por coincidencia se hacen con **tarjetas**: una tarjeta
  se despega de la pantalla, cruza el plano y se convierte en la siguiente.

## KROOPY: identidad extraída de la app
- **Colores** (`src/styles/tokens.css`): Ink `#0B0F14`, Navy `#0B1A5C`, Royal `#2F5BFF`, Lime `#D4F53C`, White; secundarios Ice `#EFF8FF`,
  Neon Lime `#BBEF1F`, Hot Pink `#FF0055`.
- **Tipografía:** Coolvetica para titulares; 212 Baby Girl como acento manuscrito (en la app: «a crear», «sé constante»); Inter para la interfaz.
- **Detalle firma:** el **punto final rosa** de los titulares («Buenos días, Alex.», «Analítica.»).
- **Logo:** el símbolo **OO** (dos anillos entrelazados) + el logotipo KROOPY©; icono de la app: OO negro sobre placa lima.
- **Mascota:** Kroo, cara lima con dos ojos y orejas, con estados (contento, escuchando, orgulloso).
- **Interfaz:** fondo tinta con degradado navy, superficies de cristal, botones lima (acción principal) y royal («+ Crear»), anillos de progreso,
  pastillas, mapa de calor de hábitos (lima, royal, rosa, blanco).
- **Movimiento de la app:** `ease-out cubic-bezier(0.16,1,0.3,1)`, muelle `cubic-bezier(0.34,1.4,0.64,1)`, 120/200/320 ms.
- **Frases de marca ya usadas:** «Del guion a publicado.», «Tu semana, en orden.», «crea · publica ·», «kroopy.es».
- **Vídeos de KROOPY anteriores** (`motion/out/`): verticales, planos, estilo grabación de pantalla. Este anuncio sube un nivel: 3D, luz,
  tipografía cinética y transiciones de forma, sin repetir lo que ya existe.

## Pantallas reales capturadas
`06-assets/screens/`: 27 capturas de la app real con datos de ejemplo en español (Alex, 17 de diciembre a las 9:05):
escritorio oscuro y claro a 2× (2880×1800) y móvil a 3× (1170×2532) de Inicio, Ideas, Content Studio, Calendario, Tareas, Seguimiento,
Analítica, Gym y KROO. Para la producción se repiten las que hagan falta con estados concretos (una idea escribiéndose, un vídeo pasando a
«Publicado», el resumen de Kroo…).
