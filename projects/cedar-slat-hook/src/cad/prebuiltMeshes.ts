import {
  computeSchemaGeometryFingerprint,
  decodePrebuiltMeshes,
  encodePrebuiltMeshes,
  loadPrebuiltDefaultMeshes,
  type PrebuiltMeshHeader,
  type PrebuiltPartEntry,
} from '@cad-studio/cad-core';
import { type CedarSlatHookConfig, DEFAULT_CONFIG, PARAMETER_SECTIONS } from './params';

export type { PrebuiltMeshHeader, PrebuiltPartEntry };
export { decodePrebuiltMeshes, encodePrebuiltMeshes, loadPrebuiltDefaultMeshes };

export function geometryFingerprint(c: CedarSlatHookConfig): string {
  return computeSchemaGeometryFingerprint(c, PARAMETER_SECTIONS);
}

export const DEFAULT_GEOMETRY_FINGERPRINT = geometryFingerprint(DEFAULT_CONFIG);
