---
name: new-cad-project
description: Declarative AI project-injection workflow inside projects/<slug>/ — defining whole-assembly PARAMETER_SECTIONS, brepjs B-Rep solids, assembly placements, BOM, and prebuilt .bfm with zero edits to shared packages or Hub code.
---

# AI Project Injection Workflow (`projects/<slug>/`)

Use this skill whenever an AI generates a brand-new hardware project. You will write **only** inside `projects/<slug>/` — the Root Studio Hub auto-discovers `projects/<slug>/src/project.manifest.ts` automatically with zero edits to `packages/*` or `src/registry.ts`.

## Strict Boundaries
- **Do NOT add runtime AI chat/edit UI** in the generated app. Expose clean deterministic parameters to the user instead.
- **Do NOT modify shared platform packages** (`packages/cad-core`, `packages/studio-ui`) or Hub files (`src/HubApp.tsx`, `src/registry.ts`) when injecting a project.

## Step 1: Scaffold from `_template`

```bash
npm run new-project -- <slug> "<Human Display Name>"
npm install
```

This creates a declarative project already wired to `<DeclarativeCadStudio project={PROJECT} />` and an auto-discovered `src/project.manifest.ts`.

## Step 2: Physical & DFM Design Plan (Before Editing Code)

- **Assembly Breakdown & Motion/Mating Plan**: List every printed sub-part, stock hardware piece (wood/drywall/plywood/rails), and unified fastener SKU (`#6` screw / M3 / dovetail / T-slot).
- **Whole-Assembly Parameter Matrix**: Decide which parameters users should adjust across the entire assembly (dimensions, counts, clearances, hole patterns, wall multiples `0.56 mm`, materials, TPU shore hardness) and which have `affectsGeometry: false` (batch quantity, printer toggle, materials, colors).
- **Bed Bounds & Zero-Support Orientation**: Check every part against **Bambu P3C (`256 x 256 x 260 mm`)** and **Snapmaker U1 (`270^3 mm`)**, orienting load-bearing walls cleanly and keeping overhangs `<= 45 deg` (`0.0 g` supports). Never combine disconnected shells inside one exported `PartId` (split separate islands so parts pack tightly around cavities).
- **Orientation-Matched Calibration Coupons**: Include shaved minimal `test_*` coupons printed in the exact production Z-up axis with physical `1, 2, 3...` dash/notch markers above stepped tolerances (see `slicer-dfm-validation`) so fits can be calibrated before batch printing.
- **Companion Laser Cutouts (When Applicable)**: When a design uses 2D laser inlays/veneers, use stock-aware auto-splitting + kerf compensation and follow `glowforge-laser-cutting` (including color-grouped multi-object single uploads and mandatory `Set Focus` before positioning).

## Step 3: Inject the 5 Declarative Project Files

Edit only these files inside `projects/<slug>/src/`:

1. **`cad/params.ts`**:
   - Define `DEFAULT_CONFIG`, `computeDerivedSpecs(config)`, and **`PARAMETER_SECTIONS`** covering every user-adjustable parameter (`slider`, `segmented`, `toggle`, `printer`, `swatch`, `summary`).
   - `cad/prebuiltMeshes.ts` automatically derives `DEFAULT_GEOMETRY_FINGERPRINT` from `PARAMETER_SECTIONS`.
2. **`cad/parts.ts`**:
   - Write pure `brepjs` solid generators for each `PartId` (plus `test_*` coupon) using the `parametric-brep-cad` skill.
3. **`cad/assembly.ts`**:
   - Define `getAssemblyPlacements(config)` (Three.js positions/rotations + `explodeOffset` + `phaseStep` + `mountOffset`), optional `getReferenceSolids(config)`, `getBedJobs(config)`, and `getAssemblyPhases(config)`.
4. **`cad/bom.ts` & `cad/cadWorker.ts`**:
   - Map B-Rep `meshes[id].volumeMm3` via `rollUpSpools` / `spoolsToBomItems` + stock hardware items, and update `cadWorker.ts` cache keys & 3MF export pairings.
5. **`project.ts` & `project.manifest.ts`**:
   - Export `PROJECT: DeclarativeCadProject<...>` in `project.ts` and customize `tagline` / `tag` / `order` in `project.manifest.ts`.

## Step 4: Prebake Meshes & Verify

```bash
npm run prebuild:meshes --workspace=@cad-studio/project-<slug>
npm run typecheck
npm run build:all
```

Confirm the new project tab appears automatically in the Root Studio Hub switcher (`npm run dev`), renders prebuilt `.bfm` meshes with `0` initial `cadWorker` requests, and rebuilds cleanly when any geometric parameter slider moves.
