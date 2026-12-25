/**
 * Exact aperiodic "Einstein Hat" monotile generator (Smith, Myers, Kaplan, Goodman-Strauss 2023).
 * Ported directly from Craig S. Kaplan's reference `isohedral/hatviz` (H, T, P, F metatile substitution rules).
 */
import type { Pair, Ring } from 'polygon-clipping';

const HR3 = Math.sqrt(3) / 2;
const IDENT: Affine = [1, 0, 0, 0, 1, 0];

interface Pt {
  x: number;
  y: number;
}

type Affine = [number, number, number, number, number, number];

function pt(x: number, y: number): Pt {
  return { x, y };
}

function hexPt(x: number, y: number): Pt {
  return pt(x + 0.5 * y, HR3 * y);
}

function padd(p: Pt, q: Pt): Pt {
  return { x: p.x + q.x, y: p.y + q.y };
}

function psub(p: Pt, q: Pt): Pt {
  return { x: p.x - q.x, y: p.y - q.y };
}

function inv(T: Affine): Affine {
  const det = T[0] * T[4] - T[1] * T[3];
  return [
    T[4] / det,
    -T[1] / det,
    (T[1] * T[5] - T[2] * T[4]) / det,
    -T[3] / det,
    T[0] / det,
    (T[2] * T[3] - T[0] * T[5]) / det,
  ];
}

function mul(A: Affine, B: Affine): Affine {
  return [
    A[0] * B[0] + A[1] * B[3],
    A[0] * B[1] + A[1] * B[4],
    A[0] * B[2] + A[1] * B[5] + A[2],
    A[3] * B[0] + A[4] * B[3],
    A[3] * B[1] + A[4] * B[4],
    A[3] * B[2] + A[4] * B[5] + A[5],
  ];
}

function trot(ang: number): Affine {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return [c, -s, 0, s, c, 0];
}

function ttrans(tx: number, ty: number): Affine {
  return [1, 0, tx, 0, 1, ty];
}

function rotAbout(p: Pt, ang: number): Affine {
  return mul(ttrans(p.x, p.y), mul(trot(ang), ttrans(-p.x, -p.y)));
}

function transPt(M: Affine, P: Pt): Pt {
  return pt(M[0] * P.x + M[1] * P.y + M[2], M[3] * P.x + M[4] * P.y + M[5]);
}

function matchSeg(p: Pt, q: Pt): Affine {
  return [q.x - p.x, p.y - q.y, p.x, q.y - p.y, q.x - p.x, p.y];
}

function matchTwo(p1: Pt, q1: Pt, p2: Pt, q2: Pt): Affine {
  return mul(matchSeg(p2, q2), inv(matchSeg(p1, q1)));
}

function intersectLines(p1: Pt, q1: Pt, p2: Pt, q2: Pt): Pt {
  const d = (q2.y - p2.y) * (q1.x - p1.x) - (q2.x - p2.x) * (q1.y - p1.y);
  const uA = ((q2.x - p2.x) * (p1.y - p2.y) - (q2.y - p2.y) * (p1.x - p2.x)) / d;
  return pt(p1.x + uA * (q1.x - p1.x), p1.y + uA * (q1.y - p1.y));
}

/** Canonical 13-vertex CCW Einstein Hat outline (raw width = 6.0, height = 4.3301; H_init scales by 0.5 -> width = 3.0). */
export const HAT_OUTLINE_RAW: readonly Pt[] = [
  hexPt(0, 0),
  hexPt(-1, -1),
  hexPt(0, -2),
  hexPt(2, -2),
  hexPt(2, -1),
  hexPt(4, -2),
  hexPt(5, -1),
  hexPt(4, 0),
  hexPt(3, 0),
  hexPt(2, 2),
  hexPt(0, 3),
  hexPt(0, 2),
  hexPt(-1, 2),
];

export type HatTileLabel = 'H' | 'H1' | 'T' | 'P' | 'F';

interface HatLeafNode {
  kind: 'hat';
  label: HatTileLabel;
}

interface MetaTileNode {
  kind: 'meta';
  shape: Pt[];
  children: Array<{ T: Affine; geom: HatLeafNode | MetaTileNode }>;
}

const H1_HAT: HatLeafNode = { kind: 'hat', label: 'H1' };
const H_HAT: HatLeafNode = { kind: 'hat', label: 'H' };
const T_HAT: HatLeafNode = { kind: 'hat', label: 'T' };
const P_HAT: HatLeafNode = { kind: 'hat', label: 'P' };
const F_HAT: HatLeafNode = { kind: 'hat', label: 'F' };

function createMeta(shape: Pt[]): MetaTileNode {
  return { kind: 'meta', shape, children: [] };
}

