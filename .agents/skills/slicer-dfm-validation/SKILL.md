---
name: slicer-dfm-validation
description: Headless OrcaSlicer / Bambu Studio / Snapmaker Orca validation workflow to audit supports, layer motion plans, prime/Swaptek purge waste, and calibrate bom.ts print times and filament grams from real gcode.
---

# Slicer & DFM Validation Runbook

Use this skill to move from analytical CAD estimates to **measured slicer proof** before committing print time or BOM cost claims.

## 1. Real Headless Slicing Pipeline
1. Export production + calibration solids from `src/cad/parts.ts` using Node + `occt-wasm` + Vite SSR module loading (`scripts/slice_*.mjs`), placing solids at exact multi-part plate coordinates (including multi-material `.3MF` assemblies and prime towers where applicable).
2. Slice plates headlessly with flattened Orca/Bambu machine, process, and filament JSON profiles (`--slice 0 --export-3mf ... --outputdir ...`).
3. Parse generated `.gcode` (`Model`, `Support`, `Total`, `estimated printing time`, prime-tower / tool-change extrusions, layer count) directly from slicer output headers/summaries.

## 2. Support & Motion Plan Audit
Verify on every plate:
- **Support Filament (`g`):** Confirm `0.0 g` supports across all trays, tiles, rails, brackets, and coupons. If any slicer run auto-generates support extrusions, inspect which overhang (`> 45 deg`) or disconnected island triggered it and fix the CAD geometry rather than turning supports back on.
- **Z-Height & Bed Envelope:** Confirm every plate fits within active bounds (**Bambu Lab P3C `256 x 256 x 260 mm`**, **Snapmaker U1 `270 x 270 x 270 mm`**), checking 2-up bin spacing (`>= 14 mm` total Y clearance on P3C w/o prime tower, `>= 32 mm` on U1 w/ prime tower) and vertical rail towers (`Z <= 260 mm` on P3C).
- **Clearance & Latch Motion:** Verify physical clearances on mating tolerances (`0.22–0.25 mm` slide/hook clearance, `0.35 mm` elastic preload, `0.20 mm` seam gaps) across the full insertion/removal arc.

## 3. Calibrating `bom.ts` Speed & Mass Constants
- Derive per-part `fillFactor` (`slicer_model_cm3 / brep_solid_cm3`), volumetric throughput (`cm3PerHour`), and fixed per-part overhead (`extraPrintMinEach` for layer swaps, bed mesh, heat-up, Swaptek `~0.038 g`/swap vs prime tower) from real `.gcode` measurements.
- Run controlled A/B slices when optimizing print speed vs. mass (e.g., comparing `0.20 mm x 0.42 mm` vs `0.28 mm x 0.56 mm` Arachne lines, or diamond mesh vs staggered chamfered brick slots / long slits).

## 4. Orientation-Matched Minimal Test Prints & Tolerance Calibration
- **Match Exact Production Print Axis:** Print every critical bore, nut slot, countersink, TPU press-fit socket, corner fillet, and curved pocket gauge in the **exact Z-up orientation** the production part uses (horizontal teardrop dowel bores printed horizontally along Y/X, captive M3 hex nut tracks open at `Z=0`, curved pockets printed upright) so layer stair-stepping and bridging match production 1:1.
- **Shave Non-Mating Bulk:** Strip out middle spans and thick blocks (skeleton corner slices with open middle spines, compact `46 x 12 x 9.5 mm` dowel bars, combined fastener + cabinet + TPU bars) so a complete 3–4 gauge plate stays around `15–32 g` and `< 30 min`.
- **Carve Tactile Index Markers:** Cut `1, 2, 3...` dash/notch markers directly above stepped bore or slot arrays (e.g., `2.90–3.10 mm` dowel steps in `0.05 mm` increments, paired `5.65 / 5.80 mm` M3 nut + `3.25 / 3.40 mm` countersink steps) so the user can report winning fits immediately by notch count ("3-dash dowel hole", "2-dash M3 slot") without needing calipers.
- **Tight Multi-Part Plate Packing & `.3mf` Generation:**
  - Verify `comps === 1` and `exact_non_manifold_directed_edges === 0` on every STL before packing.
  - Pack production plates tightly (e.g., nesting split parts inside open concave bay windows with `>= 9 mm` clearance on Bambu Lab P3C `256 x 256 mm`), emitting each part as an independent `<object>` / `<item>` via `buildMultiMaterial3MF(..., separateBuildItems = true)` so parts remain individually movable in Bambu Studio.
  - When driving `BambuStudio` CLI: recursively flatten `"inherits"` / `"include"` chains in profile JSONs into scratch before passing `--load-settings` / `--load-filaments`; pass a bare filename to `--export-3mf` relative to `--outputdir`; run `--export-png` in a separate call from `--slice` / `--export-3mf`; and verify `warning_message === ""`, `support_used === false`, and `outside === false` in `result.json` + `Metadata/slice_info.config`.
  - Feed calibrated physical test winners directly back into `DEFAULT_CONFIG` (`params.ts`), re-bake `prebuilt-default-meshes.bfm`, and re-slice the production `.3mf`.
