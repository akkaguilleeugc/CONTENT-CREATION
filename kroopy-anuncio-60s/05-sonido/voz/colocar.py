# Coloca la voz de GUILLE (narrador y KROO) en la línea de tiempo de 60 s, en la rejilla de «Berlín» (139,98 BPM).
# uso: python3 -I colocar.py <dir_originales> <seleccion de 18 letras A/B> <salida.wav> <palabras.tsv>
#   ej.: python3 -I colocar.py originales AAAAAAAAAAAAAAAAAA voz-master.wav voz-master.tsv
# Cada frase entra para que su primera palabra suene en el instante de PLAN (segundos del anuncio).
# Las frases de tambor (1 y 15) se cortan por palabras y cada palabra cae en su golpe (cada 2 tiempos = 0,857 s).
# Las palabras y sus tiempos salen de palabras.json (alineación de ElevenLabs), corregidos con el ataque real del audio.
import subprocess, sys, os, json, numpy as np
src, sel, out, tsv = sys.argv[1:5]
assert len(sel) == 18 and set(sel) <= {'A', 'B'}, 'hace falta una letra A/B por frase (18)'
SR = 48000
BAR = 240 / 139.98; BEAT = BAR / 4
T22 = 0.50                                   # el compás 22 de la canción suena en 0,50 s del anuncio
c = lambda n, tiempo=0: T22 + (n - 22) * BAR + tiempo * BEAT   # compás n, tiempo 0–3
PLAN = {   # frase: instante de la primera palabra, o lista de instantes (uno por palabra)
  1:  [c(22), c(22, 2), c(23), c(23, 2), c(24)],          # Idea. Guion. Grabar. Editar. Publicar.
  2:  ('palabra', 2, c(25, 1)),                           # «vez» cae en el golpe en que se rompe el tambor
  3:  c(26),                                              # entra el bombo: espacio Ice
  4:  c(29, 1),                                           # Hasta hoy. (la música se corta aquí)
  5:  ('palabra', 2, c(30, 2)),                           # «Krúpi» en el 2.º golpe tras la caída (14,22 s)
  6:  c(31, 3) - 0.07,
  7:  c(35) + 0.15, 8: c(37) + 0.15, 9: c(39) + 0.15, 10: c(41) + 0.15, 11: c(43) + 0.15,   # funciones, 2 compases cada una
  12: c(45),                                              # compás sin bombo: la isla de KROO
  13: c(46) + 0.29,
  14: c(47) + 0.06,                                       # KROO responde enseguida
  15: [c(48, 2), c(49), c(49, 2), c(50)],                 # Crea. Planifica. Publica. Crece.
  16: c(52) + 0.42,                                       # tras el corte seco (51,94 s)
  17: c(53) + 0.08,                                       # 53,66 s: vuelve la canción con su final real
  18: c(54) + 0.18,
}
TARGET_DB = -20.0
words = json.load(open(os.path.join(src, 'palabras.json')))
def load(p):
    raw = subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True,check=True).stdout
    return np.frombuffer(raw, np.float32).copy()
def env_db(x):
    w = SR // 200; n = len(x) // w
    return 20*np.log10(np.sqrt((x[:n*w].reshape(n, w)**2).mean(1)) + 1e-9), w
def ataque(x, desde, hasta):                  # primer instante (s) con voz entre desde y hasta
    db, w = env_db(x); a, b = int(desde*SR/w), int(hasta*SR/w)
    on = np.where(db[a:b] > -38)[0]
    return (a + on[0]) * w / SR if len(on) else desde
def nivel(x):
    db, _ = env_db(x); v = db[db > -40]; return 20*np.log10(np.sqrt((10**(v/10)).mean()))
def fade(y, a=0.006, b=0.02):
    y = y.copy(); fa, fb = int(a*SR), int(b*SR)
    y[:fa] *= np.linspace(0, 1, fa); y[-fb:] *= np.linspace(1, 0, fb); return y
mix = np.zeros(SR*60, np.float32); filas = []; pal = []
for n in range(1, 19):
    s = sel[n-1]; x = load(os.path.join(src, f'L{n:02d}_toma{s}.mp3'))
    x *= 10**((TARGET_DB - nivel(x))/20)
    ws = [w for w in words[f'L{n:02d}{s}']['words'] if not w['text'].startswith('[')]
    dur = len(x)/SR
    # cortes entre palabras: a mitad del hueco
    bordes = [0.0] + [(ws[i]['end'] + ws[i+1]['start'])/2 for i in range(len(ws)-1)] + [dur]
    p = PLAN[n]
    if isinstance(p, list):                   # cada palabra en su golpe
        trozos = [(i, t) for i, t in enumerate(p)]
    else:
        trozos = None
    if trozos:
        for i, t in trozos:
            a, b = bordes[i], bordes[i+1]
            at = ataque(x, a, b)
            seg = fade(x[int(a*SR):int(b*SR)])
            ini = t - (at - a); k = int(ini*SR); mix[k:k+len(seg)] += seg[:len(mix)-k]
            pal.append((n, ws[i]['text'], t, t + (ws[i]['end'] - at)))
        filas.append((n, s, p[0], p[-1] + ws[-1]['end'] - ataque(x, bordes[-2], bordes[-1])))
    else:
        if isinstance(p, tuple):              # ('palabra', i, t): la palabra i (desde 0) cae en t
            _, i, t = p; at_i = ataque(x, bordes[i], bordes[i+1]); off = t - at_i
        else:
            off = p - ataque(x, 0, bordes[1])
        seg = fade(x); k = int(round(off*SR))
        mix[max(0,k):k+len(seg)] += seg[max(0,-k):len(mix)-k]
        for w in ws: pal.append((n, w['text'], off + w['start'], off + w['end']))
        ini = off + ataque(x, 0, bordes[1]); fin = off + ws[-1]['end']
        filas.append((n, s, ini, fin))
pk = np.abs(mix).max()
if pk > 0.89: mix *= 0.89/pk
subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-ac','2','-c:a','pcm_s24le',out],
               input=mix.tobytes(), check=True)
with open(tsv, 'w') as f:
    f.write('frase\ttoma\tvoz\tempieza\tacaba\n')
    for n, s, a, b in filas: f.write(f"{n}\t{s}\t{'KROO' if n == 14 else 'NARRADOR'}\t{a:.3f}\t{b:.3f}\n")
    f.write('\nfrase\tpalabra\tempieza\tacaba\n')
    for n, w, a, b in pal: f.write(f'{n}\t{w}\t{a:.3f}\t{b:.3f}\n')
for n, s, a, b in filas: print(f'{n:2d} {s} {a:6.2f}–{b:6.2f}')
ant = 0
for n, s, a, b in filas:
    if a < ant: print(f'  ¡ojo! la frase {n} se pisa con la anterior ({a:.2f} < {ant:.2f})')
    ant = b
