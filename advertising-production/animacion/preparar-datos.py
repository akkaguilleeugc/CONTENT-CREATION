# Prepara los datos de la animación a partir del máster de voz: frases con su tiempo real, nivel de cada voz por fotograma
# (para que la isla y las barras se muevan con la voz de verdad) y los compases de la canción en el anuncio.
# uso: python3 -I animacion/preparar-datos.py   (desde advertising-production/)  → animacion/datos.js y 10-final-delivery/*.srt
import subprocess, json, numpy as np

SR, FPS, DUR = 48000, 30, 90.0
VOZ = '04-voiceover/kroo-anuncio-voz-master.wav'
LINEAS = [  # n, voz (A = Álvaro, K = KROO), empieza, acaba, texto  (guion v4, tomas A, tiempos del máster)
    (1, 'A', 0.20, 3.14, 'Tengo demasiadas pestañas abiertas…'),
    (2, 'A', 3.26, 3.71, 'KROO.'),
    (3, 'K', 3.83, 5.74, '¿Sí? Dame unas cuantas.'),
    (4, 'K', 6.04, 10.06, 'Soy KROO. Vivo arriba de tu pantalla: solo tienes que decir mi nombre.'),
    (5, 'A', 12.00, 13.38, 'KROO, ¿qué tengo hoy?'),
    (6, 'K', 13.63, 17.50, 'Te lo cuento: miro tu calendario y te organizo el día en bloques.'),
    (7, 'A', 19.20, 20.91, 'KROO, apunta esta idea.'),
    (8, 'K', 21.16, 26.38, '¡Guardada! Luego te escribo el guion con tu estilo y, mientras grabas, no te interrumpo.'),
    (9, 'K', 27.00, 32.89, 'Después, subtítulos y copy: te digo qué te funciona y cuándo publicar, y te aviso antes.'),
    (10, 'A', 33.60, 35.17, 'KROO, modo estudio.'),
    (11, 'K', 35.42, 40.00, 'Hecho: cierro distracciones, pongo tu música y empieza el enfoque.'),
    (12, 'A', 40.60, 43.22, 'Vale, vale.'),
    (13, 'A', 43.57, 45.51, 'KROO, busca la factura de marzo.'),
    (14, 'K', 45.76, 52.60, 'Aquí la tienes. Archivos, volumen, capturas: lo que me pidas. Lo delicado, con tu permiso.'),
    (15, 'A', 52.95, 55.70, 'Press banca: cuatro series de ocho.'),
    (16, 'K', 55.95, 59.36, 'Anotado. Te cuento el descanso y lo que toca la próxima vez.'),
    (17, 'K', 59.71, 64.28, 'Hábitos, agua, sueño, peso: me lo dices y lo apunto.'),
    (18, 'K', 64.58, 68.72, 'Tus mensajes, con la respuesta lista. Tu música, con la letra.'),
    (19, 'K', 69.02, 71.37, 'Y fuera del PC, me tienes en el móvil.'),
    (20, 'A', 71.72, 73.41, 'KROO, ¿qué tal la semana?'),
    (21, 'K', 73.66, 78.36, 'Lo repasamos juntos. Tú pones las ganas; yo me acuerdo del resto.'),
    (22, 'A', 78.86, 79.84, 'Una palabra…'),
    (23, 'K', 79.96, 81.30, '…y todo en orden.'),
]
# Compases de la canción en el anuncio (plan «vevo» de 05-music-and-sound/montar-musica.py): inicio de cada tramo y nº de compases
BAR = 240 / 139.0
TRAMOS = [(5.906, 20), (5.906 + 20 * BAR, 16), (5.906 + 36 * BAR, 10), (5.906 + 46 * BAR, 2)]

x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', VOZ, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                                 capture_output=True, check=True).stdout, np.float32)
n = int(DUR * FPS); w = SR // FPS
x = np.pad(x, (0, max(0, n * w - len(x))))[:n * w]
db = 20 * np.log10(np.sqrt((x.reshape(n, w) ** 2).mean(1)) + 1e-9)
lvl = np.clip((db + 48) / 34, 0, 1)                      # −48 dB → 0, −14 dB → 1
suave = np.zeros(n); c = 0.0
for i, v in enumerate(lvl):                              # sube rápido, baja más despacio (como un medidor)
    c += (v - c) * (0.7 if v > c else 0.28); suave[i] = c
quien = [''] * n
for _, v, a, b, _t in LINEAS:
    for i in range(int(a * FPS), min(n, int(b * FPS) + 1)): quien[i] = v
golpes = [round(t0 + k * BAR, 3) for t0, nb in TRAMOS for k in range(nb)]
datos = dict(fps=FPS, dur=DUR, lineas=[dict(n=a, voz=b, a=c, b=d, texto=e) for a, b, c, d, e in LINEAS],
             nivel=[round(float(v), 3) for v in suave], quien=''.join(q or '-' for q in quien), golpes=golpes, compas=round(BAR, 5))
open('animacion/datos.js', 'w').write('// Generado por preparar-datos.py: no editar a mano.\nwindow.DATOS = ' + json.dumps(datos, ensure_ascii=False) + ';\n')

def srt_t(s):
    ms = int(round(s * 1000)); return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"
with open('10-final-delivery/KROO-anuncio-90s.srt', 'w') as f:
    for i, (_, v, a, b, t) in enumerate(LINEAS, 1):
        fin = min(b + 0.25, LINEAS[i][2] - 0.04) if i < len(LINEAS) else b + 0.8   # sin solaparse con la siguiente
        f.write(f"{i}\n{srt_t(a)} --> {srt_t(fin)}\n{t}\n\n")
print(f"datos.js: {n} fotogramas, {len(golpes)} compases; subtítulos: {len(LINEAS)} frases")
