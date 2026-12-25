import * as THREE from 'three';
import type { SerializedPartMesh } from '@cad-studio/cad-core';

export interface PartGeometryBundle {
  meshGeo: THREE.BufferGeometry;
  edgeGeo: THREE.BufferGeometry;
}

export function buildGeometryBundles<TPartId extends string = string>(
  meshes: Partial<Record<TPartId, SerializedPartMesh<TPartId>>>
): Partial<Record<TPartId, PartGeometryBundle>> {
  const out: Partial<Record<TPartId, PartGeometryBundle>> = {};
  for (const [id, data] of Object.entries(meshes) as Array<[TPartId, SerializedPartMesh<TPartId> | undefined]>) {
    if (!data) continue;
    const meshGeo = new THREE.BufferGeometry();
    meshGeo.setAttribute('position', new THREE.BufferAttribute(data.position, 3));
    meshGeo.setAttribute('normal', new THREE.BufferAttribute(data.normal, 3));
    meshGeo.setIndex(new THREE.BufferAttribute(data.index, 1));
    meshGeo.computeBoundingBox();
    meshGeo.computeBoundingSphere();

    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute('position', new THREE.BufferAttribute(data.edgePosition, 3));
    out[id] = { meshGeo, edgeGeo };
  }
  return out;
}

export function makePartInstance(
  bundle: PartGeometryBundle | undefined,
  material: THREE.Material,
  edgeMaterial: THREE.LineBasicMaterial,
  fallbackBox?: [number, number, number]
): THREE.Group {
  const g = new THREE.Group();
  if (bundle) {
    const m = new THREE.Mesh(bundle.meshGeo, material);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);

    const e = new THREE.LineSegments(bundle.edgeGeo, edgeMaterial);
    e.userData.isCadEdge = true;
    g.add(e);
  } else if (fallbackBox) {
    const geo = new THREE.BoxGeometry(fallbackBox[0], fallbackBox[1], fallbackBox[2]);
    geo.translate(fallbackBox[0] * 0.5, fallbackBox[1] * 0.5, fallbackBox[2] * 0.5);
    const m = new THREE.Mesh(geo, material);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

export function easeOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

export function phaseFraction(progress: number, phaseIndex1Based: number): number {
  const t = progress - (phaseIndex1Based - 1);
  return Math.max(0, Math.min(1, t));
}
