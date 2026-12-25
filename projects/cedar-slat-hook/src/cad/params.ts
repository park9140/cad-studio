import {
  type BoxRigidMaterial,
  findSwatchById,
  type ParameterSection,
  PRINTER_PROFILES,
  type PrinterProfileId,
  type PrinterProfileSpec,
} from '@cad-studio/cad-core';

export type { BoxRigidMaterial, PrinterProfileId, PrinterProfileSpec };
export { PRINTER_PROFILES };

export interface CedarSlatHookConfig {
  printerProfile: PrinterProfileId;
  quantity: number;
  latchAngleDeg: number;
  wedgeInsertPct: number;
  previewBoardThickMm: number;
  previewGapMm: number;
  boardThickMinMm: number;
  boardThickMaxMm: number;
  gapMinMm: number;
  gapMaxMm: number;
  wallStandoffMm: number;
  hookWidthMm: number;
  hookReachMm: number;
  hookTipHeightMm: number;
  pinSizeMm: number;
  slotClearanceMm: number;
  wedgeSpreadMm: number;
  rigidMaterial: BoxRigidMaterial;
  bodyColorId: string;
  toggleColorId: string;
}

export const DEFAULT_CONFIG: CedarSlatHookConfig = {
  printerProfile: 'bambu-p3c',
  quantity: 4,
  latchAngleDeg: 90,
  wedgeInsertPct: 100,
  previewBoardThickMm: 12.7,
  previewGapMm: 12.7,
  boardThickMinMm: 9.53,
  boardThickMaxMm: 12.7,
  gapMinMm: 12.7,
  gapMaxMm: 19.05,
  wallStandoffMm: 19.05,
  hookWidthMm: 20,
  hookReachMm: 34,
  hookTipHeightMm: 18,
  pinSizeMm: 6.0,
  slotClearanceMm: 0.2,
  wedgeSpreadMm: 0.75,
  rigidMaterial: 'PETG_HF',
  bodyColorId: 'petg-orange',
  toggleColorId: 'petg-black',
};

export interface CedarSlatHookDerivedSpecs {
  printer: PrinterProfileSpec;
  saddleH: number;
  axisZ: number;
  wingH: number;
  saddleRearY: number;
  hubFrontY: number;
  beamFrontY: number;
  beamRearY: number;
  pinFlangeRearY: number;
  slotSizeMm: number;
  wedgeHeightMm: number;
  toggleHalfLen: number;
  drywallClearanceMinMm: number;
  drywallClearanceMaxMm: number;
  lowerOverlapMm: number;
  upperOverlapMinMm: number;
  upperOverlapMaxMm: number;
  springPreloadMinMm: number;
  springFlexMaxMm: number;
  allPartsFitBed: boolean;
  setsPerPlate: number;
  warnings: string[];
  colors: {
    bodyHex: string;
    bodyName: string;
    toggleHex: string;
    toggleName: string;
  };
}

