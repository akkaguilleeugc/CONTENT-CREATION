# Archivos de la comprobación local de «KROO»

Se usan en `src/features/kroo/wake/kws.ts` y `kws.worker.ts` (página KROO por voz de KROOPY). No contienen nada tuyo: tus muestras de voz nunca se
guardan como audio, solo como vectores de números en el almacenamiento local del navegador (`kroopy:kroo-kws`), solo en tu dispositivo.

| Archivo | Qué es | Origen y licencia |
| --- | --- | --- |
| `kws-embed.bin` | Pesos del modelo de rasgos de voz (ventana, filtros mel y 25 capas; float32). | Modelo «speech_embedding» de Google (Apache 2.0), en la versión ONNX que publica [openWakeWord](https://github.com/dscripka/openWakeWord) v0.5.1 (`melspectrogram.onnx` + `embedding_model.onnx`, Apache 2.0). Convertido a un binario plano; mismo resultado (diferencia < 0,0001). |
| `kws-bank.bin` | 927 ejemplos de «no es KROO» ya convertidos en vectores (8 bits). | Frases dichas por voces de espeak-ng y palabras del conjunto Speech Commands v0.02 de Google (CC BY 4.0, Pete Warden, 2018), más ruido. |
| `kws-speech.bin` | 48 trozos de voz de 0,7 s (µ-law) para imitar la orden que sigue a «KROO» al entrenar. | 32 de espeak-ng y 16 de Speech Commands v0.02 (CC BY 4.0, Pete Warden, 2018). |
