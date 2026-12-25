import {
  type BomLineItem,
  findSwatchById,
  type MaterialAndBomReport,
  type PartMaterialUsage,
  rollUpSpools,
  spoolsToBomItems,
} from '@cad-studio/cad-core';
import type { SerializedPartMesh } from './cadWorker';
import { computeDerivedSpecs, type HawthorneEinsteinConfig } from './params';
import type { PartId } from './parts';

export function computeMaterialAndBomReport(
  config: HawthorneEinsteinConfig,
  meshes: Partial<Record<PartId, SerializedPartMesh>>
): MaterialAndBomReport<PartId> {
  const specs = computeDerivedSpecs(config);
  const printer = specs.printer;

  const fallbackVol = (id: PartId): number => {
    const scaleSq = Math.pow(config.designHeightMm / 127.0, 2) * (config.layerHeightMm / 0.08);
    if (id === 'emblem_yellow') return 344.3 * scaleSq;
    if (id === 'emblem_red') return 109.3 * scaleSq;
    if (id === 'emblem_orange') return 93.0 * scaleSq;
    if (id === 'test_swatch_yellow') return 281.0 * (config.layerHeightMm / 0.08);
    return 132.0 * (config.layerHeightMm / 0.08);
  };

  // Calibrated directly against zero-flag manifold 3-color BambuStudio CLI P3C Arachne slice
  // (5.00" / 127.0 mm tall, 0.08 mm × 2 = 0.16 mm, 0.04 mm elephant foot, 6.0 mm Hats w/ collapse, 0.16 mm gap, 0 non-manifold edges):
  //   emblem (3-color): 0.64 g Yellow + 0.21 g Red + 0.18 g Orange = 1.02 g total, 1466 s (24m 26s)
  //   swatch (2-color): 0.52 g Yellow + 0.23 g Red = 0.75 g total, 1018 s (16m 58s)
  const partUsages: PartMaterialUsage<PartId>[] = [];
  const pushUsage = (
    partId: PartId,
    label: string,
    swatchId: string,
    gramsPerCm3: number,
    printMinutes: number
  ) => {
    const sw = findSwatchById(swatchId);
    const cm3 = (meshes[partId]?.volumeMm3 ?? fallbackVol(partId)) / 1000;
    const gramsEach = Number((cm3 * gramsPerCm3).toFixed(2));
    partUsages.push({
      partId,
      label,
      quantity: 1,
      family: config.filamentMaterial,
      swatchId,
      swatchName: sw?.name ?? 'Default',
      swatchHex: sw?.hex ?? '#888888',
      rawVolumeCm3Each: cm3,
      fillFactor: 1.0,
      gramsEach,
      totalGrams: gramsEach,
      printMinutesEach: printMinutes,
      totalPrintHours: printMinutes / 60,
      bedFitOk: specs.allPartsFitBed,
    });
  };

  const scaleFactor = Math.pow(config.designHeightMm / 127.0, 2);
  pushUsage(
    'emblem_yellow',
    'Hawthorne Emblem — Yellow (T1 Wing + H + Text)',
    config.yellowColorId,
    1.859,
    Math.max(4, Math.round(13 * scaleFactor))
  );
  pushUsage(
    'emblem_red',
    'Hawthorne Emblem — Red (T2 Wing)',
    config.redColorId,
    1.921,
    Math.max(2, Math.round(6 * scaleFactor))
  );
  if (config.interlacePattern === 'three-color-solid') {
    pushUsage(
      'emblem_orange',
      'Hawthorne Emblem — Orange (T3 Phoenix Body)',
      config.yellowColorId,
      1.935,
      Math.max(2, Math.round(5 * scaleFactor))
    );
  }
  pushUsage(
    'test_swatch_yellow',
    'Plate 1 Swatch — Yellow (T1 Frame + Optical + Boost + Gaps)',
    config.yellowColorId,
    1.851,
    11
  );
  pushUsage(
    'test_swatch_red',
    'Plate 1 Swatch — Red (T2 Optical Backing + Boost + Gaps)',
    config.redColorId,
    1.742,
    6
  );

  const spools = rollUpSpools(printer, partUsages);
  const bomItems: BomLineItem[] = [
    ...spoolsToBomItems(printer, spools),
    {
      id: 'transfer-tape-note',
      category: 'Hardware',
      name: 'No Fasteners — Optional Transfer Tape / Adhesive Sheet',
      spec: `2-layer mosaic (${specs.totalThicknessMm.toFixed(2)} mm at ${config.layerHeightMm.toFixed(2)} mm layers); press painter’s tape on back before lifting if keeping separate Einstein Hat tiles aligned`,
      requiredQtyLabel: '1 sheet (optional)',
      packLabel: 'Owned / Optional',
      packsNeeded: 0,
      defaultUnitPriceUsd: 0,
      amazonUrl: 'https://www.amazon.com/s?k=painters+tape+transfer+sheet',
    },
  ];

  const totalFilamentGrams = Number(
    partUsages.reduce((s, u) => s + u.totalGrams, 0).toFixed(2)
  );
  const totalPrintHours = partUsages.reduce((s, u) => s + u.totalPrintHours, 0);
  const totalEstimatedCostUsd = bomItems.reduce(
    (s, item) => s + item.defaultUnitPriceUsd * item.packsNeeded,
    0
  );

  return {
    printer,
    partUsages,
    spools,
    totalFilamentGrams,
    totalPrintHours,
    totalPlatesToPrint: 2,
    bomItems,
    totalEstimatedCostUsd,
  };
}
