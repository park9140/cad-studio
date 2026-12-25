---
name: parametric-brep-cad
description: Best practices for writing parametric brepjs + occt-wasm B-Rep solids, conformal support-free geometry, curved-surface vent projections, multi-material TPU interlocks, and prebaking BFM1 binary meshes.
---

# Parametric B-Rep CAD (`brepjs` + `occt-wasm`)

## 1. Kernel Setup & Robustness
- Always import OCCT primitives cleanly from `brepjs` (`box`, `cylinder`, `cone`, `loft`, `Sketcher`, `sketchWires`, `translate`, `rotate`, `fuseAllBisect`, `cutAllBisect`, `intersect`, `measureVolume`, `getBounds`, `isValid`, `unwrap`).
- Prefer `fuseAllBisect` / `cutAllBisect` when combining or subtracting arrays of solids (faster and pinpoints any single offending tool solid on failure).
- **Avoid coplanar Boolean seams**: Extend cutter solids by `+0.5 mm`–`2.0 mm` past through-faces so OpenCASCADE never leaves thin zero-thickness skin membranes.
- **Avoid degenerate tiny edges before fillets**: Apply corner fillets in a clean 2D `Sketcher` profile (`.fillet(...)`) or loft profiles when Boolean 3D edge fillets fail on curved intersections.

## 2. Print-Orientation & Support-Free Rules (`0.0 g` Supports)
- Emit every B-Rep part in **Z-up print-bed orientation** with `Z >= 0` resting flat on the PEI plate (`bbox.zMin === 0` or shifted via `translate(..., [dx, dy, -b.min[2]])`).
- Keep unsupported interior overhangs `<= 45 deg` (or horizontal bridges `<= 45 mm` anchored onto inner walls printed **Inner -> Outer**).
- For curved bottom holes/ventilation slots:
  - Keep hole height or chord width `<= 2.68 mm` (`< 3.18 mm` standard LEGO bar / tool shaft) and chamfer top ends `45 deg` for clean bridging without retractions.
  - Project curved-section cutters radially normal to the fillet arc (e.g., mapping local surface tangent angle `theta` cleanly around the corner radius) and clip `~6.35 mm` (`1/4"`) below latch pockets so cutouts never distort into hexagons or compromise clip structural rings.
  - For speed vs. mass: staggered horizontal **brick slots** or continuous **long slits** cut slicer retractions by ~85% and bin print time by ~60% compared to dense diamond grids while keeping exact wall thickness (`1.68 mm = 3 x 0.56 mm` Arachne lines).

## 3. Multi-Material & Compliant Interlocks
- Never rely solely on thermal adhesion between dissimilar polymers (especially PLA + TPU): carve internal **45-deg roofed X-dovetail or T-anchor keyways** into the rigid shell so the secondary elastomer (TPU 95A HF / 85A) mechanically locks inside the rigid walls.
- Place rigid vs. TPU tool changes in the **lower Z band** (e.g., `Z <= 27 mm`) so T2 parks cold for the upper 70% of the print and prime-tower / Swaptek flush volume stays minimal.

## 4. `prebuilt-default-meshes.bfm` (`BFM1`) Prebaking
- Mesh tolerances in `scripts/prebuild_meshes.ts` MUST match `src/cad/cadWorker.ts`:
  - Faces: `mesh(solid, { tolerance: 0.16, angularTolerance: 0.35, cache: false })`
  - Edges: `meshEdges(solid, { tolerance: 0.2, angularTolerance: 0.45, cache: false })`
- Keep `geometryFingerprint(config)` strictly limited to parameters that alter `buildPartById(config, id)`. Never include colors, printer presets, or material prices in `geometryFingerprint`, or switching presets will unnecessarily trigger a 20 MB `occt-wasm` download.

## 5. Watertight Single-Shell Parts & Orientation-Matched Features
- **Zero Non-Manifold Teardrops & Countersinks:** Build horizontal teardrops (`horizontalTeardropX` / `horizontalTeardropY`) and countersink clearance bores from a **single continuous 2D `Sketcher` contour** using `.threePointsArcTo(...)` with exact `Math.SQRT1_2` / `Math.SQRT2` tangency and extrude directly. Never boolean-fuse a cylinder with a triangular roof prism (`fuseBatch([cyl, roof])`), which leaves `30–90` non-manifold edges along the cylinder-roof tangency seam and triggers slicer warnings. When overlapping a countersink `cone` with cylindrical/teardrop access/shaft extrusions, step the overlap by `0.15 mm` at non-coincident radii.
- **One Connected Solid per Exported `PartId` (`comps === 1`):** Never leave two disconnected solid bodies inside a single exported STL (e.g., when an open central bay relief cuts all the way through a keyboard tray half). Split disconnected islands into separate first-class `PartId`s (such as `tray_kb_left_front` and `tray_kb_left_rear`) so slicers treat each body independently and allow nesting smaller parts inside concave open windows on a single build plate.
- **Zero-Pause Fasteners & Underside Hollowing:** Prefer bottom-loaded or side-entry captive hex nut tracks with `<= 45 deg` pointed gothic roofs (`0` print pauses) over mid-print pause hardware insertions, and use `<= 44 deg` long-axis domed gothic ribs + cross-axis torsional diaphragms (`undersideRibMode`) to replace solid underside infill with `0.0 g` supports.
