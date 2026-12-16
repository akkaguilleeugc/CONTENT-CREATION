# Monta la pista de música de 90 s del anuncio a partir de «Ain't In LA» (ADÉLA), cortando por compases.
# uso: python3 -I montar-musica.py "<cancion.mp3>" <salida.wav> [vevo|drive]
#   vevo  (por defecto) archivo «AD LA - Aint In LA - AdelaMusicVEVO» que enviaste el 16 dic 2026
#   drive primer archivo, el de Drive (mezcla v1); se guarda para poder repetirla
#
# Cada versión del archivo tiene su propia rejilla de compases y su propio plan de cortes:
# las dos grabaciones están alineadas en el tiempo, pero la de VEVO es otra mezcla, con bajo y batería casi todo el rato.
import subprocess, sys, numpy as np

PLANES = {
    # 139,00 BPM, compás 1 en 2,695 s. Los golpes reales caen entre 10 y 30 ms después de la rejilla:
    # cada corte se hace justo antes del golpe.
    #   00:00.0–05.9  sin canción: gancho con efectos de sonido
    #   00:05.9       compás 1, entra la canción con «Soy KROO»
    #   00:05.9–40.4  compases 1–20   estrofa y sección B (mañana, idea, guion, subtítulos, modo estudio)
    #   00:40.4–54.3  compases 25–32  sección B; en 31–32 se van el bajo y el bombo (pre-estribillo)
    #   00:54.3–68.1  compases 33–40  ESTRIBILLO 1 con el gym, hábitos, mensajes y música
    #   00:68.1–75.0  compases 67–70  vuelve la calma: el móvil y «¿qué tal la semana?»
    #   00:75.0–78.4  compases 71–72  se van el bajo y el bombo: «Tú pones las ganas; yo me acuerdo del resto»
    #   00:78.4       compás 73       ESTRIBILLO 2 (clímax) justo al acabar esa frase: «Una palabra… y todo en orden», logo
    #   00:85.3–88.8  compases 103–104 final real de la canción, sin batería; acaba en 88,8 y su cola llega al 90,0
    'vevo': dict(BPM=139.00, C0=0.968, T0=5.906,
                 TRAMOS=[(1, 20), (25, 40), (67, 76), (103, None)],
                 ADELANTO=[0.030, 0.030, 0.030], ENTRADA=0.005, CLIMAX=(73, 'estribillo 2')),
    # 138,95 BPM, compás 1 en 2,666 s (mezcla v1). Plan original: estribillo final en el compás 99.
    'drive': dict(BPM=138.95, C0=0.93908486, T0=5.906,
                  TRAMOS=[(1, 20), (25, 43), (96, None)],
                  ADELANTO=[0.030, 0.100], ENTRADA=0.0, CLIMAX=(99, 'estribillo final')),
}
src, out = sys.argv[1], sys.argv[2]
P = PLANES[sys.argv[3] if len(sys.argv) > 3 else 'vevo']
SR = 48000
BAR = 4 * 60 / P['BPM']
compas = lambda n: P['C0'] + n * BAR    # compás n empieza en C0 + n·BAR
T0, TRAMOS, ADELANTO = P['T0'], P['TRAMOS'], P['ADELANTO']
XF = 0.020                              # fundido cruzado en cada unión
FIN, FUNDIDO = 90.0, 1.1

raw = subprocess.run(['ffmpeg','-v','error','-i',src,'-ac','2','-ar',str(SR),'-f','f32le','-'],capture_output=True,check=True).stdout
song = np.frombuffer(raw, np.float32).reshape(-1, 2)
mix = np.zeros((int(FIN * SR), 2), np.float32)
t_anuncio = T0
log = []; climax = None
for k, (a, b) in enumerate(TRAMOS):
    ini_src = compas(a)
    dur = (compas(b + 1) - compas(a)) if b is not None else FIN - t_anuncio
    pre = ADELANTO[k - 1] if k > 0 else 0.0                 # empieza antes, para entrar con el fundido
    post = ADELANTO[k] if k < len(ADELANTO) and b is not None else 0.0
    s0 = int(round((ini_src - pre) * SR)); s1 = int(round((ini_src + dur - post + XF) * SR))
    seg = song[s0:s1].copy()
    n = int((XF if k > 0 else P['ENTRADA']) * SR)           # entrada con fundido de potencia constante; en VEVO ya suena algo
    if n: seg[:n] *= np.sin(np.linspace(0, np.pi / 2, n))[:, None]   # antes del compás 1, así que también ahí
    if b is not None:                                       # salida con fundido
        n = int(XF * SR); seg[-n:] *= np.cos(np.linspace(0, np.pi / 2, n))[:, None]
    d0 = int(round((t_anuncio - pre) * SR))
    d1 = min(len(mix), d0 + len(seg)); mix[d0:d1] += seg[:d1 - d0]
    log.append(f"compases {a}–{b if b else 'final'}: canción {ini_src:7.3f}s → anuncio {t_anuncio:6.3f}s")
    c = P['CLIMAX'][0]
    if a <= c and (b is None or c <= b): climax = t_anuncio + (c - a) * BAR
    t_anuncio += dur
f = int(FUNDIDO * SR); mix[-f:] *= np.linspace(1, 0, f)[:, None] ** 2
subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-c:a','pcm_s24le',out],input=mix.tobytes(),check=True)
print("\n".join(log))
print(f"{P['CLIMAX'][1]} (compás {P['CLIMAX'][0]}) en el anuncio: {climax:.3f}s")
