# Efectos de sonido del anuncio, sintetizados (sin bancos de sonido de terceros) y colocados en los tiempos exactos de la
# animación (animacion/anuncio.html). Sale una pista aparte, para poder subirla, bajarla o quitarla en la mezcla.
# uso: python3 -I efectos.py <salida.wav>
#
# Qué suena:
#   transiciones   «whoosh» de aire en cada cambio de escena y en la isla al abrirse
#   golpes         impacto grave cuando entra la canción (5,9 s), cuando vuelve el estribillo (54,3 s) y en el clímax (78,4 s),
#                  cada uno con una subida antes
#   la isla        el sonido de KROO al oír su nombre (660 → 880 → 1320 Hz), avisos, grabar, enfoque, descanso
#   la interfaz    marcas de tareas hechas, etiquetas, series del gym, teclas, captura de pantalla, toques en el móvil
#   el gancho      las pestañas abriéndose, un zumbido que se para en seco con «KROO.» y todo absorbido por la isla
#   el logo        destellos al aparecer el logotipo y Kroo
# Cada tipo tiene un volumen objetivo respecto a la voz (sonoridad momentánea, ponderación K). El script lo mide y ajusta solo.
import subprocess, sys, numpy as np

SR = 48000
DUR = 90.0
BEAT = 60 / 139
rng = np.random.default_rng(139)

# ------------------------------------------------------------------ utilidades
def tt(d): return np.arange(int(d * SR)) / SR
def fades(x, a=0.003, b=0.01):
    n, m = int(a * SR), int(b * SR)
    if n: x[:n] *= np.linspace(0, 1, n)
    if m: x[-m:] *= np.linspace(1, 0, m)
    return x
def svf(x, fc, q=0.7, modo='bp'):
    """filtro de estado variable con frecuencia que cambia muestra a muestra"""
    fc = np.broadcast_to(np.asarray(fc, float), x.shape)
    f = 2 * np.sin(np.pi * np.minimum(fc, SR / 6) / SR)
    y = np.empty_like(x); lp = bp = 0.0; d = 1 / q
    for i in range(len(x)):
        hp = x[i] - lp - d * bp; bp += f[i] * hp; lp += f[i] * bp
        y[i] = bp if modo == 'bp' else (lp if modo == 'lp' else hp)
    return y
def ruido(d): return rng.standard_normal(int(d * SR))
def norm(x): return x / (np.abs(x).max() + 1e-12)

# ------------------------------------------------------------------ sonidos
def campana(f, d=0.9, tau=0.22, brillo=1.0):
    t = tt(d); x = np.zeros_like(t)
    for k, (m, a) in enumerate([(1, 1), (2.0, .35 * brillo), (3.01, .14 * brillo), (4.17, .06 * brillo)]):
        x += a * np.sin(2 * np.pi * f * m * t) * np.exp(-t / (tau / (1 + 0.6 * k)))
    return fades(x, 0.002, 0.05)
def kroo():           # KROO te escucha: 660 → 880 → 1320 Hz
    x = np.zeros(int(1.1 * SR))
    for i, (f, a) in enumerate([(660, 1), (880, .85), (1320, .7)]):
        c = campana(f, 0.9, 0.2) * a; s = int(i * 0.065 * SR); x[s:s + len(c)] += c
    return x
def aviso(notas, sep=0.11, tau=0.25):
    x = np.zeros(int((sep * len(notas) + 1.0) * SR))
    for i, f in enumerate(notas):
        c = campana(f, 1.0, tau); s = int(i * sep * SR); x[s:s + len(c)] += c * (1 - 0.15 * i)
    return x
def pop(f0=900, d=0.09):
    t = tt(d); f = f0 * (1 + 1.5 * np.exp(-t / 0.012))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.025)
    x[:int(0.002 * SR)] += ruido(0.002) * 0.3
    return fades(x, 0.001, 0.01)
