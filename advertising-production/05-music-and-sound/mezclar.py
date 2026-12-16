# Mezcla de audio del anuncio: voz (máster) + música, con la música bajando sola cuando hay voz.
# uso: python3 -I mezclar.py <voz.wav> <musica.wav> <salida.wav>
# Salida a -14 LUFS integrados y como máximo -1 dBTP (subida de volumen exacta + limitador suave). Los efectos de sonido se añadirán como otra pista.
import subprocess, sys, numpy as np
voz_p, mus_p, out = sys.argv[1], sys.argv[2], sys.argv[3]
SR = 48000
MUSICA_DB = -3.0          # nivel base de la música
BAJADA_DB = -11.0         # cuánto baja la música bajo la voz
ATAQUE, SUELTA, ANTICIPO = 0.06, 0.45, 0.08   # s: baja rápido, sube despacio, empieza a bajar un poco antes de la palabra
CLIMAX, CLIMAX_DB = 78.45, 2.0                # el estribillo final sube un poco más

def leer(p, filtro=None):
    cmd = ['ffmpeg','-v','error','-i',p] + (['-af',filtro] if filtro else []) + ['-ac','2','-ar',str(SR),'-f','f32le','-']
    return np.frombuffer(subprocess.run(cmd,capture_output=True,check=True).stdout, np.float32).reshape(-1,2).copy()
# voz: quitar graves que no aportan y compresión suave para que se entienda sobre la música
voz = leer(voz_p, 'highpass=f=80,acompressor=threshold=-24dB:ratio=2.5:attack=5:release=90:makeup=2dB')
mus = leer(mus_p)
n = max(len(voz), len(mus)); voz = np.pad(voz, ((0,n-len(voz)),(0,0))); mus = np.pad(mus, ((0,n-len(mus)),(0,0)))

w = SR // 100                                   # ventanas de 10 ms
m = voz.mean(1); nw = len(m) // w
db = 20*np.log10(np.sqrt((m[:nw*w].reshape(nw,w)**2).mean(1)) + 1e-9)
objetivo = np.where(db > -42, BAJADA_DB, 0.0)
a = int(ANTICIPO*100); objetivo = np.concatenate([objetivo[a:], np.zeros(a)])     # anticipo
g = np.zeros(nw); cur = 0.0
ka, ks = 1 - np.exp(-0.01/ATAQUE), 1 - np.exp(-0.01/SUELTA)
for i, t in enumerate(objetivo):
    cur += (t - cur) * (ka if t < cur else ks); g[i] = cur
g += MUSICA_DB
tt = np.arange(nw) * 0.01
g += np.clip((tt - CLIMAX) / 0.05, 0, 1) * CLIMAX_DB
gan = np.repeat(10**(g/20), w); gan = np.pad(gan, (0, n-len(gan)), mode='edge')
mezcla = voz + mus * gan[:, None]

tmp = out + '.tmp.wav'
subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-c:a','pcm_f32le',tmp],input=mezcla.astype(np.float32).tobytes(),check=True)
def medir(p):
    e = subprocess.run(['ffmpeg','-hide_banner','-nostats','-i',p,'-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr
    e = e[e.rindex('Summary:'):]
    I = float(e.split('I:')[1].split('LUFS')[0]); tp = float(e.split('Peak:')[1].split('dBFS')[0])
    return I, tp
I0, tp0 = medir(tmp)
# subida exacta hasta -14 LUFS con un limitador suave delante del pico (-1 dBTP); se repite si hace falta afinar
subida, lim = -14.0 - I0, 0.82
for _ in range(4):
    subprocess.run(['ffmpeg','-v','error','-y','-i',tmp,'-af',f'volume={subida:.2f}dB,alimiter=limit={lim}:attack=4:release=80:level=false',
                    '-ar',str(SR),'-c:a','pcm_s24le',out],check=True)
    I, tp = medir(out)
    if abs(I + 14.0) <= 0.2 and tp <= -1.0: break
    subida += -14.0 - I
    if tp > -1.0: lim *= 10**((-1.1 - tp)/20)
import os; os.remove(tmp)
print(f"antes: {I0:.1f} LUFS, pico {tp0:.1f} dBTP → después: {I:.1f} LUFS, pico {tp:.1f} dBTP (subida {subida:+.1f} dB, limitador {20*np.log10(lim):.1f} dB)")
