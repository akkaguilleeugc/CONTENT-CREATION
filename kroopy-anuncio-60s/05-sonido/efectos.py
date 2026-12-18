# Efectos de sonido del anuncio de 60 s, sintetizados aquí mismo (sin bancos de sonido de terceros) y colocados en los
# mismos instantes que la animación (07-produccion/animacion/anuncio.html). Sale una pista aparte para la mezcla.
# uso (desde kroopy-anuncio-60s/): python3 -I 05-sonido/efectos.py 05-sonido/efectos-60s.wav
#
# Los tiempos salen de la rejilla de «Berlín» (139,98 BPM) y de las palabras de la voz (datos.js), igual que en la animación.
# Qué suena:
#   el tambor     un clic por palabra («Idea. Guion. Grabar…») y un carraca que se acelera hasta que todo se rompe
#   la rotura     cristal que estalla, golpe y aire de las tarjetas; la tarjeta que llega a cámara y el corte a blanco
#   el caos       tarjetas que aparecen, el barrido del título, el parón de «Hasta hoy» y cada tarjeta que encaja en su sitio
#   la firma      «en su sitio»: un clic y dos notas (mi y si) cuando algo queda ordenado (13,6 s · icono 52,7 s · final 57,1 s)
#   la revelación golpe del drop, las seis piezas de KROOPY con notas que suben, el móvil, el brillo, las etiquetas
#   las funciones aire en cada cambio de función y los sonidos de cada interfaz (estrella, saltos de columna, arrastrar,
#                 contadores, casillas de hábitos, botón de entreno)
#   KROO          la isla que se abre, Kroo que salta, la campanita al oír «KROO», el tecleo, cada tarea marcada
#   el clímax     el remolino de tarjetas, un golpe por palabra («Crea. Planifica. Publica. Crece.»), la subida y el corte seco
#   la marca      la tarjeta que gira y se vuelve icono, el brillo del logotipo, la píldora de kroopy.es
# Cada tipo tiene un volumen objetivo respecto a la voz (sonoridad momentánea, ponderación K): el script lo mide y lo ajusta,
# y si en ese momento se habla, el efecto queda por debajo de la voz.
import json, os, subprocess, sys, numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
SR = 48000
DUR = 60.0
rng = np.random.default_rng(140)

# ------------------------------------------------------------------ la rejilla y las palabras (las mismas que la animación)
_s = open(os.path.join(RAIZ, '07-produccion', 'animacion', 'datos.js'), encoding='utf-8').read()
D = json.loads(_s[_s.index('{'):_s.rindex('}') + 1])
BAR = D['compas']; BEAT = BAR / 4
def c(n, b=0): return D['t22'] + (n - 22) * BAR + b * BEAT
def wt(n, i): return D['palabras'][str(n)][i][1]
T = dict(brk=c(25, 1), ice=c(26), hoy=c(29, 1), drop=c(30), f=[c(35), c(37), c(39), c(41), c(43)], isla=c(45), kick=c(46),
         crea=[c(48, 2), c(49), c(49, 2), c(50)], comp=c(50, 2), cut=c(52), fin=c(53), hit=c(55))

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
def sumar(partes, d):
    x = np.zeros(int(d * SR))
    for s, p in partes:
        i = int(s * SR); j = min(len(x), i + len(p)); x[i:j] += p[:j - i]
    return x
NOTA = lambda m: 440 * 2 ** ((m - 69) / 12)          # número MIDI → Hz

# ------------------------------------------------------------------ sonidos
def campana(f, d=0.9, tau=0.22, brillo=1.0):
    t = tt(d); x = np.zeros_like(t)
    for k, (m, a) in enumerate([(1, 1), (2.0, .35 * brillo), (3.01, .14 * brillo), (4.17, .06 * brillo)]):
        x += a * np.sin(2 * np.pi * f * m * t) * np.exp(-t / (tau / (1 + 0.6 * k)))
    return fades(x, 0.002, 0.05)
def tic(f0=3200, d=0.05):
    t = tt(d)
    x = np.sin(2 * np.pi * f0 * t) * np.exp(-t / 0.008) + svf(ruido(d), 5000, 1.2) * np.exp(-t / 0.004) * 0.8
    return fades(x, 0.0005, 0.01)
