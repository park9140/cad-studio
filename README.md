# BrickForge / CAD Studio Monorepo

AI-injectable **parametric CAD platform** built on `brepjs`, `occt-wasm`, React, and Three.js targeting **Bambu Lab P3C** (`256×256×260 mm`, 5-tool Swaptek + AMS 3P) and **Snapmaker U1** (`270³ mm`).

## Design Philosophy

- **AI Generates Projects; Users Control Whole-Assembly Parameters Deterministically**:
  - An AI agent injects a complete parametric CAD project cleanly inside **`projects/<slug>/`** (parameters schema, B-Rep solids, assembly placements, BOM, timeline).
  - The Root Studio Hub **auto-discovers** `projects/*/src/project.manifest.ts` automatically — **zero edits** to shared packages (`packages/*`) or Hub files (`src/*`).
  - End users adjust any exposed whole-assembly parameter (dimensions, counts, clearances, hole patterns, printer target, materials, colors) via clean deterministic controls — with **no runtime AI editing UI** inside the app.

## Architecture

```text
cad_studio/
├── AGENTS.md                         # AI-injection & strict isolation contract
├── .agents/
│   ├── rules/cad-engineering.md      # Always-on CAD/DFM, zero-in-app-AI, and B-Rep rules
│   └── skills/
│       ├── new-cad-project/          # Inject a declarative project cleanly inside projects/<slug>/
│       ├── parametric-brep-cad/      # brepjs/OCCT modeling, 0.0 g supports & .bfm prebaking
│       ├── slicer-dfm-validation/    # Headless Orca/Bambu/Snapmaker validation & calibration
│       ├── visual-cad-verification/  # WebGL 3D, bed-fit & lazy-OCCT verification checklist
│       └── publish-cad-project/      # Cloudflare Workers Static Assets & GitHub publishing
├── packages/
│   ├── cad-core/                     # Printer specs, materials, 3MF, BFM1 codec, BOM, DeclarativeCadProject schema
│   └── studio-ui/                    # DeclarativeCadStudio, SchemaConfigPanel, DeclarativeViewport, StudioShell
├── projects/
│   ├── _template/                    # Pure declarative starter (zero custom React/Three.js UI!)
│   └── lego-table/                   # Parametric LEGO Table & Pinwheel Bins (37 plates, P3C + U1)
├── scripts/
│   ├── create_project.mjs            # CLI scaffolder: npm run new-project -- <slug> "<Title>"
│   └── deploy_cloudflare.mjs         # Cloudflare Workers Static Assets Direct Upload helper
└── src/                              # Auto-discovering Root Studio Hub (src/registry.ts + HubApp.tsx)
```

## Quickstart

```bash
npm install
npm run dev
```

## Inject a New Declarative Project

```bash
npm run new-project -- workshop-bin "Gridfinity Workshop Bin"
npm install
# Edit only projects/workshop-bin/src/cad/{params,parts,assembly,bom}.ts & src/project.ts
npm run prebuild:meshes --workspace=@cad-studio/project-workshop-bin
npm run typecheck && npm run build:all
```

The new project automatically appears in the top **CAD Studio Hub** bar via `projects/workshop-bin/src/project.manifest.ts`.
