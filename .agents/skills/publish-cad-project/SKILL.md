---
name: publish-cad-project
description: Production build, Cloudflare Workers Static Assets Direct Upload deployment, and public GitHub publishing workflow for any project or the root Studio Hub.
---

# Publishing a CAD Project (Cloudflare Workers & GitHub)

## 1. Pre-Publish Build Checklist

For either a single project (`projects/<slug>`) or the Root Studio Hub:
1. Ensure default geometry is freshly baked (`npm run prebuild:meshes --workspace=@cad-studio/project-<slug>`).
2. Run full build & typecheck (`npm run typecheck && npm run build:all`).
3. Confirm every emitted file in `dist/` is `< 25 MiB` (`26,214,400` bytes) — Cloudflare Workers Static Assets enforces a `25 MiB` per-file ceiling (`occt-wasm` is ~20.4 MiB, safely under the cap).

## 2. Cloudflare Workers Static Assets Direct Upload (`~1.1 MB` initial transfer + unlimited free bandwidth)

Never use legacy Pages templates for new apps; deploy to **Workers Static Assets**:
1. Generate the 32-hex-char SHA-256 asset manifest for `dist/`:
   ```bash
   node scripts/deploy_cloudflare.mjs --manifest --dir projects/<slug>/dist
   ```
2. Via Cloudflare MCP `execute` (check/create `workers.dev` subdomain if needed):
   - Call `POST /accounts/${accountId}/workers/scripts/<worker-name>/assets-upload-session` with `{ manifest }`.
   - Cloudflare deduplicates unchanged files (such as `occt-wasm-*.wasm`) and returns `{ jwt, buckets }`.
3. Upload only requested `buckets` via `scripts/deploy_cloudflare.mjs --upload` using exact MIME types:
   - `.html` -> `text/html; charset=utf-8`
   - `.js` -> `application/javascript; charset=utf-8`
   - `.css` -> `text/css; charset=utf-8`
   - `.wasm` -> `application/wasm`
   - `.bfm` -> `application/octet-stream` *(critical: do NOT serve `.bfm` gzip-compressed `.gz` headers if the browser decodes gzip via `DecompressionStream('gzip')`!)*
4. Finalize Worker deploy (`PUT /accounts/${accountId}/workers/scripts/<worker-name>`) with:
   - `assets.config.not_found_handling: "single-page-application"`
   - `assets.config._headers`: `"/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n"`
   - `observability: { enabled: true, traces: { enabled: true } }`
   - Enable `POST /accounts/${accountId}/workers/scripts/<worker-name>/subdomain` (`{ enabled: true }`).
5. Verify with `curl -sI` over HTTPS (`HTTP/2 200`, `content-type: application/octet-stream` on `.bfm`, `content-type: application/wasm` on `.wasm`, `cache-control: public, max-age=31536000, immutable`).

## 3. Automatic Deploys (Cloudflare Workers Builds)
- The root monorepo (`park9140/cad-studio`) is configured with `wrangler.jsonc` and `public/_headers` for **Cloudflare Workers Builds** on the `cad-studio` Worker (`https://cad-studio.silvedragon.workers.dev/`).
- Once the GitHub App is connected in Cloudflare Dashboard, every push to `main` automatically runs:
  - **Build command:** `npm run build`
  - **Deploy command:** `npx wrangler deploy`
  - **Root directory:** `/`
- Keep `projects/*/src/assets/prebuilt-default-meshes.bfm` committed so CI builds fast without running OCCT WASM; `**/exports/` and `result.json` are gitignored.
- You can also trigger a local manual deploy with `npm run deploy`.

## 4. Public GitHub Repository Hygiene
- Exclude `node_modules/`, `**/dist/`, `**/sliced_*/`, `.DS_Store`, `.env*`.
- Set repo-local git author intentionally when multiple GitHub accounts (`park9140` vs `park9140-glowforge`) exist, push using per-command `GH_TOKEN="$(gh auth token --user park9140)"` rather than mutating global `gh` auth, and never commit tokens or credentials.
