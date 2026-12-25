---
name: glowforge-laser-cutting
description: Workflow for stock-aware Glowforge SVG generation (kerf compensation, 135 mm veneer strip auto-splitting, multi-object color-coded single-upload SVGs) and safe production Glowforge App cutting (Set Focus before positioning, material selection, multi-piece bed alignment).
---

# Glowforge Laser Cutting & Multi-Object Workflow

Use this skill whenever a CAD project includes companion 2D laser-cut veneer, acrylic, or wood inlays, or when uploading and running cutouts on the Glowforge App (`https://app.glowforge.com/`).

## 1. Stock-Aware Auto-Splitting & Kerf Compensation (`veneerSvg.ts`)

- **Parameterize Physical Stock Dimensions:** Expose user-facing stock bounds (`veneerStripWidthMm`, `veneerStripLengthMm` — e.g., `135.0 mm × 304.8 mm` / 1 ft hardwood veneer strips) in `PARAMETER_SECTIONS` with `affectsGeometry: false` when they only govern 2D nesting rather than 3D tray pockets.
- **Keep Safe Stock Margins & Consistent Grain:** Subtract at least `3.0 mm` per edge (`6.0 mm` total usable reduction) from strip bounds before auto-splitting oversized inlays into rows/columns, and rotate/shelf-pack pieces so natural wood grain runs consistently along the long axis of matched areas.
- **Kerf Compensation & Corner Radii:** Expand every laser-cut path outward by `+laserKerfMm` total (`+kerf / 2` per edge, `0.20 mm` calibrated default on hardwood veneer = `+0.10 mm` per edge). Give outer inlay corners `veneerCornerRadiusMm + kerf / 2` and keep interior butt-joint seam corners crisp `90°` (`r = 0`) using `roundedSideRectPathD` (never emitting degenerate `A 0.000 0.000` SVG arcs).
- **Mirror Split Seams in 3D Viewport:** Render matching split tiles in `referenceModels.ts` on the sloped/flat reference surfaces so users can preview the exact grain break and outer/inner corner radii in 3D.

## 1b. Veneer-in-3D-Printed-Pocket Fit Calibration

Follow this repeatable recipe whenever pairing Glowforge laser-cut veneer inlays with recessed pockets in 3D-printed parts:

1. **Design Symmetric CAD Pocket Clearance on Both X and Y:** Give every recessed 3D-printed inlay pocket `+0.40 mm` (`+0.20 mm` per edge) clearance on **both** X and Y axes relative to nominal design size, avoiding zero-clearance X axes that squeeze multi-tile inlays at the center butt seam.
2. **Account for FDM Inner-Wall Inset & Long-Span Shrinkage:** Across `250–315 mm` FDM prints (PLA / PETG), inner pocket walls protrude slightly inward and parts shrink linearly (`printedTrayShrinkagePct ≈ 0.24%`, plus `veneerPocketWallInsetMm ≈ 0.45 mm` total per axis for wall tolerance and drop-in ease):
   ```text
   targetWoodSpan = cadPocketSpan * (1 - printedTrayShrinkagePct / 100) - veneerPocketWallInsetMm
   ```
   Split `targetWoodSpan` evenly across `cols` / `rows` (`tileNom = targetWoodSpan / count`) before adding laser kerf.
3. **Add Measured Laser Kerf Per Tile (`+0.20 mm` typical on veneer):**
   ```text
   svgCutSpan = tileNom + laserKerfMm   (outer corner R = pocketCornerR + laserKerfMm / 2, interior butt seam R = 0)
   ```
   Because `laserKerfMm` is measured once on the physical stock (`0.20 mm` = `0.10 mm` per edge), each finished wood tile comes off the laser bed right at `tileNom`.
