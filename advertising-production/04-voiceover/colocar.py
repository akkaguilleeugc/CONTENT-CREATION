# Coloca una toma por frase en la línea de tiempo de 90 s del guion v3.
# uso: python3 -I colocar.py <dir_originales> <seleccion 17 letras A/B> <salida.wav> [log.tsv]
import subprocess, sys, os, numpy as np
src, sel, out = sys.argv[1], sys.argv[2], sys.argv[3]
log = sys.argv[4] if len(sys.argv) > 4 else None
SR = 48000
# (línea, voz, tiempo del guion en s, hueco mínimo con la frase anterior)
LINEAS = [(1,'ALVARO',0.2,0),(2,'ALVARO',2.8,0.12),(3,'GUILLE',3.8,0.12),(4,'GUILLE',6.0,0.3),
          (5,'GUILLE',12.0,0.3),(6,'GUILLE',19.2,0.3),(7,'GUILLE',27.0,0.3),(8,'GUILLE',33.6,0.3),
          (9,'ALVARO',41.2,0.25),(10,'GUILLE',43.0,0.3),(11,'GUILLE',50.8,0.3),(12,'GUILLE',56.8,0.3),
          (13,'GUILLE',61.2,0.3),(14,'GUILLE',65.8,0.3),(15,'GUILLE',70.0,0.3),(16,'ALVARO',78.0,0.4),
          (17,'GUILLE',79.4,0.12)]
assert len(sel) == 17 and set(sel) <= {'A','B'}
TARGET_DB = -20.0          # RMS de la parte con voz, igual para las dos voces
def load(p):
    raw = subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True,check=True).stdout
    return np.frombuffer(raw, np.float32).copy()
def trim(x):
    w = SR//100; n = len(x)//w
    db = 20*np.log10(np.sqrt((x[:n*w].reshape(n,w)**2).mean(1))+1e-9)
    on = np.where(db > -42)[0]
    a = max(0, on[0]*w - int(0.08*SR)); b = min(len(x), (on[-1]+1)*w + int(0.12*SR))
    y = x[a:b].copy(); f = int(0.01*SR)
    y[:f] *= np.linspace(0,1,f); y[-f:] *= np.linspace(1,0,f)
    v = db[on[0]:on[-1]+1]; vr = 10**(v[v > -42]/20)
    return y, 20*np.log10(np.sqrt((vr**2).mean()))
mix = np.zeros(SR*90, np.float32); fin_prev = 0.0; filas = []
for (n, voz, t, gap), s in zip(LINEAS, sel):
    nombre = f"L{n:02d}_{voz}_toma{s}.mp3"
    y, lvl = trim(load(os.path.join(src, nombre)))
    y *= 10**((TARGET_DB - lvl)/20)
    ini = max(t, fin_prev + gap) if n > 1 else t
    i = int(ini*SR); mix[i:i+len(y)] += y[:len(mix)-i]
    fin_prev = ini + len(y)/SR
    filas.append(f"{n}\t{voz}\t{s}\t{t:.2f}\t{ini:.2f}\t{fin_prev:.2f}\t{ini-t:+.2f}")
pk = np.abs(mix).max(); 
if pk > 0.89: mix *= 0.89/pk
subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-ac','2','-c:a','pcm_s24le',out],input=mix.tobytes(),check=True)
txt = "linea\tvoz\ttoma\tguion\tempieza\tacaba\tdesfase\n" + "\n".join(filas)
print(txt)
if log: open(log,'w').write(txt+"\n")
