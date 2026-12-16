# Anuncio de KROO · «Una palabra» · producción

Anuncio de ~60 s de KROO en dos formatos: 16:9 (3840×2160) y 9:16 (1080×1920). Esta carpeta no toca la app.

## Estado
**Propuesta v2: hecha, pendiente de tu aprobación.** La v2 responde a «quiero un anuncio muy completo»: KROO narra un día entero
(mañana, contenido, estudio o trabajo, gym, trackers, mensajes y música, móvil, domingo) con la voz que usas en tu KROO.
No se ha generado audio ni se ha gastado ningún crédito de ElevenLabs.

| Documento | Qué es |
|---|---|
| `KROO-anuncio-propuesta-v2.pdf` | **La propuesta actual** (20 páginas, con los fotogramas). Se genera con `propuesta/render-propuesta.cjs v2` y no se sube al repositorio |
| `03-script/guion-v2.md` | **Guion v2**: narración completa «un día con KROO», 13 frases, 713 caracteres |
| `02-storyboard/storyboard-v2.md` + `frames/` | **Storyboard v2** con tiempos y 14 fotogramas clave (F01, F03–F12, N01–N03) + 3 verticales |
| `04-voiceover/README.md` | Cómo conectar tu cuenta de pago de ElevenLabs (dos opciones), la voz de tu KROO y coste estimado |
| `01-research/investigacion.md` | Qué es KROO, a quién va, funciones reales, identidad visual |
| `direccion-creativa.md` | Concepto, reglas de color, cámara, tono, sonido y adaptación vertical |
| `plan-tecnico.md` | Herramientas (lo que hay y lo que no), música, especificaciones y pasos |
| `03-script/guion-v1.md`, `02-storyboard/storyboard.md`, `propuesta/propuesta.html` | La v1 (dos voces, poca narración), como referencia |

## Decisiones que necesito de ti
1. **Guion v2 y storyboard:** ¿aprobados o con cambios?
2. **ElevenLabs:** opción 1 (iniciar sesión en el conector con tu cuenta de pago) u opción 2 (clave de API en un formulario seguro). Ver `04-voiceover/README.md`.
3. **Voces:** el nombre de la voz de tu KROO (Ajustes → Voz → «Voz de ElevenLabs») para el narrador, y para la persona otra voz de tu cuenta o la tuya clonada.
4. **Llamada a la acción:** «Pruébalo en kroopy.es», o «Muy pronto» / lista de espera si aún no está abierto al público.
5. **Tableros de visión:** KROO no los tiene (KROOPY tiene un moodboard de marca y objetivos). Fuera del anuncio, o primero se crean en la app.
6. **Música:** A (original hecha aquí), B (Eleven Music, conector completo) o C (una pista con licencia que ya tengas).
7. **After Effects:** ¿quieres también el script `.jsx` que monta el proyecto en tu AE (sin poder probarlo aquí)?
8. **Versión larga de ~90 s:** ¿también, o solo la de 60 s?

Marcas de terceros: sin logos; los nombres (WhatsApp, Spotify, YouTube) solo como texto donde la app los muestra.

## Regenerar los fotogramas y el PDF
```bash
node 02-storyboard/render-fotogramas.cjs     # → 02-storyboard/frames/*.jpg
node propuesta/render-propuesta.cjs v2       # → KROO-anuncio-propuesta-v2.pdf
node propuesta/render-propuesta.cjs          # → KROO-anuncio-propuesta-v1.pdf (con los fotogramas actuales)
```
Requiere Playwright (Chromium). Las capturas de `06-assets/screens` son de la app real con datos de demostración.
