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
import { computeDerivedSpecs, type TemplateProjectConfig } from './params';
import type { PartId } from './parts';
import type { SerializedPartMesh } from './cadWorker';

export function computeMaterialAndBomReport(
  config: TemplateProjectConfig,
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
    const printMinutesEach = (cm3Each * fillFactor / cm3PerHour) * 60 + 2;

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

  const primeRigid = printer.hasPrimeTower ? 2.4 : 0.4;
  const primeTpu = printer.hasPrimeTower ? 1.8 : 0.4;

  pushUsage(
    'wall_hook_body',
    'Wall Hook Body (Side-Print Contoured Arm)',
    config.quantity,
    config.rigidMaterial,
    config.rigidColorId,
    24.5,
    0.72,
    primeRigid,
    28.0
  );
  pushUsage(
    'grip_pad_tpu',
    'Compliant TPU T-Slot Grip Saddle',
    config.quantity,
    config.tpuMaterial,
    config.tpuColorId,
    2.4,
    0.95,
    primeTpu,
    24.0
  );
  pushUsage(
    'test_fit_coupon',
    'Pre-Print #6 Screw & T-Slot Fit Coupon',
    1,
    config.rigidMaterial,
    config.rigidColorId,
    8.2,
    0.75,
    0,
    28.0
  );

  const spools = rollUpSpools(printer, partUsages);
  const bomItems: BomLineItem[] = [
    ...spoolsToBomItems(printer, spools),
    {
      id: 'screws-6-1in',
      category: 'Fasteners',
      name: '#6 × 1-1/4" Flat-Head Wood / Drywall Mounting Screws',
      spec: `${specs.screwsTotal} screws (2 per hook, fits flush in 82° countersinks)`,
      requiredQtyLabel: `${specs.screwsTotal} screws`,
      packLabel: '100-Pack Box',
      packsNeeded: 1,
      defaultUnitPriceUsd: 9.99,
      amazonUrl: 'https://www.amazon.com/s?k=%236+x+1-1%2F4+flat+head+wood+screws+100+pack',
    },
  ];

  const totalFilamentGrams = partUsages.reduce((s, u) => s + u.totalGrams, 0);
  const totalPrintHours = partUsages.reduce((s, u) => s + u.totalPrintHours, 0);
  const totalPlatesToPrint = Math.ceil(config.quantity / Math.max(1, specs.hooksPerPlate)) + 1;
  const totalEstimatedCostUsd = bomItems.reduce((s, item) => s + item.defaultUnitPriceUsd * item.packsNeeded, 0);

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
