/**
 * 2-Layer Interlaced Red+Yellow → Orange engine followed by Aperiodic Einstein Hat tile subdivision.
 *
 * Strictly disjoint boolean workflow:
 *   1. Scale traced Hawthorne Phoenix regions to `designHeightMm` (mirroring X if `mirrorForBedFace`).
 *   2. Interlace `phoenixOrange` FIRST with Red & Yellow stripe masks across Layer 1 & Layer 2.
 *   3. Subdivide the interlaced color layers into inset interlocking Einstein Hat tiles (`tileGapMm`).
 *   4. Optionally union `textYellow` uncut so tiny lettering remains intact.
 */
import pc, { type MultiPolygon, type Pair, type Polygon, type Ring } from 'polygon-clipping';
import { ARTWORK_REGIONS } from './artworkVectors';
import { generateEinsteinHatTiles, type HatBounds } from './einsteinHat';
import type { HawthorneEinsteinConfig, InterlacePattern } from './params';

export interface TwoLayerColorGeometry {
  yellowL1: MultiPolygon;
  yellowL2: MultiPolygon;
  redL1: MultiPolygon;
  redL2: MultiPolygon;
  orangeL1: MultiPolygon;
  orangeL2: MultiPolygon;
  stats: {
    hatTileCount: number;
    yellowL1Polys: number;
    yellowL2Polys: number;
    redL1Polys: number;
    redL2Polys: number;
    totalPrismCount: number;
    yellowVolumeMm3: number;
    redVolumeMm3: number;
    orangeVolumeMm3: number;
    designWidthMm: number;
    designHeightMm: number;
    bbox: HatBounds;
  };
}

function ringSignedArea(ring: Ring): number {
  const n = ring.length - 1;
  if (n < 3) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[i + 1];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return sum * 0.5;
}

export function multiPolygonArea(mp: MultiPolygon): number {
  let total = 0;
  for (const poly of mp) {
    if (poly.length === 0) continue;
    total += Math.abs(ringSignedArea(poly[0]));
    for (let h = 1; h < poly.length; h++) {
      total -= Math.abs(ringSignedArea(poly[h]));
    }
  }
  return Math.max(0, total);
}

function q4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

function cleanRing(raw: Ring, wantCCW: boolean, minSegLen = 0.012): Ring | null {
  if (raw.length < 3) return null;
  // Drop closing duplicate temporarily
  const src: Pair[] = [];
  const lastIdx = raw.length - 1;
  const isClosed =
    Math.hypot(raw[0][0] - raw[lastIdx][0], raw[0][1] - raw[lastIdx][1]) < 1e-6;
  const limit = isClosed ? lastIdx : raw.length;
  for (let i = 0; i < limit; i++) {
    const px = q4(raw[i][0]);
    const py = q4(raw[i][1]);
    if (src.length === 0) {
      src.push([px, py]);
    } else {
      const prev = src[src.length - 1];
      if (Math.hypot(px - prev[0], py - prev[1]) >= minSegLen) {
        src.push([px, py]);
      }
    }
  }
  while (
    src.length > 2 &&
    Math.hypot(src[0][0] - src[src.length - 1][0], src[0][1] - src[src.length - 1][1]) < minSegLen
  ) {
    src.pop();
  }
  if (src.length < 3) return null;

  const closed: Ring = [...src, [src[0][0], src[0][1]]];
  const a = ringSignedArea(closed);
  if (Math.abs(a) < 0.008) return null;
  if ((wantCCW && a < 0) || (!wantCCW && a > 0)) {
    src.reverse();
    return [...src, [src[0][0], src[0][1]]];
  }
  return closed;
}

/**
 * Resolves 2D pinch vertices (where two polygon rings touch at a single shared `(x, y)` corner,
 * producing a 4-face non-manifold vertical edge after extrusion & vertex welding) by nudging
 * each duplicated occurrence slightly along its local interior bisector.
 */
