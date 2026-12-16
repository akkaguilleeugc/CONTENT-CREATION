# Guion v4 · 90 s · «Un día con KROO», en diálogo

**Aprobado y grabado el 16 dic 2026.** Sustituye a la v3.

- Tomas en `04-voiceover/originales-v4/`.
- Tiempos reales de la voz en «Montaje: tiempos reales», al final de este documento.

## Qué cambia respecto a la v3
Cambia por lo que comentaste después de escuchar las voces del 16 dic:

1. **Álvaro habla más.** Antes tenía 4 frases (13 palabras); ahora tiene **10 frases (37 palabras)**.
   En cada momento del día le **pide algo a KROO en voz alta**, como se usa la app de verdad, y KROO responde y lo hace.
   Las peticiones son funciones reales de la app:

   | Petición | Función |
   |---|---|
   | ¿qué tengo hoy? | resumen del día y calendario |
   | apunta esta idea | `save_idea` |
   | modo estudio | rutina tuya: cerrar apps, música, enfoque |
   | busca la factura de marzo | `files_search` |
   | press banca: cuatro series de ocho | `log_workout` y `rest_timer` |
   | ¿qué tal la semana? | `weekly_review` |

2. **GUILLE, sin tono sensual.** Fuera las indicaciones íntimas que lo provocaban: *suave*, *cálido*, *sincero*, *risita* y las pausas largas («…»).
   Ahora todas son de **amigo con energía que te ayuda**: *alegre*, *animado*, *cercano*, *seguro*, *con energía*.
3. Las líneas de KROO se acortan un poco para que quepan las de Álvaro sin pasar de 90 s.
4. Los cortes del storyboard v3 se mantienen. En los momentos con petición, el plano empieza con Álvaro hablando y la isla escuchando.

## Guion
| # | Tiempo | Momento | Voz | Texto |
|---|---|---|---|---|
| 1 | 00:00.2 | Gancho | ÁLVARO | Tengo demasiadas pestañas abiertas… |
| 2 | 00:02.8 | La llamada | ÁLVARO | KROO. |
| 3 | 00:03.8 | | KROO | ¿Sí? Dame unas cuantas. |
| 4 | 00:06.0 | Revelación | KROO | Soy KROO. Vivo arriba de tu pantalla: solo tienes que decir mi nombre. |
| 5 | 00:12.0 | 08:30 | ÁLVARO | KROO, ¿qué tengo hoy? |
| 6 | 00:13.6 | | KROO | Te lo cuento: miro tu calendario y te organizo el día en bloques. |
| 7 | 00:19.2 | 10:00 | ÁLVARO | KROO, apunta esta idea. |
| 8 | 00:20.8 | | KROO | ¡Guardada! Luego te escribo el guion con tu estilo y, mientras grabas, no te interrumpo. |
| 9 | 00:27.0 | 12:00 | KROO | Después, subtítulos y copy: te digo qué te funciona y cuándo publicar, y te aviso antes. |
| 10 | 00:33.6 | 16:00 | ÁLVARO | KROO, modo estudio. |
| 11 | 00:35.1 | | KROO | Hecho: cierro distracciones, pongo tu música y empieza el enfoque. |
| 12 | 00:41.2 | 16:20 | ÁLVARO | Vale, vale. |
| 13 | 00:43.0 | En tu PC | ÁLVARO | KROO, busca la factura de marzo. |
| 14 | 00:45.2 | | KROO | Aquí la tienes. Archivos, volumen, capturas: lo que me pidas. Lo delicado, con tu permiso. |
| 15 | 00:50.8 | 19:00 | ÁLVARO | Press banca: cuatro series de ocho. |
| 16 | 00:53.1 | | KROO | Anotado. Te cuento el descanso y lo que toca la próxima vez. |
| 17 | 00:57.0 | Todos los días | KROO | Hábitos, agua, sueño, peso: me lo dices y lo apunto. |
| 18 | 01:01.6 | Todo el día | KROO | Tus mensajes, con la respuesta lista. Tu música, con la letra. |
| 19 | 01:06.2 | Fuera de casa | KROO | Y fuera del PC, me tienes en el móvil. |
| 20 | 01:10.0 | Domingo | ÁLVARO | KROO, ¿qué tal la semana? |
| 21 | 01:11.6 | | KROO | Lo repasamos juntos. Tú pones las ganas; yo me acuerdo del resto. *(clímax 01:15.5)* |
| 22 | 01:18.0 | Cierre | ÁLVARO | Una palabra… |
| 23 | 01:19.4 | | KROO | …y todo en orden. |