def pop(f0=900, d=0.09):
    t = tt(d); f = f0 * (1 + 1.5 * np.exp(-t / 0.012))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.025)
    x[:int(0.002 * SR)] += ruido(0.002) * 0.3
    return fades(x, 0.001, 0.01)
def tecla():
    t = tt(0.04); x = svf(ruido(0.04), 2600 + rng.uniform(-500, 500), 1.5) * np.exp(-t / 0.006)
    return fades(x, 0.0005, 0.005)
def toque():          # dedo en la pantalla
    t = tt(0.08); x = np.sin(2 * np.pi * 180 * t) * np.exp(-t / 0.015) + svf(ruido(0.08), 1800, 1) * np.exp(-t / 0.006) * 0.5
    return fades(x, 0.0005, 0.01)
def bloop(f0=260, f1=760, d=0.16):   # Kroo salta
    t = tt(d); f = f0 * (f1 / f0) ** np.clip(t / (d * 0.7), 0, 1)
    return fades(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * np.clip(t / d, 0, 1)) ** 0.7, 0.002, 0.02)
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
def golpe(d=2.2, cola=0.45):
    t = tt(d); f = 38 + 34 * np.exp(-t / 0.12)
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / cola)
    cuerpo = svf(ruido(d), 900, 0.8, 'lp') * np.exp(-t / 0.07)
    chasquido = svf(ruido(d), 4000, 0.8, 'hp') * np.exp(-t / 0.012)
    return fades(sub + 0.8 * cuerpo + 0.5 * chasquido, 0.0005, 0.2)
def brillo(d=1.0, n=14, f=(2200, 6500)):   # destellos
    x = np.zeros(int((d + 0.6) * SR))
    for _ in range(n):
        cc = campana(rng.uniform(*f), 0.5, 0.08, 0.5) * rng.uniform(0.4, 1); s = int(rng.uniform(0, d) * SR); x[s:s + len(cc)] += cc
    return x
def kroo():           # KROO te escucha: 660 → 880 → 1320 Hz (el mismo aviso que en la app)
    return sumar([(i * 0.065, campana(f, 0.9, 0.2) * a) for i, (f, a) in enumerate([(660, 1), (880, .85), (1320, .7)])], 1.1)
def aviso(notas, sep=0.11, tau=0.25):
    return sumar([(i * sep, campana(f, 1.0, tau) * (1 - 0.15 * i)) for i, f in enumerate(notas)], sep * len(notas) + 1.0)
def rotura(d=1.3):    # cristal que estalla: chasquido, cuerpo grave y lluvia de esquirlas cada vez más espaciadas
    t = tt(d)
    x = svf(ruido(d), 3500, 0.7, 'hp') * np.exp(-t / 0.04) * 1.2
    x += np.sin(2 * np.pi * np.cumsum(60 + 50 * np.exp(-t / 0.05)) / SR) * np.exp(-t / 0.18) * 0.8
    for k in range(46):
        s = 0.5 * (k / 46) ** 1.8 + rng.uniform(0, 0.02)
        p = campana(rng.uniform(2600, 9500), 0.35, rng.uniform(0.02, 0.08), 0.4) * rng.uniform(0.25, 1) * (1 - 0.6 * k / 46)
        i = int(s * SR); x[i:i + len(p)] += p[:len(x) - i]
    return fades(x, 0.0005, 0.1)
def carraca(tiempos, f0=1800, f1=4200):   # el tambor que gira cada vez más rápido
    d = tiempos[-1] - tiempos[0] + 0.1
    return sumar([(s - tiempos[0], tic(f0 * (f1 / f0) ** (k / max(1, len(tiempos) - 1)), 0.04) * (0.6 + 0.4 * k / len(tiempos)))
                  for k, s in enumerate(tiempos)], d)
def encaje(f=1400):   # una tarjeta que encaja en su hueco: clic seco con un poco de cuerpo
    t = tt(0.12)
    x = tic(f * 2, 0.05)
    x = np.pad(x, (0, len(t) - len(x))) + np.sin(2 * np.pi * f / 8 * t) * np.exp(-t / 0.02) * 0.8
    return fades(x, 0.0005, 0.02)
def firma():          # «en su sitio»: clic + mi y si (y un brillo de octava)
    return sumar([(0, encaje(1500) * 0.8), (0.02, campana(NOTA(76), 1.2, 0.3)), (0.11, campana(NOTA(83), 1.3, 0.35) * 0.9),
                  (0.11, campana(NOTA(88), 1.0, 0.18, 0.3) * 0.25)], 1.5)
