import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const CONFIG_PATH = path.resolve(process.cwd(), 'config/sources.json');
const SIG_PATH = path.resolve(process.cwd(), 'config/sources.json.sig');

function loadPrivateKey(rawKey) {
  const trimmed = (rawKey || '').trim();
  if (!trimmed) {
    throw new Error('SIGN_KEY env var is missing (PKCS8 base64 or PEM required)');
  }
  if (trimmed.includes('BEGIN PRIVATE KEY')) {
    return crypto.createPrivateKey({ key: trimmed, format: 'pem', type: 'pkcs8' });
  }
  const der = Buffer.from(trimmed, 'base64');
  return crypto.createPrivateKey({ key: der, format: 'der', type: 'pkcs8' });
}

function main() {
  const privKey = loadPrivateKey(process.env.SIGN_KEY);
  const payload = fs.readFileSync(CONFIG_PATH);
  const sig = crypto.sign(null, payload, privKey);
  fs.writeFileSync(SIG_PATH, sig.toString('base64') + '\n', 'utf8');
  console.log(`Signed ${CONFIG_PATH} -> ${SIG_PATH} (${sig.length} bytes)`);
}

main();
