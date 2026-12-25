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
import { computeDerivedSpecs, hasVeneerPockets, type NuphyDeskKitConfig } from './params';
import type { PartId } from './parts';
import type { SerializedPartMesh } from './cadWorker';
import { getVeneerSvgSummary } from './veneerSvg';

export function computeMaterialAndBomReport(
  config: NuphyDeskKitConfig,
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
    cm3PerHour: number,
    bedFitOk = true
  ) => {
    const sw = findSwatchById(swatchId);
    const fSpec = FILAMENT_SPECS[family];
    const cm3Each = rawVol(partId, fallbackCm3);
    const gramsEach = cm3Each * fillFactor * fSpec.densityGcm3 + extraGramsEach;
    const printMinutesEach = (cm3Each * fillFactor / cm3PerHour) * 60 + 4;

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
      bedFitOk,
    });
  };

  const isDomed = config.undersideRibMode === 'domed-ribs';
  pushUsage(
    'tray_left_cap',
    'Slim Left Retaining Cap (12.5 mm, 1/8" Rim + 60° Taper + 3× M3)',
    1,
    config.rigidMaterial,
    config.rigidColorId,
    33.5,
    0.45,
    0,
    24.0,
    specs.allPartsFitBed
  );
  pushUsage(
    'tray_kb_left_front',
    isDomed
      ? 'Keyboard Bay Left Front + Domed-Rib Wrist Rest'
      : 'Keyboard Bay Left Front + Wrist Rest',
    1,
    config.rigidMaterial,
    config.rigidColorId,
    isDomed ? 93.0 : 122.0,
    isDomed ? 0.40 : 0.36,
    0,
    26.0,
    specs.allPartsFitBed
  );
  pushUsage(
    'tray_kb_left_rear',
    'Keyboard Bay Left Rear Wall + USB-C Window',
    1,
    config.rigidMaterial,
    config.rigidColorId,
    42.0,
    0.42,
    0,
    25.0,
    specs.allPartsFitBed
  );
  pushUsage(
    'tray_kb_right_front',
    isDomed
      ? 'Keyboard Bay Right Front + Domed-Rib Wrist Rest'
      : 'Keyboard Bay Right Front + Wrist Rest',
    1,
    config.rigidMaterial,
    config.rigidColorId,
    isDomed ? 93.0 : 122.0,
    isDomed ? 0.40 : 0.36,
    0,
    26.0,
    specs.allPartsFitBed
  );
  pushUsage(
    'tray_kb_right_rear',
    'Keyboard Bay Right Rear C-Channel Rail (Back-Face Down)',
    1,
    config.rigidMaterial,
    config.rigidColorId,
    46.0,
    0.42,
    0,
    25.0,
    specs.allPartsFitBed
  );
  pushUsage(
    'tray_mouse_deck',
    isDomed
      ? `1-Piece 4:3 Mouse Deck (Domed-Rib Hollowed + 60° Taper, ${specs.mouseDeckPartWidthMm.toFixed(0)}×${specs.totalTrayDepthMm.toFixed(0)} mm)`
      : `1-Piece 4:3 Tapered Mousing Deck (${specs.mouseDeckPartWidthMm.toFixed(0)}×${specs.totalTrayDepthMm.toFixed(0)} mm)`,
    1,
    config.rigidMaterial,
    config.rigidColorId,
    isDomed ? 560.0 : 810.0,
    isDomed ? 0.37 : 0.35,
    0,
    28.0,
    specs.mouseDeckFitsBed
  );
  pushUsage(
    'mouse_wall_cradle',
    'HyperX Pulsefire Haste 2 1/4" Pocket Wall Cradle',
    1,
    config.rigidMaterial,
    config.rigidColorId,
    80.0,
    0.55,
    0,
    22.0,
    true
  );

  if (config.includeCradleTpuPad) {
    pushUsage(
      'mouse_cradle_tpu_pad',
      'Cradle Compliant TPU Anti-Slip Saddle Liner',
      1,
      config.tpuMaterial,
      config.tpuColorId,
      3.5,
      0.95,
      printer.hasPrimeTower ? 2.0 : 0.4,
      18.0,
      true
    );
  }

  if (config.includeTrayTpuFeet) {
    pushUsage(
      'tray_tpu_foot',
      'Press-Fit Anti-Slip TPU Base Feet (6× Snap-In)',
      6,
      config.tpuMaterial,
      config.tpuColorId,
      0.26,
      0.95,
      0.2,
      18.0,
      true
    );
  }

  pushUsage(
    'test_kb_fit_frame',
    'Test 1: NuPhy Air75 V2 Corner & Depth Skeleton Slice',
    1,
    config.rigidMaterial,
    config.rigidColorId,
    7.0,
    0.45,
    0,
    22.0,
    true
  );
  pushUsage(
    'test_kb_mid_profile',
    'Test 5: Full Mid-Keyboard Wrap-Over Profile Slice (14 mm)',
    1,
    config.rigidMaterial,
    config.rigidColorId,
    20.0,
    0.45,
    0,
    24.0,
    true
  );
  pushUsage(
    'test_mouse_butt_gauge',
    'Test 2: Pulsefire Haste 2 Thin Rear-Curve Shell Gauge',
    1,
    config.rigidMaterial,
    config.rigidColorId,
    11.0,
    0.48,
    0,
    22.0,
    true
  );
  pushUsage(
    'test_locating_male',
    'Test 3A: 45° Locating Pyramid Male Plug Gauge',
    1,
    config.rigidMaterial,
    config.rigidColorId,
    3.5,
    0.55,
    0,
    22.0,
    true
  );
  pushUsage(
    'test_locating_female',
    'Test 3B: 4-Tick 45° Locating Socket Bar (0.00 / 0.05 / 0.10 / 0.15 mm)',
    1,
    config.rigidMaterial,
    config.rigidColorId,
    10.5,
    0.55,
    0,
    22.0,
    true
  );
  pushUsage(
    'test_m2_screw_fixture',
    'Test 4: 3-Tick M3 Nut / 3-Tick Countersink / #8 Cabinet / 3-Tick TPU Bar',
    1,
    config.rigidMaterial,
    config.rigidColorId,
    14.5,
    0.55,
    0,
    22.0,
    true
  );

  const spools = rollUpSpools(printer, partUsages);
  const veneerSum = getVeneerSvgSummary(config);
  const isStripMode = config.veneerLayout === 'strip-135mm';
  const bomItems: BomLineItem[] = [
    ...spoolsToBomItems(printer, spools),
    {
      id: 'm3-flathead-screws',
      category: 'Fasteners',
      name: 'M3 × 16 mm ISO 10642 Flat-Head Cap Screws + M3 DIN 934 Hex Nuts (304 Stainless — NINDEJIN Kit)',
      spec: `${specs.totalM2ScrewsRequired}× M3×16 + ${specs.totalM2ScrewsRequired}× M3 hex nuts across 3 tray seams (20× screws & 85× nuts on hand)`,
      requiredQtyLabel: `${specs.totalM2ScrewsRequired}× M3×16 + ${specs.totalM2ScrewsRequired}× M3 nuts`,
      packLabel: 'On-Hand NINDEJIN 880-pc Kit',
      packsNeeded: 0,
      defaultUnitPriceUsd: 0.0,
      amazonUrl: 'https://www.amazon.com/s?k=M3+x+16mm+flat+head+countersunk+hex+socket+screws+nuts',
      note: 'Integrated 45° printed locating pyramids self-align every seam with zero print pauses required.',
    },
    {
      id: 'cabinet-wood-screws',
      category: 'Fasteners',
      name: '#8 × 1-1/2" Cabinet Flat-Base Domed-Top (Washer-Head) Wood Screws',
      spec: '2× required for mounting HyperX Pulsefire Haste 2 wall cradle cleanly into studs/anchors',
      requiredQtyLabel: '2 screws',
      packLabel: '50-Pack Box',
      packsNeeded: 1,
      defaultUnitPriceUsd: 9.49,
      amazonUrl: 'https://www.amazon.com/s?k=%238+cabinet+washer+head+wood+screws+1-1%2F2',
    },
    ...(hasVeneerPockets(config)
      ? [
          {
            id: 'glowforge-veneer',
            category: 'Lumber' as const,
            name: isStripMode
              ? `${veneerSum.stripCount}× ${config.veneerStripWidthMm.toFixed(0)} mm × ${(config.veneerStripLengthMm / 25.4).toFixed(1)}" Hardwood Veneer Strips`
              : '12" × 20" Hardwood Veneer Sheet w/ 3M PSA Backing (Glowforge Proofgrade)',
            spec: isStripMode
              ? `${veneerSum.stripCount}× strips (${config.veneerStripLengthMm.toFixed(1)} × ${config.veneerStripWidthMm.toFixed(1)} mm) yielding ${veneerSum.tileCount} kerf-compensated tiles (+${config.laserKerfMm.toFixed(2)} mm): Strip 1 Mouse Top, Strip 2 Mouse Bottom, Strip 3 Wrist Left+Right`
              : `Laser-cut ${config.veneerLayout} wrist rest & 4:3 mouse inlay w/ ${config.laserKerfMm.toFixed(2)} mm kerf compensation`,
            requiredQtyLabel: isStripMode ? `${veneerSum.stripCount} strips` : '1 sheet',
            packLabel: isStripMode ? `${config.veneerStripWidthMm.toFixed(0)}×${config.veneerStripLengthMm.toFixed(0)} mm Strip` : '12"×20" Sheet',
            packsNeeded: isStripMode ? veneerSum.stripCount : 1,
            defaultUnitPriceUsd: isStripMode ? 6.0 : 18.0,
            amazonUrl: 'https://www.amazon.com/s?k=walnut+veneer+sheet+3m+adhesive+backing+12x20',
          },
        ]
      : []),
  ];

  const totalFilamentGrams = partUsages.reduce((s, u) => s + u.totalGrams, 0);
  const totalPrintHours = partUsages.reduce((s, u) => s + u.totalPrintHours, 0);
  const totalPlatesToPrint = 3;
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