def pieza(f):         # pieza de la placa que aterriza: golpe afinado
    t = tt(0.4)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.1) + 0.4 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t / 0.05)
    x += np.sin(2 * np.pi * 70 * t) * np.exp(-t / 0.05) * 0.9 + svf(ruido(0.4), 2500, 1) * np.exp(-t / 0.005) * 0.5
    return fades(x, 0.0005, 0.05)
def linea(d=1.6, f0=420, f1=980):   # la línea de la gráfica que se dibuja
    t = tt(d); u = t / d
    x = np.sin(2 * np.pi * np.cumsum(f0 * (f1 / f0) ** u) / SR) * np.sin(np.pi * u) ** 1.5
    return x + 0.3 * svf(ruido(d), f0 * 4 * (f1 / f0) ** u, 3) * np.sin(np.pi * u)
def conteo(a, b, ease_p=5, n=26, f=4200):   # ticks de contador que frenan como la cifra (ease-out)
    us = 1 - (1 - np.linspace(0, 1, n)) ** (1 / ease_p)     # instantes en que la cifra recorre partes iguales
    return [(a + u * (b - a), tic(f + rng.uniform(-200, 200), 0.03)) for u in us[1:]]

# ------------------------------------------------------------------ la línea de tiempo
EV = []   # (tiempo, sonido, tipo, panorama -1…1, dB extra sobre el objetivo de su tipo)
def ev(t, x, tipo, pan=0.0, db=0.0): EV.append((t, x, tipo, pan, db))

# 1 · el tambor de palabras y la rotura
ev(0.5, golpe(1.6, 0.35), 'golpe-medio')                          # primer tiempo de la canción
for k, w in enumerate(D['palabras']['1']): ev(w[1], tic(2200 + 180 * k), 'tambor', 0.1)
a0, a1 = 4.75, T['brk']
giros = [a0 + (a1 - a0) * (k / 14) ** (1 / 3) for k in range(1, 15)]   # el tambor pasa una palabra cada vez que 14·u³ sube 1
ev(giros[0], carraca(giros), 'carraca', 0.1)
ev(a0, subida(a1 - a0, 400, 7000), 'subida')
ev(T['brk'], rotura(), 'rotura')
ev(T['brk'], golpe(1.4, 0.3), 'golpe')
ev(T['brk'] + 0.03, aire(0.7, (800, 5000, 1500), 0.3), 'transicion', -0.4)
ev(T['brk'] + 0.08, aire(0.8, (600, 4500, 1200), 0.35), 'transicion', 0.4)
ev(T['brk'] + 0.2, aire(T['ice'] - T['brk'] - 0.2, (300, 2500, 5000), 0.92), 'transicion', 0.15, -2)   # la tarjeta llega a cámara
ev(T['ice'], aire(0.6, (5000, 1200, 500), 0.08), 'aire')                                               # corte a blanco

# 2 · el caos (Ice) y «Hasta hoy.»
for i in range(8): ev(wt(3, 9) + i * 0.2 + 0.05, pop(rng.uniform(700, 1200), 0.08), 'pop-suave', 0.5 if i % 2 else -0.5)
ev(wt(3, 9) - 0.15, aire(0.45, (1200, 6000, 2500), 0.55), 'barrido', 0.3)
ev(T['hoy'], aire(0.5, (5000, 300, 200), 0.05), 'paron')          # todo se congela
for i in range(6): ev(T['hoy'] + 0.08 + i * 0.07 + 0.25, encaje(1100 * 2 ** (i / 12 * 2)), 'encaje', [-0.5, 0.5, 0.5, -0.5, 0.0, 0.2][i])
ev(T['hoy'] + 0.08 + 5 * 0.07 + 0.3, firma(), 'firma')
ev(T['drop'] - 1.1, subida(1.1, 300, 6000), 'subida', 0, -2)

