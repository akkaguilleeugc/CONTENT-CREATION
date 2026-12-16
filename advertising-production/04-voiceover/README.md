# Voz · ElevenLabs

## Estado de la conexión (16 dic 2026)
- **Conector oficial de ElevenLabs (inicio de sesión con OAuth): conectado a esta sesión**, en su versión restringida: voz y habla, **sin música**.
- **Puede listar voces:** veo voces en español, por ejemplo «Bobby Your Commercial Voice» (castellano peninsular, perfil de publicidad)
  y «Bruno - Young, Warm, Professional» (castellano peninsular).
- **No puede leer el plan ni los créditos:** ElevenLabs responde que el conector necesita permisos adicionales y que hay que volver a conectarlo.
  Por eso **todavía no sé qué cuenta ni qué workspace están conectados**, ni si es tu cuenta de pago (que está en otro Gmail).
- No se ha generado nada ni se ha gastado ningún crédito.

## Lo que tienes que hacer tú (2 minutos)
1. Abre **claude.ai/customize/connectors** → **ElevenLabs** → desconéctalo y vuelve a conectarlo.
2. En la ventana de ElevenLabs que se abre en tu navegador, **entra con el Gmail de tu cuenta de pago**, elige el **workspace** y acepta los permisos.
3. (Solo si eliges la música B) **Añadir conector personalizado** con `https://api.elevenlabs.io/v1/mcp` (el conector completo, con música).
4. Los conectores se cargan al empezar una sesión: si después no veo el cambio, abre una sesión nueva. Todo el trabajo está guardado en esta carpeta del repositorio, así que se continúa sin perder nada.

Nunca te pediré tu contraseña ni una clave de API en el chat. El repositorio `elevenlabs/plugin` es para Claude Code instalado en tu ordenador;
en esta sesión en la nube, el camino oficial es el conector.

## Cuando esté conectado
1. Compruebo **qué cuenta y qué workspace** son, el plan y los créditos que quedan, y te lo enseño.
2. Te enseño las voces de **tu** cuenta (nombre, ID, idioma, acento, género, carácter y **muestra para escuchar**) para dos papeles:
   - **CREADOR/A:** natural, cercana, 25–35 años, castellano peninsular.
   - **KROO:** tranquila, cálida y segura. Si ya usas una voz en los ajustes de KROO, lo coherente es la misma.
3. Eliges también el **modelo**: Eleven v3 (el más expresivo; admite indicaciones como susurro o risa, útil para «KROO.» y «Vale, vale») o
   Multilingual v2 (más estable). Te digo cuáles ofrece tu plan.
4. **Prueba corta** antes de gastar: una frase por voz.

## Coste estimado
- Una toma completa del guion: **364 caracteres** (280 de CREADOR/A y 84 de KROO).
- Con pruebas de voz, una toma completa y repetir solo las frases que no queden bien: **unos 1.500–2.000 créditos como máximo**,
  si cada carácter cuesta 1 crédito, como en los modelos de más calidad. Antes de generar te confirmo el precio real de tu plan y modelo y espero tu «sí».
- Si eliges música con Eleven Music, su coste va aparte y también te lo confirmo antes.

## Entrega de la voz
- Cada frase por separado, en la mejor calidad de tu plan, con su original intacto (`originales/`).
- Un máster de voz completo ya colocado en sus tiempos (`kroo-anuncio-voz-master.wav`).
