// Las claves (OpenAI, ElevenLabs y la sesión de KROOPY) se guardan cifradas con el almacén seguro del sistema (DPAPI en Windows).
import { app, safeStorage } from 'electron';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export type SecretName = 'openai' | 'elevenlabs' | 'kroopy' | 'gcal' | 'github';

const file = (n: SecretName) => join(app.getPath('userData'), `${n}.key`);
const cache = new Map<SecretName, string>();

export function getSecret(n: SecretName): string {
  if (n === 'openai' && process.env.KROO_MOCK === '1') return 'mock';
  const hit = cache.get(n);
  if (hit !== undefined) return hit;
  let v = '';
  try {
    if (existsSync(file(n))) {
      const raw = readFileSync(file(n));
      v = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(raw) : raw.toString('utf8');
    }
  } catch {
    v = '';
  }
  cache.set(n, v);
  return v;
}

export function setSecret(n: SecretName, value: string) {
  const k = value.trim();
  cache.set(n, k);
  if (!k) {
    rmSync(file(n), { force: true });
    return;
  }
  const data = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(k) : Buffer.from(k, 'utf8');
  writeFileSync(file(n), data);
}

export function secretStatus(n: SecretName) {
  const k = getSecret(n);
  return { configured: !!k, hint: k && k !== 'mock' ? `${k.slice(0, 3)}…${k.slice(-4)}` : k ? 'modo de prueba' : '' };
}

// Atajos para la clave de OpenAI (el cerebro).
export const getKey = () => getSecret('openai');
export const setKey = (key: string) => setSecret('openai', key);
export const keyStatus = () => secretStatus('openai');