export function computeDerivedSpecs(config: CedarSlatHookConfig): CedarSlatHookDerivedSpecs {
  const printer = PRINTER_PROFILES[config.printerProfile];
  const boardMin = Math.min(config.boardThickMinMm, config.boardThickMaxMm);
  const boardMax = Math.max(config.boardThickMinMm, config.boardThickMaxMm);
  const gapMin = Math.min(config.gapMinMm, config.gapMaxMm);
  const gapMax = Math.max(config.gapMinMm, config.gapMaxMm);

  const saddleH = Math.max(8.8, Number((gapMin - 1.9).toFixed(2)));
  const axisZ = Number((saddleH * 0.5).toFixed(2));
  const wingH = Number((saddleH - 0.4).toFixed(2));
  const saddleRearY = Number((-(boardMax + 0.5)).toFixed(2));
  const hubFrontY = Number((-(boardMax + 0.6)).toFixed(2));
  const beamFrontY = Number((hubFrontY - 0.9).toFixed(2));
  const beamRearY = Number((beamFrontY - 4.3).toFixed(2));
  const pinFlangeRearY = Number((beamRearY - 2.5).toFixed(2));
  const slotSizeMm = Number((config.pinSizeMm + config.slotClearanceMm * 2).toFixed(3));
  const wedgeHeightMm = Number(Math.max(4.4, config.pinSizeMm - 0.2).toFixed(2));
  const toggleHalfLen = Math.max(25.0, Math.ceil(gapMax + 5.95));

  const drywallClearanceMinMm = Number(
    (boardMin + config.wallStandoffMm + pinFlangeRearY).toFixed(2)
  );
  const drywallClearanceMaxMm = Number(
    (boardMax + config.wallStandoffMm + pinFlangeRearY).toFixed(2)
  );
  const lowerOverlapMm = Number((toggleHalfLen - axisZ).toFixed(2));
  const upperOverlapMinMm = Number((axisZ + toggleHalfLen - gapMax).toFixed(2));
  const upperOverlapMaxMm = Number((axisZ + toggleHalfLen - gapMin).toFixed(2));
  const springPreloadMinMm = 0.5;
  const springFlexMaxMm = Number((boardMax - (boardMin - springPreloadMinMm)).toFixed(2));

  // Print footprints (Z-up, all 4 parts print flat with 0.00 g supports)
  const hookFootX = 50 + saddleH;
  const hookFootY = config.hookReachMm + Math.abs(saddleRearY);
  const springFootX = toggleHalfLen * 2;
  const springFootY = Math.abs(beamRearY - hubFrontY) + 4;
  const pinFootY = 11.2 - pinFlangeRearY;

  const maxFootX = Math.max(hookFootX, springFootX);
  const maxFootY = Math.max(hookFootY, springFootY, pinFootY);
  const maxHeightZ = Math.max(config.hookWidthMm, wingH, config.pinSizeMm, wedgeHeightMm);

  const allPartsFitBed =
    maxFootX <= printer.bedXMm - 16 &&
    maxFootY <= printer.bedYMm - 16 &&
    maxHeightZ <= printer.bedZMm;

  // Packing footprint for 1 complete 4-part set (hook_body + spring_back + square_pin + lock_wedge)
  const setCellX = Math.max(hookFootX + 18, springFootX + 28, 86);
  const setCellY = Math.max(hookFootY + 46, 102);
  const cols = Math.max(1, Math.floor((printer.bedXMm - 16) / setCellX));
  const rows = Math.max(1, Math.floor((printer.bedYMm - 16) / setCellY));
  const setsPerPlate = Math.min(config.quantity, cols * rows);

  const warnings: string[] = [];
  if (config.rigidMaterial === 'PLA_SNAPSPEED') {
    warnings.push(
      'PLA creeps/snaps under sustained leaf-spring and split-pin preload — PETG HF or ASA is strongly recommended.'
    );
  }
  if (config.rigidMaterial === 'ASA' && config.printerProfile === 'snapmaker-u1') {
    warnings.push(
      'ASA requires an enclosed 105°C bed + HEPA filter (native on Bambu Lab P3C). Switch printer preset to P3C or pick PETG HF.'
    );
  }
  if (config.boardThickMinMm > config.boardThickMaxMm) {
    warnings.push(
      'Min Board Thickness exceeds Max Board Thickness — derived geometry automatically swaps them, but please fix the range.'
    );
  }
  if (config.gapMinMm > config.gapMaxMm) {
    warnings.push(
      'Min Slat Gap exceeds Max Slat Gap — derived geometry automatically swaps them, but please fix the range.'
    );
  }
  if (drywallClearanceMinMm < 2.0) {
    warnings.push(
      `Square pin rear flange has only ${drywallClearanceMinMm.toFixed(1)} mm clearance to rear drywall behind a ${boardMin.toFixed(2)} mm board. Increase Wall Standoff or reduce Max Board Thickness.`
    );
  }
  if (upperOverlapMinMm < 8.0) {
    warnings.push(
      `Upper board toggle overlap drops to ${upperOverlapMinMm.toFixed(1)} mm at the ${gapMax.toFixed(2)} mm gap.`
    );
  }
  if (wingH - slotSizeMm < 3.0) {
    warnings.push(
      `Spring-back wall above/below square slot is only ${((wingH - slotSizeMm) * 0.5).toFixed(2)} mm. Reduce Pin Size or Slot Clearance.`
    );
  }

  const bodySw = findSwatchById(config.bodyColorId);
  const toggleSw = findSwatchById(config.toggleColorId);

  return {
    printer,
    saddleH,
    axisZ,
    wingH,
    saddleRearY,
    hubFrontY,
    beamFrontY,
    beamRearY,
    pinFlangeRearY,
    slotSizeMm,
    wedgeHeightMm,
    toggleHalfLen,
    drywallClearanceMinMm,
    drywallClearanceMaxMm,
    lowerOverlapMm,
    upperOverlapMinMm,
    upperOverlapMaxMm,
    springPreloadMinMm,
    springFlexMaxMm,
    allPartsFitBed,
    setsPerPlate,
    warnings,
    colors: {
      bodyHex: bodySw?.hex ?? '#FB7E1B',
      bodyName: bodySw?.name ?? 'Orange',
      toggleHex: toggleSw?.hex ?? '#1B1D22',
      toggleName: toggleSw?.name ?? 'Black',
    },
  };
}

