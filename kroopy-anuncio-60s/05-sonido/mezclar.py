# Mezcla del anuncio de 60 s: voz de GUILLE (máster) + «Berlín» montada a 60 s + efectos, con la música bajando sola
# cuando se habla. Parte de la mezcla v3 del anuncio de 90 s (la que pediste más movida y más alta), con la música algo más arriba.
# uso (desde kroopy-anuncio-60s/):
#   python3 -I 05-sonido/mezclar.py 05-sonido/voz/voz-master.wav 05-sonido/musica/musica-60s.wav 05-sonido/efectos-60s.wav \
#           05-sonido/mezcla-60s.wav [carpeta-de-stems]
#
# - Voz: paso alto a 80 Hz y compresión suave para que se entienda encima de la música.
# - Música: sin voz queda 3,5 LU por debajo del volumen medio de la voz (con 6,5 los huecos entre frases se quedaban
#   vacíos). Bajo la voz baja en dos bandas: lo que está por encima de 200 Hz (donde vive la voz) 9 dB, el bajo y el
#   bombo solo 5 dB, para que el ritmo se siga notando.
#   No vuelve a subir en las pausas de menos de 0,7 s entre frases. En el clímax (remolino «Crea…», 45,6–51,9 s) +2 dB.
# - Efectos: ya vienen ajustados respecto a la voz (efectos.py) y bajan 4 dB más mientras se habla.
# - Salida a -14 LUFS integrados, pico real ≤ -1,6 dBTP (margen para que AAC no se pase), 48 kHz, 24 bits.
# - Con [carpeta-de-stems] guarda también las tres pistas por separado (voz, música, efectos) ya con su volumen y la misma
#   subida final, para poder rehacer la mezcla o cambiar la canción sin tocar lo demás.
import os, subprocess, sys, numpy as np
voz_p, mus_p, efx_p, out = sys.argv[1:5]
stems = sys.argv[5] if len(sys.argv) > 5 else None
SR = 48000
NIVEL = -3.5                      # música sin voz respecto a la voz (LU)
BAJADA_AGUDOS, BAJADA_GRAVES, CORTE = -9.0, -5.0, 200.0
ATAQUE, SUELTA, ANTICIPO, MANTENER = 0.06, 0.40, 0.10, 0.70   # suelta más rápida: la música vuelve antes en los huecos
CLIMAX = (45.59, 51.94, 2.0)      # desde, hasta, dB
BAJADA_EFECTOS = -4.0
TECHO = -1.6

def leer(p, filtro=None):
    cmd = ['ffmpeg', '-v', 'error', '-i', p] + (['-af', filtro] if filtro else []) + ['-ac', '2', '-ar', str(SR), '-f', 'f32le', '-']
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).copy()
def filtrar(x, filtro):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', filtro, '-f', 'f32le', '-'],
                       input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout
    return np.frombuffer(r, np.float32).reshape(-1, 2)
def guardar(x, p, codec='pcm_f32le'):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', codec, p],
                   input=x.astype(np.float32).tobytes(), check=True)
def medir(p):
    e = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', p, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    e = e[e.rindex('Summary:'):]
    return float(e.split('I:')[1].split('LUFS')[0]), float(e.split('Peak:')[1].split('dBFS')[0])
PONDERACION_K = ('biquad=b0=1.53512485958697:b1=-2.69169618940638:b2=1.19839281085285:a0=1:a1=-1.69065929318241:a2=0.73248077421585,'
                 'biquad=b0=1:b1=-2:b2=1:a0=1:a1=-1.99004745483398:a2=0.99007225036621')

voz = leer(voz_p, 'highpass=f=80,acompressor=threshold=-24dB:ratio=2.5:attack=5:release=90:makeup=2dB')
mus = leer(mus_p); efx = leer(efx_p)
n = int(60.0 * SR)
fit = lambda x: np.pad(x, ((0, max(0, n - len(x))), (0, 0)))[:n]
voz, mus, efx = fit(voz), fit(mus), fit(efx)
tmp = out + '.tmp.wav'

guardar(voz, tmp); I_voz = medir(tmp)[0]
guardar(mus, tmp); I_mus = medir(tmp)[0]
base = I_voz + NIVEL - I_mus
print(f'voz {I_voz:.1f} LUFS, música {I_mus:.1f} LUFS → música a {base:+.1f} dB ({-NIVEL:.1f} LU por debajo de la voz sin hablar)')