def tic(f0=3200):
    t = tt(0.05)
    x = np.sin(2 * np.pi * f0 * t) * np.exp(-t / 0.008) + svf(ruido(0.05), 5000, 1.2) * np.exp(-t / 0.004) * 0.8
    return fades(x, 0.0005, 0.01)
def tecla():
    t = tt(0.04); x = svf(ruido(0.04), 2600 + rng.uniform(-500, 500), 1.5) * np.exp(-t / 0.006)
    return fades(x, 0.0005, 0.005)
def toque():          # dedo en la pantalla del móvil
    t = tt(0.08); x = np.sin(2 * np.pi * 180 * t) * np.exp(-t / 0.015) + svf(ruido(0.08), 1800, 1) * np.exp(-t / 0.006) * 0.5
    return fades(x, 0.0005, 0.01)
def bloop(f0=260, f1=760, d=0.16):   # Kroo salta
    t = tt(d); f = f0 * (f1 / f0) ** np.clip(t / (d * 0.7), 0, 1)
    return fades(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * np.clip(t / d, 0, 1)) ** 0.7, 0.002, 0.02)
def bip(f=1000, d=0.13): return fades(np.sin(2 * np.pi * f * tt(d)) * 0.9, 0.005, 0.02)
def obturador():
    x = np.zeros(int(0.25 * SR))
    for s, f in [(0, 3500), (0.075, 2400)]:
        c = svf(ruido(0.03), f, 1.2) * np.exp(-tt(0.03) / 0.007); i = int(s * SR); x[i:i + len(c)] += c
    x[:int(0.06 * SR)] += np.sin(2 * np.pi * 120 * tt(0.06)) * np.exp(-tt(0.06) / 0.015) * 0.6
    return fades(x, 0.0005, 0.02)
def aire(d=0.75, f=(500, 4200, 1400), pico=0.5):   # «whoosh»: ruido con un filtro que sube y baja
    t = tt(d); u = t / d
    fc = np.where(u < pico, f[0] * (f[1] / f[0]) ** (u / pico), f[1] * (f[2] / f[1]) ** ((u - pico) / (1 - pico)))
    env = np.where(u < pico, (u / pico) ** 2, ((1 - u) / (1 - pico)) ** 1.5)
    return svf(ruido(d), fc, 0.9) * env
def subida(d=2.5, f0=300, f1=6000):   # se carga hacia el golpe
    t = tt(d); u = t / d
    x = svf(ruido(d), f0 * (f1 / f0) ** u, 1.4) * u ** 2.2
    x += 0.35 * np.sin(2 * np.pi * np.cumsum(150 * (6 ** u)) / SR) * u ** 3
    return fades(x, 0.05, 0.004)
def golpe(d=2.2):
    t = tt(d); f = 38 + 34 * np.exp(-t / 0.12)
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.45)
    cuerpo = svf(ruido(d), 900, 0.8, 'lp') * np.exp(-t / 0.07)
    chasquido = svf(ruido(d), 4000, 0.8, 'hp') * np.exp(-t / 0.012)
    return fades(sub + 0.8 * cuerpo + 0.5 * chasquido, 0.0005, 0.2)
def brillo(d=1.0, n=14, f=(2200, 6500)):   # destellos
    x = np.zeros(int((d + 0.6) * SR))
    for _ in range(n):
        c = campana(rng.uniform(*f), 0.5, 0.08, 0.5) * rng.uniform(0.4, 1); s = int(rng.uniform(0, d) * SR); x[s:s + len(c)] += c
    return x
def zumbido(d=3.35, corte=3.3):   # gancho: tensión grave que se para en seco (como una cinta) en «KROO.»
    t = tt(d); vel = np.where(t < corte - 0.22, 1.0, np.clip((corte - t) / 0.22, 0, 1))
    fase = np.cumsum(vel) / SR
    x = (np.sin(2 * np.pi * 55 * fase) + 0.6 * np.sin(2 * np.pi * 82.4 * fase) + 0.25 * np.sin(2 * np.pi * 110 * fase * 1.003))
    x *= (0.6 + 0.4 * np.sin(2 * np.pi * 5.5 * t)) * np.clip(t / 1.4, 0, 1) ** 1.5 * (t < corte)
    return fades(x, 0.01, 0.01)

