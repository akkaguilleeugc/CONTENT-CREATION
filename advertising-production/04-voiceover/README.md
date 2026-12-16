# Voz · ElevenLabs

## Estado (16 dic 2026)
- **Conectado con tu cuenta de pago:** el conector completo de ElevenLabs (`https://api.elevenlabs.io/v1/mcp`) con inicio de sesión oficial.
  Plan **Creator**, activo. Nunca se ha pedido ni guardado ninguna contraseña ni clave.
- **Voces elegidas:**
  - **KROO** = **GUILLE**, tu clon profesional. KROO siempre usa esta voz.
  - **PERSONA** = **Álvaro**, voz de la biblioteca, castellano, unos 25 años.
- **Modelo: Eleven v4**, con indicaciones de interpretación, para que GUILLE suene a amigo con energía que te ayuda.
- **Versión actual: guion v4 en diálogo** (23 frases, 10 de Álvaro). Las tomas están en `originales-v4/`.
  - Coste: **1.186 créditos**.
  - La v3 (`originales/`, 1.304 créditos) queda guardada como primera versión.
  - Cuenta: usados 7.278 de 131.000.
- **Tomas elegidas: todas A** («la versión A está mucho mejor»). Máster hecho: `kroo-anuncio-voz-master.wav` (90 s, 48 kHz, 24 bits),
  con los tiempos de cada frase en `kroo-anuncio-voz-master.tsv`.

Todos los detalles, frase por frase, están en **[direccion-de-voz.md](direccion-de-voz.md)**.

## Cómo elegir las tomas
1. Escucha `escuchas/KROO-anuncio-dialogo-tomasA.mp3` y `…tomasB.mp3`: el anuncio entero, solo con las voces, ya en su tiempo.
2. Dime qué toma quieres de cada frase, por ejemplo «todas A menos la 8 y la 21, que B».
3. Si una frase no te convence en ninguna de las dos tomas, la repito sola. Cuesta lo que cuesta esa frase, entre 10 y 75 créditos.

## Montar el máster
`colocar.py` coloca una toma por frase en la línea de tiempo de 90 s:
- igualada de volumen entre las dos voces;
- sin pisar la frase anterior;
- en WAV de 48 kHz y 24 bits.

```
python3 -I 04-voiceover/colocar.py 04-voiceover/originales-v4 AAAAAAAAAAAAAAAAAAAAAAA 04-voiceover/kroo-anuncio-voz-master.wav
```
Las 23 letras son la toma elegida para cada frase, en orden (A o B). Con 17 letras y `originales/` monta la v3.

## Entrega de la voz
- Cada frase por separado y con su original intacto (`originales-v4/`; la primera versión en `originales/`).
- Un máster de voz completo ya colocado en sus tiempos (`kroo-anuncio-voz-master.wav`).
- El audio no se sube a git (`.gitignore`): se queda en esta carpeta y en tu proyecto de ElevenLabs «KROO — Anuncio 90 s (voces)».
