# Mezcla de audio del anuncio: voz (máster) + música, con la música bajando sola cuando hay voz.
# uso: python3 -I mezclar.py <voz.wav> <musica.wav> <salida.wav> [v3|v2|v1] [efectos.wav]
#   v3 (por defecto): como la v2, pero la música 2,5 dB más alta (pediste «un poquitín más alta») y con la pista de
#        efectos de sonido (efectos.py), que también baja un poco (4 dB) cuando hay voz.
#   v2: la música se coloca respecto al volumen de la voz (vale con cualquier archivo de canción),
#        baja más bajo el diálogo y no vuelve a subir en las pausas cortas entre frases;
#        bajo la voz baja sobre todo la parte media y aguda (donde está la voz) y menos el bajo y el bombo,
#        para que se sigan notando.
#   v1: la primera mezcla (16 dic 2026), que se guarda para poder repetirla.
# Salida a -14 LUFS integrados y como máximo -1 dBTP (subida de volumen exacta + limitador suave).
# Los efectos de sonido se añadirán como otra pista.
import subprocess, sys, os, numpy as np
voz_p, mus_p, out = sys.argv[1], sys.argv[2], sys.argv[3]
PERFILES = {
    'v3': dict(NIVEL=('voz', -6.5), BAJADA_AGUDOS=-11.0, BAJADA_GRAVES=-6.0, CORTE=200.0,
               ATAQUE=0.06, SUELTA=0.60, ANTICIPO=0.10, MANTENER=0.70, CLIMAX=78.42, CLIMAX_DB=3.0,
               BAJADA_EFECTOS=-4.0, TECHO=-1.6),   # techo más bajo: los golpes hacen que AAC/MP3 se pasen un poco al codificar
    'v2': dict(NIVEL=('voz', -9.0),          # sin voz, la música queda 9 LU por debajo del volumen medio de la voz
               BAJADA_AGUDOS=-11.0,          # bajo la voz: lo que está por encima de 200 Hz baja 11 dB...
               BAJADA_GRAVES=-6.0,           # ...y el bajo y el bombo solo 6 dB
               CORTE=200.0,
               ATAQUE=0.06, SUELTA=0.60, ANTICIPO=0.10,
               MANTENER=0.70,                # si la siguiente frase llega en menos de 0,7 s, la música no vuelve a subir
               CLIMAX=78.42, CLIMAX_DB=3.0),
    'v1': dict(NIVEL=('fijo', -3.0), BAJADA_AGUDOS=-11.0, BAJADA_GRAVES=-11.0, CORTE=None,
               ATAQUE=0.06, SUELTA=0.45, ANTICIPO=0.08, MANTENER=0.0,
               CLIMAX=78.45, CLIMAX_DB=2.0),
}
nombre = sys.argv[4] if len(sys.argv) > 4 else 'v3'
efx_p = sys.argv[5] if len(sys.argv) > 5 else None
P = PERFILES[nombre]
SR = 48000

def leer(p, filtro=None):
    cmd = ['ffmpeg','-v','error','-i',p] + (['-af',filtro] if filtro else []) + ['-ac','2','-ar',str(SR),'-f','f32le','-']
    return np.frombuffer(subprocess.run(cmd,capture_output=True,check=True).stdout, np.float32).reshape(-1,2).copy()
def filtrar(x, filtro):
    r = subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-af',filtro,'-f','f32le','-'],
                       input=x.astype(np.float32).tobytes(),capture_output=True,check=True).stdout
    return np.frombuffer(r, np.float32).reshape(-1,2)
def guardar(x, p, codec='pcm_f32le'):
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-c:a',codec,p],
                   input=x.astype(np.float32).tobytes(),check=True)
