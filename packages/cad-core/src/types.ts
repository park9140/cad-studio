import type { FilamentFamily } from './materials';
import type { PrinterProfileSpec } from './printers';

export interface PartBBox {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  zMin: number;
  zMax: number;
}

export interface SerializedPartMesh<TPartId extends string = string> {
  id: TPartId;
  volumeMm3: number;
  bbox: PartBBox;
  position: Float32Array;
  normal: Float32Array;
  index: Uint32Array;
  edgePosition: Float32Array;
}

export interface PartMaterialUsage<TPartId extends string = string> {
  partId: TPartId;
  label: string;
  quantity: number;
  family: FilamentFamily;
  swatchId: string;
  swatchName: string;
  swatchHex: string;
  rawVolumeCm3Each: number;
  fillFactor: number;
  gramsEach: number;
  totalGrams: number;
  printMinutesEach: number;
  totalPrintHours: number;
  bedFitOk: boolean;
}

export interface SpoolSummary {
  key: string;
  family: FilamentFamily;
  familyLabel: string;
  shortLabel: string;
  packLabel: string;
  storeLabel: string;
  swatchId: string;
  swatchName: string;
  swatchHex: string;
  gramsNeeded: number;
  spoolsNeeded: number;
  unitPriceUsd: number;
  discountPct: number;
  subtotalUsd: number;
  amazonSearchUrl: string;
  note?: string;
}

export interface BomLineItem {
  id: string;
  category: 'Bricks' | 'Fasteners' | 'Lumber' | 'Filament' | 'Hardware' | 'Accessories';
  name: string;
  spec: string;
  requiredQtyLabel: string;
  packLabel: string;
  packsNeeded: number;
  defaultUnitPriceUsd: number;
  amazonUrl: string;
  note?: string;
}

export interface MaterialAndBomReport<TPartId extends string = string> {
  printer: PrinterProfileSpec;
  partUsages: PartMaterialUsage<TPartId>[];
  spools: SpoolSummary[];
  totalFilamentGrams: number;
  totalPrintHours: number;
  totalPlatesToPrint: number;
  bomItems: BomLineItem[];
  totalEstimatedCostUsd: number;
}

export interface AssemblyPhaseInfo {
  step: number;
  title: string;
  shortLabel: string;
  summary: string;
  partsUsed: string[];
  fastenersUsed: string;
  proTip: string;
}

export type CadWorkerRequest<TConfig, TPartId extends string = string> =
  | { type: 'buildAll'; requestId: number; config: TConfig }
  | { type: 'exportPart'; requestId: number; config: TConfig; partId: TPartId; format: 'stl' | 'step' | '3mf' }
  | { type: 'exportAllZip'; requestId: number; config: TConfig };

export type CadWorkerResponse<TPartId extends string = string> =
  | { type: 'ready' }
  | { type: 'progress'; requestId: number; completed: number; total: number; currentPart: TPartId }
  | { type: 'buildAllResult'; requestId: number; parts: Partial<Record<TPartId, SerializedPartMesh<TPartId>>>; elapsedMs: number }
  | { type: 'exportResult'; requestId: number; filename: string; blob: Blob }
  | { type: 'error'; requestId?: number; message: string };
