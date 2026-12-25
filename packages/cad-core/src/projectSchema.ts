import type React from 'react';
import type { CadWorkerClient } from './cadClient';
import type { FilamentFamily } from './materials';
import type { PrinterProfileId, PrinterProfileSpec } from './printers';
import type {
  AssemblyPhaseInfo,
  MaterialAndBomReport,
  SerializedPartMesh,
} from './types';

export type StringKeys<T> = Extract<keyof T, string>;

export interface SliderParameterField<TConfig> {
  kind: 'slider';
  key: StringKeys<TConfig>;
  label: string;
  min: number;
  max: number;
  step: number;
  unit?: string;
  formatValue?: (value: number, config: TConfig) => string;
  note?: string;
  /** Defaults to true. Set false if changing this field does not alter OCCT B-Rep solids. */
  affectsGeometry?: boolean;
  visibleWhen?: (config: TConfig) => boolean;
}

export interface SegmentedOption<TConfig, TVal = string> {
  value: TVal;
  label: string;
  /** Optional sibling config updates (for example updating default swatch when switching material family). */
  patch?: Partial<TConfig>;
}

export interface SegmentedParameterField<TConfig> {
  kind: 'segmented';
  key: StringKeys<TConfig>;
  label: string;
  vertical?: boolean;
  options: ReadonlyArray<SegmentedOption<TConfig, TConfig[StringKeys<TConfig>]>>;
  note?: string;
  /** Defaults to true. Set false if changing this field does not alter OCCT B-Rep solids. */
  affectsGeometry?: boolean;
  visibleWhen?: (config: TConfig) => boolean;
}

export interface ToggleParameterField<TConfig> {
  kind: 'toggle';
  key: StringKeys<TConfig>;
  label: string;
  note?: string;
  /** Defaults to true. Set false if changing this field does not alter OCCT B-Rep solids. */
  affectsGeometry?: boolean;
  visibleWhen?: (config: TConfig) => boolean;
}

export interface PrinterParameterField<TConfig> {
  kind: 'printer';
  key: StringKeys<TConfig>;
  affectsGeometry?: false;
  visibleWhen?: (config: TConfig) => boolean;
}

export interface SwatchParameterField<TConfig> {
  kind: 'swatch';
  key: StringKeys<TConfig>;
  label: string;
  family: FilamentFamily | ((config: TConfig) => FilamentFamily);
  affectsGeometry?: false;
  visibleWhen?: (config: TConfig) => boolean;
}

export interface SummaryParameterField<TConfig> {
  kind: 'summary';
  id: string;
  renderLines: (config: TConfig) => string[];
  visibleWhen?: (config: TConfig) => boolean;
}

export type ParameterField<TConfig> =
  | SliderParameterField<TConfig>
  | SegmentedParameterField<TConfig>
  | ToggleParameterField<TConfig>
  | PrinterParameterField<TConfig>
  | SwatchParameterField<TConfig>
  | SummaryParameterField<TConfig>;

export interface ParameterSection<TConfig> {
  id: string;
  title: string;
  fields: ReadonlyArray<ParameterField<TConfig>>;
  visibleWhen?: (config: TConfig) => boolean;
}

/**
 * Computes a deterministic JSON fingerprint of every config field declared with `affectsGeometry !== false`.
 * Keeps prebuilt `.bfm` caching and lazy OCCT worker triggers automatically synchronized with PARAMETER_SECTIONS.
 */
export function computeSchemaGeometryFingerprint<TConfig extends object>(
  config: TConfig,
  sections: ReadonlyArray<ParameterSection<TConfig>>
): string {
  const geoKeys = new Set<string>();
  for (const section of sections) {
    for (const field of section.fields) {
      if (field.kind === 'summary' || field.kind === 'printer' || field.kind === 'swatch') {
        continue;
      }
      if (field.affectsGeometry !== false) {
        geoKeys.add(field.key);
      }
    }
  }
  const sortedKeys = Array.from(geoKeys).sort();
  const snapshot: Record<string, unknown> = {};
  const rec = config as Record<string, unknown>;
  for (const k of sortedKeys) {
    snapshot[k] = rec[k];
  }
  return JSON.stringify(snapshot);
}

export type ViewportMaterialKey = 'rigid' | 'tpu' | 'accent' | 'secondary';