function evalChild(m: MetaTileNode, n: number, i: number): Pt {
  const ch = m.children[n];
  return transPt(ch.T, (ch.geom as MetaTileNode).shape[i]);
}

function recentre(m: MetaTileNode): void {
  let cx = 0;
  let cy = 0;
  for (const p of m.shape) {
    cx += p.x;
    cy += p.y;
  }
  cx /= m.shape.length;
  cy /= m.shape.length;
  const tr = pt(-cx, -cy);
  for (let i = 0; i < m.shape.length; i++) {
    m.shape[i] = padd(m.shape[i], tr);
  }
  const M = ttrans(-cx, -cy);
  for (const ch of m.children) {
    ch.T = mul(M, ch.T);
  }
}

function buildInitialMetatiles(): [MetaTileNode, MetaTileNode, MetaTileNode, MetaTileNode] {
  const H_outline = [
    pt(0, 0),
    pt(4, 0),
    pt(4.5, HR3),
    pt(2.5, 5 * HR3),
    pt(1.5, 5 * HR3),
    pt(-0.5, HR3),
  ];
  const H_init = createMeta(H_outline);
  H_init.children.push({
    T: matchTwo(HAT_OUTLINE_RAW[5], HAT_OUTLINE_RAW[7], H_outline[5], H_outline[0]),
    geom: H_HAT,
  });
  H_init.children.push({
    T: matchTwo(HAT_OUTLINE_RAW[9], HAT_OUTLINE_RAW[11], H_outline[1], H_outline[2]),
    geom: H_HAT,
  });
  H_init.children.push({
    T: matchTwo(HAT_OUTLINE_RAW[5], HAT_OUTLINE_RAW[7], H_outline[3], H_outline[4]),
    geom: H_HAT,
  });
  H_init.children.push({
    T: mul(ttrans(2.5, HR3), mul([-0.5, -HR3, 0, HR3, -0.5, 0], [0.5, 0, 0, 0, -0.5, 0])),
    geom: H1_HAT,
  });

  const T_init = createMeta([pt(0, 0), pt(3, 0), pt(1.5, 3 * HR3)]);
  T_init.children.push({ T: [0.5, 0, 0.5, 0, 0.5, HR3], geom: T_HAT });

  const P_init = createMeta([pt(0, 0), pt(4, 0), pt(3, 2 * HR3), pt(-1, 2 * HR3)]);
  P_init.children.push({ T: [0.5, 0, 1.5, 0, 0.5, HR3], geom: P_HAT });
  P_init.children.push({
    T: mul(ttrans(0, 2 * HR3), mul([0.5, HR3, 0, -HR3, 0.5, 0], [0.5, 0, 0, 0, 0.5, 0])),
    geom: P_HAT,
  });

  const F_init = createMeta([
    pt(0, 0),
    pt(3, 0),
    pt(3.5, HR3),
    pt(3, 2 * HR3),
    pt(-1, 2 * HR3),
  ]);
  F_init.children.push({ T: [0.5, 0, 1.5, 0, 0.5, HR3], geom: F_HAT });
  F_init.children.push({
    T: mul(ttrans(0, 2 * HR3), mul([0.5, HR3, 0, -HR3, 0.5, 0], [0.5, 0, 0, 0, 0.5, 0])),
    geom: F_HAT,
  });

  return [H_init, T_init, P_init, F_init];
}

type Rule =
  | [string]
  | [number, number, string, number]
  | [number, number, number, number, string, number];

const PATCH_RULES: readonly Rule[] = [
  ['H'],
  [0, 0, 'P', 2],
  [1, 0, 'H', 2],
  [2, 0, 'P', 2],
  [3, 0, 'H', 2],
  [4, 4, 'P', 2],
  [0, 4, 'F', 3],
  [2, 4, 'F', 3],
  [4, 1, 3, 2, 'F', 0],
  [8, 3, 'H', 0],
  [9, 2, 'P', 0],
  [10, 2, 'H', 0],
  [11, 4, 'P', 2],
  [12, 0, 'H', 2],
  [13, 0, 'F', 3],
  [14, 2, 'F', 1],
  [15, 3, 'H', 4],
  [8, 2, 'F', 1],
  [17, 3, 'H', 0],
  [18, 2, 'P', 0],
  [19, 2, 'H', 2],
  [20, 4, 'F', 3],
  [20, 0, 'P', 2],
  [22, 0, 'H', 2],
  [23, 4, 'F', 3],
  [23, 0, 'F', 3],
  [16, 0, 'P', 2],
  [9, 4, 0, 2, 'T', 2],
  [4, 0, 'F', 3],
];

