# Anuncio de KROO · «Una palabra» · producción

Anuncio de ~60 s de KROO en dos formatos: 16:9 (3840×2160) y 9:16 (1080×1920). Esta carpeta no toca la app.

## Estado
**Fase 1, propuesta creativa: hecha, pendiente de tu aprobación.** No se ha renderizado el anuncio ni se ha gastado ningún crédito de ElevenLabs.

| Documento | Qué es |
|---|---|
| `KROO-anuncio-propuesta-v1.pdf` | La propuesta completa para revisar (todo lo de abajo, con los fotogramas). Se genera con `propuesta/render-propuesta.cjs` y no se sube al repositorio |
| `01-research/investigacion.md` | Qué es KROO, a quién va, funciones reales, identidad visual |
| `direccion-creativa.md` | Concepto, reglas de color, cámara, tono, sonido y adaptación vertical |
| `03-script/guion-v1.md` | Guion con tiempos y las dos voces |
| `02-storyboard/storyboard.md` + `frames/` | Storyboard escena a escena y 15 fotogramas clave (12 horizontales y 3 verticales) |
| `plan-tecnico.md` | Herramientas (lo que hay y lo que no), música, especificaciones y pasos |
| `04-voiceover/README.md` | Estado de ElevenLabs, qué tienes que hacer tú y coste estimado |

## Decisiones que necesito de ti
1. **¿El anuncio es de KROO?** Lo he dado por hecho porque es la app que estamos desarrollando. Si lo querías de KROOPY, rehago la propuesta.
2. **Concepto, guion y storyboard:** ¿aprobados o con cambios?
3. **Llamada a la acción:** ¿dónde puede conseguir KROO la gente? Ahora el instalador de Windows sale de tu repositorio y KROO en el móvil va dentro de KROOPY. He puesto «Pruébalo en kroopy.es»; si aún no está abierto al público, mejor «Muy pronto» o una lista de espera.
4. **Voz de CREADOR/A:** voz de hombre, de mujer, o tu propia voz si la tienes clonada en ElevenLabs (sería lo más auténtico).
5. **Música:** A (original hecha aquí), B (Eleven Music, conector completo) o C (una pista con licencia que ya tengas).
6. **After Effects:** ¿quieres también el script `.jsx` que monta el proyecto en tu AE (sin poder probarlo aquí)?
7. **Marcas de terceros:** sin logos; los nombres (WhatsApp, Spotify, YouTube) solo como texto donde la app los muestra. ¿De acuerdo?

## Regenerar los fotogramas y el PDF
```bash
node 02-storyboard/render-fotogramas.cjs   # → 02-storyboard/frames/*.jpg
node propuesta/render-propuesta.cjs        # → KROO-anuncio-propuesta-v1.pdf
```
Requiere Playwright (Chromium). Las capturas de `06-assets/screens` son de la app real con datos de demostración.
