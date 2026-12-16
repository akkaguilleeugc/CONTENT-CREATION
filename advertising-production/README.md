# Anuncio de KROO · «Una palabra» · producción

Anuncio de ~60 s de KROO en dos formatos: 16:9 (3840×2160) y 9:16 (1080×1920). Esta carpeta no toca la app.

## Estado
**Aprobado:** el concepto «un día con KROO» narrado por KROO, en **versión larga de 90 s**. Música: **tu canción** (me la mandas).
ElevenLabs: vas a **iniciar sesión con tu cuenta de pago** y eliges las dos voces. No se ha generado audio ni gastado ningún crédito.

| Documento | Qué es |
|---|---|
| `KROO-anuncio-propuesta-v3.pdf` | **La propuesta actual, 90 s** (22 páginas). Se genera con `propuesta/render-propuesta.cjs v3` y no se sube al repositorio |
| `03-script/guion-v3-90s.md` | **Guion de 90 s**: 17 frases, 181 palabras, 987 caracteres. Es lo que se va a grabar |
| `02-storyboard/storyboard-v3-90s.md` + `frames/` | **Storyboard de 90 s** con 16 fotogramas clave (F01, F03–F12, N01–N05) + 3 verticales |
| `04-voiceover/README.md` | Cómo iniciar sesión en ElevenLabs con tu cuenta de pago, la voz de tu KROO y coste estimado |
| `05-music-and-sound/README.md` | Tu canción (licencia comercial) y los efectos |
| `01-research/investigacion.md` | Qué es KROO, a quién va, funciones reales, identidad visual |
| `direccion-creativa.md` | Concepto, reglas de color, cámara, tono, sonido y adaptación vertical |
| `plan-tecnico.md` | Herramientas (lo que hay y lo que no), especificaciones y pasos |
| `guion-v2.md`, `storyboard-v2.md`, `propuesta-v2.html` · `guion-v1.md`, `storyboard.md`, `propuesta.html` | Versiones anteriores (60 s), como referencia |

## Lo que falta de ti
1. **Texto del guion v3:** ¿vale tal cual o cambias alguna frase? Es lo que se va a grabar.
2. **ElevenLabs:** inicia sesión con tu cuenta de pago (pasos en `04-voiceover/README.md`) y abre una sesión nueva.
3. **Voces:** KROO (la de tu app) y la persona; las eliges al verlas con sus muestras. **Modelo:** el mismo que tu KROO u otro más expresivo.
4. **Tu canción:** mándamela y dime de dónde es y qué licencia comercial tiene.
5. **Llamada a la acción:** «Pruébalo en kroopy.es», o «Muy pronto» si aún no está abierto al público.
6. **After Effects:** ¿quieres también el script `.jsx` (sin probar)?
7. **Corte corto para redes** (unos 70 s, mismas grabaciones): ¿también?

Marcas de terceros: sin logos; los nombres (WhatsApp, Spotify, YouTube) solo como texto donde la app los muestra.
Tableros de visión: KROO no los tiene, así que no salen.

## Regenerar los fotogramas y el PDF
```bash
node 02-storyboard/render-fotogramas.cjs     # → 02-storyboard/frames/*.jpg
node propuesta/render-propuesta.cjs v3       # → KROO-anuncio-propuesta-v3.pdf (90 s)
node propuesta/render-propuesta.cjs v2       # → KROO-anuncio-propuesta-v2.pdf
node propuesta/render-propuesta.cjs          # → KROO-anuncio-propuesta-v1.pdf (con los fotogramas actuales)
```
Requiere Playwright (Chromium). Las capturas de `06-assets/screens` son de la app real con datos de demostración.
