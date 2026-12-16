# Voz · ElevenLabs

## Estado (16 dic 2026)
- **Conectado con tu cuenta de pago:** el conector completo de ElevenLabs (`https://api.elevenlabs.io/v1/mcp`) con inicio de sesión oficial.
  Plan **Creator**, activo. Nunca se ha pedido ni guardado ninguna contraseña ni clave.
- **Voces elegidas:**
  - **KROO** = **GUILLE**, tu clon profesional. KROO siempre usa esta voz.
  - **PERSONA** = **Álvaro**, voz de la biblioteca, castellano, unos 25 años.
- **Modelo: Eleven v4**, con indicaciones de interpretación, para que GUILLE suene cercano y con ganas de ayudar.
- **Generado:** las 17 frases del guion v3, con 2 tomas de cada una (34 tomas, sin fallos).
  - Coste: **1.304 créditos**.
  - Cuenta: usados 6.092 de 131.000.
- **Siguiente paso:** eliges la toma A o B de cada frase. Después monto `kroo-anuncio-voz-master.wav`.

Todos los detalles, frase por frase, están en **[direccion-de-voz.md](direccion-de-voz.md)**.

## Cómo elegir las tomas
1. Escucha `escuchas/KROO-anuncio-voces-tomasA.mp3` y `…tomasB.mp3`: el anuncio entero, solo con las voces, ya en su tiempo.
2. Dime qué toma quieres de cada frase, por ejemplo «todas A menos la 6 y la 15, que B».
3. Si una frase no te convence en ninguna de las dos tomas, la repito sola. Cuesta lo que cuesta esa frase, entre 10 y 75 créditos.

## Montar el máster
`colocar.py` coloca una toma por frase en la línea de tiempo de 90 s:
- igualada de volumen entre las dos voces;
- sin pisar la frase anterior;
- en WAV de 48 kHz y 24 bits.

```
python3 -I 04-voiceover/colocar.py 04-voiceover/originales AAAAAAAAAAAAAAAAA 04-voiceover/kroo-anuncio-voz-master.wav
```
Las 17 letras son la toma elegida para cada frase, en orden (A o B).

## Entrega de la voz
- Cada frase por separado y con su original intacto (`originales/`).
- Un máster de voz completo ya colocado en sus tiempos (`kroo-anuncio-voz-master.wav`).
- El audio no se sube a git (`.gitignore`): se queda en esta carpeta y en tu proyecto de ElevenLabs «KROO — Anuncio 90 s (voces)».
