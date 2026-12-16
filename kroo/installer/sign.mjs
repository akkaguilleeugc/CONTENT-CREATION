// Firma digital (opcional) de KROO.exe y del instalador, con TU certificado de firma de código.
// Sin certificado no hace nada y el instalador sale sin firmar, como hasta ahora.
//
//   CSC_LINK          ruta al certificado .pfx/.p12
//   CSC_KEY_PASSWORD  su contraseña (nunca la escribas en el repositorio)
//   KROO_TIMESTAMP    servidor de sello de tiempo (por defecto el de DigiCert; «none» para firmar sin él, solo para pruebas)
//
// En Windows usa signtool (del SDK de Windows); en Linux/macOS, osslsigncode.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';

// signtool viene con el SDK de Windows y no siempre está en el PATH: se busca la versión más nueva.
function signtool() {
  const kits = join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Windows Kits', '10', 'bin');
  try {
    const found = readdirSync(kits)
      .filter((v) => /^10\./.test(v))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
      .map((v) => join(kits, v, 'x64', 'signtool.exe'))
      .find((p) => existsSync(p));
    if (found) return found;
  } catch {
    /* sin SDK en esa ruta */
  }
  return 'signtool';
}

const files = process.argv.slice(2).filter((f) => existsSync(f));
const cert = process.env.CSC_LINK;
const pass = process.env.CSC_KEY_PASSWORD ?? '';
const ts = process.env.KROO_TIMESTAMP || 'http://timestamp.digicert.com';

if (!cert) {
  console.log('[firma] Sin certificado (CSC_LINK): el instalador sale sin firmar.');
  process.exit(0);
}
if (!existsSync(cert)) {
  console.error(`[firma] No encuentro el certificado en ${cert}.`);
  process.exit(1);
}
for (const f of files) {
  if (process.platform === 'win32') {
    const stamp = ts === 'none' ? [] : ['/tr', ts, '/td', 'sha256'];
    execFileSync(signtool(), ['sign', '/f', cert, '/p', pass, '/fd', 'sha256', ...stamp, '/d', 'KROO', f], { stdio: ['ignore', 'inherit', 'inherit'] });
  } else {
    const out = `${f}.signed`;
    const stamp = ts === 'none' ? [] : ['-ts', ts];
    execFileSync('osslsigncode', ['sign', '-pkcs12', cert, '-pass', pass, '-h', 'sha256', '-n', 'KROO', ...stamp, '-in', f, '-out', out], { stdio: ['ignore', 'inherit', 'inherit'] });
    rmSync(f);
    renameSync(out, f);
  }
  console.log(`[firma] Firmado: ${f}`);
}
