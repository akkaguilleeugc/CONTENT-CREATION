# KROOPY · anuncio de 60 s «Todo en su sitio»

Producción de un anuncio premium de 60 s de **KROOPY** (kroopy.es), en dos versiones:
16:9 a 3840×2160 y 9:16 a 1080×1920 (recompuesta, no recortada), 30 fps, H.264.

## Estado

La v1 («Todo encaja», con anillos entrelazados) no gustó. La v2 («Del caos al orden», tarjetas de cristal) se aprobó y
está producida entera.

| Fase | Qué | Estado |
|---|---|---|
| 1–5 | Análisis, dirección creativa, guion, storyboard, plan | hecho (v2 aprobada) |
| 6–7 | Voz con ElevenLabs: GUILLE para el narrador y para KROO (18 frases × 2 tomas, ~780 créditos) | hecho, tomas A |
| 7 | Música: «Berlín» (K4OS), montada a 60 s sobre su rejilla real de 139,98 BPM | hecho · **solo uso personal** |
| 8–9 | Animación en HTML + CSS 3D, 16:9 y 9:16 | hecho |
| 10 | Efectos sintetizados, mezcla a −14 LUFS, render 4K y 9:16 | hecho |
| 11 | Pulido fotograma a fotograma: recortes, márgenes, transiciones, efectos ajustados y nueva mezcla | hecho (18 dic 2026) |
| 12 | Control de calidad y entrega | ver `10-entrega/README.md` |

## Estructura

```
01-analisis/referencias.md         qué tomamos de cada referencia + identidad de la app
02-direccion/direccion-creativa.md concepto «Del caos al orden», reglas de color, tipografía, cámara
03-guion/guion-v2.md               texto exacto, tiempos, interpretación y prompts de voz (v1: con anillos)
04-storyboard/                     storyboard-v2.md, styleframes.html, render-styleframes.cjs, frames/ (v1: con anillos)
05-sonido/plan-sonido.md           el plan de sonido previo (música, efectos, firma sonora, mezcla, créditos)
05-sonido/                         README.md (cómo se hizo el audio), voz/, musica/, efectos.py, mezclar.py, montar-musica.py
06-assets/                         screens/ (capturas reales), ui/ (recortes), brand/, fonts/, capturar-pantallas.cjs
07-produccion/plan-produccion.md   herramientas, fases, entregables y especificaciones
07-produccion/animacion/           anuncio.html (la animación), render.cjs, fotogramas-prueba.cjs, preparar-datos.py, README.md
10-entrega/                        subtítulos (KROOPY-60s.srt) y README de la entrega; los vídeos no van al repo
propuesta/                         propuesta-v2.html + render-propuesta.cjs (el PDF no va al repo)
```

## Regenerar

Desde esta carpeta (`kroopy-anuncio-60s/`), con Playwright instalado globalmente:

```bash
# Fotogramas del storyboard (todos, o los que se indiquen: F01 V06 …)
NODE_PATH=$(npm root -g) node 04-storyboard/render-styleframes.cjs

# PDF de la propuesta (propuesta/KROOPY-anuncio-60s-propuesta-v2.pdf)
NODE_PATH=$(npm root -g) node propuesta/render-propuesta.cjs
```

El audio: `05-sonido/README.md`. La animación y el render: `07-produccion/animacion/README.md`. El montaje final:
`10-entrega/README.md`.

Capturas de la app: arranca `npx vite --port 5182 --strictPort` en la raíz del repo y ejecuta
`06-assets/capturar-pantallas.cjs` (instrucciones en su cabecera). Usa datos de ejemplo en español
con el nombre neutro «Alex», reloj fijo a las 9:05 y sin avisos ni banners.

## Qué no va al repositorio

- Los vídeos de referencia y sus fotogramas (`propuesta/refs/`): son de terceros y solo sirven para el PDF.
- El PDF de la propuesta, el audio y los vídeos renderizados (ver `.gitignore`).
- Ninguna clave ni contraseña. ElevenLabs se usa con la cuenta del usuario a través del conector.

## Derechos

- Pantallas, logotipo, mascota y fuentes: de KROOPY (las mismas de la app).
- Música: **«Berlín» de K4OS**, canción de terceros que elegiste tú. Con ella el anuncio es para **uso personal**; para
  publicarlo como publicidad hace falta su licencia o cambiar la música (va en su propia pista, `05-sonido/stems/`).
- Efectos de sonido: sintetizados para este proyecto.
- Voz: ElevenLabs con GUILLE, tu voz.
