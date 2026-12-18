# Monta la música de 60 s del anuncio a partir de «Berlín» (K4OS), cortando por compases.
# uso: python3 -I montar-musica.py "<Berlín.mp3>" <salida.wav>
#
# Rejilla medida en el archivo: 139,98 BPM (compás = 1,7145 s); el compás n empieza en 0,922 + n·1,7145 s.
# Los golpes reales caen a ±30 ms de la rejilla: cada corte se hace 30 ms antes, con un fundido de 20 ms.
#
#   anuncio        canción         qué es
#   00:00,0–00,5   —               silencio (solo efectos)
#   00:00,5        compás 22       entra sin bombo; el bombo vuelve poco a poco (22–29): el caos crece
#   00:12,9–14,2   (silencio)      «Hasta hoy.»: la música se corta en el 2.º tiempo del compás 29
#   00:14,2        compás 30       vuelve con todo: «Esto es KROOPY.»
#   00:22,8–39,9   compases 35–44  las cinco funciones (2 compases cada una); el 42 va sin bombo
#   00:39,9        compás 45       sin bombo: la isla de KROO
#   00:41,7–51,9   compases 46–51  lo más movido de la canción: KROO y «Crea. Planifica. Publica. Crece.» (compás 48)
#   00:51,9–53,7   (silencio)      corte seco: la tarjeta se convierte en el icono, «KROOPY.»
#   00:53,7–59,6   compás 113–fin  el final real de la canción: «Todo en su sitio.», «Pruébalo en kroopy.es.»
# El compás 51→113 se parece armónicamente (croma 0,96) a dos compases seguidos de la propia canción.
import subprocess, sys, numpy as np
src, out = sys.argv[1], sys.argv[2]
SR = 48000; BAR = 240 / 139.98; C0 = 0.9218
compas = lambda n: C0 + n * BAR
T22 = 0.50
anuncio = lambda n, tiempo=0: T22 + (n - 22) * BAR + tiempo * BAR / 4
PRE, XF, FIN = 0.030, 0.020, 60.0
raw = subprocess.run(['ffmpeg','-v','error','-i',src,'-ac','2','-ar',str(SR),'-f','f32le','-'],capture_output=True,check=True).stdout
song = np.frombuffer(raw, np.float32).reshape(-1, 2)
mix = np.zeros((int(FIN*SR), 2), np.float32)
def poner(desde_src, hasta_src, en_anuncio, fin_fundido=True):
    s0 = int(round((desde_src - PRE)*SR)); s1 = min(len(song), int(round((hasta_src - PRE + XF)*SR)))
    seg = song[s0:s1].copy(); n = int(XF*SR)
    seg[:n] *= np.sin(np.linspace(0, np.pi/2, n))[:, None]
    if fin_fundido: seg[-n:] *= np.cos(np.linspace(0, np.pi/2, n))[:, None]
    d0 = int(round((en_anuncio - PRE)*SR)); d1 = min(len(mix), d0 + len(seg)); mix[d0:d1] += seg[:d1-d0]
poner(compas(22), compas(52), anuncio(22))                       # 0,50 → 51,94 s
poner(compas(113), len(song)/SR + PRE - XF, anuncio(53), False)    # 53,66 s → final de la canción
# «Hasta hoy.»: silencio desde el 2.º tiempo del compás 29 hasta el compás 30
a, b = anuncio(29, 1), anuncio(30) - PRE
ia, ib = int(a*SR), int(b*SR); n = int(0.06*SR)
mix[ia:ia+n] *= np.linspace(1, 0, n)[:, None] ** 2; mix[ia+n:ib] = 0
f = int(0.8*SR); mix[-f:] *= np.linspace(1, 0, f)[:, None] ** 2
mix *= 10 ** (-3 / 20)                       # el MP3 decodificado pasa de 0 dBFS: 3 dB de margen (la mezcla fija el nivel)
subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-c:a','pcm_s24le',out],input=mix.tobytes(),check=True)
for k, v in [('caída (compás 30)', anuncio(30)), ('funciones (compás 35)', anuncio(35)), ('isla (compás 45)', anuncio(45)),
             ('lo más movido (46)', anuncio(46)), ('«Crea» (48, 3.er tiempo)', anuncio(48, 2)), ('corte seco', anuncio(52)),
             ('final de la canción (113)', anuncio(53)), ('último golpe (115)', anuncio(55))]:
    print(f'{k:28s} {v:6.2f} s')
