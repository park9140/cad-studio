import * as THREE from 'three';
import type {
  AnimatedReferenceObject,
  ReferenceSceneContext,
} from '@cad-studio/cad-core';
import {
  computeDerivedSpecs,
  hasVeneerPockets,
  type NuphyDeskKitConfig,
  TRAY_LAYOUT_CONSTANTS,
} from './params';
import { computeVeneerTileLayout } from './veneerSvg';

function roundedSideRectShape(
  w: number,
  d: number,
  rTL: number,
  rTR: number,
  rBR: number,
  rBL: number
): THREE.Shape {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const clamp = (r: number) => (r > 0.01 ? Math.min(r, hw * 0.48, hd * 0.48) : 0);
  const rtl = clamp(rTL);
  const rtr = clamp(rTR);
  const rbr = clamp(rBR);
  const rbl = clamp(rBL);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + rbl, -hd);
  shape.lineTo(hw - rbr, -hd);
  if (rbr > 0) shape.absarc(hw - rbr, -hd + rbr, rbr, -Math.PI * 0.5, 0, false);
  shape.lineTo(hw, hd - rtr);
  if (rtr > 0) shape.absarc(hw - rtr, hd - rtr, rtr, 0, Math.PI * 0.5, false);
  shape.lineTo(-hw + rtl, hd);
  if (rtl > 0) shape.absarc(-hw + rtl, hd - rtl, rtl, Math.PI * 0.5, Math.PI, false);
  shape.lineTo(-hw, -hd + rbl);
  if (rbl > 0) shape.absarc(-hw + rbl, -hd + rbl, rbl, Math.PI, Math.PI * 1.5, false);
  return shape;
}

function roundedRectShape(w: number, d: number, r: number): THREE.Shape {
  return roundedSideRectShape(w, d, r, r, r, r);
}

