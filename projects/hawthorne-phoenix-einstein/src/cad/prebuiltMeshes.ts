import {
  computeSchemaGeometryFingerprint,
  decodePrebuiltMeshes,
  encodePrebuiltMeshes,
  loadPrebuiltDefaultMeshes,
  type PrebuiltMeshHeader,
  type PrebuiltPartEntry,
} from '@cad-studio/cad-core';
import { DEFAULT_CONFIG, type HawthorneEinsteinConfig, PARAMETER_SECTIONS } from './params';

export type { PrebuiltMeshHeader, PrebuiltPartEntry };
export { decodePrebuiltMeshes, encodePrebuiltMeshes, loadPrebuiltDefaultMeshes };

export function geometryFingerprint(c: HawthorneEinsteinConfig): string {
  return computeSchemaGeometryFingerprint(c, PARAMETER_SECTIONS);
}

export const DEFAULT_GEOMETRY_FINGERPRINT = geometryFingerprint(DEFAULT_CONFIG);