def medir(p):
    e = subprocess.run(['ffmpeg','-hide_banner','-nostats','-i',p,'-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr
    e = e[e.rindex('Summary:'):]
    return float(e.split('I:')[1].split('LUFS')[0]), float(e.split('Peak:')[1].split('dBFS')[0])
# ponderación K (BS.1770, 48 kHz), para medir el volumen como lo oye la gente
PONDERACION_K = ('biquad=b0=1.53512485958697:b1=-2.69169618940638:b2=1.19839281085285:a0=1:a1=-1.69065929318241:a2=0.73248077421585,'
                 'biquad=b0=1:b1=-2:b2=1:a0=1:a1=-1.99004745483398:a2=0.99007225036621')

# voz: quitar graves que no aportan y compresión suave para que se entienda sobre la música
voz = leer(voz_p, 'highpass=f=80,acompressor=threshold=-24dB:ratio=2.5:attack=5:release=90:makeup=2dB')
mus = leer(mus_p)
n = max(len(voz), len(mus)); voz = np.pad(voz, ((0,n-len(voz)),(0,0))); mus = np.pad(mus, ((0,n-len(mus)),(0,0)))
tmp = out + '.tmp.wav'

# nivel base de la música
if P['NIVEL'][0] == 'voz':
    guardar(voz, tmp); I_voz = medir(tmp)[0]
    guardar(mus, tmp); I_mus = medir(tmp)[0]
    base = I_voz + P['NIVEL'][1] - I_mus
    print(f"voz {I_voz:.1f} LUFS, canción {I_mus:.1f} LUFS → música a {base:+.1f} dB (queda {-P['NIVEL'][1]:.0f} LU por debajo de la voz)")
else:
    base = P['NIVEL'][1]

# cuándo hay voz, en ventanas de 10 ms
w = SR // 100
m = voz.mean(1); nw = len(m) // w
db = 20*np.log10(np.sqrt((m[:nw*w].reshape(nw,w)**2).mean(1)) + 1e-9)
habla = db > -42
a = int(round(P['ANTICIPO']*100)); h = int(round(P['MANTENER']*100))
antes = lambda x: np.concatenate([x[a:], np.zeros(a, bool)])     # empieza a bajar un poco antes de la palabra
if h:
    activo = habla.copy()                       # mantener bajada la música durante las pausas cortas
    for k in range(1, h+1): activo[k:] |= habla[:-k]
    activo |= antes(activo)
else:                                           # v1, tal cual se hizo: solo el anticipo
    activo = antes(habla)
ka, ks = 1 - np.exp(-0.01/P['ATAQUE']), 1 - np.exp(-0.01/P['SUELTA'])
def envolvente(bajada, con_nivel=True):
    g = np.zeros(nw); cur = 0.0
    for i, t in enumerate(np.where(activo, bajada, 0.0)):
        cur += (t - cur) * (ka if t < cur else ks); g[i] = cur
    tt = np.arange(nw) * 0.01
    if con_nivel: g = g + base + np.clip((tt - P['CLIMAX']) / 0.05, 0, 1) * P['CLIMAX_DB']
    gan = np.repeat(10**(g/20), w); return np.pad(gan, (0, n-len(gan)), mode='edge')[:, None]
if P['CORTE']:                                  # dos bandas (Linkwitz-Riley de 4.º orden: al sumarse, quedan planas)
    f = P['CORTE']
    graves = filtrar(mus, f'lowpass=f={f},lowpass=f={f}'); agudos = filtrar(mus, f'highpass=f={f},highpass=f={f}')
    musica = graves * envolvente(P['BAJADA_GRAVES']) + agudos * envolvente(P['BAJADA_AGUDOS'])
else:
    musica = mus * envolvente(P['BAJADA_AGUDOS'])
mezcla = voz + musica
if efx_p:                                       # efectos: a su volumen (ya está ajustado respecto a la voz) y algo más bajos bajo la voz
    efx = leer(efx_p); efx = np.pad(efx, ((0, max(0, n - len(efx))), (0, 0)))[:n]
    efectos = efx * envolvente(P.get('BAJADA_EFECTOS', 0.0), con_nivel=False)
    mezcla = mezcla + efectos

guardar(mezcla, tmp)
I0, tp0 = medir(tmp)
# subida exacta hasta -14 LUFS con un limitador suave delante del pico (-1 dBTP); se repite si hace falta afinar
subida, lim = -14.0 - I0, 0.82
TECHO = P.get('TECHO', -1.0)
for _ in range(4):
    subprocess.run(['ffmpeg','-v','error','-y','-i',tmp,'-af',f'volume={subida:.2f}dB,alimiter=limit={lim}:attack=4:release=80:level=false',
                    '-ar',str(SR),'-c:a','pcm_s24le',out],check=True)
    I, tp = medir(out)
    if abs(I + 14.0) <= 0.2 and tp <= TECHO: break
    subida += -14.0 - I
    if tp > TECHO: lim *= 10**((TECHO - 0.1 - tp)/20)
os.remove(tmp)
print(f"antes: {I0:.1f} LUFS, pico {tp0:.1f} dBTP → después: {I:.1f} LUFS, pico {tp:.1f} dBTP (subida {subida:+.1f} dB, limitador {20*np.log10(lim):.1f} dB)")

# control: cuánto sobresale la voz de la música, en ventanas de 400 ms con ponderación K
def sonoridad(x):
    k = filtrar(x, PONDERACION_K); v = int(0.4*SR); p = int(0.1*SR)
    e = (k**2).sum(1); c = np.concatenate([[0], np.cumsum(e)])
    i = np.arange(0, len(e)-v, p); return -0.691 + 10*np.log10((c[i+v]-c[i])/v + 1e-12), i/SR
Lv, t = sonoridad(voz); Lm, _ = sonoridad(musica)
habla400 = Lv > (np.percentile(Lv[Lv > -60], 50) - 10)
sin_voz = Lv < -60
print(f"mientras se habla: la voz queda {np.median(Lv[habla400]-Lm[habla400]):.1f} LU por encima de la música "
      f"(10 % de los momentos: menos de {np.percentile(Lv[habla400]-Lm[habla400],10):.1f} LU)")
if efx_p:
    Lme, _ = sonoridad(musica + efectos)
    print(f"mientras se habla: la voz queda {np.median(Lv[habla400]-Lme[habla400]):.1f} LU por encima de música + efectos "
          f"(10 % de los momentos: menos de {np.percentile(Lv[habla400]-Lme[habla400],10):.1f} LU)")
ref = np.median(Lv[habla400])
for a_, b_, nom in [(5.9, 90, 'pausas sin voz'), (81.4, 88.8, 'logo (81,4–88,8 s)')]:
    sel = sin_voz & (t >= a_) & (t + 0.4 <= b_) & (Lm > -70)
    if sel.any(): print(f"{nom}: la música queda {ref - np.median(Lm[sel]):.1f} LU por debajo de la voz")
