# Prepara los datos de la animación a partir del máster de voz: palabras con su tiempo real, nivel de la voz por fotograma
# (para que la isla de KROO se mueva con la voz de verdad) y los golpes de la música en el anuncio.
# uso (desde kroopy-anuncio-60s/): python3 -I 07-produccion/animacion/preparar-datos.py
#   → 07-produccion/animacion/datos.js y 10-entrega/KROOPY-60s.srt
import subprocess, json, numpy as np
SR, FPS, DUR = 48000, 30, 60.0
VOZ = '05-sonido/voz/voz-master.wav'
TSV = '05-sonido/voz/voz-master.tsv'
TEXTO = {  # texto de cada frase como se escribe (los subtítulos)
    1: 'Idea. Guion. Grabar. Editar. Publicar.', 2: 'Y… otra vez.',
    3: 'Ser creador es llevar diez cosas en la cabeza… repartidas en diez apps distintas.', 4: 'Hasta hoy.', 5: 'Esto es KROOPY.',
    6: 'Tu estudio de creador. Todo junto… ¡por fin!', 7: 'Apunta cada idea en un segundo.', 8: 'Lleva cada vídeo del guion… a publicado.',
    9: 'Organiza tu semana arrastrando.', 10: 'Descubre qué te funciona de verdad.', 11: 'Sin soltar tus hábitos… ¡ni el gym!',
    12: '¿Sin tiempo ni para eso?', 13: 'Díselo a KROO.', 14: '¡Hecho! Tu día, en orden.', 15: 'Crea. Planifica. Publica. Crece.',
    16: 'KROOPY.', 17: 'Todo en su sitio.', 18: 'Pruébalo en kroopy.es',
}
filas, pal, parte = [], {}, 0
for ln in open(TSV, encoding='utf-8').read().splitlines():
    if not ln.strip(): parte = 1; continue
    c = ln.split('\t')
    if c[0] == 'frase': continue
    if parte == 0: filas.append((int(c[0]), c[2], float(c[3]), float(c[4])))
    else: pal.setdefault(int(c[0]), []).append((c[1], round(float(c[2]), 3), round(float(c[3]), 3)))
x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', VOZ, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                                 capture_output=True, check=True).stdout, np.float32)
n = int(DUR * FPS); w = SR // FPS
x = np.pad(x, (0, max(0, n * w - len(x))))[:n * w]
db = 20 * np.log10(np.sqrt((x.reshape(n, w) ** 2).mean(1)) + 1e-9)
lvl = np.clip((db + 48) / 34, 0, 1)
suave = np.zeros(n); c = 0.0
for i, v in enumerate(lvl):
    c += (v - c) * (0.7 if v > c else 0.28); suave[i] = c
BAR = 240 / 139.98; T22 = 0.50
golpes = [round(T22 + k * BAR / 4, 3) for k in range(30 * 4)] + [round(T22 + 31 * BAR + k * BAR / 4, 3) for k in range(12)]
datos = dict(fps=FPS, dur=DUR, compas=round(BAR, 5), t22=T22,
             frases=[dict(n=a, voz=b, a=c, b=d) for a, b, c, d in filas],
             palabras={k: v for k, v in pal.items()},
             nivel=[round(float(v), 3) for v in suave], golpes=golpes)
open('07-produccion/animacion/datos.js', 'w').write('// Generado por preparar-datos.py: no editar a mano.\nwindow.DATOS = '
                                                    + json.dumps(datos, ensure_ascii=False) + ';\n')
def srt_t(s):
    ms = int(round(s * 1000)); return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"
with open('10-entrega/KROOPY-60s.srt', 'w', encoding='utf-8') as f:
    for i, (k, v, a, b) in enumerate(filas, 1):
        fin = min(b + 0.3, filas[i][2] - 0.04) if i < len(filas) else min(DUR, b + 1.2)
        f.write(f"{i}\n{srt_t(a)} --> {srt_t(fin)}\n{TEXTO[k]}\n\n")
print(f'datos.js: {n} fotogramas, {sum(len(v) for v in pal.values())} palabras; subtítulos: {len(filas)} frases')