# 3 · la revelación
ev(T['drop'], golpe(), 'golpe')
ev(T['drop'] + 0.02, brillo(0.8, 12), 'brillo', 0.2)
for i, m in enumerate([64, 67, 69, 71, 74, 76]): ev(T['drop'] + i * BEAT, pieza(NOTA(m)), 'pieza', -0.3 + i * 0.12)
ev(16.75, aire(0.8, (400, 3000, 900), 0.5), 'transicion', 0.0, -3)        # la placa se va
ev(16.95, aire(0.6, (300, 2200, 800), 0.6), 'aire', 0.3)                   # sube el móvil
ev(17.35, golpe(0.8, 0.15), 'golpe-suave', 0.3)
ev(18.1, brillo(1.0, 10, (3000, 7500)), 'brillo', 0.4)                     # reflejo en la pantalla
for t_, p in [(wt(6, 1) + 0.2, 0.5), (wt(6, 3) + 0.15, -0.3), (wt(6, 5), 0.4)]: ev(t_ + 0.12, pop(1000), 'etiqueta', p)

# 4 · las funciones: aire en cada cambio
PAN = [-0.5, 0.0, -0.4, 0.0, 0.0]
for i in range(5): ev(T['f'][i] - 0.42, aire(0.75, (500, 4500, 1300), 0.58), 'transicion', PAN[i])
land = wt(7, 2) + 0.05                                                        # ideas: la tarjeta llega y se marca
ev(land - 0.55, aire(0.6, (600, 3500, 1500), 0.85), 'aire', 0.4)
ev(land, encaje(900), 'soltar', 0.3)
ev(wt(7, 5) - 0.1, aviso([NOTA(84), NOTA(91)], 0.07, 0.2), 'estrella', 0.3)
hops, HD = [T['f'][1] + 0.35, c(38), c(38, 1) - 0.06, wt(8, 6)], 0.24      # estudio: la tarjeta salta de columna (mismos tiempos
ev(hops[0] - 0.15, pop(800), 'etiqueta', -0.3)                                # que la animación: cada salto dura HD y cae en hops[k])
for k in (1, 2, 3):
    ev(hops[k] - HD - 0.02, aire(0.3, (1500, 5000, 2500), 0.6), 'aire', -0.3 + 0.25 * k, -3)
    ev(hops[k], encaje(1000 * 2 ** (k * 2 / 12)), 'soltar', -0.3 + 0.25 * k)
ev(hops[3] + 0.04, aviso([NOTA(84), NOTA(88), NOTA(91)], 0.07, 0.22), 'aviso', 0.4)   # ✓ Publicado
for k, t1 in enumerate([wt(9, 2) + 0.15, wt(9, 3) + 0.55]):                  # calendario: arrastrar y soltar
    ev(t1 - 0.55, aire(0.5, (500, 2500, 1200), 0.5), 'aire', -0.2, -4)
    ev(t1, encaje(1200 + 150 * k), 'soltar', -0.2 + 0.3 * k)
for s, x in conteo(T['f'][3] + 0.15, wt(10, 3) + 0.2): ev(s, x, 'conteo', -0.3)   # analítica: la cifra sube y los ticks frenan con ella
ev(T['f'][3] + 0.15, linea(wt(10, 3) + 0.25 - T['f'][3] - 0.15), 'linea', 0.2)   # la línea se dibuja a la vez que sube la cifra
for i in range(2): ev(wt(10, 3) - 0.08 + i * 0.2, pop(950 + 90 * i), 'etiqueta', 0.3)   # tarjetas de «qué te funciona» (16:9 añade una 3.ª, muda)
for i in range(13):                                                           # hábitos: casillas en escala
    ev(T['f'][4] + 0.35 + i * BEAT / 2, pop(NOTA([60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88][i]) * 1.0, 0.1), 'casilla', 0.35)
ev(wt(11, 6) - 0.05, toque(), 'toque', 0.3)
ev(wt(11, 6), pop(1300), 'etiqueta', 0.3)

# 5 · KROO y el clímax
ev(T['kick'] - 0.14, aire(0.45, (1500, 6000, 3000), 0.4), 'isla')            # la isla se abre con el golpe (igual que en pantalla)
ev(wt(13, 0), bloop(), 'kroo-salta')                                          # Kroo asoma
ev(wt(13, 2), kroo(), 'kroo', 0.1)                                            # «KROO»: te escucha
k0, k1 = wt(13, 0) + 0.1, wt(13, 2) + 0.2
for k in range(0, 23, 2): ev(k0 + (k1 - k0) * k / 23, tecla(), 'tecla', 0.1)
for i in range(4): ev(wt(13, 2) + 0.05 + i * 0.07, pop(600 + 60 * i, 0.07), 'pop-suave', 0.0, -3)
for i in range(4):                                                            # cada tarea, en su sitio y marcada
    tl = wt(14, 0) + 0.1 + i * BEAT * 0.9
    ev(tl, encaje(1000), 'encaje', 0.0, -3)
    ev(tl + 0.12, aviso([NOTA(79 + 2 * i)], 0.1, 0.15), 'check', 0.25)