# cuándo hay voz, en ventanas de 10 ms
w = SR // 100
m = voz.mean(1); nw = len(m) // w
db = 20 * np.log10(np.sqrt((m[:nw * w].reshape(nw, w) ** 2).mean(1)) + 1e-9)
habla = db > -42
a, h = int(round(ANTICIPO * 100)), int(round(MANTENER * 100))
activo = habla.copy()
for k in range(1, h + 1): activo[k:] |= habla[:-k]                       # no subir en pausas cortas
activo |= np.concatenate([activo[a:], np.zeros(a, bool)])                # empezar a bajar un poco antes de la palabra
ka, ks = 1 - np.exp(-0.01 / ATAQUE), 1 - np.exp(-0.01 / SUELTA)
tt = np.arange(nw) * 0.01
clim = np.clip((tt - CLIMAX[0]) / 0.05, 0, 1) * np.clip((CLIMAX[1] - tt) / 0.03, 0, 1) * CLIMAX[2]
def envolvente(bajada, nivel=0.0, extra=0.0):
    g = np.zeros(nw); cur = 0.0
    for i, t in enumerate(np.where(activo, bajada, 0.0)):
        cur += (t - cur) * (ka if t < cur else ks); g[i] = cur
    gan = np.repeat(10 ** ((g + nivel + extra) / 20), w); return np.pad(gan, (0, n - len(gan)), mode='edge')[:, None]
graves = filtrar(mus, f'lowpass=f={CORTE},lowpass=f={CORTE}'); agudos = filtrar(mus, f'highpass=f={CORTE},highpass=f={CORTE}')
musica = graves * envolvente(BAJADA_GRAVES, base, clim) + agudos * envolvente(BAJADA_AGUDOS, base, clim)
efectos = efx * envolvente(BAJADA_EFECTOS)
mezcla = voz + musica + efectos

guardar(mezcla, tmp)
I0, tp0 = medir(tmp)
subida, lim = -14.0 - I0, 0.82
for _ in range(5):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-af', f'volume={subida:.2f}dB,alimiter=limit={lim}:attack=4:release=80:level=false',
                    '-ar', str(SR), '-c:a', 'pcm_s24le', out], check=True)
    I, tp = medir(out)
    if abs(I + 14.0) <= 0.2 and tp <= TECHO: break
    subida += -14.0 - I
    if tp > TECHO: lim *= 10 ** ((TECHO - 0.1 - tp) / 20)
os.remove(tmp)
print(f'antes: {I0:.1f} LUFS, pico {tp0:.1f} dBTP → después: {I:.1f} LUFS, pico {tp:.1f} dBTP (subida {subida:+.1f} dB, limitador {20 * np.log10(lim):.1f} dB)')
if stems:
    os.makedirs(stems, exist_ok=True)
    g = 10 ** (subida / 20)
    for nom, x in [('voz', voz), ('musica', musica), ('efectos', efectos)]:
        guardar(x * g, os.path.join(stems, f'stem-{nom}.wav'))
    print(f'stems en {stems} (con la misma subida; sin el limitador final)')

# control: cuánto sobresale la voz, en ventanas de 400 ms con ponderación K
def sonoridad(x):
    k = filtrar(x, PONDERACION_K); v = int(0.4 * SR); p = int(0.1 * SR)
    e = (k ** 2).sum(1); cs = np.concatenate([[0], np.cumsum(e)])
    i = np.arange(0, len(e) - v, p); return -0.691 + 10 * np.log10((cs[i + v] - cs[i]) / v + 1e-12), i / SR
Lv, t = sonoridad(voz); Lm, _ = sonoridad(musica); Lme, _ = sonoridad(musica + efectos)
hab = Lv > (np.percentile(Lv[Lv > -60], 50) - 10)
print(f'mientras se habla: la voz queda {np.median(Lv[hab] - Lm[hab]):.1f} LU por encima de la música '
      f'(10 % de los momentos: menos de {np.percentile(Lv[hab] - Lm[hab], 10):.1f} LU) y {np.median(Lv[hab] - Lme[hab]):.1f} LU '
      f'por encima de música + efectos (10 %: {np.percentile(Lv[hab] - Lme[hab], 10):.1f} LU)')