export interface DeclarativePartSpec<TConfig, TPartId extends string = string> {
  id: TPartId;
  name: string;
  role: string;
  isTestCoupon?: boolean;
  quantity: (config: TConfig) => number;
  isMultiMaterial3mf?: (config: TConfig) => boolean;
}

export interface AssemblyPartPlacement<TPartId extends string = string> {
  key: string;
  partId: TPartId;
  materialKey: ViewportMaterialKey;
  /** Position in Three.js Y-up millimeter coordinates when assembled. */
  position: [number, number, number];
  /** Euler XYZ rotation in radians applied before positioning. */
  rotation?: [number, number, number];
  /** Offset added smoothly as Explode slider goes 0 -> 1. */
  explodeOffset?: [number, number, number];
  /** 1-based timeline phase when this part appears; defaults to 1. */
  phaseStep?: number;
  /** Offset retracted at phase start and easing to [0,0,0] as the phase completes. */
  mountOffset?: [number, number, number];
}

export interface ReferenceSolidBox {
  key: string;
  size: [number, number, number];
  position: [number, number, number];
  rotation?: [number, number, number];
  colorHex: string;
  opacity?: number;
}

export interface AnimatedReferenceObject {
  object: unknown;
  position: [number, number, number];
  explodeOffset?: [number, number, number];
  phaseStep?: number;
  mountOffset?: [number, number, number];
}

export interface ReferenceSceneContext {
  group: unknown;
  trackDisposable: (d: { dispose(): void }) => void;
}

export interface BedPlacement<TPartId extends string = string> {
  key: string;
  partId: TPartId;
  materialKey: ViewportMaterialKey;
  /** Z-up print-bed coordinates relative to bed center (0, 0, 0 = PEI plate center). */
  position: [number, number, number];
  rotation?: [number, number, number];
}

export interface BedJobSpec<TPartId extends string = string> {
  id: string;
  label: string;
  placements: BedPlacement<TPartId>[];
  showPrimeTower?: boolean;
}

export interface ProjectStatusBadge {
  label: string;
  ok: boolean;
}

export interface ProjectExtraExport<TConfig> {
  id: string;
  label: string;
  description: string;
  generate: (config: TConfig) => { filename: string; blob: Blob };
}

export interface DeclarativeCadProject<TConfig extends object, TPartId extends string = string> {
  id: string;
  title: string;
  getSubtitle: (config: TConfig) => string;
  defaultConfig: TConfig;
  parameterSections: ReadonlyArray<ParameterSection<TConfig>>;
  parts: ReadonlyArray<DeclarativePartSpec<TConfig, TPartId>>;
  prebuiltMeshesUrl: string;
  cadClient: CadWorkerClient<TConfig, TPartId>;
  getPrinter: (config: TConfig) => PrinterProfileSpec;
  getPrinterProfileId: (config: TConfig) => PrinterProfileId;
  getWarnings: (config: TConfig) => string[];
  getStatusBadges: (config: TConfig) => ProjectStatusBadge[];
  getPaletteColors: (config: TConfig) => {
    rigidHex: string;
    tpuHex: string;
    accentHex?: string;
    secondaryHex?: string;
  };
  getAssemblyPlacements: (config: TConfig) => AssemblyPartPlacement<TPartId>[];
  getReferenceSolids?: (config: TConfig) => ReferenceSolidBox[];
  buildReferenceScene?: (
    config: TConfig,
    ctx: ReferenceSceneContext
  ) => AnimatedReferenceObject[] | void;
  getBedJobs: (config: TConfig) => BedJobSpec<TPartId>[];
  getAssemblyPhases: (config: TConfig) => AssemblyPhaseInfo[];
  computeBomReport: (
    config: TConfig,
    meshes: Partial<Record<TPartId, SerializedPartMesh<TPartId>>>
  ) => MaterialAndBomReport<TPartId>;
  bomBannerNote?: (config: TConfig, report: MaterialAndBomReport<TPartId>) => React.ReactNode;
  bomCsvFilename?: string;
  extraExports?: ReadonlyArray<ProjectExtraExport<TConfig>>;
  cameraDefaults?: {
    assemblyPos: [number, number, number];
    assemblyTarget: [number, number, number];
    bedPos?: [number, number, number];
    bedTarget?: [number, number, number];
  };
}

export interface StudioProjectManifest {
  readonly id: string;
  readonly name: string;
  readonly tag: string;
  readonly tagline: string;
  readonly directory: string;
  readonly order?: number;
  readonly loader: () => Promise<{ default: React.ComponentType }>;
}
