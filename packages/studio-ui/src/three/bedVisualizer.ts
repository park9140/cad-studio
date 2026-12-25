import * as THREE from 'three';
import type { PrinterProfileSpec } from '@cad-studio/cad-core';

export function buildPrinterBedBase(
  group: THREE.Group,
  printer: PrinterProfileSpec,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T
): void {
  const bedX = printer.bedXMm;
  const bedY = printer.bedYMm;
  const bedZ = printer.bedZMm;

  const peiMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#1d222b', roughness: 0.72, metalness: 0.35 })
  );
  const bedMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bedX, bedY, 3)), peiMat);
  bedMesh.position.set(0, 0, -1.5);
  bedMesh.receiveShadow = true;
  group.add(bedMesh);

  const volGeo = trackGeo(new THREE.BoxGeometry(bedX, bedY, bedZ));
  const edges = trackGeo(new THREE.EdgesGeometry(volGeo));
  const cubeLine = new THREE.LineSegments(
    edges,
    trackMat(
      new THREE.LineBasicMaterial({
        color: printer.id === 'bambu-p3c' ? '#22c55e' : '#38bdf8',
        transparent: true,
        opacity: 0.35,
      })
    )
  );
  cubeLine.position.set(0, 0, bedZ * 0.5);
  group.add(cubeLine);

  const gridHelper = new THREE.GridHelper(Math.max(bedX, bedY), 10, 0xf59e0b, 0x334155);
  gridHelper.rotation.x = Math.PI * 0.5;
  gridHelper.position.set(0, 0, 0.15);
  group.add(gridHelper);
}
