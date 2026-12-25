import {
  type BomLineItem,
  FILAMENT_SPECS,
  type FilamentFamily,
  findSwatchById,
  type MaterialAndBomReport,
  type PartMaterialUsage,
  rollUpSpools,
  spoolsToBomItems,
} from '@cad-studio/cad-core';
import { type CedarSlatHookConfig, computeDerivedSpecs } from './params';
import type { PartId } from './parts';
import type { SerializedPartMesh } from './cadWorker';

export function computeMaterialAndBomReport(
  config: CedarSlatHookConfig,
  meshes: Partial<Record<PartId, SerializedPartMesh>>
): MaterialAndBomReport<PartId> {
  const specs = computeDerivedSpecs(config);
  const printer = specs.printer;

  const rawVol = (id: PartId, fallbackCm3: number) =>
    meshes[id]?.volumeMm3 ? meshes[id]!.volumeMm3 / 1000 : fallbackCm3;

  const partUsages: PartMaterialUsage<PartId>[] = [];
  const pushUsage = (
    partId: PartId,
    label: string,
    quantity: number,
    family: FilamentFamily,
    swatchId: string,
    fallbackCm3: number,
    fillFactor: number,
    extraGramsEach: number,
    cm3PerHour: number
  ) => {
    const sw = findSwatchById(swatchId);
    const fSpec = FILAMENT_SPECS[family];
    const cm3Each = rawVol(partId, fallbackCm3);
    const gramsEach = cm3Each * fillFactor * fSpec.densityGcm3 + extraGramsEach;
    const printMinutesEach = ((cm3Each * fillFactor) / cm3PerHour) * 60 + 1.5;

    partUsages.push({
      partId,
      label,
      quantity,
      family,
      swatchId,
      swatchName: sw?.name ?? 'Default',
      swatchHex: sw?.hex ?? '#888888',
      rawVolumeCm3Each: cm3Each,
      fillFactor,
      gramsEach,
      totalGrams: gramsEach * quantity,
      printMinutesEach,
      totalPrintHours: (printMinutesEach * quantity) / 60,
      bedFitOk: specs.allPartsFitBed,
    });
  };

  // Calibrated from headless Bambu Studio CLI (P3C 0.4 nozzle, Textured PEI Plate,
  // 0.20mm Standard, 4 walls, 25% infill, enable_support=0, 0.00 g supports, 0 warnings):
  //   PLA Matte profile density = 1.32 g/cm³; fillFactor = (used_g / 1.32) / rawVolCm3
  //   hook_body:       15.38 g (4.84 m, 18.8 min solo, 0.00 g sup) -> PETG HF ~14.80 g
  //   spring_back:      3.01 g (0.95 m,  6.1 min solo, 0.00 g sup) -> PETG HF  ~2.90 g
  //   square_pin:       1.27 g (0.40 m,  3.9 min solo, 0.00 g sup) -> PETG HF  ~1.22 g
  //   lock_wedge:       0.50 g (0.16 m,  3.0 min solo, 0.00 g sup) -> PETG HF  ~0.40 g
  //   test_fit_coupon:  7.66 g (2.41 m, 11.1 min solo, 0.00 g sup) -> PETG HF  ~7.37 g
  //   kit_4part_1set:  19.76 g (6.22 m, 27.6 min combined, 0.00 g sup, warn='')
  //   fit_test_plate:   9.23 g (2.91 m, 15.2 min combined, 0.00 g sup, warn='')
  pushUsage(
    'hook_body',
    'Hook Body (Side-Print Saddle + Square Slot)',
    config.quantity,
    config.rigidMaterial,
    config.bodyColorId,
    20.62,
    0.565,
    0,
    40.4
  );
  pushUsage(
    'spring_back',
    'Spring Back (Flat-Print Twin Leaf Springs)',
    config.quantity,
    config.rigidMaterial,
    config.toggleColorId,
    2.55,
    0.894,
    0,
    29.7
  );
  pushUsage(
    'square_pin',
    'Square Split-Pin (Barbed Bar + T-Stop)',
    config.quantity,
    config.rigidMaterial,
    config.toggleColorId,
    1.02,
    0.943,
    0,
    24.1
  );
  pushUsage(
    'lock_wedge',
    'Lock Wedge (Front Detent Wedge + Cap)',
    config.quantity,
    config.rigidMaterial,
    config.toggleColorId,
    0.32,
    0.98,
    0,
    12.5
  );
  pushUsage(
    'test_fit_coupon',
    'Pre-Print Square-Slot Fit Coupon',
    1,
    config.rigidMaterial,
    config.bodyColorId,
    8.41,
    0.69,
    0,
    36.3
  );

  const spools = rollUpSpools(printer, partUsages);
  const bomItems: BomLineItem[] = [...spoolsToBomItems(printer, spools)];

  const totalFilamentGrams = partUsages.reduce((s, u) => s + u.totalGrams, 0);
  const totalPrintHours = partUsages.reduce((s, u) => s + u.totalPrintHours, 0);
  const totalPlatesToPrint = Math.ceil(config.quantity / Math.max(1, specs.setsPerPlate)) + 1;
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
    totalPlatesToPrint,
    bomItems,
    totalEstimatedCostUsd,
  };
}