4. **Empirical Butt-Seam Recalibration Invariance:** If a test cut fits cleanly on the outer edges (Y) but overlaps by `Δ` mm at the center butt seam (e.g., `~1.0 mm` overlap across two halves), subtracting `Δ / cols` from each tile's SVG cut width shifts the finished wood span by `ΔW_physical = W_new_svg - W_old_svg = -Δ` **independently of kerf uncertainty**.
5. **Parameterize & Export Deterministically:** Expose `laserKerfMm`, `veneerPocketWallInsetMm`, and `printedTrayShrinkagePct` in `PARAMETER_SECTIONS` with `affectsGeometry: false` (so 3D B-Rep `.bfm` caching never invalidates), and provide a CLI export script (`scripts/export_veneer_svgs.ts`) emitting both a clean single-upload color-coded `*_all4_cut.svg` (zero `<text>`, zero `#0000FF` outlines) and individual `135 × 304.8 mm` strip guide SVGs.

## 2. Clean Single-Upload Multi-Object SVGs for Glowforge App

- **Browser Upload Hygiene:** Strip `<text>` labels and `#0000FF` bounding reference frames when staging SVG files for Glowforge upload (preserving exact `width="...mm" height="...mm" viewBox="0 0 W H"` attributes so Glowforge imports at 1:1 mm scale without "text removed" warnings or accidental outline cuts). Retain `#0000FF` stock boundary guides only in offline/ZIP preview SVGs.
- **Combine 2+ Objects into One SVG with Distinct Colors:** When cutting multiple objects or strips in a session (e.g., Mouse Top, Mouse Bottom, and Wrist Left + Right), group each independent cut object/pair under its own distinct SVG stroke color (`#FF0000`, `#CC0088`, `#008800`, etc.) inside one SVG file. That lets you upload **once** in the Glowforge App while giving each object/color its own **Cut / Ignore** step in the left sidebar.

## 3. Mandatory Glowforge App Cutting Procedure (`https://app.glowforge.com/`)

1. **Use Production Glowforge & Check Machine Status:** Always verify you are on `https://app.glowforge.com/` (unless explicitly testing staging) and confirm the target machine (e.g., **`GruxPro`**) is Online/Ready — not `Offline`, `Busy`, or still `Centering`.
2. **Select Material or Confirmed Manual Settings:** Never invent thickness, speed, or power values for `Unknown Material`. Either choose the user's **Proofgrade** preset (e.g., *Medium Walnut Veneer*) or apply user-confirmed manual thickness + speed/power cut settings. Verify every intended cut step reads **Cut** (not Engrave/Score) and has valid non-blank settings.
3. **ALWAYS Run `Set Focus` BEFORE Positioning Artwork:**
   - Before dragging or fine-aligning any cut path on the bed camera, click **More (`...`) → `Set Focus`** and click directly on top of the physical material where cuts will sit, then wait for the laser head to probe material height and refresh the lid camera preview.
   - Lid camera images are skewed by wide-angle parallax until `Set Focus` measures the actual stock height; aligning before `Set Focus` risks cutting into borders or missing narrow `135 mm` strips.
   - When cutting **2+ objects** across multiple pieces/strips of stock in the same workspace, run `Set Focus` on the piece with the tightest margin (and re-run `Set Focus` if a second pass uses different stock thickness).
4. **Align 2+ Objects Safely Inside Loaded Wood:**
   - Drag/rotate each object (`90°` increments when matching vertical strip grain on the bed) so all red/colored cut lines stay comfortably inside the refreshed camera boundary of each wood piece and clear of crumb tray margins or hold-down pins.
   - If only 1 or 2 objects fit on the material currently on the crumb tray, align the active object(s) cleanly on wood, set any unplaced object color group(s) to **Ignore**, cut the first batch, then swap/reposition stock, run **`Set Focus`** again, toggle **Ignore ↔ Cut**, and run the remaining object(s).
5. **Final Safety Check Before Clicking `Print`:** Confirm no part hangs off the wood, zero out-of-bounds/error banners remain, and Cut settings are populated on all active steps before clicking **Print** to send the job to the Glowforge button.
