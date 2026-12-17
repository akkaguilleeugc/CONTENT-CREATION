# KROOPY · anuncio de 60 s «Todo en su sitio»

Producción de un anuncio premium de 60 s de **KROOPY** (kroopy.es), en dos versiones:
16:9 a 3840×2160 y 9:16 a 1080×1920 (recompuesta, no recortada), 30 fps, H.264.

## Estado

La v1 («Todo encaja», con anillos entrelazados) no gustó. La v2 cuenta el anuncio con tarjetas que pasan del caos al orden;
la v1 sigue en el historial de git.

| Fase | Qué | Estado |
|---|---|---|
| 1 | Análisis de las 4 referencias y de la app | hecho |
| 2 | Dirección creativa: «Del caos al orden» (v2, sin anillos) | propuesta, **pendiente de aprobación** |
| 3 | Guion | v2, **pendiente de aprobación** |
| 4 | Storyboard y fotogramas de estudio (13 en 16:9 + 4 en 9:16) | v2, **pendiente de aprobación** |
| 5 | Plan de producción | propuesta, **pendiente de aprobación** |
| 6 | Elegir el narrador con muestras gratuitas (KROO = GUILLE) | sin empezar |
| 7 | Voz y música con ElevenLabs (~4.750 créditos estimados) | sin empezar: no se gasta nada sin confirmación |
| 8–11 | Animación y 3D, ajuste, render, control de calidad | sin empezar |

No se ha generado audio ni se ha renderizado vídeo.

## Estructura

```
01-analisis/referencias.md         qué tomamos de cada referencia + identidad de la app
02-direccion/direccion-creativa.md concepto «Del caos al orden», reglas de color, tipografía, cámara
03-guion/guion-v2.md               texto exacto, tiempos, interpretación y prompts de voz (v1: con anillos)
04-storyboard/                     storyboard-v2.md, styleframes.html, render-styleframes.cjs, frames/ (v1: con anillos)
05-sonido/plan-sonido.md           música, efectos, firma sonora, mezcla, derechos y créditos
06-assets/                         screens/ (capturas reales), ui/ (recortes), brand/, fonts/, capturar-pantallas.cjs
07-produccion/plan-produccion.md   herramientas, fases, entregables y especificaciones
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

Capturas de la app: arranca `npx vite --port 5182 --strictPort` en la raíz del repo y ejecuta
`06-assets/capturar-pantallas.cjs` (instrucciones en su cabecera). Usa datos de ejemplo en español
con el nombre neutro «Alex», reloj fijo a las 9:05 y sin avisos ni banners.

## Qué no va al repositorio

- Los vídeos de referencia y sus fotogramas (`propuesta/refs/`): son de terceros y solo sirven para el PDF.
- El PDF de la propuesta, el audio y los vídeos renderizados (ver `.gitignore`).
- Ninguna clave ni contraseña. ElevenLabs se usa con la cuenta del usuario a través del conector.

## Derechos

- Pantallas, logotipo, mascota y fuentes: de KROOPY (las mismas de la app).
- Música: ElevenLabs Music con plan de pago (confirmar sus condiciones de uso comercial antes de publicar).
- Efectos de sonido: sintetizados para este proyecto.
- Voz: ElevenLabs (narrador de la biblioteca o GUILLE, la voz profesional del usuario).
