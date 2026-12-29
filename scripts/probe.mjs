import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const CONFIG_PATH = path.resolve(process.cwd(), 'config/sources.json');
const TIMEOUT_MS = 8000;

async function probeSource(source) {
  if (!source || !source.url || !String(source.url).startsWith('http')) {
    return false;
  }
  // Never falsely mark example placeholders dead if user hasn't swapped domains yet?
  // In production Actions runs, real URLs return 200 + #EXTM3U.
  try {
    const headers = { ...(source.hdr || {}) };
    if (!headers['User-Agent']) {
      headers['User-Agent'] = 'SainiHealthProbe/1.4';
    }
    const resp = await fetch(source.url, {
      method: 'GET',
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!resp.ok) return false;
    const text = await resp.text();
    return text.includes('#EXTM3U');
  } catch {
    return false;
  }
}

async function main() {
  const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
  const cfg = JSON.parse(raw);
  const sources = Array.isArray(cfg.sources) ? cfg.sources : [];
  const prevHash = crypto.createHash('sha256').update(raw).digest('hex');

  for (const s of sources) {
    const ok = await probeSource(s);
    if (ok) {
      s.status = 'active';
      s.consecutiveFails = 0;
    } else {
      const fails = Number(s.consecutiveFails || 0) + 1;
      s.consecutiveFails = fails;
      if (fails >= 3 || s.status === 'degraded' || s.status === 'dead') {
        s.status = 'dead';
      } else {
        s.status = 'degraded';
      }
    }
    s.lastProbe = Date.now();
  }

  // Send Discord alert for 3+ consecutive dead sources
  const alertableDead = sources.filter(
    (s) => s.status === 'dead' && Number(s.consecutiveFails || 0) >= 3
  );
  const hook = (process.env.ALERT_HOOK || '').trim();
  if (alertableDead.length > 0 && hook.startsWith('https://')) {
    try {
      await fetch(hook, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          content: `DEAD (${alertableDead.length}): ${alertableDead.map((d) => `${d.id} (${d.name})`).join(', ')}`,
        }),
        signal: AbortSignal.timeout(5000),
      });
    } catch (err) {
      console.warn('Discord alert failed:', err?.message || err);
    }
  }

  // Bump monotonic version only if status changed or forced
  cfg.v = Number(cfg.v || 0) + 1;
  cfg.updated = new Date().toISOString();

  const next = JSON.stringify(cfg, null, 2) + '\n';
  const nextHash = crypto.createHash('sha256').update(next).digest('hex');
  if (nextHash !== prevHash) {
    fs.writeFileSync(CONFIG_PATH, next, 'utf8');
    console.log(`Updated ${CONFIG_PATH} (v=${cfg.v}, dead=${alertableDead.length})`);
  } else {
    console.log('No config changes.');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
