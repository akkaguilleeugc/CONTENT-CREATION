# Dirección de voz · anuncio de 90 s

## Versión actual: guion v4 en diálogo (16 dic 2026)
Primero se grabó la v3 (abajo). Al escucharla comentaste dos cosas:
- GUILLE sonaba **a veces sensual**. Lo causaban las indicaciones *softly*, *warmly*, *sincere*, *chuckles softly* y las pausas largas.
- Álvaro **hablaba muy poco**.

**Qué se hizo:**
- **Guion v4 en diálogo** (`03-script/guion-v4-90s-dialogo.md`): Álvaro le pide cosas a KROO en cada momento del día. Pasa de 4 a 10 frases.
- **GUILLE** con indicaciones de amigo con energía: *cheerful*, *upbeat*, *friendly*, *confident*, *energetic*, *happy*, *excited*. Ninguna íntima y sin pausas largas.
- **Álvaro:** *casually*, *excited*, *determined*, *breathless* (gym) y *relaxed*.
- **Se reutilizan** sus tomas de la v3 para las frases 1, 2, 12 («Vale, vale») y 22.

| # | Voz | Lo que recibe ElevenLabs |
|---|---|---|
| 3 | GUILLE | `[cheerful] ¿Sí? Dame unas cuantas.` |
| 4 | GUILLE | `[friendly] Soy /ˈkɾu/. Vivo arriba de tu pantalla: solo tienes que decir mi nombre.` |
| 5 | Álvaro | `[casually] /ˈkɾu/, ¿qué tengo hoy?` |
| 6 | GUILLE | `[upbeat] Te lo cuento: miro tu calendario y te organizo el día en bloques.` |
| 7 | Álvaro | `[excited] /ˈkɾu/, apunta esta idea.` |
| 8 | GUILLE | `[excited] ¡Guardada! [friendly] Luego te escribo el guion con tu estilo y, mientras grabas, no te interrumpo.` |
| 9 | GUILLE | `[upbeat] Después, subtítulos y copy: te digo qué te funciona y cuándo publicar, y te aviso antes.` |
| 10 | Álvaro | `[determined] /ˈkɾu/, modo estudio.` |
| 11 | GUILLE | `[confident] Hecho: cierro distracciones, pongo tu música y empieza el enfoque.` |
| 13 | Álvaro | `[casually] /ˈkɾu/, busca la factura de marzo.` |
| 14 | GUILLE | `[cheerful] Aquí la tienes. [confident] Archivos, volumen, capturas: lo que me pidas. Lo delicado, con tu permiso.` |
| 15 | Álvaro | `[breathless] Press banca: cuatro series de ocho.` |
| 16 | GUILLE | `[energetic] Anotado. Te cuento el descanso y lo que toca la próxima vez.` |
| 17 | GUILLE | `[cheerful] Hábitos, agua, sueño, peso: me lo dices y lo apunto.` |
| 18 | GUILLE | `[friendly] Tus mensajes, con la respuesta lista. [happy] Tu música, con la letra.` |
| 19 | GUILLE | `[upbeat] Y fuera del PC, me tienes en el móvil.` |
| 20 | Álvaro | `[relaxed] /ˈkɾu/, ¿qué tal la semana?` |
| 21 | GUILLE | `[happy] Lo repasamos juntos. [confident] Tú pones las ganas; yo me acuerdo del resto.` |
| 23 | GUILLE | `[confident] …y todo en orden.` |

- **Tomas:** 19 frases nuevas × 2 tomas = 38, sin fallos. Están en `originales-v4/`, junto con las copias de las 4 frases de Álvaro reutilizadas (46 archivos).
- **Coste:** 1.186 créditos. La cuenta tiene usados 7.278 de 131.000.
- **Escuchas:** `escuchas/KROO-anuncio-dialogo-tomasA.mp3` y `…tomasB.mp3`, con sus tiempos en `escuchas/v4-todasA.tsv` y `v4-todasB.tsv`.
- **Máster:** `python3 -I 04-voiceover/colocar.py 04-voiceover/originales-v4 <23 letras A/B> 04-voiceover/kroo-anuncio-voz-master.wav`

---

## Primera versión: guion v3 (grabada, sustituida por la v4)

### Voces y modelo
| Papel | Voz de ElevenLabs | voice_id | Notas |
|---|---|---|---|
| **KROO** | **GUILLE**: tu clon profesional, castellano | En la variable `ELEVENLABS_VOICE_ID` | KROO siempre usa esta voz |
| **PERSONA** | **Álvaro**: «Cercano y claro», unos 25 años, castellano | `3xATW5paiEuC6JI5e3fg` | Voz de la biblioteca de ElevenLabs |

**Modelo: Eleven v4.** Lo elegí en lugar de Multilingual v2, que es el que usa la app KROO por defecto (`kroo/src/store.ts`). El motivo es que v4
admite **indicaciones de interpretación** entre corchetes: cálido, juguetón, risa suave, pausas… ElevenLabs no las pronuncia;
cambian cómo se dice la frase. Así GUILLE suena a alguien que **quiere ayudarte**, no a un robot leyendo.

