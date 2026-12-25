#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const args = process.argv.slice(2);
const flagVal = (flag, fallback = null) => {
  const idx = args.indexOf(flag);
  return idx !== -1 && idx + 1 < args.length ? args[idx + 1] : fallback;
};
const hasFlag = (flag) => args.includes(flag);

const dir = path.resolve(flagVal('--dir', 'dist'));
const maxBytes = 25 * 1024 * 1024;

function scanDist(rootDir) {
  const manifest = {};
  const hashToFile = {};
  function walk(d) {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else {
        const rel = '/' + path.relative(rootDir, full).replace(/\\/g, '/');
        const buf = fs.readFileSync(full);
        if (buf.length >= maxBytes) {
          throw new Error(`File exceeds Cloudflare 25 MiB cap: ${rel} (${buf.length} bytes)`);
        }
        const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 32);
        const ext = path.extname(full);
        const mime =
          ext === '.html'
            ? 'text/html; charset=utf-8'
            : ext === '.js'
              ? 'application/javascript; charset=utf-8'
              : ext === '.css'
                ? 'text/css; charset=utf-8'
                : ext === '.wasm'
                  ? 'application/wasm'
                  : 'application/octet-stream';
        manifest[rel] = { hash, size: buf.length };
        hashToFile[hash] = { full, rel, mime };
      }
    }
  }
  walk(rootDir);
  return { manifest, hashToFile };
}

const { manifest, hashToFile } = scanDist(dir);

if (hasFlag('--manifest')) {
  console.log(JSON.stringify(manifest, null, 2));
  process.exit(0);
}

if (hasFlag('--upload')) {
  const accountId = process.env.CF_ACCOUNT_ID;
  const uploadJwt = process.env.CF_UPLOAD_JWT;
  const bucketsJson = flagVal('--buckets');
  if (!accountId || !uploadJwt || !bucketsJson) {
    console.error('Set CF_ACCOUNT_ID, CF_UPLOAD_JWT, and --buckets JSON');
    process.exit(1);
  }
  const buckets = JSON.parse(bucketsJson);
  for (let i = 0; i < buckets.length; i++) {
    const form = new FormData();
    for (const h of buckets[i]) {
      const info = hashToFile[h];
      if (!info) throw new Error(`Missing local asset for hash ${h}`);
      const b64 = fs.readFileSync(info.full).toString('base64');
      form.append(h, new Blob([b64], { type: info.mime }), h);
    }
    const resp = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/workers/assets/upload?base64=true`,
      { method: 'POST', headers: { Authorization: `Bearer ${uploadJwt}` }, body: form }
    );
    const bodyText = await resp.text();
    console.error(`Bucket ${i + 1}/${buckets.length}: HTTP ${resp.status}`);
    if (!resp.ok) {
      console.error(bodyText);
      process.exit(1);
    }
    const parsed = JSON.parse(bodyText);
    if (parsed.result?.jwt) {
      console.log(JSON.stringify({ completionJwt: parsed.result.jwt }));
    }
  }
  process.exit(0);
}

console.log('Usage:');
console.log('  node scripts/deploy_cloudflare.mjs --manifest --dir <dist_path>');
console.log('  CF_ACCOUNT_ID=... CF_UPLOAD_JWT=... node scripts/deploy_cloudflare.mjs --upload --dir <dist_path> --buckets \'[...]\'');
