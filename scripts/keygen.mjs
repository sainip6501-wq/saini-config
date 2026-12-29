import crypto from 'node:crypto';

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const pubSpki = publicKey.export({ type: 'spki', format: 'der' });
const pubRaw = pubSpki.subarray(pubSpki.length - 32);
const privPkcs8 = privateKey.export({ type: 'pkcs8', format: 'der' });

console.log('=== Ed25519 Keypair Generated ===');
console.log('1. Put PUB_RAW_B64 in RemoteSourcesConfigLoader / smvault:');
console.log('PUB_RAW_B64=' + pubRaw.toString('base64'));
console.log('2. Put PRIV_PKCS8_B64 in GitHub Actions Secret SIGN_KEY (NEVER commit):');
console.log('PRIV_PKCS8_B64=' + privPkcs8.toString('base64'));
