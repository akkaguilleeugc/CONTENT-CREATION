# Monta la pista de música de 90 s del anuncio a partir de «Ain't In LA» (ADÉLA), cortando por compases.
# uso: python3 -I montar-musica.py "<cancion.mp3>" <salida.wav>
#
# Tempo 138,95 BPM y compás 1 en 2,666 s (análisis del 16 dic 2026). Los cortes se han comprobado con los golpes reales:
# coinciden a unos 10 ms.
#
# Plan (tiempos del anuncio, voz del guion v4, tomas A):
#   00:00.0–05.9  sin canción: gancho con efectos de sonido
#   00:05.9       entra la canción en el compás 1 (revelación de KROO)
#   00:05.9–40.4  compases 1–20   estrofa con bajo y primera parte de la sección B (mañana, contenido, publicar, estudio)
#   00:40.4–52.5  compases 25–31  pre-estribillo: baja en el aviso de las 16:20 y sube hasta el gym
#   00:52.5–73.3  compases 32–43  estribillo 1: gym, trackers, todo el día, móvil
#   00:73.3–78.5  compases 96–98  final del puente, casi en silencio: «Tú pones las ganas; yo me acuerdo del resto»
#   00:78.45      compás 99       ESTRIBILLO FINAL (clímax) justo al acabar la frase: «Una palabra… y todo en orden», logo
#   00:88.8–90.0  final real de la canción y su cola, con fundido
import subprocess, sys, numpy as np
src, out = sys.argv[1], sys.argv[2]
SR = 48000
BPM, C0 = 138.95, 0.93908486            # compás n empieza en C0 + n·BAR
BAR = 4 * 60 / BPM
compas = lambda n: C0 + n * BAR
T0 = 5.906                              # el compás 1 suena en el segundo 5,906 del anuncio
TRAMOS = [(1, 20), (25, 43), (96, None)] # compases (incluidos); None = hasta el final del anuncio
ADELANTO = [0.030, 0.100]               # cada unión se hace este tiempo antes del tiempo fuerte (el estribillo tiene un golpe de anacrusa)
XF = 0.020                              # fundido cruzado en cada unión
FIN, FUNDIDO = 90.0, 1.1

raw = subprocess.run(['ffmpeg','-v','error','-i',src,'-ac','2','-ar',str(SR),'-f','f32le','-'],capture_output=True,check=True).stdout
song = np.frombuffer(raw, np.float32).reshape(-1, 2)
mix = np.zeros((int(FIN * SR), 2), np.float32)
t_anuncio = T0
log = []
for k, (a, b) in enumerate(TRAMOS):
    ini_src = compas(a)
    dur = (compas(b + 1) - compas(a)) if b is not None else FIN - t_anuncio
    pre = ADELANTO[k - 1] if k > 0 else 0.0                 # empieza antes, para entrar con el fundido
    post = ADELANTO[k] if k < len(ADELANTO) and b is not None else 0.0
    s0 = int(round((ini_src - pre) * SR)); s1 = int(round((ini_src + dur - post + XF) * SR))
    seg = song[s0:s1].copy()
    if k > 0:                                               # entrada con fundido de potencia constante
        n = int(XF * SR); seg[:n] *= np.sin(np.linspace(0, np.pi / 2, n))[:, None]
    if b is not None:                                       # salida con fundido
        n = int(XF * SR); seg[-n:] *= np.cos(np.linspace(0, np.pi / 2, n))[:, None]
    d0 = int(round((t_anuncio - pre) * SR))
    d1 = min(len(mix), d0 + len(seg)); mix[d0:d1] += seg[:d1 - d0]
    log.append(f"compases {a}–{b if b else 'final'}: canción {ini_src:7.3f}s → anuncio {t_anuncio:6.3f}s")
    t_anuncio += dur
f = int(FUNDIDO * SR); mix[-f:] *= np.linspace(1, 0, f)[:, None] ** 2
subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-c:a','pcm_s24le',out],input=mix.tobytes(),check=True)
print("\n".join(log))
print(f"estribillo final (compás 99) en el anuncio: {T0 + 20*BAR + 19*BAR + 3*BAR:.3f}s")