# ------------------------------------------------------------------ la línea de tiempo (la misma que anuncio.html)
EV = []   # (tiempo, sonido, tipo, panorama -1…1, dB extra sobre el objetivo de su tipo)
def ev(t, x, tipo, pan=0.0, db=0.0): EV.append((t, x, tipo, pan, db))

# gancho: las pestañas que se abren (mismos números aleatorios que la animación)
semilla = [7]
def rnd(): semilla[0] = semilla[0] * 16807 % 2147483647; return semilla[0] / 2147483647
for i in range(30):
    rnd(); x = rnd(); rnd(); z = -1500 + rnd() * 1500; rnd(); rnd(); t0 = 0.05 + i / 30 * 2.6 + rnd() * 0.25; rnd()
    ev(t0 + 0.05, pop(rng.uniform(700, 1500), 0.08), 'pestaña', (x - 0.5) * 1.6, -8 * (1 - (z + 1500) / 1500))   # las lejanas, más flojas
ev(0.0, zumbido(), 'zumbido')
ev(3.30, kroo(), 'kroo', 0.1)                                   # «KROO.»
ev(3.80, aire(0.35, (1500, 6000, 3000), 0.4), 'isla')          # se abre la respuesta
ev(5.906 - 1.45, subida(1.45, 400, 7000), 'subida')            # todo absorbido por la isla
ev(5.906, golpe(), 'golpe')                                    # entra la canción
ev(6.15, bloop(), 'kroo-salta', 0.2)                           # Kroo asoma
ev(8.55, brillo(0.9), 'brillo', -0.3)                          # logotipo
# cambios de escena
for b in [11.75, 18.95, 26.8, 33.4, 40.35, 43.4, 52.8, 59.6, 64.4, 68.9, 71.6]:
    w = aire(0.8); ev(b - 0.4, w, 'transicion', 0.0)
# la isla: KROO te escucha y responde
for t in [11.85, 18.7, 33.4, 43.62, 52.75, 71.62]: ev(t, kroo(), 'kroo', 0.1)
for t in [13.58, 22.42, 27.0, 35.36, 45.7, 55.9]: ev(t, aire(0.35, (1500, 6000, 3000), 0.4), 'isla')
ev(21.14, aviso([1047, 1568]), 'aviso')                        # idea guardada en KROOPY
ev(31.8, aviso([1319, 1047]), 'aviso')                         # publicación en 30 minutos
ev(40.42, aviso([880, 880], 0.14, 0.15), 'aviso')              # ¿vuelves a lo tuyo?
ev(64.42, aviso([1175, 1568], 0.09, 0.18), 'aviso')            # mensaje de WhatsApp
ev(73.62, aviso([1047, 1319, 1568], 0.09), 'aviso')            # revisión semanal
ev(24.6, bip(), 'bip')                                         # grabar
ev(39.05, campana(523, 1.0, 0.3), 'aviso-suave')               # empieza el enfoque
ev(57.95, campana(587, 1.0, 0.3), 'aviso-suave')               # empieza el descanso
# la interfaz
for i in range(7): ev(16.27 + i * BEAT / 2, tic(2400 + 160 * i), 'tic', 0.3)                 # tu día, bloque a bloque
for t in [36.3, 36.95, 37.6, 38.7]: ev(t, tic(2900), 'tic', 0.35)                           # modo estudio: hecho
for i in range(4): ev(54.25 + i * BEAT, tic(2600 + 200 * i), 'tic', 0.3)                    # series del press banca
for t, p in [(27.86, -0.2), (28.35, 0.5), (29.3, -0.1), (30.55, 0.4)]: ev(t, pop(1100), 'etiqueta', p)
for t in [21.15, 45.85, 58.2]: ev(t, pop(950), 'etiqueta', 0.3)
for t, p in [(47.3, -0.3), (47.95, 0.0), (48.55, 0.3)]: ev(t, pop(800), 'etiqueta', p)
for i, t in enumerate([59.80, 60.61, 61.25, 62.02]): ev(t, pop(420 + 40 * i, 0.12), 'palabra', -0.4)   # hábitos, agua…
ev(42.05, toque(), 'toque', 0.3)                               # pulsas «5 min»
ev(48.6, obturador(), 'obturador')                             # captura de pantalla
ev(65.5, toque(), 'toque', 0.3)                                # responder
for k in range(13): ev(65.8 + k * 0.8 / 13 + rng.uniform(-0.01, 0.01), tecla(), 'tecla', 0.25)
ev(67.02, aire(0.3, (800, 3500, 2000), 0.5), 'isla', 0.3)      # aparece la música
for t in [69.55, 70.45]: ev(t, toque(), 'toque', 0.2)          # el móvil
ev(74.3, brillo(1.3, 10), 'brillo', 0.2)                       # repaso de la semana
# subidas y golpes del estribillo y del clímax
ev(54.25 - 2.4, subida(2.4), 'subida')
ev(54.25, golpe(), 'golpe-medio')
ev(78.424 - 2.6, subida(2.6), 'subida')
ev(78.424, golpe(), 'golpe')
ev(80.2, aire(0.9, (300, 3000, 6000), 0.55), 'transicion')     # la píldora se abre en el logotipo
ev(80.45, brillo(1.0, 16), 'brillo')
ev(80.7, bloop(240, 820, 0.18), 'kroo-salta', 0.0)
ev(82.0, tic(2000), 'tic')

