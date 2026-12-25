---
trigger: always_on
description: Always-on AI project-injection, zero in-app AI editing, B-Rep DFM, and verification rules across the cad_studio monorepo.
---

# CAD Engineering & AI-Injection Rules

1. **No Direct Runtime AI Editing**: Never build in-app prompt boxes, runtime LLM geometry generators, or live AI edit loops inside `@cad-studio/studio-ui` or `projects/*` web apps. End users drive the entire assembly strictly through declarative parametric controls (`PARAMETER_SECTIONS`); AI designs and injects projects offline at authoring time.
2. **Zero-Touch Platform Boundary**: When generating a new project or adding/updating project assemblies, write **strictly inside `projects/<slug>/`** using `DeclarativeCadProject`, `PARAMETER_SECTIONS`, `project.manifest.ts`, and `DeclarativeCadStudio` (zero custom React/Three.js boilerplate unless genuinely unsupported). Do NOT edit `packages/cad-core/`, `packages/studio-ui/`, `src/HubApp.tsx`, or `src/registry.ts` unless explicitly instructed.
3. **Whole-Assembly Parameter Schema First**: Define all user-tunable parameters affecting any part, sub-assembly, hardware fastener, material, or layout once in `PARAMETER_SECTIONS`, marking non-geometric fields (`printerProfile`, quantities, materials, swatches) with `affectsGeometry: false` so `computeSchemaGeometryFingerprint()` keeps `.bfm` prebuilds instant.
4. **Real Exact B-Rep Solids Only**: Build all printable parts and fit coupons using `brepjs` (`occt-wasm`) as valid closed solids (`isValid(solid)`). Never fake exported STL/STEP/3MF CAD geometry with mesh approximations.
5. **Zero-Support Printability (`0.0 g` Target)**: Design overhangs to `<= 45 deg`, seat hollow bins upside down, orient cantilever loads along XY perimeters (`rotate(..., { axis })` in degrees), and use `<= 2.68 mm` chamfered cutouts.
6. **Target Printer Awareness**: Keep every plate within **Bambu Lab P3C** (`256 x 256 x 260 mm`, Swaptek `~0.038 g/swap`, FlexFeed 85A–95A TPU, `110 C` enclosed ASA) and **Snapmaker U1** (`270 x 270 x 270 mm`, 27 mm prime tower) envelopes.
7. **Instant Prebuilt Startup + Lazy OCCT**: Run `npm run prebuild:meshes --workspace=@cad-studio/project-<slug>` whenever `DEFAULT_CONFIG` geometry changes so first load renders immediately from `.bfm` without downloading `occt-wasm`.
8. **Honest Slicer Numbers**: Never fabricate print durations, fill factors, or weights; calibrate against real headless CLI slicer output when claiming accuracy.
