import {
  addHoles,
  type AnyShape,
  type Bounds3D,
  compound,
  type Dimension,
  extrude,
  getBounds,
  line,
  polygon,
  unwrap,
  wireLoop,
} from 'brepjs';
import type { MultiPolygon, Ring } from 'polygon-clipping';
import {
  buildArtworkLayerPolygons,
  buildCalibrationSwatchPolygons,
} from './interlaceGeometry';
import type { HawthorneEinsteinConfig } from './params';

export type PartId =
  | 'emblem_yellow'
  | 'emblem_red'
  | 'emblem_orange'
  | 'test_swatch_yellow'
  | 'test_swatch_red';

export interface BuiltPart {
  id: PartId;
  solid: AnyShape<Dimension>;
  volumeMm3: number;
  bbox: Bounds3D;
}

export function getActivePartIds(config?: HawthorneEinsteinConfig): PartId[] {
  if (!config || config.interlacePattern === 'three-color-solid') {
    return ['emblem_yellow', 'emblem_red', 'emblem_orange', 'test_swatch_yellow', 'test_swatch_red'];
  }
  return ['emblem_yellow', 'emblem_red', 'test_swatch_yellow', 'test_swatch_red'];
}

function ringToClosedWire(ring: Ring, z: number) {
  const edges = [];
  const n = ring.length - 1;
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[i + 1];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-4) continue;
    edges.push(line([a[0], a[1], z], [b[0], b[1], z]));
  }
  return unwrap(wireLoop(edges));
}

function extrudeMultiPolygonInto(
  mp: MultiPolygon,
  zStart: number,
  height: number,
  target: AnyShape<Dimension>[]
): void {
  for (const poly of mp) {
    if (!poly || poly.length === 0) continue;
    const outer = poly[0];
    if (outer.length < 4) continue;
    try {
      const pts3d: Array<[number, number, number]> = [];
      for (let i = 0; i < outer.length - 1; i++) {
        pts3d.push([outer[i][0], outer[i][1], zStart]);
      }
      if (pts3d.length < 3) continue;
      let faceWithHoles = unwrap(polygon(pts3d));
      if (poly.length > 1) {
        const holeWires = [];
        for (let h = 1; h < poly.length; h++) {
          if (poly[h].length >= 4) {
            try {
              holeWires.push(ringToClosedWire(poly[h], zStart));
            } catch {
              // Skip degenerate micro-hole
            }
          }
        }
        if (holeWires.length > 0) {
          try {
            const holed = addHoles(faceWithHoles, holeWires);
            target.push(unwrap(extrude(holed as typeof faceWithHoles, height)));
            continue;
          } catch {
            // Fall back to outer face if OCCT rejects a hairline tangent hole
          }
        }
      }
      target.push(unwrap(extrude(faceWithHoles, height)));
    } catch {
      // Skip degenerate micro-sliver polygon if OCCT rejects it
    }
  }
}

export function buildPartById(config: HawthorneEinsteinConfig, partId: PartId): BuiltPart {
  const lh = config.layerHeightMm;
  const isSwatch = partId === 'test_swatch_yellow' || partId === 'test_swatch_red';
  const geom = isSwatch
    ? buildCalibrationSwatchPolygons(config)
    : buildArtworkLayerPolygons(config);

  const isOrange = partId === 'emblem_orange';
  const isYellow = partId === 'emblem_yellow' || partId === 'test_swatch_yellow';
  const layer1 = isOrange ? geom.orangeL1 : isYellow ? geom.yellowL1 : geom.redL1;
  const layer2 = isOrange ? geom.orangeL2 : isYellow ? geom.yellowL2 : geom.redL2;

  const prisms: AnyShape<Dimension>[] = [];
  if (!isSwatch && config.interlacePattern === 'three-color-solid') {
    // Single continuous solid prism from Z = 0 to Z = 2 * lh (zero Z-seam, half the triangles!)
    extrudeMultiPolygonInto(layer1, 0, lh * 2, prisms);
  } else {
    // Separate Layer 1 & Layer 2 by 2 µm so coplanar faces at Z = lh never create duplicate
    // non-manifold edges inside the Compound mesh (Bambu Studio still slices L1 at lh/2 and L2 at 1.5*lh cleanly).
    const zEps = 0.002;
    extrudeMultiPolygonInto(layer1, 0, lh - zEps, prisms);
    extrudeMultiPolygonInto(layer2, lh + zEps, lh - zEps, prisms);
  }

  if (prisms.length === 0) {
    throw new Error(`No valid B-Rep prisms generated for ${partId}`);
  }

  const shape = prisms.length === 1 ? prisms[0] : compound(prisms);
  const bbox = getBounds(shape);
  const volumeMm3 = isOrange
    ? geom.stats.orangeVolumeMm3
    : isYellow
      ? geom.stats.yellowVolumeMm3
      : geom.stats.redVolumeMm3;

  return {
    id: partId,
    solid: shape,
    volumeMm3,
    bbox,
  };
}