for k in range(6):                                                            # remolino de tarjetas
    ev(T['crea'][0] - 0.35 + k * 0.62, aire(0.95, (400, 3200, 900), 0.5), 'remolino', 0.6 if k % 2 else -0.6)
for i, t_ in enumerate(T['crea']): ev(t_, golpe(1.2, 0.25), 'palabra', 0.0, i * 0.7)   # Crea. Planifica. Publica. Crece.
ev(T['comp'] + 0.05, subida(T['cut'] - T['comp'] - 0.05, 300, 8000), 'subida', 0, 1)
ev(T['cut'], golpe(0.9, 0.12), 'corte')                                         # corte seco

# 6 · la marca
ev(T['cut'] + 0.05, aire(0.5, (1500, 7000, 3000), 0.5), 'flip')
ev(T['cut'] + 0.75, firma(), 'firma')                                           # la tarjeta ya es el icono
ev(T['cut'] + 0.75, brillo(0.6, 8, (3500, 8000)), 'brillo', -0.2)
ev(wt(16, 0) - 0.05, aire(0.5, (800, 3500, 6000), 0.7), 'aire', 0.3, -3)        # sale el logotipo
ev(T['fin'] - 0.3, aire(0.8, (300, 2500, 900), 0.5), 'transicion', 0.0, -4)     # todo va a su composición final (empieza 0,3 s antes)
ev(T['fin'] + 0.1, aire(0.7, (250, 1800, 700), 0.6), 'aire', 0.5, -2)           # entra el móvil
ev(wt(18, 0), pop(1150), 'etiqueta', 0.0, 2)                                    # kroopy.es
ev(T['hit'], firma(), 'firma', 0.0, 1)
ev(T['hit'] + 0.02, brillo(1.2, 14), 'brillo')

# volumen de cada tipo respecto a la voz (LU de sonoridad momentánea máxima, 400 ms)
OBJETIVO = {'golpe': -3, 'golpe-medio': -8, 'golpe-suave': -14, 'corte': -4, 'rotura': -5, 'subida': -10, 'transicion': -12,
            'aire': -17, 'barrido': -16, 'paron': -14, 'tambor': -18, 'carraca': -15, 'pop-suave': -21, 'encaje': -15, 'firma': -11,
            'pieza': -13, 'brillo': -17, 'etiqueta': -18, 'estrella': -15, 'soltar': -16, 'aviso': -13, 'conteo': -24, 'linea': -25,
            'casilla': -18, 'toque': -19, 'isla': -17, 'kroo': -12, 'kroo-salta': -15, 'tecla': -25, 'check': -16, 'remolino': -16,
            'palabra': -9, 'flip': -15}
# si en ese momento se habla, el efecto queda al menos estos LU por debajo de la voz (los golpes pueden acercarse más)
SEPARACION = {'golpe': 4, 'golpe-medio': 5, 'corte': 4, 'rotura': 5, 'palabra': 5, 'subida': 7, 'firma': 7}
REVERB = {'golpe': .5, 'golpe-medio': .5, 'corte': .2, 'rotura': .45, 'kroo': .35, 'aviso': .3, 'check': .3, 'brillo': .45,
          'etiqueta': .2, 'estrella': .35, 'firma': .4, 'pieza': .35, 'casilla': .25, 'kroo-salta': .2, 'transicion': .15,
          'subida': .2, 'palabra': .4, 'encaje': .15, 'pop-suave': .3}

# ------------------------------------------------------------------ medida (ponderación K, BS.1770)
K = ('biquad=b0=1.53512485958697:b1=-2.69169618940638:b2=1.19839281085285:a0=1:a1=-1.69065929318241:a2=0.73248077421585,'
     'biquad=b0=1:b1=-2:b2=1:a0=1:a1=-1.99004745483398:a2=0.99007225036621')
def kfilt(x):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', K, '-f', 'f32le', '-'],
                       input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout
    return np.frombuffer(r, np.float32)
