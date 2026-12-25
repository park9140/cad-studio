#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const TEMPLATE_DIR = path.join(ROOT_DIR, 'projects', '_template');

const [, , rawSlug, ...titleParts] = process.argv;
if (!rawSlug || !/^[a-z0-9][a-z0-9-]*$/.test(rawSlug) || rawSlug === '_template') {
  console.error('Usage: npm run new-project -- <kebab-case-slug> "<Display Name>"');
  process.exit(1);
}

const displayName =
  titleParts.join(' ').trim() ||
  rawSlug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

const targetDir = path.join(ROOT_DIR, 'projects', rawSlug);
if (fs.existsSync(targetDir)) {
  console.error(`Error: target project already exists at ${path.relative(ROOT_DIR, targetDir)}`);
  process.exit(1);
}

const textExts = new Set(['.ts', '.tsx', '.js', '.mjs', '.json', '.html', '.md', '.css']);

function copyRecursive(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const srcPath = path.join(src, entry.name);
    const dstPath = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyRecursive(srcPath, dstPath);
    } else if (textExts.has(path.extname(entry.name))) {
      let content = fs.readFileSync(srcPath, 'utf8');
      content = content
        .replaceAll('@cad-studio/project-template', `@cad-studio/project-${rawSlug}`)
        .replaceAll("id: 'starter-template'", `id: '${rawSlug}'`)
        .replaceAll("name: 'Snap-Fit Wall Hook'", `name: '${displayName.replaceAll("'", "\\'")}'`)
        .replaceAll("tag: 'Starter Template'", `tag: 'Parametric Kit'`)
        .replaceAll("directory: 'projects/_template'", `directory: 'projects/${rawSlug}'`)
        .replaceAll('order: 99', 'order: 20')
        .replaceAll('Snap-Fit Wall Hook — BrickForge CAD Studio', `${displayName} — BrickForge CAD Studio`)
        .replaceAll('Snap-Fit Wall Hook Studio', displayName)
        .replaceAll('Declarative B-Rep Project', displayName);
      fs.writeFileSync(dstPath, content, 'utf8');
    } else {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

copyRecursive(TEMPLATE_DIR, targetDir);

console.log(`
Created AI-injectable declarative CAD project at projects/${rawSlug} ("${displayName}").
Auto-discovered by Root Studio Hub via projects/${rawSlug}/src/project.manifest.ts — no edits to shared packages or src/registry.ts needed.

Next steps (edit strictly inside projects/${rawSlug}/):
  1. npm install
  2. Define whole-assembly parameters & schema in projects/${rawSlug}/src/cad/params.ts
  3. Implement pure brepjs solids in projects/${rawSlug}/src/cad/parts.ts
  4. Define assembly placements, bed jobs & phases in projects/${rawSlug}/src/cad/assembly.ts
  5. Update part specs & BOM in projects/${rawSlug}/src/cad/bom.ts and src/project.ts
  6. npm run prebuild:meshes --workspace=@cad-studio/project-${rawSlug}
`);
