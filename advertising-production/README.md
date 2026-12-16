# Anuncio de KROO · «Una palabra» · producción

Anuncio de **90 s** de KROO en dos formatos: 16:9 (3840×2160) y 9:16 (1080×1920, recompuesto). Esta carpeta no toca la app.

## Estado (16 dic 2026)
**Hecho:** el anuncio «un día con KROO» en diálogo (guion v4), con las voces de ElevenLabs (KROO = GUILLE, PERSONA = Álvaro, todas las tomas A),
la canción «Ain't In LA» de ADÉLA (versión VEVO) en su parte más movida, efectos de sonido y transiciones (mezcla v3) y la animación completa en los dos formatos.
La canción es solo para uso personal (verla tú y enseñársela a tus amigos, sin subirla a ningún sitio): no tiene licencia comercial.

| Documento | Qué es |
|---|---|
| `10-final-delivery/` | **Los vídeos finales** (no se suben al repositorio) y los subtítulos `KROO-anuncio-90s.srt` |
| `animacion/README.md` | **Cómo está hecha la imagen** (HTML/CSS/JS renderizado fotograma a fotograma, sin After Effects) y cómo regenerarla |
| `03-script/guion-v4-90s-dialogo.md` | **Guion actual**: 23 frases en diálogo entre KROO y la persona |
| `04-voiceover/README.md` | Las voces, las tomas, el coste en créditos y el máster de voz |
| `05-music-and-sound/README.md` | La canción, su análisis, el montaje «movido» a 90 s, los efectos de sonido y la mezcla v3 |
| `02-storyboard/storyboard-v3-90s.md` + `frames/` | Storyboard de 90 s |
| `KROO-anuncio-propuesta-v3.pdf` | La propuesta de 90 s (no se sube al repositorio) |
| `01-research/investigacion.md` · `direccion-creativa.md` · `plan-tecnico.md` | Investigación, dirección creativa y plan técnico |
| `guion-v1…v3`, `storyboard-v2.md`, `propuesta-v2.html`, etc. | Versiones anteriores, como referencia |

## Pendiente de decidir
1. **Llamada a la acción:** ahora pone «Pruébalo en kroopy.es». Se cambia en una línea si prefieres otra.
2. **After Effects:** ¿quieres también el script `.jsx` (sin probar)?
3. **Corte corto para redes** (unos 70 s, mismas grabaciones): ¿también?
4. **Capturas a 3×:** los paneles grandes son capturas a 1× y en 4K se ven algo menos nítidos que la isla y los textos.

Marcas de terceros: sin logos; los nombres (WhatsApp, Spotify, YouTube) solo como texto donde la app los muestra.
Tableros de visión: KROO no los tiene, así que no salen.

## Regenerar los fotogramas y el PDF
La animación y los vídeos finales se regeneran como explica `animacion/README.md`.
```bash
node 02-storyboard/render-fotogramas.cjs     # → 02-storyboard/frames/*.jpg
node propuesta/render-propuesta.cjs v3       # → KROO-anuncio-propuesta-v3.pdf (90 s)
node propuesta/render-propuesta.cjs v2       # → KROO-anuncio-propuesta-v2.pdf
node propuesta/render-propuesta.cjs          # → KROO-anuncio-propuesta-v1.pdf (con los fotogramas actuales)
```
Requiere Playwright (Chromium). Las capturas de `06-assets/screens` son de la app real con datos de demostración.