# volumen de cada tipo respecto a la voz (LU de sonoridad momentánea máxima, 400 ms)
OBJETIVO = {'golpe': -3, 'golpe-medio': -7, 'subida': -10, 'transicion': -11, 'isla': -19, 'kroo': -13, 'aviso': -11,
            'aviso-suave': -16, 'bip': -15, 'tic': -19, 'etiqueta': -17, 'palabra': -15, 'toque': -19, 'tecla': -24,
            'obturador': -14, 'brillo': -16, 'kroo-salta': -15, 'pestaña': -21, 'zumbido': -15}
# si en ese momento se está hablando, el efecto queda al menos estos LU por debajo de la voz (los golpes pueden acercarse más)
SEPARACION = {'golpe': 4, 'golpe-medio': 5, 'subida': 7, 'zumbido': 8}
REVERB = {'golpe': .5, 'golpe-medio': .5, 'kroo': .35, 'aviso': .3, 'aviso-suave': .3, 'brillo': .45, 'etiqueta': .2, 'palabra': .25,
          'pestaña': .3, 'kroo-salta': .2, 'transicion': .15, 'subida': .2}

# ------------------------------------------------------------------ medida (ponderación K, BS.1770)
K = ('biquad=b0=1.53512485958697:b1=-2.69169618940638:b2=1.19839281085285:a0=1:a1=-1.69065929318241:a2=0.73248077421585,'
     'biquad=b0=1:b1=-2:b2=1:a0=1:a1=-1.99004745483398:a2=0.99007225036621')
def kfilt(x):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', K, '-f', 'f32le', '-'],
                       input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout
    return np.frombuffer(r, np.float32)
def momentanea_max(x):
    k = kfilt(np.pad(x, (0, int(0.4 * SR)))); v = int(0.4 * SR)
    c = np.concatenate([[0], np.cumsum(k.astype(float) ** 2)]); m = (c[v:] - c[:-v]).max() / v
    return -0.691 + 10 * np.log10(2 * m + 1e-12)    # x2: el mismo sonido en los dos canales
