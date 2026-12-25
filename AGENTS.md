# BrickForge CAD Studio — Monorepo Agent Instructions

This monorepo is built specifically for **AI-generated parametric CAD project injection**:
- When creating or modifying a CAD design, the AI generates pure declarative definitions & exact `brepjs` B-Rep solids **strictly inside `projects/<slug>/`**.
- The Root Studio Hub (`src/registry.ts`) **auto-discovers** every `projects/*/src/project.manifest.ts` automatically.
- The end-user Studio UI (`@cad-studio/studio-ui`) renders deterministic parametric sliders, segmented selectors, toggles, swatches, BOM, 3D WebGL assembly/bed views, and STL/STEP/3MF exports — **never** an in-app AI chat box or live AI geometry generator.

## Package & Project Boundaries

- **`packages/cad-core` (`@cad-studio/cad-core`)** *(Frozen Platform Contract)*:
  - Owns printer profiles (`bambu-p3c`, `snapmaker-u1`), filament pricing/swatches, `.3MF` writer, `.bfm` binary mesh codec, BOM rollups, `createCadWorkerClient`, and `projectSchema.ts` (`DeclarativeCadProject`, `ParameterSection`, `computeSchemaGeometryFingerprint`, `StudioProjectManifest`).
- **`packages/studio-ui` (`@cad-studio/studio-ui`)** *(Frozen Platform Shell)*:
  - Owns `DeclarativeCadStudio`, `SchemaConfigPanel`, `GenericModelsPrintPanel`, `DeclarativeViewport`, `StudioShell`, `MaterialsPanel`, `BomPanel`, `AssemblyTimeline`, and `styles.css`.
- **`projects/<slug>` (`@cad-studio/project-<slug>`)** *(AI Injection Zone)*:
  - Contains all project-specific logic in declarative files:
    1. `src/cad/params.ts` — `Config`, `DEFAULT_CONFIG`, derived specs, and **`PARAMETER_SECTIONS`** (single source of truth for all user-editable parameters across the entire assembly).
    2. `src/cad/parts.ts` — pure `brepjs` B-Rep generators returning valid closed solids.
    3. `src/cad/assembly.ts` — `getAssemblyPlacements`, `getReferenceSolids`, `getBedJobs`, `getAssemblyPhases`.
    4. `src/cad/bom.ts` — part mass/speed constants + non-printed hardware BOM items.
    5. `src/project.ts` & `src/project.manifest.ts` — declarative wiring & auto-discovery metadata.
  - Note: Legacy bespoke projects (like `projects/lego-table`) may keep custom Three.js viewports if needed, while new AI-generated projects should use `DeclarativeCadStudio`.

## Mandatory AI Rules

1. **Zero Direct In-App AI Editing**: Never put LLM API calls, prompt inputs, or live runtime AI code-generation inside user-facing Studio components. The AI works in the repo via skills; users interact purely with deterministic whole-assembly parameters.
2. **Strict Injection Isolation**: Do NOT modify `packages/cad-core/`, `packages/studio-ui/`, `src/HubApp.tsx`, or `src/registry.ts` when adding a new project unless explicitly asked to extend shared platform capabilities.
3. **Whole-Assembly Parameter Schema**: Declare every user-adjustable dimension, count, clearance, pattern, hardware choice, or material inside `PARAMETER_SECTIONS` with accurate `affectsGeometry` flags so UI controls, derived calculations, assembly placements, BOM, and `.bfm` caching stay automatically unified.

## Verification Gate

1. `npm run prebuild:meshes --workspace=@cad-studio/project-<slug>`
2. `npm run typecheck && npm run build:all`
3. Verify visually in browser (`0` console errors, prebuilt `.bfm` loads with `0` initial `cadWorker` requests).

## Available Monorepo Skills (`.agents/skills/`)

- `new-cad-project` — End-to-end declarative project injection workflow inside `projects/<slug>/`.
- `parametric-brep-cad` — Single-shell watertight `brepjs` modeling, zero non-manifold teardrop/countersink sketches, support-free `<= 45 deg` geometry, TPU interlocks, and `.bfm` baking.
- `slicer-dfm-validation` — Orientation-matched minimal test coupons w/ tactile dash indexing, STL manifold/component audits, Bambu Studio CLI multi-plate packing & slicing, and `bom.ts` calibration.
- `glowforge-laser-cutting` — Stock-aware veneer/sheet auto-splitting, `+kerf/2` SVG generation, multi-object color-grouped single-upload SVGs, and mandatory `Set Focus` bed alignment on `app.glowforge.com`.
- `visual-cad-verification` — Chrome WebGL viewport, assembly timeline, printer-bed wireframe, and BOM checks.
- `publish-cad-project` — Cloudflare Workers Static Assets Direct Upload and public GitHub publishing.
