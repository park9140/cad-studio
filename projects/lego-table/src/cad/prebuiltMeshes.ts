import {
  decodePrebuiltMeshes,
  encodePrebuiltMeshes,
  loadPrebuiltDefaultMeshes,
  type PrebuiltMeshHeader,
  type PrebuiltPartEntry,
} from '@cad-studio/cad-core';
import { DEFAULT_CONFIG, type LegoTableConfig } from './params';

export type { PrebuiltMeshHeader, PrebuiltPartEntry };
export { decodePrebuiltMeshes, encodePrebuiltMeshes, loadPrebuiltDefaultMeshes };

export function geometryFingerprint(c: LegoTableConfig): string {
  return JSON.stringify({
    plateType: c.plateType,
    gridPlatesX: c.gridPlatesX,
    gridPlatesY: c.gridPlatesY,
    plywoodThicknessMm: c.plywoodThicknessMm,
    studPattern: c.studPattern,
    studDiameterMm: c.studDiameterMm,
    studHeightMm: c.studHeightMm,
    tileThicknessMm: c.tileThicknessMm,
    boxDensity: c.boxDensity,
    boxDepthMm: c.boxDepthMm,
    boxOuterRadiusMm: c.boxOuterRadiusMm,
    boxHeightMm: c.boxHeightMm,
    boxBottomScoopRadiusMm: c.boxBottomScoopRadiusMm,
    boxCornerFins: c.boxCornerFins,
    boxBottomMesh: c.boxBottomMesh,
    boxMeshPattern: c.boxMeshPattern,
    boxWallMm: c.boxWallMm,
    boxDividers: c.boxDividers,
    clipMountMode: c.clipMountMode,
    railClutchClearanceMm: c.railClutchClearanceMm,
    tpuSnapPreloadMm: c.tpuSnapPreloadMm,
    shelfBoxesPerTier: c.shelfBoxesPerTier,
    shelfStyle: c.shelfStyle,
  });
}

export const DEFAULT_GEOMETRY_FINGERPRINT = geometryFingerprint(DEFAULT_CONFIG);
