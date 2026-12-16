// La voz de KROO con ElevenLabs: lista de voces y modelos de tu cuenta y síntesis de voz (mp3).
// La clave va cifrada en tu PC y solo se envía a api.elevenlabs.io.
import { getSecret } from './key';
import { track } from './usage';

const BASE = () => process.env.KROO_ELEVEN_BASE || 'https://api.elevenlabs.io';
export const DEFAULT_ELEVEN_MODEL = 'eleven_multilingual_v2';

export interface ElevenVoice {
  id: string;
  name: string;
  desc: string;
}
export interface ElevenModel {
  id: string;
  name: string;
  spanish: boolean;
}

/** Errores de ElevenLabs explicados en castellano. */
function explain(status: number, body: string): string {
  let code = '';
  let message = '';
  try {
    const j = JSON.parse(body);
    const d = j?.detail;
    if (typeof d === 'string') message = d;
    else if (d && typeof d === 'object') {
      code = String(d.status ?? d.code ?? '');
      message = String(d.message ?? '');
    }
  } catch {
    message = body.slice(0, 200);
  }
  const all = `${code} ${message}`.toLowerCase();
  if (all.includes('quota') || all.includes('credits')) return 'Te has quedado sin créditos de ElevenLabs este mes.';
  if (all.includes('missing_permissions') || all.includes('permission'))
    return 'A la clave de ElevenLabs le faltan permisos: actívale «Text to Speech» y «Voices (Read)» (o créala sin restricciones).';
  if (status === 401) return 'ElevenLabs no acepta esa clave. Revísala o crea una nueva en elevenlabs.io → API Keys.';
  if (all.includes('voice_not_found') || (status === 404 && all.includes('voice'))) return 'Esa voz ya no está en tu cuenta de ElevenLabs. Elige otra en Ajustes.';
  if (all.includes('model')) return 'Ese modelo de voz no está disponible en tu cuenta. Elige otro en Ajustes.';
  if (status === 429) return 'ElevenLabs está saturado o vas muy rápido. Prueba en unos segundos.';
  if (all.includes('detected_unusual_activity') || all.includes('free tier')) return 'ElevenLabs ha bloqueado el uso gratuito desde este equipo: necesita un plan de pago.';
  return message ? `ElevenLabs: ${message}` : `ElevenLabs respondió con un error (${status}).`;
}

async function call(path: string, init: RequestInit = {}, timeoutMs = 20_000): Promise<Response> {
  const key = getSecret('elevenlabs');
  if (!key) throw new Error('Falta la clave de ElevenLabs (Ajustes → Voz).');
  let res: Response;
  try {
    res = await fetch(BASE() + path, {
      ...init,
      headers: { 'xi-api-key': key, ...(init.headers as Record<string, string> | undefined) },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new Error('No puedo conectar con ElevenLabs. Revisa tu conexión a internet.');
  }
  if (!res.ok) throw new Error(explain(res.status, await res.text().catch(() => '')));
  return res;
}

export async function elevenVoices(): Promise<{ voices: ElevenVoice[]; error?: string }> {
  try {
    const j = (await (await call('/v1/voices')).json()) as { voices?: any[] };
    const voices = (j.voices ?? []).map((v) => {
      const l = v.labels ?? {};
      const bits = [l.gender, l.accent, l.age, l.description ?? l.descriptive, l.use_case].filter((x) => typeof x === 'string' && x);
      return { id: String(v.voice_id), name: String(v.name ?? 'Voz'), desc: [v.category === 'premade' ? 'de serie' : v.category, ...bits].filter(Boolean).join(' · ') };
    });
    voices.sort((a, b) => a.name.localeCompare(b.name));
    return { voices };
  } catch (e) {
    return { voices: [], error: (e as Error).message };
  }
}

const FALLBACK_MODELS: ElevenModel[] = [
  { id: 'eleven_multilingual_v2', name: 'Eleven Multilingual v2', spanish: true },
  { id: 'eleven_flash_v2_5', name: 'Eleven Flash v2.5', spanish: true },
  { id: 'eleven_turbo_v2_5', name: 'Eleven Turbo v2.5', spanish: true },
];

export async function elevenModels(): Promise<ElevenModel[]> {
  try {
    const j = (await (await call('/v1/models')).json()) as any[];
    const list = (Array.isArray(j) ? j : [])
      .filter((m) => m.can_do_text_to_speech)
      .map((m) => ({
        id: String(m.model_id),
        name: String(m.name ?? m.model_id),
        spanish: Array.isArray(m.languages) ? m.languages.some((x: any) => String(x.language_id).startsWith('es')) : true,
      }));
    return list.length ? list : FALLBACK_MODELS;
  } catch {
    return FALLBACK_MODELS; // la clave puede no tener permiso para listar modelos
  }
}

export async function elevenTest(): Promise<{ ok: boolean; voices?: number; error?: string }> {
  const r = await elevenVoices();
  return r.error ? { ok: false, error: r.error } : { ok: true, voices: r.voices.length };
}

export async function elevenSpeak(text: string, voiceId: string, model?: string): Promise<{ audio: Uint8Array | null; error?: string }> {
  if (!voiceId) return { audio: null, error: 'Elige una voz de ElevenLabs en Ajustes → Voz.' };
  try {
    const res = await call(
      `/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'audio/mpeg' },
        body: JSON.stringify({
          text: text.slice(0, 4500),
          model_id: model || DEFAULT_ELEVEN_MODEL,
          voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true },
        }),
      },
      45_000,
    );
    const audio = new Uint8Array(await res.arrayBuffer());
    track({ kind: 'eleven', chars: Math.min(text.length, 4500) });
    return { audio };
  } catch (e) {
    return { audio: null, error: (e as Error).message };
  }
}

/** Lo que llevas gastado de tu plan de ElevenLabs (los datos de verdad, de su API). */
export async function elevenSubscription(): Promise<{ ok: boolean; used?: number; limit?: number; resetAt?: number; tier?: string; error?: string }> {
  if (!getSecret('elevenlabs')) return { ok: false, error: 'Sin clave de ElevenLabs.' };
  try {
    const j = (await (await call('/v1/user/subscription')).json()) as { character_count?: number; character_limit?: number; next_character_count_reset_unix?: number; tier?: string };
    return { ok: true, used: Number(j.character_count ?? 0), limit: Number(j.character_limit ?? 0), resetAt: j.next_character_count_reset_unix ? j.next_character_count_reset_unix * 1000 : undefined, tier: j.tier ? String(j.tier) : undefined };
  } catch (e) {
    const m = (e as Error).message;
    return { ok: false, error: /permis/i.test(m) ? 'Tu clave de ElevenLabs no tiene permiso para leer el uso («User: Read»). El gasto de KROO se sigue contando aquí.' : m };
  }
}