function constructPatch(
  H: MetaTileNode,
  T: MetaTileNode,
  P: MetaTileNode,
  F: MetaTileNode
): MetaTileNode {
  const ret = createMeta([]);
  const shapes: Record<string, MetaTileNode> = { H, T, P, F };

  for (const r of PATCH_RULES) {
    if (r.length === 1) {
      ret.children.push({ T: IDENT, geom: shapes[r[0]] });
    } else if (r.length === 4) {
      const ch = ret.children[r[0]];
      const poly = (ch.geom as MetaTileNode).shape;
      const p = transPt(ch.T, poly[(r[1] + 1) % poly.length]);
      const q = transPt(ch.T, poly[r[1]]);
      const nshp = shapes[r[2]];
      const npoly = nshp.shape;
      ret.children.push({
        T: matchTwo(npoly[r[3]], npoly[(r[3] + 1) % npoly.length], p, q),
        geom: nshp,
      });
    } else {
      const chP = ret.children[r[0]];
      const chQ = ret.children[r[2]];
      const p = transPt(chQ.T, (chQ.geom as MetaTileNode).shape[r[3]]);
      const q = transPt(chP.T, (chP.geom as MetaTileNode).shape[r[1]]);
      const nshp = shapes[r[4]];
      const npoly = nshp.shape;
      ret.children.push({
        T: matchTwo(npoly[r[5]], npoly[(r[5] + 1) % npoly.length], p, q),
        geom: nshp,
      });
    }
  }
  return ret;
}

function constructMetatiles(
  patch: MetaTileNode
): [MetaTileNode, MetaTileNode, MetaTileNode, MetaTileNode] {
  const bps1 = evalChild(patch, 8, 2);
  const bps2 = evalChild(patch, 21, 2);
  const rbps = transPt(rotAbout(bps1, (-2.0 * Math.PI) / 3.0), bps2);

  const p72 = evalChild(patch, 7, 2);
  const p252 = evalChild(patch, 25, 2);

  const llc = intersectLines(bps1, rbps, evalChild(patch, 6, 2), p72);
  let w = psub(evalChild(patch, 6, 2), llc);

  const newHOutline: Pt[] = [llc, bps1];
  w = transPt(trot(-Math.PI / 3), w);
  newHOutline.push(padd(newHOutline[1], w));
  newHOutline.push(evalChild(patch, 14, 2));
  w = transPt(trot(-Math.PI / 3), w);
  newHOutline.push(psub(newHOutline[3], w));
  newHOutline.push(evalChild(patch, 6, 2));

  const newH = createMeta(newHOutline);
  for (const ch of [0, 9, 16, 27, 26, 6, 1, 8, 10, 15]) {
    newH.children.push({ T: patch.children[ch].T, geom: patch.children[ch].geom });
  }

  const newP = createMeta([p72, padd(p72, psub(bps1, llc)), bps1, llc]);
  for (const ch of [7, 2, 3, 4, 28]) {
    newP.children.push({ T: patch.children[ch].T, geom: patch.children[ch].geom });
  }

  const newF = createMeta([
    bps2,
    evalChild(patch, 24, 2),
    evalChild(patch, 25, 0),
    p252,
    padd(p252, psub(llc, bps1)),
  ]);
  for (const ch of [21, 20, 22, 23, 24, 25]) {
    newF.children.push({ T: patch.children[ch].T, geom: patch.children[ch].geom });
  }

  const AAA = newHOutline[2];
  const BBB = padd(newHOutline[1], psub(newHOutline[4], newHOutline[5]));
  const CCC = transPt(rotAbout(BBB, -Math.PI / 3), AAA);
  const newT = createMeta([BBB, CCC, AAA]);
  newT.children.push({ T: patch.children[11].T, geom: patch.children[11].geom });

  recentre(newH);
  recentre(newP);
  recentre(newF);
  recentre(newT);

  return [newH, newT, newP, newF];
}

interface HatInstance {
  T: Affine;
  label: HatTileLabel;
}

const cachedLevels: Array<{ hats: HatInstance[]; minRadius: number }> = [];

