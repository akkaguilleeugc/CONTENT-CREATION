// Voz de KROO: escuchar (micrófono + detección de silencio) y hablar (audio de OpenAI o voces de Windows).

/** Nivel de audio actual (0–1) para animar el núcleo, sin re-renderizar React. */
let level = 0;
const levelSubs = new Set<(l: number) => void>();
function setLevel(l: number) {
  level = l;
  levelSubs.forEach((s) => s(l));
}
/** Para que otras fuentes (el oído de «KROO») animen también con su nivel. */
export const pushLevel = (l: number) => setLevel(l);
export function onLevel(cb: (l: number) => void) {
  levelSubs.add(cb);
  cb(level);
  return () => levelSubs.delete(cb);
}

const mimeType = () =>
  ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) ?? '';

export interface Recording {
  /** Termina ya y devuelve el audio. */
  stop(): void;
  /** Descarta la grabación. */
  cancel(): void;
  /** Se resuelve con el audio (o null si no se oyó nada o se canceló). */
  result: Promise<ArrayBuffer | null>;
}

/**
 * Graba hasta que dejas de hablar (1,4 s de silencio tras haber hablado), o 30 s como máximo.
 * Si en 8 s no se oye nada (o en `waitMs`), termina sin audio. `minVoiceMs`: cuánta voz hace falta para contar
 * (en la escucha de seguimiento, para que el eco del altavoz o un golpe no cuenten como una frase).
 */
export async function record(opts: { waitMs?: number; minVoiceMs?: number } = {}): Promise<Recording> {
  const waitMs = opts.waitMs ?? 8000;
  const minVoice = opts.minVoiceMs ?? 0;
  let voiced = 0;
  let lastTick = performance.now();
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const type = mimeType();
  const rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 48_000 } : undefined);
  const chunks: Blob[] = [];
  const ctx = new AudioContext();
  const src = ctx.createMediaStreamSource(stream);
  const an = ctx.createAnalyser();
  an.fftSize = 1024;
  src.connect(an);
  const buf = new Float32Array(an.fftSize);

  let spoke = false;
  let lastVoice = performance.now();
  const started = performance.now();
  let cancelled = false;
  let timer = 0;
  let noise = 0.006; // se ajusta al ruido de fondo los primeros instantes

  let resolve!: (v: ArrayBuffer | null) => void;
  const result = new Promise<ArrayBuffer | null>((r) => (resolve = r));

  const cleanup = () => {
    clearInterval(timer);
    stream.getTracks().forEach((t) => t.stop());
    ctx.close().catch(() => {});
    setLevel(0);
  };

  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.onstop = async () => {
    cleanup();
    if (cancelled || !spoke || chunks.length === 0 || voiced < minVoice) return resolve(null);
    const blob = new Blob(chunks, { type: rec.mimeType || type || 'audio/webm' });
    resolve(await blob.arrayBuffer());
  };

  const loop = () => {
    an.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / buf.length);
    const now = performance.now();
    if (now - started < 350) noise = Math.max(noise, rms * 1.2);
    const threshold = Math.max(0.012, noise * 2.2);
    setLevel(Math.min(1, rms * 9));
    if (rms > threshold) {
      voiced += now - lastTick;
      if (voiced >= minVoice) spoke = true;
      lastVoice = now;
    }
    lastTick = now;
    const silentFor = now - lastVoice;
    if ((spoke && silentFor > 1400) || now - started > 30_000 || (!spoke && now - started > waitMs)) {
      clearInterval(timer);
      if (rec.state !== 'inactive') rec.stop();
    }
  };

  rec.start(250);
  // Intervalo y no requestAnimationFrame: sigue midiendo aunque la ventana no esté delante.
  timer = window.setInterval(loop, 40);

  return {
    stop: () => {
      spoke = spoke || performance.now() - started > 600;
      voiced = Math.max(voiced, minVoice);
      if (rec.state !== 'inactive') rec.stop();
    },
    cancel: () => {
      cancelled = true;
      if (rec.state !== 'inactive') rec.stop();
    },
    result,
  };
}

/** Sonido corto al oír «KROO» (dos notas ascendentes, suave). */
export function wakeChime() {
  try {
    const ctx = new AudioContext();
    [
      [784, 0],
      [1175, 0.09],
    ].forEach(([f, d]) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      const t = ctx.currentTime + d;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.3);
    });
    window.setTimeout(() => ctx.close().catch(() => {}), 800);
  } catch {
    /* sin audio */
  }
}

// ---------- hablar ----------

let current: { stop: () => void } | null = null;

/** Cada vez que alguien manda callar a KROO cambia: así una respuesta que se dice frase a frase no sigue con la siguiente. */
let epoch = 0;
export const speechEpoch = () => epoch;
function halt() {
  current?.stop();
  current = null;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  setLevel(0);
}
export function stopSpeaking() {
  epoch++;
  halt();
}

/** Reproduce un mp3 (de OpenAI) animando el nivel; se resuelve al terminar. */
export function playAudio(data: ArrayBuffer): Promise<void> {
  halt();
  return new Promise((resolve) => {
    const url = URL.createObjectURL(new Blob([data], { type: 'audio/mpeg' }));
    const audio = new Audio(url);
    let ctx: AudioContext | null = null;
    let timer = 0;
    const done = () => {
      clearInterval(timer);
      ctx?.close().catch(() => {});
      URL.revokeObjectURL(url);
      setLevel(0);
      if (current?.stop === stop) current = null;
      resolve();
    };
    const stop = () => {
      audio.pause();
      done();
    };
    current = { stop };
    try {
      ctx = new AudioContext();
      const src = ctx.createMediaElementSource(audio);
      const an = ctx.createAnalyser();
      an.fftSize = 512;
      src.connect(an);
      an.connect(ctx.destination);
      const buf = new Float32Array(an.fftSize);
      const loop = () => {
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 6));
      };
      timer = window.setInterval(loop, 33);
    } catch {
      /* sin analizador: suena igual */
    }
    audio.onended = done;
    audio.onerror = done;
    audio.play().catch(done);
  });
}

/** Respaldo sin internet: las voces instaladas en Windows. */
export function speakLocal(text: string): Promise<void> {
  halt();
  return new Promise((resolve) => {
    if (!('speechSynthesis' in window)) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    const voices = speechSynthesis.getVoices();
    u.voice = voices.find((v) => /^es(-|_)ES/i.test(v.lang)) ?? voices.find((v) => /^es/i.test(v.lang)) ?? null;
    u.lang = u.voice?.lang ?? 'es-ES';
    u.rate = 1.03;
    let t = 0;
    const pulse = () => {
      setLevel(0.25 + Math.random() * 0.45);
      t = window.setTimeout(pulse, 90);
    };
    let done = false;
    // Si Windows no tiene voz o no avisa del final, no nos quedamos «hablando» para siempre.
    const guard = window.setTimeout(() => end(), Math.min(60_000, 2500 + text.length * 85));
    const end = () => {
      if (done) return;
      done = true;
      clearTimeout(t);
      clearTimeout(guard);
      setLevel(0);
      resolve();
    };
    u.onstart = pulse;
    u.onend = end;
    u.onerror = end;
    current = {
      stop: () => {
        speechSynthesis.cancel();
        end();
      },
    };
    try {
      speechSynthesis.speak(u);
    } catch {
      end();
    }
  });
}

/** Limpia el texto para leerlo en voz alta (sin markdown ni enlaces). */
export function forSpeech(text: string) {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, 'el enlace')
    .replace(/[*_#>`~|]/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}