def momentanea_max(x):
    k = kfilt(np.pad(x, (0, int(0.4 * SR)))); v = int(0.4 * SR)
    cs = np.concatenate([[0], np.cumsum(k.astype(float) ** 2)]); m = (cs[v:] - cs[:-v]).max() / v
    return -0.691 + 10 * np.log10(2 * m + 1e-12)    # x2: el mismo sonido en los dos canales
def momentanea_serie(x):
    k = kfilt(np.pad(x, (0, int(0.4 * SR)))).astype(float) ** 2; v = int(0.4 * SR); p = int(0.1 * SR)
    cs = np.concatenate([[0], np.cumsum(k)])
    return -0.691 + 10 * np.log10(2 * (cs[v:len(cs):p] - cs[:len(cs) - v:p]) / v + 1e-12)
voz = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(AQUI, 'voz', 'voz-master.wav'), '-ac', '1', '-ar', str(SR),
                                    '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32)
kv = kfilt(voz).astype(float) ** 2; v = int(0.4 * SR); p = int(0.1 * SR)
cs = np.concatenate([[0], np.cumsum(kv)]); Lv = -0.691 + 10 * np.log10(2 * (cs[v:len(cs):p] - cs[:len(cs) - v:p]) / v + 1e-12)
REF = np.median(Lv[Lv > np.percentile(Lv[Lv > -60], 50) - 10])
print(f'voz: sonoridad momentánea mediana al hablar {REF:.1f} LUFS')

# ------------------------------------------------------------------ montaje
n = int(DUR * SR); seco = np.zeros((n, 2)); envio = np.zeros((n, 2))
medidas, ajustados = {}, []
for t, x, tipo, pan, db in EV:
    x = norm(x); Lx = momentanea_max(x)
    objetivo = REF + OBJETIVO[tipo] + db
    # ventana a ventana (400 ms, cada 100 ms): donde la voz suena de verdad, el efecto queda al menos SEPARACION LU por debajo
    i0 = int(np.floor(t * 10)); desfase = int(round((t - i0 / 10) * SR))
    Le = momentanea_serie(np.concatenate([np.zeros(desfase), x])) + objetivo - Lx
    lv = Lv[i0:i0 + len(Le)]; Le = Le[:len(lv)]; habla = lv > REF - 6
    if habla.any():
        falta = SEPARACION.get(tipo, 10) - (lv[habla] - Le[habla]).min()
        if falta > 0: objetivo -= min(falta, 12); ajustados.append(f'{tipo} {t:.2f} s −{min(falta, 12):.1f} dB')
    g = 10 ** ((objetivo - Lx) / 20); x = x * g
    medidas.setdefault(tipo, []).append(Lx + 20 * np.log10(g) - REF)
    a = (pan + 1) * np.pi / 4; st = np.stack([x * np.cos(a), x * np.sin(a)], 1) * np.sqrt(2)
    i = int(round(t * SR)); j = min(n, i + len(st)); seco[i:j] += st[:j - i]; envio[i:j] += st[:j - i] * REVERB.get(tipo, 0.1)
# reverberación: cola de ruido que decae (0,9 s), distinta en cada canal, más oscura al final
ir_t = tt(0.9); ir = np.stack([svf(rng.standard_normal(len(ir_t)), 5000 - 3500 * ir_t / 0.9, 0.7, 'lp') * np.exp(-ir_t / 0.25) for _ in range(2)], 1)
ir /= np.sqrt((ir ** 2).sum(0))
F = 1 << int(np.ceil(np.log2(n + len(ir))))
cola = np.stack([np.fft.irfft(np.fft.rfft(envio[:, k], F) * np.fft.rfft(ir[:, k], F), F)[:n] for k in range(2)], 1)
mezcla = seco + cola * 0.5
f = int(0.8 * SR); mezcla[-f:] *= np.linspace(1, 0, f)[:, None] ** 2
# se guarda en coma flotante: puede pasar de 0 dBFS sin recortarse; el volumen final lo pone la mezcla
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_f32le', sys.argv[1]],
               input=mezcla.astype(np.float32).tobytes(), check=True)
print(f'{len(EV)} efectos · pico {20 * np.log10(np.abs(mezcla).max()):.1f} dBFS · {len(ajustados)} bajados por coincidir con la voz:')
print('  ' + ' · '.join(ajustados))
for k, vals in medidas.items(): print(f'  {k:12s} ×{len(vals):2d}  {np.mean(vals):+.1f} LU respecto a la voz')