/** Approximate inscribed circle radius around origin for the centered H metatile outline. */
function computeInscribedRadius(shape: Pt[]): number {
  let minDist = Infinity;
  const n = shape.length;
  for (let i = 0; i < n; i++) {
    const a = shape[i];
    const b = shape[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    // Perpendicular distance from origin (0,0) to line ab
    const dist = Math.abs(dx * a.y - dy * a.x) / len;
    if (dist < minDist) minDist = dist;
  }
  return minDist;
}

function collectHats(node: MetaTileNode | HatLeafNode, T: Affine, out: HatInstance[]): void {
  if (node.kind === 'hat') {
    out.push({ T, label: node.label });
    return;
  }
  for (const ch of node.children) {
    collectHats(ch.geom, mul(T, ch.T), out);
  }
}

function ensureHatLevel(targetLevel: number): { hats: HatInstance[]; minRadius: number } {
  while (cachedLevels.length <= targetLevel) {
    const lvl = cachedLevels.length;
    if (lvl === 0) {
      const [H] = buildInitialMetatiles();
      recentre(H);
      const hats: HatInstance[] = [];
      collectHats(H, IDENT, hats);
      cachedLevels.push({ hats, minRadius: computeInscribedRadius(H.shape) });
    } else {
      // Rebuild hierarchy cleanly up to lvl (cheap for lvl <= 5)
      let tiles = buildInitialMetatiles();
      for (let i = 0; i < lvl; i++) {
        tiles = constructMetatiles(constructPatch(...tiles));
      }
      const H = tiles[0];
      const hats: HatInstance[] = [];
      collectHats(H, IDENT, hats);
      cachedLevels.push({ hats, minRadius: computeInscribedRadius(H.shape) });
    }
  }
  return cachedLevels[targetLevel];
}

/**
 * Closed-form exact inward normal offset of the canonical CCW 13-vertex `HAT_OUTLINE_RAW`.
 * `insetMetaUnits` is in metatile units (where a Hat has width 3.0). Clamped safely so no edge collapses.
 */
export function insetHatOutlineRaw(insetMetaUnits: number): Pt[] {
  const insetRaw = Math.max(0, Math.min(0.64, insetMetaUnits * 2.0));
  if (insetRaw <= 1e-6) return HAT_OUTLINE_RAW.slice();

  const n = HAT_OUTLINE_RAW.length;
  const shiftedEdges: Array<[Pt, Pt]> = [];
  for (let i = 0; i < n; i++) {
    const a = HAT_OUTLINE_RAW[i];
    const b = HAT_OUTLINE_RAW[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    // Inward unit normal for CCW polygon edge a -> b is (-dy/len, dx/len)
    const nx = (-dy / len) * insetRaw;
    const ny = (dx / len) * insetRaw;
    shiftedEdges.push([pt(a.x + nx, a.y + ny), pt(b.x + nx, b.y + ny)]);
  }

  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const [p1, q1] = shiftedEdges[(i - 1 + n) % n];
    const [p2, q2] = shiftedEdges[i];
    out.push(intersectLines(p1, q1, p2, q2));
  }
  return out;
}

export interface HatBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface EinsteinHatTile {
  ring: Ring;
  label: HatTileLabel;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Generates inset, CCW-wound aperiodic Einstein Hat tiles covering `bounds`.
 * `hatTileSizeMm` is the nominal width of one un-gapped Hat tile in mm (independent of artwork scale).
 * `tileGapMm` is the full gap between adjacent tiles (each tile is inset by `tileGapMm / 2`).
 */
export function generateEinsteinHatTiles(
  bounds: HatBounds,
  hatTileSizeMm: number,
  tileGapMm: number,
  rotationDeg = 0
): EinsteinHatTile[] {
  const safeTileSize = Math.max(1.5, hatTileSizeMm);
  // In metatile units, each Hat has width 3.0
  const metaScale = safeTileSize / 3.0;
  const cx = (bounds.minX + bounds.maxX) * 0.5;
  const cy = (bounds.minY + bounds.maxY) * 0.5;
  const halfDiag = Math.hypot(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) * 0.5;
  const neededMetaRadius = (halfDiag + safeTileSize * 1.5) / metaScale;

  let chosen = ensureHatLevel(0);
  for (let lvl = 1; lvl <= 5; lvl++) {
    if (chosen.minRadius >= neededMetaRadius) break;
    chosen = ensureHatLevel(lvl);
  }

  // Convert full gap mm -> per-tile inward inset in metatile units
  const insetMetaUnits = (tileGapMm * 0.5) / metaScale;
  const localOutline = insetHatOutlineRaw(insetMetaUnits);

  const rad = (rotationDeg * Math.PI) / 180;
  const globalXf = mul(ttrans(cx, cy), mul([metaScale, 0, 0, 0, metaScale, 0], trot(rad)));

  const results: EinsteinHatTile[] = [];
  for (const inst of chosen.hats) {
    const M = mul(globalXf, inst.T);
    const det = M[0] * M[4] - M[1] * M[3];
    const pts: Pair[] = new Array(localOutline.length);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < localOutline.length; i++) {
      const p = transPt(M, localOutline[i]);
      pts[i] = [p.x, p.y];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    if (maxX < bounds.minX || minX > bounds.maxX || maxY < bounds.minY || minY > bounds.maxY) {
      continue;
    }

    // Preserve CCW winding even for reflected H1 hats (det < 0)
    if (det < 0) pts.reverse();
    pts.push([pts[0][0], pts[0][1]]);

    results.push({
      ring: pts,
      label: inst.label,
      minX,
      maxX,
      minY,
      maxY,
    });
  }

  return results;
}