export const PARAMETER_SECTIONS: ReadonlyArray<ParameterSection<CedarSlatHookConfig>> = [
  {
    id: 'printer',
    title: 'Target 3D Printer',
    fields: [{ kind: 'printer', key: 'printerProfile', affectsGeometry: false }],
  },
  {
    id: 'assembly-preview',
    title: 'Action & Wall Envelope Preview',
    fields: [
      {
        kind: 'slider',
        key: 'quantity',
        label: 'Batch Quantity',
        min: 1,
        max: 12,
        step: 1,
        unit: '× hooks',
        affectsGeometry: false,
      },
      {
        kind: 'slider',
        key: 'latchAngleDeg',
        label: 'Quarter-Turn Toggle Pose',
        min: 0,
        max: 90,
        step: 5,
        unit: '°',
        formatValue: (v) => (v === 0 ? '0° Push-Through' : v === 90 ? '90° Locked' : `${v}°`),
        note: 'Live preview only — 0° aligns spring-back horizontally with slat gap, 90° locks behind both cedar boards.',
        affectsGeometry: false,
      },
      {
        kind: 'slider',
        key: 'wedgeInsertPct',
        label: 'Lock Wedge Insertion',
        min: 0,
        max: 100,
        step: 5,
        unit: '%',
        formatValue: (v) => (v === 100 ? '100% Locked' : v === 0 ? '0% Pulled' : `${v}%`),
        note: 'Live preview only — slide the wedge forward (0%) to release split barbs, or drive to 100% to lock open.',
        affectsGeometry: false,
      },
      {
        kind: 'segmented',
        key: 'previewBoardThickMm',
        label: 'Preview Board Thickness',
        affectsGeometry: false,
        options: [
          { value: 9.53, label: '3/8" Board (9.53 mm)' },
          { value: 12.7, label: '1/2" Board (12.7 mm)' },
        ],
      },
      {
        kind: 'segmented',
        key: 'previewGapMm',
        label: 'Preview Slat Gap',
        affectsGeometry: false,
        options: [
          { value: 12.7, label: '1/2" Gap (12.7 mm)' },
          { value: 19.05, label: '3/4" Gap (19.05 mm)' },
        ],
      },
    ],
  },
  {
    id: 'wall-envelope',
    title: 'Cedar Wall & Slat Envelope',
    fields: [
      {
        kind: 'slider',
        key: 'boardThickMinMm',
        label: 'Board Thickness (Min)',
        min: 6.0,
        max: 16.0,
        step: 0.25,
        unit: 'mm',
        note: 'Sets leaf-spring preload tip (default 3/8" = 9.53 mm).',
      },
      {
        kind: 'slider',
        key: 'boardThickMaxMm',
        label: 'Board Thickness (Max)',
        min: 8.0,
        max: 20.0,
        step: 0.25,
        unit: 'mm',
        note: 'Sets saddle shelf & spring-back hub clearance (default 1/2" = 12.7 mm).',
      },
      {
        kind: 'slider',
        key: 'gapMinMm',
        label: 'Slat Gap (Min)',
        min: 10.0,
        max: 22.0,
        step: 0.25,
        unit: 'mm',
        note: 'Drives saddle height = gapMin − 1.9 mm (default 1/2" = 12.7 mm).',
      },
      {
        kind: 'slider',
        key: 'gapMaxMm',
        label: 'Slat Gap (Max)',
        min: 12.7,
        max: 30.0,
        step: 0.25,
        unit: 'mm',
        note: 'Ensures rear spring-back still overlaps upper board (default 3/4" = 19.05 mm).',
      },
      {
        kind: 'slider',
        key: 'wallStandoffMm',
        label: 'Rear Drywall Standoff',
        min: 12.0,
        max: 35.0,
        step: 0.5,
        unit: 'mm',
        note: 'Gap behind cedar slats to rear drywall (default 3/4" = 19.05 mm).',
      },
    ],
  },
  {
    id: 'hook-geometry',
    title: 'Hook Dimensions',
    fields: [
      {
        kind: 'slider',
        key: 'hookWidthMm',
        label: 'Hook Width (W)',
        min: 16,
        max: 30,
        step: 1,
        unit: 'mm',
      },
      {
        kind: 'slider',
        key: 'hookReachMm',
        label: 'Hook Reach (Outer Tip Y)',
        min: 24,
        max: 52,
        step: 2,
        unit: 'mm',
      },
      {
        kind: 'slider',
        key: 'hookTipHeightMm',
        label: 'Hook Tip Height',
        min: 12,
        max: 28,
        step: 1,
        unit: 'mm',
      },
      {
        kind: 'summary',
        id: 'envelope-summary',
        renderLines: (c) => {
          const s = computeDerivedSpecs(c);
          return [
            `Saddle: ${s.saddleH} mm H × ${Math.abs(s.saddleRearY).toFixed(1)} mm D • Square Slot: ${s.slotSizeMm.toFixed(2)}×${s.slotSizeMm.toFixed(2)} mm`,
            `Overlap @ 90°: ${s.lowerOverlapMm} mm lower / ${s.upperOverlapMinMm}–${s.upperOverlapMaxMm} mm upper board`,
            `Rear Drywall Clearance: ${s.drywallClearanceMinMm}–${s.drywallClearanceMaxMm} mm • Leaf Flex: 0.5–${s.springFlexMaxMm} mm`,
            `Plate Packing: ${s.setsPerPlate}× complete 4-part sets per ${s.printer.shortName} plate (0.00 g supports)`,
          ];
        },
      },
    ],
  },
  {
    id: 'fit-and-refinements',
    title: 'Square Split-Pin & Wedge Fit',
    fields: [
      {
        kind: 'slider',
        key: 'pinSizeMm',
        label: 'Square Pin Width / Height',
        min: 5.2,
        max: 6.8,
        step: 0.2,
        unit: 'mm',
        note: 'Default 6.0 mm square bar provides zero-twist positive drive through spring_back and hook_body.',
      },
      {
        kind: 'slider',
        key: 'slotClearanceMm',
        label: 'Square Slot Per-Side Clearance',
        min: 0.1,
        max: 0.35,
        step: 0.025,
        unit: 'mm',
        note: 'Default 0.20 mm per side gives a 6.40×6.40 mm sliding square slot for a 6.00 mm pin.',
      },
      {
        kind: 'slider',
        key: 'wedgeSpreadMm',
        label: 'Wedge Barb Spread (Per Side)',
        min: 0.45,
        max: 1.05,
        step: 0.05,
        unit: 'mm',
        note: 'Default 0.75 mm flares each barbed tine outward when the front wedge is driven home.',
      },
    ],
  },
  {
    id: 'materials',
    title: 'Materials & Colors',
    fields: [
      {
        kind: 'segmented',
        key: 'rigidMaterial',
        label: 'Filament Family (All 4 Parts)',
        affectsGeometry: false,
        options: [
          {
            value: 'PETG_HF',
            label: 'PETG HF (Recommended)',
            patch: { bodyColorId: 'petg-orange', toggleColorId: 'petg-black' },
          },
          {
            value: 'ASA',
            label: 'ASA (High-Temp/UV)',
            patch: { bodyColorId: 'asa-orange', toggleColorId: 'asa-black' },
          },
          {
            value: 'PLA_SNAPSPEED',
            label: 'PLA Basic / SnapSpeed',
            patch: { bodyColorId: 'pla-orange', toggleColorId: 'pla-black' },
          },
        ],
      },
      {
        kind: 'swatch',
        key: 'bodyColorId',
        label: 'Hook Body Color',
        family: (c) => c.rigidMaterial,
      },
      {
        kind: 'swatch',
        key: 'toggleColorId',
        label: 'Spring, Pin & Wedge Color',
        family: (c) => c.rigidMaterial,
      },
    ],
  },
];