Los supers de pantalla y el cierre (kroopy.es, Windows, móvil) son los mismos que en la v3.

## Dirección de voz (Eleven v4)
- **GUILLE:** amigo resolutivo, sonriente y con energía. **Prohibido:** *softly*, *warmly*, *whispers*, *sincere*, *chuckles* y pausas largas.
  Usa: *cheerful*, *upbeat*, *friendly*, *confident*, *energetic*, *happy*, *excited*.
- **Álvaro:** natural, como quien habla con su asistente mientras hace otra cosa. Usa: *casually*, *excited*, *determined*, *breathless* (en el gym) y *relaxed*.
- «KROO» se escribe como **/ˈkɾu/** para que diga «kru».
- **Se reutilizan** las tomas de Álvaro de las frases 1, 2, 12 y 22, que no cambian.
- **Se generan de nuevo** las 13 frases de KROO y las 6 frases nuevas de Álvaro: 1.198 caracteres con indicaciones, unos **1.200 créditos** con 2 tomas de cada una.
- **Plan B**, si a GUILLE aún se le escapa ese tono: las frases de KROO con **Multilingual v2**, el modelo de tu app, con un poco más de estilo.

## Montaje: tiempos reales con la voz grabada
Los tiempos de la tabla de arriba eran estimaciones. La voz real deja este mapa; las tomas B, en `04-voiceover/escuchas/v4-todasB.tsv`, son casi iguales.
- Hasta las 16:00, todo cae en su sitio.
- Desde «Vale, vale», el diálogo va seguido y el domingo acaba unos 2 s más tarde. Por eso el **clímax de la música pasa de 01:15.5 a ≈ 01:17.9**,
  justo en «yo me acuerdo del resto», y desde ahí se corta al cierre.
- No se recorta ninguna palabra ni se acelera la voz: los cortes del vídeo siguen a la voz.

| Momento | Voz (toma A) | Plano |
|---|---|---|
| Gancho y llamada | 00:00.2–05.7 | 00:00–06.0 |
| Revelación | 00:06.0–10.1 | 00:06.0–11.8 |
| 08:30 | 00:12.0–17.5 | 00:11.8–19.0 |
| 10:00 | 00:19.2–26.4 | 00:19.0–26.8 |
| 12:00 | 00:27.0–32.9 | 00:26.8–33.4 |
| 16:00 | 00:33.6–40.0 | 00:33.4–40.4 |
| 16:20 (el aviso) | 00:40.6–43.2 | 00:40.4–43.4 |
| En tu PC | 00:43.6–52.6 | 00:43.4–52.8 |
| 19:00 gym | 00:53.0–59.4 | 00:52.8–59.6 |
| Todos los días (trackers) | 00:59.7–64.3 | 00:59.6–64.4 |
| Todo el día | 01:04.6–08.7 | 01:04.4–08.9 |
| Fuera de casa | 01:09.0–11.4 | 01:08.9–11.6 |
| Domingo | 01:11.7–18.4 | 01:11.6–18.6 · clímax ≈ 01:17.9 |
| Cierre | 01:18.9–21.3 | 01:18.6–30.0 (logo, kroopy.es, Windows y móvil) |