function resolvePinchVertices(mp: MultiPolygon, nudgeMm = 0.003): MultiPolygon {
  const counts = new Map<string, number>();
  for (const poly of mp) {
    for (const ring of poly) {
      const n = ring.length - 1;
      for (let i = 0; i < n; i++) {
        const key = `${q4(ring[i][0])},${q4(ring[i][1])}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
  }
  let hasPinch = false;
  for (const c of counts.values()) {
    if (c >= 2) {
      hasPinch = true;
      break;
    }
  }
  if (!hasPinch) return mp;

  return mp.map((poly) =>
    poly.map((ring, rIdx) => {
      const n = ring.length - 1;
      const isOuter = rIdx === 0;
      const out: Ring = ring.map((pt) => [pt[0], pt[1]]);
      for (let i = 0; i < n; i++) {
        const key = `${q4(ring[i][0])},${q4(ring[i][1])}`;
        if ((counts.get(key) ?? 0) < 2) continue;
        const prev = ring[(i - 1 + n) % n];
        const curr = ring[i];
        const next = ring[(i + 1) % n];
        const e1x = curr[0] - prev[0];
        const e1y = curr[1] - prev[1];
        const l1 = Math.hypot(e1x, e1y) || 1;
        const e2x = next[0] - curr[0];
        const e2y = next[1] - curr[1];
        const l2 = Math.hypot(e2x, e2y) || 1;
        // Interior unit normal: CCW outer ring -> (-dy, dx); CW hole ring -> (dy, -dx)
        const s = isOuter ? 1 : -1;
        const n1x = (-e1y / l1) * s;
        const n1y = (e1x / l1) * s;
        const n2x = (-e2y / l2) * s;
        const n2y = (e2x / l2) * s;
        let bx = n1x + n2x;
        let by = n1y + n2y;
        const bl = Math.hypot(bx, by);
        if (bl > 1e-4) {
          bx /= bl;
          by /= bl;
        } else {
          bx = n1x;
          by = n1y;
        }
        const nx = q4(curr[0] + bx * nudgeMm);
        const ny = q4(curr[1] + by * nudgeMm);
        out[i] = [nx, ny];
        if (i === 0) out[n] = [nx, ny];
      }
      return out;
    })
  );
}

function cleanMultiPolygon(mp: MultiPolygon, minOuterArea = 0.015): MultiPolygon {
  const out: MultiPolygon = [];
  for (const poly of mp) {
    if (!poly || poly.length === 0) continue;
    const outer = cleanRing(poly[0], true);
    if (!outer) continue;
    if (Math.abs(ringSignedArea(outer)) < minOuterArea) continue;
    const rings: Polygon = [outer];
    for (let h = 1; h < poly.length; h++) {
      const hole = cleanRing(poly[h], false);
      if (hole && Math.abs(ringSignedArea(hole)) >= 0.012) {
        rings.push(hole);
      }
    }
    out.push(rings);
  }
  return resolvePinchVertices(out, 0.003);
}

function transformMultiPolygon(
  mp: MultiPolygon,
  scaleFactor: number,
  mirrorX: boolean,
  tx = 0,
  ty = 0
): MultiPolygon {
  const out: MultiPolygon = [];
  for (const poly of mp) {
    const rings: Polygon = [];
    for (let rIdx = 0; rIdx < poly.length; rIdx++) {
      const ring = poly[rIdx];
      const transformed: Ring = ring.map(([x, y]) => [
        (mirrorX ? -x : x) * scaleFactor + tx,
        y * scaleFactor + ty,
      ]);
      const cleaned = cleanRing(transformed, rIdx === 0, 0.008);
      if (cleaned) rings.push(cleaned);
    }
    if (rings.length > 0) out.push(rings);
  }
  return out;
}

function computeMultiPolygonBounds(mps: MultiPolygon[]): HatBounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const mp of mps) {
    for (const poly of mp) {
      if (!poly[0]) continue;
      for (const [x, y] of poly[0]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (!Number.isFinite(minX)) {
    return { minX: -10, maxX: 10, minY: -10, maxY: 10 };
  }
  return { minX, maxX, minY, maxY };
}

function rectPoly(x0: number, y0: number, x1: number, y1: number): Polygon {
  return [
    [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
      [x0, y0],
    ],
  ];
}

/**
 * Generates rotated parallel stripe bands covering `bounds`.
 */
function buildRotatedStripes(
  bounds: HatBounds,
  pitchMm: number,
  stripeWidthMm: number,
  angleDeg: number,
  phaseOffsetMm: number
): MultiPolygon {
  if (stripeWidthMm <= 0.005) return [];
  const cx = (bounds.minX + bounds.maxX) * 0.5;
  const cy = (bounds.minY + bounds.maxY) * 0.5;
  const halfDiag = Math.hypot(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) * 0.5 + pitchMm * 2;
  const rad = (angleDeg * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  const vx = -uy;
  const vy = ux;

  const stripes: MultiPolygon = [];
  const clampedW = Math.min(pitchMm - 0.005, stripeWidthMm);
  const start = -halfDiag + (((phaseOffsetMm % pitchMm) + pitchMm) % pitchMm) - pitchMm;

  for (let u = start; u <= halfDiag + pitchMm; u += pitchMm) {
    const u0 = u;
    const u1 = u + clampedW;
    const v0 = -halfDiag;
    const v1 = halfDiag;
    const ring: Ring = [
      [q4(cx + ux * u0 + vx * v0), q4(cy + uy * u0 + vy * v0)],
      [q4(cx + ux * u1 + vx * v0), q4(cy + uy * u1 + vy * v0)],
      [q4(cx + ux * u1 + vx * v1), q4(cy + uy * u1 + vy * v1)],
      [q4(cx + ux * u0 + vx * v1), q4(cy + uy * u0 + vy * v1)],
      [q4(cx + ux * u0 + vx * v0), q4(cy + uy * u0 + vy * v0)],
    ];
    stripes.push([ring]);
  }
  return stripes;
}

function buildInterlacedOrangePair(
  orangeRegion: MultiPolygon,
  pattern: InterlacePattern,
  stripeWidthMm: number,
  angleDeg: number,
  redWeightRatio: number
): { yellowL1: MultiPolygon; redL1: MultiPolygon; yellowL2: MultiPolygon; redL2: MultiPolygon } {
  if (orangeRegion.length === 0) {
    return { yellowL1: [], redL1: [], yellowL2: [], redL2: [] };
  }
  if (pattern === 'optical-z-stack') {
    const solid = cleanMultiPolygon(orangeRegion);
    return { yellowL1: solid, redL1: [], yellowL2: [], redL2: solid };
  }
  const ob = computeMultiPolygonBounds([orangeRegion]);
  const pitchMm = Math.max(0.4, stripeWidthMm * 2.0);
  const redStripeW = Math.max(0.08, Math.min(pitchMm - 0.08, pitchMm * redWeightRatio));

  const maskL1Red = buildRotatedStripes(ob, pitchMm, redStripeW, angleDeg, 0);
  const redL1 = cleanMultiPolygon(pc.intersection(orangeRegion, maskL1Red));
  const yellowL1 = cleanMultiPolygon(pc.difference(orangeRegion, maskL1Red));

  let redL2: MultiPolygon;
  let yellowL2: MultiPolygon;

  if (pattern === 'cross-weave-90') {
    const maskL2Red = buildRotatedStripes(ob, pitchMm, redStripeW, angleDeg + 90, 0);
    redL2 = cleanMultiPolygon(pc.intersection(orangeRegion, maskL2Red));
    yellowL2 = cleanMultiPolygon(pc.difference(orangeRegion, maskL2Red));
  } else if (pattern === 'phase-shift-overlap') {
    const maskL2Red = buildRotatedStripes(ob, pitchMm, redStripeW, angleDeg, pitchMm * 0.35);
    redL2 = cleanMultiPolygon(pc.intersection(orangeRegion, maskL2Red));
    yellowL2 = cleanMultiPolygon(pc.difference(orangeRegion, maskL2Red));
  } else if (pattern === 'layer1-stripes-solid-yellow') {
    redL2 = [];
    yellowL2 = cleanMultiPolygon(orangeRegion);
  } else {
    redL2 = cleanMultiPolygon(orangeRegion);
    yellowL2 = [];
  }

  return { yellowL1, redL1, yellowL2, redL2 };
}

/** Filters a MultiPolygon to only polygons whose outer AABB overlaps `b`. */
function filterByBounds(mp: MultiPolygon, b: HatBounds): MultiPolygon {
  const out: MultiPolygon = [];
  for (const poly of mp) {
    const outer = poly[0];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [x, y] of outer) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    if (maxX >= b.minX && minX <= b.maxX && maxY >= b.minY && minY <= b.maxY) {
      out.push(poly);
    }
  }
  return out;
}

function q3Poly(poly: Polygon): Polygon {
  return poly.map((ring) =>
    ring.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000] as Pair)
  );
}

function ringPerimeter(ring: Ring): number {
  let p = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    p += Math.hypot(ring[i + 1][0] - ring[i][0], ring[i + 1][1] - ring[i][1]);
  }
  return p;
}

function polygonArea(poly: Polygon): number {
  if (!poly || poly.length === 0) return 0;
  let a = Math.abs(ringSignedArea(poly[0]));
  for (let h = 1; h < poly.length; h++) {
    a -= Math.abs(ringSignedArea(poly[h]));
  }
  return Math.max(0, a);
}

function polygonPerimeter(poly: Polygon): number {
  if (!poly || poly.length === 0) return 0;
  let p = ringPerimeter(poly[0]);
  for (let h = 1; h < poly.length; h++) {
    p += ringPerimeter(poly[h]);
  }
  return p;
}

function polygonBounds(poly: Polygon): HatBounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of poly[0]) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, maxX, minY, maxY };
}

/**
 * Finds exact collinear overlapping boundary segments between two polygons' outer rings.
 */
function findSharedSegments(
  a: Polygon,
  b: Polygon,
  tol = 0.015
): Array<[Pair, Pair, number]> {
  const segs: Array<[Pair, Pair, number]> = [];
  const ra = a[0];
  const rb = b[0];
  for (let i = 0; i < ra.length - 1; i++) {
    const ax0 = ra[i][0];
    const ay0 = ra[i][1];
    const ax1 = ra[i + 1][0];
    const ay1 = ra[i + 1][1];
    const adx = ax1 - ax0;
    const ady = ay1 - ay0;
    const alen = Math.hypot(adx, ady);
    if (alen < 0.02) continue;
    const ux = adx / alen;
    const uy = ady / alen;
    const aminX = Math.min(ax0, ax1) - tol;
    const amaxX = Math.max(ax0, ax1) + tol;
    const aminY = Math.min(ay0, ay1) - tol;
    const amaxY = Math.max(ay0, ay1) + tol;

    for (let j = 0; j < rb.length - 1; j++) {
      const bx0 = rb[j][0];
      const by0 = rb[j][1];
      const bx1 = rb[j + 1][0];
      const by1 = rb[j + 1][1];
      if (
        Math.max(bx0, bx1) < aminX ||
        Math.min(bx0, bx1) > amaxX ||
        Math.max(by0, by1) < aminY ||
        Math.min(by0, by1) > amaxY
      ) {
        continue;
      }
      const bdx = bx1 - bx0;
      const bdy = by1 - by0;
      const blen = Math.hypot(bdx, bdy);
      if (blen < 0.02) continue;
      const cross = Math.abs(ux * (bdy / blen) - uy * (bdx / blen));
      if (cross > 0.02) continue;
      const d0 = Math.abs((bx0 - ax0) * -uy + (by0 - ay0) * ux);
      const d1 = Math.abs((bx1 - ax0) * -uy + (by1 - ay0) * ux);
      if (d0 > tol || d1 > tol) continue;
      const t0 = (bx0 - ax0) * ux + (by0 - ay0) * uy;
      const t1 = (bx1 - ax0) * ux + (by1 - ay0) * uy;
      const lo = Math.max(0, Math.min(t0, t1));
      const hi = Math.min(alen, Math.max(t0, t1));
      const ov = hi - lo;
      if (ov > 0.03) {
        segs.push([
          [q4(ax0 + ux * lo), q4(ay0 + uy * lo)],
          [q4(ax0 + ux * hi), q4(ay0 + uy * hi)],
          ov,
        ]);
      }
    }
  }
  return segs;
}

/**
 * 10-vertex octagonal-capped capsule extending `halfWidth` past both endpoints so surviving
 * tile seams cut cleanly across corners and outer silhouette edges with zero bridging skin.
 */
function buildSeamCapsule(p0: Pair, p1: Pair, halfWidth: number): Polygon {
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const r = halfWidth;
  const c = r * 0.7071;
  return [
    [
      [q4(p0[0] + nx * r), q4(p0[1] + ny * r)],
      [q4(p0[0] - ux * c + nx * c), q4(p0[1] - uy * c + ny * c)],
      [q4(p0[0] - ux * r), q4(p0[1] - uy * r)],
      [q4(p0[0] - ux * c - nx * c), q4(p0[1] - uy * c - ny * c)],
      [q4(p0[0] - nx * r), q4(p0[1] - ny * r)],
      [q4(p1[0] - nx * r), q4(p1[1] - ny * r)],
      [q4(p1[0] + ux * c - nx * c), q4(p1[1] + uy * c - ny * c)],
      [q4(p1[0] + ux * r), q4(p1[1] + uy * r)],
      [q4(p1[0] + ux * c + nx * c), q4(p1[1] + uy * c + ny * c)],
      [q4(p1[0] + nx * r), q4(p1[1] + ny * r)],
      [q4(p0[0] + nx * r), q4(p0[1] + ny * r)],
    ],
  ];
}

function unionPolygonsSafe(polys: Polygon[]): MultiPolygon {
  if (polys.length === 0) return [];
  const batchSize = 32;
  const batches: MultiPolygon[] = [];
  for (let i = 0; i < polys.length; i += batchSize) {
    const chunk = polys.slice(i, i + batchSize);
    try {
      batches.push(pc.union([chunk[0]], ...chunk.slice(1).map((p) => [p] as MultiPolygon)));
    } catch {
      let acc: MultiPolygon = [chunk[0]];
      for (let k = 1; k < chunk.length; k++) {
        try {
          acc = pc.union(acc, [chunk[k]]);
        } catch {
          try {
            acc = pc.union(acc, [q3Poly(chunk[k])]);
          } catch {
            // Skip degenerate sliver capsule
          }
        }
      }
      batches.push(acc);
    }
  }
  let merged = batches[0];
  for (let i = 1; i < batches.length; i++) {
    try {
      merged = pc.union(merged, batches[i]);
    } catch {
      for (const poly of batches[i]) {
        try {
          merged = pc.union(merged, [poly]);
        } catch {
          try {
            merged = pc.union(merged, [q3Poly(poly)]);
          } catch {
            // Skip rare tie
          }
        }
      }
    }
  }
  return cleanMultiPolygon(merged, 0.001);
}

function subtractSeamCutsSafe(layer: MultiPolygon, seamCuts: MultiPolygon): MultiPolygon {
  if (layer.length === 0) return [];
  if (seamCuts.length === 0) return layer;
  try {
    return cleanMultiPolygon(pc.difference(layer, seamCuts), 0.02);
  } catch {
    const out: MultiPolygon = [];
    for (const poly of layer) {
      try {
        const res = pc.difference([poly], seamCuts);
        for (const p of res) out.push(p);
      } catch {
        try {
          const res = pc.difference([q3Poly(poly)], seamCuts.map(q3Poly));
          for (const p of res) out.push(p);
        } catch {
          out.push(poly);
        }
      }
    }
    return cleanMultiPolygon(out, 0.02);
  }
}

/**
 * Two-pass Collapse-Before-Cut seam builder:
 *   1. Clips raw un-gapped Einstein Hat tiles against `silhouette`.
 *   2. Marks pieces meeting `minTileFillRatio` and effective wall width as `core` Hats.
 *   3. Pass 1 fuses touching non-core pieces (thin H borders, feather tips, narrow tail feathers)
 *      into single continuous solids.
 *   4. Pass 2 absorbs any remaining small non-core edge fragments into their longest-shared-edge
 *      neighbor (never merging two core Hats together).
 *   5. Buffers ONLY surviving seams between distinct merged groups into `tileGapMm`-wide cut capsules.
 */
function buildCollapsedSeamCuts(
  silhouette: MultiPolygon,
  bbox: HatBounds,
  hatTileSizeMm: number,
  tileGapMm: number,
  rotationDeg: number,
  minTileFillRatio: number
): { seamCuts: MultiPolygon; finalGroups: number; rawTileCount: number } {
  const safeTileSize = Math.max(1.5, hatTileSizeMm);
  const rawTiles = generateEinsteinHatTiles(bbox, safeTileSize, 0, rotationDeg);
  const fullHatArea = 3.4641 * Math.pow(safeTileSize / 3.0, 2);
  const fullEffWidth = 0.27285 * safeTileSize; // exact 2 * area / perimeter of canonical Hat
  const minCoreArea = fullHatArea * minTileFillRatio;
  const minCoreEffWidth = Math.min(fullEffWidth * 0.82, Math.max(0.75, fullEffWidth * 0.62));

  interface Piece {
    poly: Polygon;
    bbox: HatBounds;
    area: number;
    perim: number;
    effWidth: number;
    isCore: boolean;
  }
  const pieces: Piece[] = [];

  for (const tile of rawTiles) {
    const candidates = filterByBounds(silhouette, tile);
    if (candidates.length === 0) continue;
    const tileRing: Ring = tile.ring.map(([x, y]) => [q4(x), q4(y)]);
    let clipped: MultiPolygon = [];
    try {
      clipped = pc.intersection(candidates, [tileRing]);
    } catch {
      const tilePolyQ3 = q3Poly([tileRing]);
      for (const cand of candidates) {
        try {
          const res = pc.intersection([cand], [tileRing]);
          for (const p of res) clipped.push(p);
        } catch {
          try {
            const res = pc.intersection([q3Poly(cand)], tilePolyQ3);
            for (const p of res) clipped.push(p);
          } catch {
            // Skip degenerate micro-sliver
          }
        }
      }
    }
    for (const poly of cleanMultiPolygon(clipped, 0.01)) {
      const area = polygonArea(poly);
      const perim = polygonPerimeter(poly);
      const effWidth = perim > 0 ? (2 * area) / perim : 0;
      const isCore = area >= minCoreArea && effWidth >= minCoreEffWidth;
      pieces.push({ poly, bbox: polygonBounds(poly), area, perim, effWidth, isCore });
    }
  }

  if (pieces.length === 0) {
    return { seamCuts: [], finalGroups: 0, rawTileCount: rawTiles.length };
  }

  interface EdgeRec {
    u: number;
    v: number;
    len: number;
    segs: Array<[Pair, Pair]>;
  }
  const edges: EdgeRec[] = [];
  for (let i = 0; i < pieces.length; i++) {
    const a = pieces[i].bbox;
    for (let j = i + 1; j < pieces.length; j++) {
      const b = pieces[j].bbox;
      if (
        a.maxX < b.minX - 0.02 ||
        a.minX > b.maxX + 0.02 ||
        a.maxY < b.minY - 0.02 ||
        a.minY > b.maxY + 0.02
      ) {
        continue;
      }
      const shared = findSharedSegments(pieces[i].poly, pieces[j].poly);
      if (shared.length > 0) {
        const len = shared.reduce((s, x) => s + x[2], 0);
        edges.push({ u: i, v: j, len, segs: shared.map((x) => [x[0], x[1]]) });
      }
    }
  }

  const parent = pieces.map((_, i) => i);
  const gArea = pieces.map((p) => p.area);
  const gCore = pieces.map((p) => p.isCore);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const unite = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return;
    parent[rb] = ra;
    gArea[ra] += gArea[rb];
    gCore[ra] = gCore[ra] || gCore[rb];
  };

  // Pass 1: Fuse contiguous non-core tips, thin borders, and narrow feathers into single solids
  for (const e of edges) {
    const ru = find(e.u);
    const rv = find(e.v);
    if (ru !== rv && !gCore[ru] && !gCore[rv]) {
      unite(ru, rv);
    }
  }

  // Pass 2: Absorb remaining small non-core edge fragments into longest-shared-edge neighbor
  let changed = true;
  while (changed) {
    changed = false;
    const bestNbr = new Map<number, { nbr: number; len: number }>();
    for (const e of edges) {
      const ru = find(e.u);
      const rv = find(e.v);
      if (ru === rv) continue;
      if (!gCore[ru] && gArea[ru] < minCoreArea) {
        const cur = bestNbr.get(ru);
        if (!cur || e.len > cur.len) bestNbr.set(ru, { nbr: rv, len: e.len });
      }
      if (!gCore[rv] && gArea[rv] < minCoreArea) {
        const cur = bestNbr.get(rv);
        if (!cur || e.len > cur.len) bestNbr.set(rv, { nbr: ru, len: e.len });
      }
    }
    for (const [g, { nbr }] of bestNbr) {
      const rg = find(g);
      const rn = find(nbr);
      if (rg !== rn && !gCore[rg] && gArea[rg] < minCoreArea) {
        unite(rn, rg);
        changed = true;
      }
    }
  }

  const r = tileGapMm * 0.5;
  const strips: Polygon[] = [];
  for (const e of edges) {
    if (find(e.u) !== find(e.v)) {
      for (const [p0, p1] of e.segs) {
        strips.push(buildSeamCapsule(p0, p1, r));
      }
    }
  }

  const finalGroups = new Set(pieces.map((_, i) => find(i))).size;
  const seamCuts = unionPolygonsSafe(strips);
  return { seamCuts, finalGroups, rawTileCount: rawTiles.length };
}

/** Subdivides a color layer MultiPolygon against a list of Einstein Hat tiles using fast per-tile AABB filtering. */
function clipByEinsteinTiles(
  layer: MultiPolygon,
  tiles: ReturnType<typeof generateEinsteinHatTiles>
): MultiPolygon {
  if (layer.length === 0 || tiles.length === 0) return [];
  const out: MultiPolygon = [];
  for (const tile of tiles) {
    const candidates = filterByBounds(layer, tile);
    if (candidates.length === 0) continue;
    const tileRing: Ring = tile.ring.map(([x, y]) => [q4(x), q4(y)]);
    try {
      const clipped = pc.intersection(candidates, [tileRing]);
      for (const poly of clipped) {
        out.push(poly);
      }
    } catch {
      // Fallback: clip each candidate polygon individually at 1 µm precision to sidestep rare sweep-line ties
      const tilePolyQ3 = q3Poly([tileRing]);
      for (const cand of candidates) {
        try {
          const clipped = pc.intersection([cand], [tileRing]);
          for (const poly of clipped) out.push(poly);
        } catch {
          try {
            const clipped = pc.intersection([q3Poly(cand)], tilePolyQ3);
            for (const poly of clipped) out.push(poly);
          } catch {
            // Skip degenerate micro-sliver if sweep-line still rejects it
          }
        }
      }
    }
  }
  return cleanMultiPolygon(out, 0.02);
}

let cachedArtworkKey = '';
let cachedArtworkResult: TwoLayerColorGeometry | null = null;

export function getArtworkGeometryKey(config: HawthorneEinsteinConfig): string {
  return JSON.stringify({
    designHeightMm: config.designHeightMm,
    layerHeightMm: config.layerHeightMm,
    mirrorForBedFace: config.mirrorForBedFace,
    includeText: config.includeText,
    keepTextWhole: config.keepTextWhole,
    einsteinSubdivisionEnabled: config.einsteinSubdivisionEnabled,
    hatTileSizeMm: config.hatTileSizeMm,
    tileGapMm: config.tileGapMm,
    hatRotationDeg: config.hatRotationDeg,
    collapseSmallTiles: config.collapseSmallTiles,
    minTileFillRatio: config.minTileFillRatio,
    interlacePattern: config.interlacePattern,
    interlaceStripeWidthMm: config.interlaceStripeWidthMm,
    interlaceAngleDeg: config.interlaceAngleDeg,
    redWeightRatio: config.redWeightRatio,
  });
}

export function buildArtworkLayerPolygons(config: HawthorneEinsteinConfig): TwoLayerColorGeometry {
  const key = getArtworkGeometryKey(config);
  if (cachedArtworkKey === key && cachedArtworkResult) return cachedArtworkResult;

  const scale = config.designHeightMm;
  const mirror = config.mirrorForBedFace;

  const textYellow = config.includeText
    ? transformMultiPolygon(ARTWORK_REGIONS.textYellow, scale, mirror)
    : [];
  const emblemYellow = transformMultiPolygon(ARTWORK_REGIONS.emblemYellow, scale, mirror);
  const rawOrange = transformMultiPolygon(ARTWORK_REGIONS.phoenixOrange, scale, mirror);
  const rawRed = transformMultiPolygon(ARTWORK_REGIONS.phoenixRed, scale, mirror);

  // Enforce strict base disjointness: yellow > orange > red
  const phoenixOrange = cleanMultiPolygon(
    emblemYellow.length > 0 ? pc.difference(rawOrange, emblemYellow) : rawOrange
  );
  const yOrUnion = emblemYellow.length > 0 ? pc.union(emblemYellow, phoenixOrange) : phoenixOrange;
  const phoenixRed = cleanMultiPolygon(
    yOrUnion.length > 0 ? pc.difference(rawRed, yOrUnion) : rawRed
  );

  // Dedicated 3-color solid split mode (Yellow / Red / Orange — zero CAD stripes, user picks/mixes inside Bambu Studio)
  if (config.interlacePattern === 'three-color-solid') {
    const preTileYellow = cleanMultiPolygon(
      !config.keepTextWhole && textYellow.length > 0
        ? pc.union(emblemYellow, textYellow)
        : emblemYellow
    );
    const preTileRed = cleanMultiPolygon(phoenixRed);
    const preTileOrange = cleanMultiPolygon(phoenixOrange);

    const bbox = computeMultiPolygonBounds([
      textYellow,
      emblemYellow,
      phoenixOrange,
      phoenixRed,
    ]);

    let yellow: MultiPolygon;
    let red: MultiPolygon;
    let orange: MultiPolygon;
    let hatTileCount = 1;

    if (config.einsteinSubdivisionEnabled && config.collapseSmallTiles) {
      const silhouetteParts: MultiPolygon = [];
      for (const p of emblemYellow) silhouetteParts.push(p);
      for (const p of phoenixOrange) silhouetteParts.push(p);
      for (const p of phoenixRed) silhouetteParts.push(p);
      if (!config.keepTextWhole && textYellow.length > 0) {
        for (const p of textYellow) silhouetteParts.push(p);
      }
      const silhouette =
        silhouetteParts.length > 1
          ? cleanMultiPolygon(
              pc.union([silhouetteParts[0]], ...silhouetteParts.slice(1).map((p) => [p] as MultiPolygon))
            )
          : cleanMultiPolygon(silhouetteParts);
      const collapsed = buildCollapsedSeamCuts(
        silhouette,
        bbox,
        config.hatTileSizeMm,
        config.tileGapMm,
        config.hatRotationDeg,
        config.minTileFillRatio
      );
      hatTileCount = collapsed.finalGroups;
      yellow = subtractSeamCutsSafe(preTileYellow, collapsed.seamCuts);
      red = subtractSeamCutsSafe(preTileRed, collapsed.seamCuts);
      orange = subtractSeamCutsSafe(preTileOrange, collapsed.seamCuts);
    } else if (config.einsteinSubdivisionEnabled) {
      const tiles = generateEinsteinHatTiles(
        bbox,
        config.hatTileSizeMm,
        config.tileGapMm,
        config.hatRotationDeg
      );
      hatTileCount = tiles.length;
      yellow = clipByEinsteinTiles(preTileYellow, tiles);
      red = clipByEinsteinTiles(preTileRed, tiles);
      orange = clipByEinsteinTiles(preTileOrange, tiles);
    } else {
      yellow = preTileYellow;
      red = preTileRed;
      orange = preTileOrange;
    }

    if (config.includeText && config.keepTextWhole && textYellow.length > 0) {
      yellow = cleanMultiPolygon(pc.union(yellow, textYellow));
    }

    const totalH = config.layerHeightMm * 2;
    const yellowVolumeMm3 = multiPolygonArea(yellow) * totalH;
    const redVolumeMm3 = multiPolygonArea(red) * totalH;
    const orangeVolumeMm3 = multiPolygonArea(orange) * totalH;

    const result: TwoLayerColorGeometry = {
      yellowL1: yellow,
      yellowL2: yellow,
      redL1: red,
      redL2: red,
      orangeL1: orange,
      orangeL2: orange,
      stats: {
        hatTileCount,
        yellowL1Polys: yellow.length,
        yellowL2Polys: yellow.length,
        redL1Polys: red.length,
        redL2Polys: red.length,
        totalPrismCount: yellow.length + red.length + orange.length,
        yellowVolumeMm3,
        redVolumeMm3,
        orangeVolumeMm3,
        designWidthMm: bbox.maxX - bbox.minX,
        designHeightMm: bbox.maxY - bbox.minY,
        bbox,
      },
    };
    cachedArtworkKey = key;
    cachedArtworkResult = result;
    return result;
  }

  // Step 1: Interlace Orange FIRST
  const interlaced = buildInterlacedOrangePair(
    phoenixOrange,
    config.interlacePattern,
    config.interlaceStripeWidthMm,
    config.interlaceAngleDeg,
    config.redWeightRatio
  );

  const preTileYellowL1 = cleanMultiPolygon(
    pc.union(
      emblemYellow,
      interlaced.yellowL1,
      !config.keepTextWhole && textYellow.length > 0 ? textYellow : []
    )
  );
  const preTileYellowL2 = cleanMultiPolygon(
    pc.union(
      emblemYellow,
      interlaced.yellowL2,
      !config.keepTextWhole && textYellow.length > 0 ? textYellow : []
    )
  );
  const preTileRedL1 = cleanMultiPolygon(pc.union(phoenixRed, interlaced.redL1));
  const preTileRedL2 = cleanMultiPolygon(pc.union(phoenixRed, interlaced.redL2));

  const bbox = computeMultiPolygonBounds([
    textYellow,
    emblemYellow,
    phoenixOrange,
    phoenixRed,
  ]);

  // Step 2: Subdivide into Aperiodic Einstein Hat Tiles
  let yellowL1: MultiPolygon;
  let yellowL2: MultiPolygon;
  let redL1: MultiPolygon;
  let redL2: MultiPolygon;
  let hatTileCount = 1;

  if (config.einsteinSubdivisionEnabled && config.collapseSmallTiles) {
    const silhouetteParts: MultiPolygon = [];
    for (const p of emblemYellow) silhouetteParts.push(p);
    for (const p of phoenixOrange) silhouetteParts.push(p);
    for (const p of phoenixRed) silhouetteParts.push(p);
    if (!config.keepTextWhole && textYellow.length > 0) {
      for (const p of textYellow) silhouetteParts.push(p);
    }
    const silhouette =
      silhouetteParts.length > 1
        ? cleanMultiPolygon(pc.union([silhouetteParts[0]], ...silhouetteParts.slice(1).map((p) => [p] as MultiPolygon)))
        : cleanMultiPolygon(silhouetteParts);
    const collapsed = buildCollapsedSeamCuts(
      silhouette,
      bbox,
      config.hatTileSizeMm,
      config.tileGapMm,
      config.hatRotationDeg,
      config.minTileFillRatio
    );
    hatTileCount = collapsed.finalGroups;
    yellowL1 = subtractSeamCutsSafe(preTileYellowL1, collapsed.seamCuts);
    yellowL2 = subtractSeamCutsSafe(preTileYellowL2, collapsed.seamCuts);
    redL1 = subtractSeamCutsSafe(preTileRedL1, collapsed.seamCuts);
    redL2 = subtractSeamCutsSafe(preTileRedL2, collapsed.seamCuts);
  } else if (config.einsteinSubdivisionEnabled) {
    const tiles = generateEinsteinHatTiles(
      bbox,
      config.hatTileSizeMm,
      config.tileGapMm,
      config.hatRotationDeg
    );
    hatTileCount = tiles.length;
    yellowL1 = clipByEinsteinTiles(preTileYellowL1, tiles);
    yellowL2 = clipByEinsteinTiles(preTileYellowL2, tiles);
    redL1 = clipByEinsteinTiles(preTileRedL1, tiles);
    redL2 = clipByEinsteinTiles(preTileRedL2, tiles);
  } else {
    yellowL1 = preTileYellowL1;
    yellowL2 = preTileYellowL2;
    redL1 = preTileRedL1;
    redL2 = preTileRedL2;
  }

  // Merge uncut text back cleanly on both layers
  if (config.includeText && config.keepTextWhole && textYellow.length > 0) {
    yellowL1 = cleanMultiPolygon(pc.union(yellowL1, textYellow));
    yellowL2 = cleanMultiPolygon(pc.union(yellowL2, textYellow));
  }

  const lh = config.layerHeightMm;
  const yellowVolumeMm3 = (multiPolygonArea(yellowL1) + multiPolygonArea(yellowL2)) * lh;
  const redVolumeMm3 = (multiPolygonArea(redL1) + multiPolygonArea(redL2)) * lh;

  const result: TwoLayerColorGeometry = {
    yellowL1,
    yellowL2,
    redL1,
    redL2,
    orangeL1: [],
    orangeL2: [],
    stats: {
      hatTileCount,
      yellowL1Polys: yellowL1.length,
      yellowL2Polys: yellowL2.length,
      redL1Polys: redL1.length,
      redL2Polys: redL2.length,
      totalPrismCount: yellowL1.length + yellowL2.length + redL1.length + redL2.length,
      yellowVolumeMm3,
      redVolumeMm3,
      orangeVolumeMm3: 0,
      designWidthMm: bbox.maxX - bbox.minX,
      designHeightMm: bbox.maxY - bbox.minY,
      bbox,
    },
  };

  cachedArtworkKey = key;
  cachedArtworkResult = result;
  return result;
}

/**
 * 2-layer face-down Calibration Swatch Card (112 × 24 mm):
 *  - Left half: 3× Orange mixing squares (`16 × 16 mm`) testing 1/2/3 notches =
 *      1 notch: pure zero-stripe Thin-Z optical stack (0.08 mm Yellow L1 + solid Red L2),
 *      2 notches: subtle bed-side red boost (30% Red L1 + solid Red L2),
 *      3 notches: deep fiery orange (48% Red L1 + solid Red L2).
 *  - Right half: 3× Einstein Hat tile gap patches (`16 × 16 mm`) testing 1/2/3 notches = 0.12 / 0.16 / 0.22 mm gap.
 */
export function buildCalibrationSwatchPolygons(
  config: HawthorneEinsteinConfig
): TwoLayerColorGeometry {
  const mirror = config.mirrorForBedFace;
  const cardH = 24.0;
  const cardW = 112.0;
  const baseRect: MultiPolygon = [rectPoly(-cardW * 0.5, -cardH * 0.5, cardW * 0.5, cardH * 0.5)];

  // Top-edge tactile notches above each 16 × 16 mm swatch cell
  const swatchModes: Array<{ pattern: InterlacePattern; ratio: number }> = [
    { pattern: 'optical-z-stack', ratio: 0 },
    { pattern: 'layer1-stripes-solid-red', ratio: 0.3 },
    { pattern: 'layer1-stripes-solid-red', ratio: 0.48 },
  ];
  const swatchGaps = [0.12, 0.16, 0.22];
  const cellW = 16.0;
  const cellH = 16.0;
  const y0 = -9.0;
  const y1 = y0 + cellH;

  let yellowL1: MultiPolygon = [];
  let yellowL2: MultiPolygon = [];
  let redL1: MultiPolygon = [];
  let redL2: MultiPolygon = [];

  // Thin Yellow perimeter frame with top border notches per cell (keeps all 6 test squares attached as 1 handy card!)
  const holeClips: MultiPolygon = [];
  const notchCuts: MultiPolygon = [];

  const placeNotches = (cx: number, count: number) => {
    const pitch = 2.0;
    const startX = cx - ((count - 1) * pitch) * 0.5;
    for (let i = 0; i < count; i++) {
      const nx = startX + i * pitch;
      notchCuts.push(rectPoly(nx - 0.45, cardH * 0.5 - 2.0, nx + 0.45, cardH * 0.5 + 0.2));
    }
  };

  // Left 3 cells: Thin-Z optical orange vs. subtle/deep bed-side red boost
  swatchModes.forEach(({ pattern, ratio }, idx) => {
    const cx = -44.8 + idx * 17.6;
    const x0 = cx - cellW * 0.5;
    const x1 = cx + cellW * 0.5;
    const cellPoly: MultiPolygon = [rectPoly(x0, y0, x1, y1)];
    holeClips.push(cellPoly[0]);
    placeNotches(cx, idx + 1);

    const w = buildInterlacedOrangePair(
      cellPoly,
      pattern,
      config.interlaceStripeWidthMm,
      config.interlaceAngleDeg,
      ratio
    );
    yellowL1 = pc.union(yellowL1, w.yellowL1);
    yellowL2 = pc.union(yellowL2, w.yellowL2);
    redL1 = pc.union(redL1, w.redL1);
    redL2 = pc.union(redL2, w.redL2);
  });

  // Right 3 cells: Einstein Hat gap patches (solid Yellow backing L2 or interlaced Red+Yellow)
  const testTileSize = Math.max(2.5, Math.min(10.0, config.hatTileSizeMm));
  swatchGaps.forEach((gap, idx) => {
    const cx = 9.6 + idx * 17.6;
    const x0 = cx - cellW * 0.5;
    const x1 = cx + cellW * 0.5;
    const cellBounds: HatBounds = { minX: x0, maxX: x1, minY: y0, maxY: y1 };
    const cellPoly: MultiPolygon = [rectPoly(x0, y0, x1, y1)];
    holeClips.push(cellPoly[0]);
    placeNotches(cx, idx + 1);

    const tiles = generateEinsteinHatTiles(cellBounds, testTileSize, gap, config.hatRotationDeg);
    const swatchGapPattern: InterlacePattern =
      config.interlacePattern === 'three-color-solid' ? 'optical-z-stack' : config.interlacePattern;
    const w = buildInterlacedOrangePair(
      cellPoly,
      swatchGapPattern,
      config.interlaceStripeWidthMm,
      config.interlaceAngleDeg,
      config.redWeightRatio
    );
    // Clip weave into Hat tiles so user sees real tile release + orange weave together!
    yellowL1 = pc.union(yellowL1, clipByEinsteinTiles(w.yellowL1, tiles));
    yellowL2 = pc.union(yellowL2, clipByEinsteinTiles(w.yellowL2, tiles));
    redL1 = pc.union(redL1, clipByEinsteinTiles(w.redL1, tiles));
    redL2 = pc.union(redL2, clipByEinsteinTiles(w.redL2, tiles));
  });

  const frameRaw = pc.difference(baseRect, ...holeClips.map((p) => [p] as MultiPolygon));
  const frameNotched = cleanMultiPolygon(
    notchCuts.length > 0
      ? pc.difference(frameRaw, ...notchCuts.map((p) => [p] as MultiPolygon))
      : frameRaw
  );

  // Add the Yellow holding frame on BOTH layers so the swatch card handles cleanly
  yellowL1 = cleanMultiPolygon(pc.union(yellowL1, frameNotched));
  yellowL2 = cleanMultiPolygon(pc.union(yellowL2, frameNotched));
  redL1 = cleanMultiPolygon(redL1);
  redL2 = cleanMultiPolygon(redL2);

  if (mirror) {
    yellowL1 = transformMultiPolygon(yellowL1, 1, true);
    yellowL2 = transformMultiPolygon(yellowL2, 1, true);
    redL1 = transformMultiPolygon(redL1, 1, true);
    redL2 = transformMultiPolygon(redL2, 1, true);
  }

  const lh = config.layerHeightMm;
  const yellowVolumeMm3 = (multiPolygonArea(yellowL1) + multiPolygonArea(yellowL2)) * lh;
  const redVolumeMm3 = (multiPolygonArea(redL1) + multiPolygonArea(redL2)) * lh;
  const bbox = computeMultiPolygonBounds([yellowL1, yellowL2, redL1, redL2]);

  return {
    yellowL1,
    yellowL2,
    redL1,
    redL2,
    orangeL1: [],
    orangeL2: [],
    stats: {
      hatTileCount: 3,
      yellowL1Polys: yellowL1.length,
      yellowL2Polys: yellowL2.length,
      redL1Polys: redL1.length,
      redL2Polys: redL2.length,
      totalPrismCount: yellowL1.length + yellowL2.length + redL1.length + redL2.length,
      yellowVolumeMm3,
      redVolumeMm3,
      orangeVolumeMm3: 0,
      designWidthMm: cardW,
      designHeightMm: cardH,
      bbox,
    },
  };
}