- **Mismo texto, palabra por palabra:** se mantiene el guion aprobado. Solo cambian la puntuación de interpretación (… y —), una mayúscula de énfasis («TU estilo») y las indicaciones.
- **El nombre:** «KROO» se le pasa a la voz como fonética **/ˈkɾu/** («kru»), igual que lo reconoce la palabra de activación de la app (`kroo/src/wake/engine.ts`).
  Así no lo deletrea («ka-erre-o-o») ni dice «kro-o».
- **Tomas:** 2 de cada frase (34 en total). Todas se generaron sin fallos.
- **Coste real:** 1.304 créditos (con el 50 % de descuento del conector). La cuenta tiene usados 6.092 de 131.000.
- **Proyecto en ElevenLabs:** «KROO — Anuncio 90 s (voces)», con todas las tomas juntas.

## Frase por frase
Los tiempos son del guion v3. «Real (A)» es dónde cae la toma A una vez colocada sin pisar la frase anterior.

| # | Voz | Lo que recibe ElevenLabs | Guion | Real (A) |
|---|---|---|---|---|
| 1 | Álvaro | `[tired] [sighs] Tengo demasiadas pestañas abiertas…` | 00:00.2 | 00:00.2–03.1 |
| 2 | Álvaro | `[casually] /ˈkɾu/.` | 00:02.8 | 00:03.3–03.7 |
| 3 | GUILLE | `[playful] ¿Sí? [chuckles softly] Dame unas cuantas.` | 00:03.8 | 00:03.8–06.8 |
| 4 | GUILLE | `[warmly] Soy /ˈkɾu/. Vivo arriba de tu pantalla — [playful] solo tienes que decir mi nombre.` | 00:06.0 | 00:07.1–11.9 |
| 5 | GUILLE | `[cheerful] Por la mañana te cuento qué tienes hoy, miro tu calendario… y te organizo el día en bloques.` | 00:12.0 | 00:12.2–17.6 |
| 6 | GUILLE | `[curious] ¿Creas contenido? [excited] Guardo tus ideas al vuelo, te escribo el guion con TU estilo… [softly] y, mientras grabas, no te interrumpo.` | 00:19.2 | 00:19.2–27.0 |
| 7 | GUILLE | `[upbeat] Luego, subtítulos y copy; te digo qué te funciona y cuándo publicar… [playful] y te aviso antes.` | 00:27.0 | 00:27.3–32.9 |
| 8 | GUILLE | `[curious] ¿Estudias o trabajas? [confident] Crea tu modo estudio: con una frase cierro distracciones, pongo tu música… y empiezo el enfoque.` | 00:33.6 | 00:33.6–41.8 |
| 9 | Álvaro | `[laughs softly] Vale, vale.` | 00:41.2 | 00:42.1–44.7 |
| 10 | GUILLE | `[confident] En tu PC, lo que me pidas: busco archivos, subo el volumen, hago capturas. [warmly] Lo delicado… con tu permiso.` | 00:43.0 | 00:45.0–52.2 |
| 11 | GUILLE | `[energetic] En el gym llevo tus series, tu descanso… [playful] y lo que toca la próxima vez.` | 00:50.8 | 00:52.5–57.0 |
| 12 | GUILLE | `[cheerful] Hábitos, agua, sueño, peso: [warmly] me lo dices y lo apunto.` | 00:56.8 | 00:57.3–62.1 |
| 13 | GUILLE | `[warmly] Tus mensajes, con la respuesta lista. [happy] Tu música, con la letra.` | 01:01.2 | 01:02.4–06.7 |
| 14 | GUILLE | `[playful] Y fuera del PC… me tienes en el móvil.` | 01:05.8 | 01:07.0–10.0 |
| 15 | GUILLE | `[warmly] Cada domingo repasamos tu semana. [pause] [sincere] Tú pones las ganas… yo me acuerdo del resto.` | 01:10.0 | 01:10.3–16.1 |
| 16 | Álvaro | `[confident] [softly] Una palabra…` | 01:18.0 | 01:18.0–19.0 |
| 17 | GUILLE | `[warmly] …y todo en orden.` | 01:19.4 | 01:19.4–20.8 |

## Qué cambia en el montaje
- Con más interpretación (la risa, las pausas, el «…»), la voz dura un poco más que la estimación del guion. Entre las frases 9 y 14
  llega a ir **hasta 2 s más tarde**. No se recorta ninguna palabra: **los cortes del storyboard se ajustan a la voz**, como se hace
  en un montaje que sigue a la locución.
  - *En tu PC:* empieza en 00:44.6 en vez de 00:42.8.
  - *Gym:* pasa a 00:52.3–57.0.
  - *Trackers:* pasa a 00:57.0–62.2.
  - *Todo el día:* pasa a 01:02.2–06.6.
  - *Fuera de casa:* pasa a 01:06.6–10.0.
  - *Domingo:* desde 01:10.0, sin cambios.
- La revelación sigue en 00:06.0, con el golpe de música. KROO empieza a hablar a 00:07.1, tras un segundo de aire.
- El clímax (01:15.5) coincide con «yo me acuerdo del resto», que acaba a 01:16.1 con la toma A.

## Archivos (el audio no se sube a git)
- `originales/L##_VOZ_tomaA|B.mp3`: las 34 tomas tal cual salen de ElevenLabs, sin tocar.
- `escuchas/KROO-anuncio-voces-tomasA.mp3` y `…tomasB.mp3`: escuchas de 90 s con todas las tomas A o todas las B,
  ya en su tiempo e igualadas de volumen (-16 LUFS).
- `escuchas/todasA.tsv` y `todasB.tsv`: dónde empieza y acaba cada frase en esas escuchas.
- Cuando elijas las tomas: `kroo-anuncio-voz-master.wav` (48 kHz, 24 bits) con la elección colocada en sus tiempos.
