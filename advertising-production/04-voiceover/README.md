# Voz · ElevenLabs

## Estado de la conexión (16 dic 2026)
- **Conector oficial de ElevenLabs (inicio de sesión con OAuth): conectado a esta sesión**, en su versión restringida: voz y habla, **sin música**.
- **Puede listar voces:** veo voces en español, por ejemplo «Bobby Your Commercial Voice» (castellano peninsular, perfil de publicidad)
  y «Bruno - Young, Warm, Professional» (castellano peninsular).
- **No puede leer el plan ni los créditos:** ElevenLabs responde que el conector necesita permisos adicionales y que hay que volver a conectarlo.
  Por eso **todavía no sé qué cuenta ni qué workspace están conectados**, ni si es tu cuenta de pago (que está en otro Gmail).
- No se ha generado nada ni se ha gastado ningún crédito.

## Conectar tu cuenta de pago: dos opciones
**Elegida: opción 1 (iniciar sesión).** Después abre una sesión nueva y escribe «sigue con el anuncio de KROO».

### Opción 1 · recomendada y elegida: iniciar sesión en el conector
1. Abre **claude.ai/customize/connectors** → **ElevenLabs** → desconéctalo y vuelve a conectarlo.
2. En la ventana de ElevenLabs, **entra con el Gmail de tu cuenta de pago**. Si entra sola con la otra cuenta, antes cierra sesión en
   elevenlabs.io (o elige la otra cuenta de Google en la ventana).
3. Elige el **workspace** y acepta los permisos.
4. Los conectores se cargan al empezar una sesión: si después no veo el cambio, abre una sesión nueva. Todo está guardado en esta carpeta del repositorio.
5. (Solo si eliges la música B) **Añadir conector personalizado** con `https://api.elevenlabs.io/v1/mcp` (el conector completo, con música).

### Opción 2: clave de API en un formulario seguro
- Te abro un **formulario seguro** (no el chat) para guardar una clave de API de tu cuenta de pago, solo para `api.elevenlabs.io`.
  Yo no veo la clave: la red de la sesión la añade a las peticiones a ElevenLabs. Funciona en esta misma sesión.
- Crea la clave en elevenlabs.io → Developers → API keys con estos permisos: **Text to Speech**, **Voices: leer**, **Models: leer**
  y **User: leer** (para ver plan y créditos). Puedes borrarla al terminar.
- Nunca la pegues en el chat.

Nunca te pediré tu contraseña ni una clave en el chat. El repositorio `elevenlabs/plugin` es para Claude Code instalado en tu ordenador;
en esta sesión en la nube, los caminos son el conector o el formulario seguro.

## ¿Cuál es tu cuenta de pago?
- Busca «ElevenLabs» en cada Gmail: el recibo dice a qué cuenta va el pago.
- En elevenlabs.io → tu perfil → Suscripción: la de pago no pone «Free».
- La clave que usa tu KROO es casi seguro de esa cuenta. En KROO → Ajustes → Gasto del mes se ve el plan si la clave tiene permiso «User: leer».

## La voz: la misma que tu KROO
- En KROO → Ajustes → Voz → «Voz de ElevenLabs» está el nombre de la voz que usas. Dímelo.
- Con tu cuenta conectada la busco en tus voces, te paso una muestra y confirmas. No elijo ninguna voz por mi cuenta.
- La voz de la persona (4 frases cortas): otra voz de tu cuenta o la tuya si la tienes clonada.

## Cuando esté conectado
1. Compruebo **qué cuenta y qué workspace** son, el plan y los créditos que quedan, y te lo enseño.
2. Busco la voz de tu KROO y te enseño las demás voces de tu cuenta (nombre, idioma, acento y **muestra**) para la persona.
3. Eliges el **modelo**: el mismo que tiene tu KROO en Ajustes → Voz (por defecto Multilingual v2), para que suene igual que la app,
   u otro más expresivo que ofrezca tu cuenta (Eleven v3 o v4, que admiten indicaciones como susurro o risa).
4. **Prueba corta** antes de gastar: una frase por voz.

## Coste estimado (guion v3 · 90 s)
- Una toma completa: **987 caracteres** (924 de KROO y 63 de la persona).
- El conector genera **2 tomas de cada frase** para que elijas, y cobra las dos: una toma completa con sus dos variantes son unos 2.000 créditos
  si cada carácter cuesta 1 crédito.
- Con una prueba corta y repetir solo las frases que no queden bien: **unos 3.000–4.000 créditos como máximo**.
- Antes de generar, ElevenLabs me da el **precio exacto sin gastar nada**; te lo enseño y espero tu «sí».

## Entrega de la voz
- Cada frase por separado, en la mejor calidad de tu plan, con su original intacto (`originales/`).
- Un máster de voz completo ya colocado en sus tiempos (`kroo-anuncio-voz-master.wav`).