def momentanea_serie(x):
    k = kfilt(np.pad(x, (0, int(0.4 * SR)))).astype(float) ** 2; v = int(0.4 * SR); p = int(0.1 * SR)
    c = np.concatenate([[0], np.cumsum(k)])
    return -0.691 + 10 * np.log10(2 * (c[v:len(c):p] - c[:len(c) - v:p]) / v + 1e-12)
voz = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', '04-voiceover/kroo-anuncio-voz-master.wav', '-ac', '1', '-ar', str(SR),
                                    '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32)
kv = kfilt(voz).astype(float) ** 2; v = int(0.4 * SR); p = int(0.1 * SR)
c = np.concatenate([[0], np.cumsum(kv)]); Lv = -0.691 + 10 * np.log10(2 * (c[v:len(c):p] - c[:len(c) - v:p]) / v + 1e-12)
REF = np.median(Lv[Lv > np.percentile(Lv[Lv > -60], 50) - 10])
print(f'voz: sonoridad momentánea mediana al hablar {REF:.1f} LUFS')

# ------------------------------------------------------------------ montaje
n = int(DUR * SR); seco = np.zeros((n, 2)); envio = np.zeros((n, 2))
medidas = {}
ajustados = []
for t, x, tipo, pan, db in EV:
    x = norm(x); L = momentanea_max(x)
    objetivo = REF + OBJETIVO[tipo] + db
    # ventana a ventana (400 ms, cada 100 ms): donde la voz suena de verdad, el efecto queda al menos SEPARACION LU por debajo
    i0 = int(np.floor(t * 10)); desfase = int(round((t - i0 / 10) * SR))
    Le = momentanea_serie(np.concatenate([np.zeros(desfase), x])) + objetivo - L
    lv = Lv[i0:i0 + len(Le)]; Le = Le[:len(lv)]; habla = lv > REF - 6
    if habla.any():
        falta = SEPARACION.get(tipo, 10) - (lv[habla] - Le[habla]).min()
        if falta > 0: objetivo -= min(falta, 12); ajustados.append(f'{tipo} {t:.2f} s −{min(falta, 12):.1f} dB')
    g = 10 ** ((objetivo - L) / 20); x = x * g
    medidas.setdefault(tipo, []).append(L + 20 * np.log10(g) - REF)
    a = (pan + 1) * np.pi / 4; st = np.stack([x * np.cos(a), x * np.sin(a)], 1) * np.sqrt(2)
    i = int(round(t * SR)); j = min(n, i + len(st)); seco[i:j] += st[:j - i]; envio[i:j] += st[:j - i] * REVERB.get(tipo, 0.1)
# reverberación: cola de ruido que decae (0,9 s), distinta en cada canal, más oscura al final
ir_t = tt(0.9); ir = np.stack([svf(rng.standard_normal(len(ir_t)), 5000 - 3500 * ir_t / 0.9, 0.7, 'lp') * np.exp(-ir_t / 0.25) for _ in range(2)], 1)
ir /= np.sqrt((ir ** 2).sum(0))
F = 1 << int(np.ceil(np.log2(n + len(ir))))
cola = np.stack([np.fft.irfft(np.fft.rfft(envio[:, k], F) * np.fft.rfft(ir[:, k], F), F)[:n] for k in range(2)], 1)
mezcla = seco + cola * 0.5
f = int(1.1 * SR); mezcla[-f:] *= np.linspace(1, 0, f)[:, None] ** 2
# se guarda en coma flotante: puede pasar de 0 dBFS sin recortarse; el volumen final lo pone la mezcla
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_f32le', sys.argv[1]],
               input=mezcla.astype(np.float32).tobytes(), check=True)
print(f'{len(EV)} efectos · pico {20 * np.log10(np.abs(mezcla).max()):.1f} dBFS · {len(ajustados)} bajados por coincidir con la voz:')
print('  ' + ' · '.join(ajustados))
for k, vals in medidas.items(): print(f'  {k:12s} ×{len(vals):2d}  {np.mean(vals):+.1f} LU respecto a la voz')
