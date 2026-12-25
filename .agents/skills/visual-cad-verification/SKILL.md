---
name: visual-cad-verification
description: Browser WebGL visual verification checklist covering prebuilt-BFM zero-OCCT initial load, printer bed fit modes, cutaways, assembly timeline playback, BOM accuracy, and lazy-OCCT rebuilds.
---

# Visual CAD Verification Checklist

After building (`npm run typecheck && npm run build`) or previewing (`npm run preview -- --port <port>`), inspect the live app in Chrome via the browser subagent:

1. **Zero-OCCT Initial Startup Check**:
   - Bypass cache on fresh load and inspect network requests.
   - Verify `prebuilt-default-meshes-*.bfm` returns `200 OK` and status reaches ready quickly (`< 2s` locally).
   - Confirm **`cadWorker-*.js` and `occt-wasm-*.wasm` are NOT requested** on initial load or when toggling non-geometric settings (printer selector, colors, materials).
2. **3D Studio, Assembly & Cutaway Views**:
   - Inspect **Full Studio** (all layers toggle cleanly, exploded view separates assemblies cleanly, `0` overlapping/z-fighting geometry).
   - Inspect **Cutaway / Motion Test** if present (scrub flex/snap slider across rest -> deflect -> locked and verify zero rigid body interference).
   - Scrub **Assembly Timeline** through every phase to confirm progressive visibility.
3. **Printer Build Plate Preview**:
   - Switch to the **Printer Bed** viewport and check both **Bambu Lab P3C (`256 x 256 x 260 mm`, green wireframe, no U1 prime tower)** and **Snapmaker U1 (`270 x 270 x 270 mm`, cyan wireframe)** across all plate jobs (boxes/parts, tiles, vertical rails, calibration test kit). Verify nothing extends outside the build volume wireframe.
4. **Materials & BOM Audit**:
   - Check **Materials** and **Amazon BOM / Store BOM** tabs: verify exact spool counts, bulk/mix-and-match refill discounts, total build cost, CSV export, and zero `NaN` or missing images/text.
5. **Lazy OCCT Rebuild Check**:
   - Modify a single geometric parameter (e.g., mesh pattern, wall thickness, or dimension), confirm `cadWorker` loads on demand and updates the 3D scene cleanly with `0` console errors and `0` failed HTTP requests, then restore defaults if ending on default state.