/** Extrudes a slab with per-corner radii [rRearLeft, rRearRight, rFrontRight, rFrontLeft] plus woodgrain UVs. */
function createCustomCornerSlab(
  w: number,
  d: number,
  thickness: number,
  rTL: number,
  rTR: number,
  rBR: number,
  rBL: number,
  uvShiftX = 0,
  uvShiftY = 0,
  curveSegments = 12
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(roundedSideRectShape(w, d, rTL, rTR, rBR, rBL), {
    depth: thickness,
    bevelEnabled: false,
    curveSegments,
  });
  geo.rotateX(-Math.PI * 0.5);

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, (x + w * 0.5) / Math.max(1, w) + uvShiftX, (z + d * 0.5) / Math.max(1, d) + uvShiftY);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/** Extrudes a rounded slab centered in X/Z with bottom at Y=0 and top at Y=thickness, plus planar woodgrain UVs. */
function createRoundedExtrudedSlab(
  w: number,
  d: number,
  thickness: number,
  radius: number,
  curveSegments = 12
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(roundedRectShape(w, d, radius), {
    depth: thickness,
    bevelEnabled: false,
    curveSegments,
  });
  geo.rotateX(-Math.PI * 0.5);

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, (x + w * 0.5) / Math.max(1, w), (z + d * 0.5) / Math.max(1, d));
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/** Procedural walnut hardwood veneer CanvasTexture (no external image assets required). */
function createWalnutVeneerTexture(trackDisposable: ReferenceSceneContext['trackDisposable']): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#8b542b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < canvas.height; y++) {
    const wave = Math.sin(y * 0.11) * 14 + Math.cos(y * 0.037) * 28;
    const tone = Math.sin((y + wave) * 0.24);
    const alpha = 0.06 + Math.abs(tone) * 0.11;
    ctx.strokeStyle = tone > 0 ? `rgba(190, 128, 72, ${alpha})` : `rgba(54, 28, 10, ${alpha * 1.35})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y + wave * 0.25, 340, y - wave * 0.25, 512, y);
    ctx.stroke();
  }

  for (let i = 0; i < 180; i++) {
    const px = ((i * 97) % 512);
    const py = ((i * 53) % 256);
    const len = 16 + (i % 28);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(42, 20, 8, 0.22)' : 'rgba(196, 134, 78, 0.16)';
    ctx.fillRect(px, py, len, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  trackDisposable(tex);
  return tex;
}

/** Compute world (Three.js Y-up) position and X-rotation for a sloped tray surface veneer piece. */
function computeSlopedSurfacePlacement(
  centerX: number,
  yOrigin: number,
  zStart: number,
  slopeRad: number,
  trueSurfaceLength: number,
  hOffset: number,
  zRearRef: number
): { position: [number, number, number]; rotX: number } {
  const s = trueSurfaceLength * 0.5;
  const by = yOrigin + s * Math.cos(slopeRad) - hOffset * Math.sin(slopeRad);
  const bz = zStart + s * Math.sin(slopeRad) + hOffset * Math.cos(slopeRad);
  return {
    position: [centerX, bz, zRearRef - by],
    rotX: slopeRad,
  };
}

type TrackFn = <T extends { dispose(): void }>(d: T) => T;

/** Builds a detailed NuPhy Air75 V2 3D mechanical keyboard (anodized aluminum frame, rear-left USB/toggles, LEDs & 84 nSA keys). */
function buildNuPhyAir75V2Model(
  config: NuphyDeskKitConfig,
  specs: ReturnType<typeof computeDerivedSpecs>,
  track: TrackFn
): THREE.Group {
  const root = new THREE.Group();
  const W = config.kbWidthMm; // 316.4
  const D = config.kbDepthMm; // 132.5
  const slope = specs.kbSlopeRad; // ~2.15°

  const chassisMat = track(
    new THREE.MeshStandardMaterial({ color: '#333b48', roughness: 0.34, metalness: 0.62 })
  );
  const basePlateMat = track(
    new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.68, metalness: 0.12 })
  );
  const plateMat = track(
    new THREE.MeshStandardMaterial({ color: '#151922', roughness: 0.52, metalness: 0.25 })
  );
  const portMat = track(
    new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.28, metalness: 0.85 })
  );
  const leftLedMat = track(
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.85,
      roughness: 0.2,
    })
  );
  const rightLedMat = track(
    new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 0.75,
      roughness: 0.2,
    })
  );

  // Underside ABS shell resting squarely on the 1.0 mm bay bearing shelves
  const bottomShell = new THREE.Mesh(
    track(createRoundedExtrudedSlab(W - 2.0, D - 2.0, 4.2, 2.8, 10)),
    basePlateMat
  );
  root.add(bottomShell);

  // Tilted brushed aluminum top frame: tray top sits 1/16" (1.59 mm) above Air75 V2 frame deck; keycaps rise proud above
  const L = TRAY_LAYOUT_CONSTANTS;
  const kbStart = L.frontRimMm + config.wristRestDepthMm + L.midDividerMm;
  const yKbMid = kbStart + specs.kbSlotDepthMm * 0.5;
  const zPlaneAtKbMid = config.kbFrontTopMm + (yKbMid - kbStart) * Math.tan(slope);
  const deckClearanceAboveFrameMm = 1.5875; // 1/16"
  const deckTopLocalY = (zPlaneAtKbMid - config.kbBayFrontFloorMm - deckClearanceAboveFrameMm) * Math.cos(slope);

  const topDeck = new THREE.Group();
  const frameMidY = Math.max(6.0, deckTopLocalY - 3.2);
  topDeck.position.set(0, 0, 0);
  topDeck.rotation.x = slope;

  const aluFrame = new THREE.Mesh(
    track(createRoundedExtrudedSlab(W, D, frameMidY, 3.2, 10)),
    chassisMat
  );
  aluFrame.position.y = 3.2;
  aluFrame.castShadow = true;
  aluFrame.receiveShadow = true;
  topDeck.add(aluFrame);

  // Recessed switch deck inside the perimeter bezel
  const switchBed = new THREE.Mesh(
    track(createRoundedExtrudedSlab(W - 8.4, D - 8.8, 0.8, 1.8, 8)),
    plateMat
  );
  switchBed.position.y = deckTopLocalY - 0.5;
  topDeck.add(switchBed);

  // Iconic NuPhy top-left (status) & top-right (charge/battery) RGB side light bars beside Esc / Home
  const ledGeo = track(new THREE.BoxGeometry(2.2, 1.6, 14.0));
  const leftLed = new THREE.Mesh(ledGeo, leftLedMat);
  leftLed.position.set(-W * 0.5 + 3.2, deckTopLocalY + 0.1, -D * 0.5 + 16.0);
  const rightLed = new THREE.Mesh(ledGeo, rightLedMat);
  rightLed.position.set(W * 0.5 - 3.2, deckTopLocalY + 0.1, -D * 0.5 + 16.0);
  topDeck.add(leftLed, rightLed);

  // Far-left top USB-C receptacle (aligns w/ tray_kb_left_rear) & right-top Win/Mac + Wired/Wireless switches (aligns w/ tray_kb_right)
  const portY = Math.max(7.8, deckTopLocalY - 3.0);
  const usbcHousing = new THREE.Mesh(track(new THREE.BoxGeometry(10.0, 4.0, 2.0)), portMat);
  usbcHousing.position.set(-W * 0.5 + 26.0, portY, -D * 0.5 - 0.3);
  const switchWinMac = new THREE.Mesh(track(new THREE.BoxGeometry(8.5, 3.0, 2.4)), portMat);
  switchWinMac.position.set(W * 0.5 - 42.0, portY, -D * 0.5 - 0.5);
  const switchConn = new THREE.Mesh(track(new THREE.BoxGeometry(9.5, 3.0, 2.4)), portMat);
  switchConn.position.set(W * 0.5 - 22.0, portY, -D * 0.5 - 0.5);
  topDeck.add(usbcHousing, switchWinMac, switchConn);

  // Authentic 84-key 75% nSA low-profile PBT keycap array (6 rows × 16U, 19.05 mm pitch, 4.9 mm key height)
  type KeyColor = 'alpha' | 'mod' | 'esc' | 'enter' | 'space';
  const keyMats: Record<KeyColor, THREE.MeshStandardMaterial> = {
    alpha: track(new THREE.MeshStandardMaterial({ color: '#262d39', roughness: 0.62, metalness: 0.04 })),
    mod: track(new THREE.MeshStandardMaterial({ color: '#58657a', roughness: 0.6, metalness: 0.04 })),
    esc: track(new THREE.MeshStandardMaterial({ color: '#38d9a9', roughness: 0.52, metalness: 0.04 })),
    enter: track(new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.52, metalness: 0.04 })),
    space: track(new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.52, metalness: 0.04 })),
  };

  const rows: Array<Array<[number, KeyColor]>> = [
    // Row 5 (Function row, rear)
    [
      [1, 'esc'],
      [1, 'mod'], [1, 'mod'], [1, 'mod'], [1, 'mod'],
      [1, 'alpha'], [1, 'alpha'], [1, 'alpha'], [1, 'alpha'],
      [1, 'mod'], [1, 'mod'], [1, 'mod'], [1, 'mod'],
      [1, 'mod'], [1, 'mod'], [1, 'mod'],
    ],
    // Row 4 (Numbers)
    [
      [1, 'alpha'],
      [1, 'alpha'], [1, 'alpha'], [1, 'alpha'], [1, 'alpha'], [1, 'alpha'],
      [1, 'alpha'], [1, 'alpha'], [1, 'alpha'], [1, 'alpha'], [1, 'alpha'],
      [1, 'alpha'], [1, 'alpha'],
      [2, 'mod'],
      [1, 'mod'],
    ],
    // Row 3 (QWERTY)
    [
      [1.5, 'mod'],
      [1, 'alpha'], [1, 'alpha'], [1, 'alpha'], [1, 'alpha'], [1, 'alpha'],
      [1, 'alpha'], [1, 'alpha'], [1, 'alpha'], [1, 'alpha'], [1, 'alpha'],
      [1, 'alpha'], [1, 'alpha'],
      [1.5, 'mod'],
      [1, 'mod'],
    ],
    // Row 2 (Home)
    [
      [1.75, 'mod'],
      [1, 'alpha'], [1, 'alpha'], [1, 'alpha'], [1, 'alpha'], [1, 'alpha'],
      [1, 'alpha'], [1, 'alpha'], [1, 'alpha'], [1, 'alpha'], [1, 'alpha'],
      [1, 'alpha'],
      [2.25, 'enter'],
      [1, 'mod'],
    ],
    // Row 1 (Shift)
    [
      [2.25, 'mod'],
      [1, 'alpha'], [1, 'alpha'], [1, 'alpha'], [1, 'alpha'], [1, 'alpha'],
      [1, 'alpha'], [1, 'alpha'], [1, 'alpha'], [1, 'alpha'], [1, 'alpha'],
      [1.75, 'mod'],
      [1, 'mod'],
      [1, 'mod'],
    ],
    // Row 0 (Bottom + Signature Yellow Spacebar)
    [
      [1.25, 'mod'], [1.25, 'mod'], [1.25, 'mod'],
      [6.25, 'space'],
      [1, 'mod'], [1, 'mod'], [1, 'mod'],
      [1, 'mod'], [1, 'mod'], [1, 'mod'],
    ],
  ];

  const pitch = 19.05;
  const totalUnitsW = 16.0 * pitch; // 304.8 mm
  const xBase = -totalUnitsW * 0.5;
  const zBase = -((rows.length - 1) * pitch) * 0.5;
  const keyGeo = track(new THREE.BoxGeometry(1, 4.9, 17.3));

  rows.forEach((row, rIdx) => {
    let cursorU = 0;
    const zCenter = zBase + rIdx * pitch;
    for (const [u, colorKey] of row) {
      const capW = u * pitch - 1.75;
      const xCenter = xBase + (cursorU + u * 0.5) * pitch;
      const cap = new THREE.Mesh(keyGeo, keyMats[colorKey]);
      cap.scale.set(capW, 1, 1);
      // nSA keycaps (4.9 mm tall) rise proud above the co-planar deck surface (+1/16" above aluFrame top)
      cap.position.set(xCenter, deckTopLocalY + 2.45, zCenter);
      cap.castShadow = true;
      topDeck.add(cap);
      cursorU += u;
    }
  });

  root.add(topDeck);
  return root;
}

/** Builds a sculpted 3D HyperX Pulsefire Haste 2 symmetrical gaming mouse mesh (124.3 × W × H mm). */
function buildPulsefireHaste2Model(
  config: NuphyDeskKitConfig,
  track: TrackFn
): THREE.Group {
  const root = new THREE.Group();
  const L = 124.3;
  const maxW = config.mouseWidthMm; // 66.8
  const maxH = config.mouseHeightMm; // 38.2

  // Profile curves measured cleanly from HyperX Pulsefire Haste 2 silhouette (t = 0 rear butt -> t = 1 front nose)
  const halfWidthAt = (t: number): number => {
    const hwMax = maxW * 0.5;
    if (t < 0.25) {
      // Smooth curved rear palm butt
      const u = t / 0.25;
      return hwMax * Math.sqrt(Math.max(0.02, 1 - Math.pow(1 - u, 2.2)));
    }
    if (t < 0.72) {
      // Characteristic Pulsefire Haste 2 flat-sided symmetrical waist (~61.5 mm) tapering subtly
      const u = (t - 0.25) / 0.47;
      return hwMax * (1.0 - 0.085 * Math.sin(Math.PI * u));
    }
    // Front M1/M2 button taper to nose
    const u = (t - 0.72) / 0.28;
    return hwMax * 0.94 * Math.sqrt(Math.max(0.015, 1 - Math.pow(u, 2.1)));
  };

  const heightAt = (t: number): number => {
    // Centered low-moderate hump peaking near t = 0.44
    const peak = 0.44;
    if (t <= peak) {
      const u = t / peak;
      return maxH * Math.pow(Math.sin((u * Math.PI) / 2), 0.72);
    }
    const u = (t - peak) / (1 - peak);
    return maxH * (0.28 + 0.72 * Math.cos((u * Math.PI) / 2)) * Math.sqrt(Math.max(0.01, 1 - u * u * 0.82));
  };

  const slices = 26;
  const arcSegs = 22;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= slices; i++) {
    const t = Math.min(0.996, Math.max(0.004, i / slices));
    const y = (i / slices) * L;
    const hw = halfWidthAt(t);
    const h = heightAt(t);

    for (let j = 0; j <= arcSegs; j++) {
      // Theta: PI (left skate) -> PI/2 (dorsal spine) -> 0 (right skate), then flat base return if wanted
      const theta = Math.PI - (j / arcSegs) * Math.PI;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      // Slight superellipse fullness (pow 0.85) for HyperX shoulder feel
      const sx = Math.sign(cosT) * Math.pow(Math.abs(cosT), 0.88);
      const sz = Math.pow(Math.max(0, sinT), 0.82);
      positions.push(sx * hw, y, sz * h);
    }
  }

  const ringStride = arcSegs + 1;
  for (let i = 0; i < slices; i++) {
    for (let j = 0; j < arcSegs; j++) {
      const a = i * ringStride + j;
      const b = a + 1;
      const c = (i + 1) * ringStride + j;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // Flat underside skate plate closing Z = 0
  for (let i = 0; i < slices; i++) {
    const aL = i * ringStride;
    const aR = i * ringStride + arcSegs;
    const bL = (i + 1) * ringStride;
    const bR = (i + 1) * ringStride + arcSegs;
    indices.push(aL, aR, bL);
    indices.push(bL, aR, bR);
  }

  const shellGeo = track(new THREE.BufferGeometry());
  shellGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shellGeo.setIndex(indices);
  shellGeo.computeVertexNormals();

  const shellMat = track(
    new THREE.MeshStandardMaterial({ color: '#222834', roughness: 0.42, metalness: 0.1 })
  );
  const wheelMat = track(
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.72, metalness: 0.05 })
  );
  const rgbRimMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 0.9,
      roughness: 0.2,
    })
  );
  const skateMat = track(
    new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.25, metalness: 0.02 })
  );
  const sideBtnMat = track(
    new THREE.MeshStandardMaterial({ color: '#11161f', roughness: 0.22, metalness: 0.18 })
  );

  const shellMesh = new THREE.Mesh(shellGeo, shellMat);
  shellMesh.castShadow = true;
  shellMesh.receiveShadow = true;
  root.add(shellMesh);

  // Scroll wheel + RGB glowing rim at t ≈ 0.76 (y ≈ 94.5 mm)
  const wheelY = L * 0.76;
  const wheelZ = heightAt(0.76) - 1.5;
  const wheel = new THREE.Mesh(track(new THREE.CylinderGeometry(7.2, 7.2, 5.4, 20)), wheelMat);
  wheel.rotation.z = Math.PI * 0.5;
  wheel.position.set(0, wheelY, wheelZ);
  root.add(wheel);

  const wheelRim = new THREE.Mesh(track(new THREE.TorusGeometry(6.9, 0.7, 10, 22)), rgbRimMat);
  wheelRim.rotation.y = Math.PI * 0.5;
  wheelRim.position.set(0, wheelY, wheelZ);
  root.add(wheelRim);

  // DPI button behind scroll wheel
  const dpiBtn = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, 6.2, 2.2)), sideBtnMat);
  dpiBtn.position.set(0, L * 0.65, heightAt(0.65) - 0.5);
  dpiBtn.rotation.x = 0.26;
  root.add(dpiBtn);

  // Two glossy left-side thumb buttons
  const thumbGeo = track(new THREE.BoxGeometry(2.6, 13.5, 4.2));
  const thumbBack = new THREE.Mesh(thumbGeo, sideBtnMat);
  thumbBack.position.set(-halfWidthAt(0.46) + 0.5, L * 0.46, 16.5);
  const thumbFront = new THREE.Mesh(thumbGeo, sideBtnMat);
  thumbFront.position.set(-halfWidthAt(0.6) + 0.5, L * 0.6, 16.0);
  root.add(thumbBack, thumbFront);

  // White Virgin PTFE underside corner/edge skates
  const rearSkate = new THREE.Mesh(track(new THREE.BoxGeometry(34.0, 9.0, 0.8)), skateMat);
  rearSkate.position.set(0, 12.0, -0.2);
  const frontSkate = new THREE.Mesh(track(new THREE.BoxGeometry(30.0, 9.0, 0.8)), skateMat);
  frontSkate.position.set(0, 106.0, -0.2);
  const sensorRing = new THREE.Mesh(track(new THREE.RingGeometry(6.5, 9.0, 20)), skateMat);
  sensorRing.position.set(0, 62.0, -0.25);
  sensorRing.rotation.x = Math.PI;
  root.add(rearSkate, frontSkate, sensorRing);

  return root;
}

/**
 * Projects realistic walnut hardwood veneer inlays, the tilted 84-key NuPhy Air75 V2 keyboard,
 * and the sculpted HyperX Pulsefire Haste 2 mouse directly into their CAD pockets in the 3D scene.
 */
export function buildNuphyDeskReferenceScene(
  config: NuphyDeskKitConfig,
  ctx: ReferenceSceneContext
): AnimatedReferenceObject[] {
  const group = ctx.group as THREE.Group;
  const track: TrackFn = (d) => {
    ctx.trackDisposable(d);
    return d;
  };
  const specs = computeDerivedSpecs(config);
  const L = TRAY_LAYOUT_CONSTANTS;

  const x0 = -specs.totalTrayWidthMm * 0.5;
  const totalD = specs.totalTrayDepthMm;
  const zRearRef = totalD * 0.5;
  const kbStart = L.frontRimMm + config.wristRestDepthMm + L.midDividerMm;
  const yVeneerOrigin = L.veneerFrontMarginMm;

  const walnutTex = createWalnutVeneerTexture(ctx.trackDisposable);
  const veneerMat = track(
    new THREE.MeshStandardMaterial({
      color: walnutTex ? '#ffffff' : '#8b542b',
      ...(walnutTex ? { map: walnutTex } : {}),
      roughness: 0.48,
      metalness: 0.04,
    })
  );

  const animated: AnimatedReferenceObject[] = [];
  const hOff = -config.veneerThicknessMm;
  const zWristStart =
    specs.coplanarFrontHeightMm +
    ((yVeneerOrigin - 3.5) / Math.max(10, kbStart - 3.5)) *
      (config.kbFrontTopMm - specs.coplanarFrontHeightMm);
  const zMouseStart =
    specs.coplanarFrontHeightMm +
    ((yVeneerOrigin - 3.5) / Math.max(20, totalD - 7.0)) *
      (config.trayHeightMm - specs.coplanarFrontHeightMm);
  const wristAreaLeftX = x0 + L.leftCapWidthMm + 1.0;
  const mouseAreaLeftX =
    x0 + L.leftCapWidthMm + specs.kbLeftPartWidthMm + specs.kbRightPartWidthMm + L.rightDividerWidthMm;

  if (hasVeneerPockets(config)) {
    if (config.veneerLayout === 'strip-135mm') {
    const plan = computeVeneerTileLayout(config);
    const seamVisGapHalf = 0.16;

    for (const tile of plan.wristTiles) {
      const inL = tile.col > 0 ? seamVisGapHalf : 0;
      const inR = tile.col < tile.cols - 1 ? seamVisGapHalf : 0;
      const inFront = tile.row < tile.rows - 1 ? seamVisGapHalf : 0;
      const inRear = tile.row > 0 ? seamVisGapHalf : 0;

      const xOffsetCenter = (specs.wristPocketWidthMm - tile.cols * tile.nomWidthMm) * 0.5;
      const sOffsetCenter = (specs.wristTrueSurfaceDepthMm - tile.rows * tile.nomHeightMm) * 0.5;
      const visW = Math.max(4, tile.nomWidthMm - inL - inR);
      const visH = Math.max(4, tile.nomHeightMm - inFront - inRear);
      const tileCenterX =
        wristAreaLeftX + xOffsetCenter + (tile.col + 0.5) * tile.nomWidthMm + (inL - inR) * 0.5;
      const sStart = sOffsetCenter + (tile.rows - 1 - tile.row) * tile.nomHeightMm + inFront;
      const yOrig = yVeneerOrigin + sStart * Math.cos(specs.wristSlopeRad);
      const zOrig = zWristStart + sStart * Math.sin(specs.wristSlopeRad);
      const pose = computeSlopedSurfacePlacement(
        tileCenterX,
        yOrig,
        zOrig,
        specs.wristSlopeRad,
        visH,
        hOff,
        zRearRef
      );
      const tileMesh = new THREE.Mesh(
        track(
          createCustomCornerSlab(
            visW,
            visH,
            config.veneerThicknessMm,
            tile.rTL,
            tile.rTR,
            tile.rBR,
            tile.rBL,
            tile.col * 0.23,
            tile.row * 0.31
          )
        ),
        veneerMat
      );
      tileMesh.rotation.x = pose.rotX;
      tileMesh.castShadow = true;
      tileMesh.receiveShadow = true;
      group.add(tileMesh);
      animated.push({
        object: tileMesh,
        position: pose.position,
        explodeOffset: [tile.col === 0 ? -8 : 8, 34, tile.row === 0 ? -5 : 5],
        phaseStep: 3,
        mountOffset: [0, 26, 0],
      });
    }

    for (const tile of plan.mouseTiles) {
      const inL = tile.col > 0 ? seamVisGapHalf : 0;
      const inR = tile.col < tile.cols - 1 ? seamVisGapHalf : 0;
      const inFront = tile.row < tile.rows - 1 ? seamVisGapHalf : 0;
      const inRear = tile.row > 0 ? seamVisGapHalf : 0;

      const xOffsetCenter = (specs.mouseAreaWidthMm - tile.cols * tile.nomWidthMm) * 0.5;
      const sOffsetCenter = (specs.mouseTrueSurfaceHeightMm - tile.rows * tile.nomHeightMm) * 0.5;
      const visW = Math.max(4, tile.nomWidthMm - inL - inR);
      const visH = Math.max(4, tile.nomHeightMm - inFront - inRear);
      const tileCenterX =
        mouseAreaLeftX + xOffsetCenter + (tile.col + 0.5) * tile.nomWidthMm + (inL - inR) * 0.5;
      const sStart = sOffsetCenter + (tile.rows - 1 - tile.row) * tile.nomHeightMm + inFront;
      const yOrig = yVeneerOrigin + sStart * Math.cos(specs.mouseSlopeRad);
      const zOrig = zMouseStart + sStart * Math.sin(specs.mouseSlopeRad);
      const pose = computeSlopedSurfacePlacement(
        tileCenterX,
        yOrig,
        zOrig,
        specs.mouseSlopeRad,
        visH,
        hOff,
        zRearRef
      );
      const tileMesh = new THREE.Mesh(
        track(
          createCustomCornerSlab(
            visW,
            visH,
            config.veneerThicknessMm,
            tile.rTL,
            tile.rTR,
            tile.rBR,
            tile.rBL,
            tile.col * 0.27,
            tile.row * 0.37
          )
        ),
        veneerMat
      );
      tileMesh.rotation.x = pose.rotX;
      tileMesh.castShadow = true;
      tileMesh.receiveShadow = true;
      group.add(tileMesh);
      animated.push({
        object: tileMesh,
        position: pose.position,
        explodeOffset: [46 + (tile.col - (tile.cols - 1) * 0.5) * 12, 34, tile.row === 0 ? -9 : 9],
        phaseStep: 3,
        mountOffset: [0, 26, 0],
      });
    }
  } else {
    // 1. Sloped Walnut Hardwood Veneer Inlays (Phase 3 drops flush & co-planar into recessed tray pockets)
    const wristVeneerWidth =
      config.veneerLayout === 'continuous-L'
        ? specs.kbSlotWidthMm + L.rightDividerWidthMm - 1.0
        : specs.wristPocketWidthMm;
    const wristCenterX = wristAreaLeftX + wristVeneerWidth * 0.5;

    const wristPose = computeSlopedSurfacePlacement(
      wristCenterX,
      yVeneerOrigin,
      zWristStart,
      specs.wristSlopeRad,
      specs.wristTrueSurfaceDepthMm,
      hOff,
      zRearRef
    );
    const wristVeneerMesh = new THREE.Mesh(
      track(
        createRoundedExtrudedSlab(
          wristVeneerWidth,
          specs.wristTrueSurfaceDepthMm,
          config.veneerThicknessMm,
          config.veneerCornerRadiusMm
        )
      ),
      veneerMat
    );
    wristVeneerMesh.rotation.x = wristPose.rotX;
    wristVeneerMesh.castShadow = true;
    wristVeneerMesh.receiveShadow = true;
    group.add(wristVeneerMesh);
    animated.push({
      object: wristVeneerMesh,
      position: wristPose.position,
      explodeOffset: [0, 34, 0],
      phaseStep: 3,
      mountOffset: [0, 26, 0],
    });

    // 2. Sloped 4:3 Walnut Hardwood Mouse Veneer Inlay
    const mouseCenterX = mouseAreaLeftX + specs.mouseAreaWidthMm * 0.5;
    const mousePose = computeSlopedSurfacePlacement(
      mouseCenterX,
      yVeneerOrigin,
      zMouseStart,
      specs.mouseSlopeRad,
      specs.mouseTrueSurfaceHeightMm,
      hOff,
      zRearRef
    );
    const mouseVeneerMesh = new THREE.Mesh(
      track(
        createRoundedExtrudedSlab(
          specs.mouseAreaWidthMm,
          specs.mouseTrueSurfaceHeightMm,
          config.veneerThicknessMm,
          config.veneerCornerRadiusMm
        )
      ),
      veneerMat
    );
    mouseVeneerMesh.rotation.x = mousePose.rotX;
    mouseVeneerMesh.castShadow = true;
    mouseVeneerMesh.receiveShadow = true;
    group.add(mouseVeneerMesh);
    animated.push({
      object: mouseVeneerMesh,
      position: mousePose.position,
      explodeOffset: [46, 34, 0],
      phaseStep: 3,
      mountOffset: [0, 26, 0],
    });
    }
  }

  // 3. Detailed 3D NuPhy Air75 V2 Mechanical Keyboard (slides in horizontally from left before left cap locks it)
  const kbCenterX = x0 + L.leftCapWidthMm + specs.kbSlotWidthMm * 0.5;
  const kbCenterZ = zRearRef - (kbStart + specs.kbSlotDepthMm * 0.5);
  const kbGroup = buildNuPhyAir75V2Model(config, specs, track);
  group.add(kbGroup);
  animated.push({
    object: kbGroup,
    position: [kbCenterX, config.kbBayFrontFloorMm, kbCenterZ],
    explodeOffset: [0, 52, 0],
    phaseStep: 4,
    mountOffset: [-75, 0, 0],
  });

  // 4. Sculpted 3D HyperX Pulsefire Haste 2 Mouse seated inside the contoured rear-curve cradle
  const cradleX = x0 + specs.totalTrayWidthMm + 95;
  const wallFrontZ = -totalD * 0.5 - 32;
  const leanAngle = Math.atan2(12.0 - 6.5, 104.0 - 6.5);
  const tpuPadRise = config.includeCradleTpuPad ? 0.5 : 0;
  const mouseGroup = buildPulsefireHaste2Model(config, track);
  mouseGroup.rotation.x = -leanAngle;
  group.add(mouseGroup);
  animated.push({
    object: mouseGroup,
    position: [cradleX, 15 + 6.5 + tpuPadRise, wallFrontZ + 12.0],
    explodeOffset: [75, 58, 22],
    phaseStep: 5,
    mountOffset: [0, 38, 12],
  });

  return animated;
}
