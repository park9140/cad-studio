import {
  type BoxRigidMaterial,
  type BoxTpuMaterial,
  findSwatchById,
  type ParameterSection,
  PRINTER_PROFILES,
  type PrinterProfileId,
  type PrinterProfileSpec,
} from '@cad-studio/cad-core';

export type { BoxRigidMaterial, BoxTpuMaterial, PrinterProfileId, PrinterProfileSpec };
export { PRINTER_PROFILES };

export interface TemplateProjectConfig {
  printerProfile: PrinterProfileId;
  hookWidthMm: number;
  hookDepthMm: number;
  backplateHeightMm: number;
  backplateThickMm: number;
  hookTipRiseMm: number;
  tpuSaddleThickMm: number;
  quantity: number;
  rigidMaterial: BoxRigidMaterial;
  tpuMaterial: BoxTpuMaterial;
  rigidColorId: string;
  tpuColorId: string;
}

export const DEFAULT_CONFIG: TemplateProjectConfig = {
  printerProfile: 'bambu-p3c',
  hookWidthMm: 22,
  hookDepthMm: 38,
  backplateHeightMm: 68,
  backplateThickMm: 8,
  hookTipRiseMm: 18,
  tpuSaddleThickMm: 2.8,
  quantity: 4,
  rigidMaterial: 'PETG_HF',
  tpuMaterial: 'TPU_95A_HF',
  rigidColorId: 'petg-orange',
  tpuColorId: 'tpu-yellow',
};

export interface TemplateDerivedSpecs {
  printer: PrinterProfileSpec;
  allPartsFitBed: boolean;
  hooksPerPlate: number;
  screwsTotal: number;
  warnings: string[];
  colors: {
    rigidHex: string;
    rigidName: string;
    tpuHex: string;
    tpuName: string;
  };
}

export function computeDerivedSpecs(config: TemplateProjectConfig): TemplateDerivedSpecs {
  const printer = PRINTER_PROFILES[config.printerProfile];
  const footprintX = config.backplateThickMm + config.hookDepthMm + 10;
  const footprintY = config.backplateHeightMm;
  const heightZ = config.hookWidthMm;

  const allPartsFitBed =
    footprintX <= printer.bedXMm &&
    footprintY <= printer.bedYMm &&
    heightZ <= printer.bedZMm;

  const cols = Math.max(1, Math.floor((printer.bedXMm - 36) / (footprintX + 10)));
  const rows = Math.max(1, Math.floor((printer.bedYMm - 36) / (footprintY + 10)));
  const hooksPerPlate = Math.min(config.quantity, cols * rows);

  const warnings: string[] = [];
  if (config.rigidMaterial === 'ASA' && config.printerProfile === 'snapmaker-u1') {
    warnings.push(
      'ASA requires an enclosed 105°C bed + HEPA filter (native on Bambu Lab P3C). Switch printer preset to P3C or pick PETG HF / PLA.'
    );
  }
  if (config.tpuMaterial === 'TPU_85A' && config.printerProfile === 'snapmaker-u1') {
    warnings.push(
      'Soft 85A TPU is tailored for the Bambu Lab P3C FlexFeed extruder; on Snapmaker U1 use 95A HF TPU.'
    );
  }

  const rigidSw = findSwatchById(config.rigidColorId);
  const tpuSw = findSwatchById(config.tpuColorId);

  return {
    printer,
    allPartsFitBed,
    hooksPerPlate,
    screwsTotal: config.quantity * 2,
    warnings,
    colors: {
      rigidHex: rigidSw?.hex ?? '#FB7E1B',
      rigidName: rigidSw?.name ?? 'Orange',
      tpuHex: tpuSw?.hex ?? '#F5CE00',
      tpuName: tpuSw?.name ?? 'Yellow',
    },
  };
}

/**
 * Whole-assembly parameter schema exposed to end users.
 * Every field with `affectsGeometry !== false` automatically drives OCCT rebuilds & `.bfm` caching.
 */
export const PARAMETER_SECTIONS: ReadonlyArray<ParameterSection<TemplateProjectConfig>> = [
  {
    id: 'printer',
    title: 'Target 3D Printer',
    fields: [{ kind: 'printer', key: 'printerProfile', affectsGeometry: false }],
  },
  {
    id: 'dimensions',
    title: 'Hook Dimensions (Zero-Support Side Print)',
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
        key: 'hookWidthMm',
        label: 'Hook Width (Z_print)',
        min: 14,
        max: 36,
        step: 2,
        unit: 'mm',
      },
      {
        kind: 'slider',
        key: 'hookDepthMm',
        label: 'Arm Projection Depth',
        min: 24,
        max: 64,
        step: 2,
        unit: 'mm',
      },
      {
        kind: 'slider',
        key: 'backplateHeightMm',
        label: 'Backplate Height',
        min: 48,
        max: 100,
        step: 4,
        unit: 'mm',
      },
      {
        kind: 'slider',
        key: 'hookTipRiseMm',
        label: 'Front Tip Lip Rise',
        min: 12,
        max: 28,
        step: 2,
        unit: 'mm',
      },
      {
        kind: 'summary',
        id: 'assembly-summary',
        renderLines: (c) => {
          const s = computeDerivedSpecs(c);
          return [
            `Batch: ${c.quantity}× hooks + ${c.quantity}× TPU grip saddles + 1× fit coupon`,
            `Plate Nesting: ${s.hooksPerPlate}× per ${s.printer.shortName} plate • ${s.screwsTotal}× unified #6 screws`,
          ];
        },
      },
    ],
  },
  {
    id: 'materials',
    title: 'Materials & Flex Saddle',
    fields: [
      {
        kind: 'segmented',
        key: 'rigidMaterial',
        label: 'Rigid Hook Material',
        affectsGeometry: false,
        options: [
          { value: 'PETG_HF', label: 'PETG HF', patch: { rigidColorId: 'petg-orange' } },
          { value: 'PLA_SNAPSPEED', label: 'PLA Basic / SnapSpeed', patch: { rigidColorId: 'pla-red' } },
          { value: 'ASA', label: 'ASA (High-Temp)', patch: { rigidColorId: 'asa-orange' } },
        ],
      },
      {
        kind: 'segmented',
        key: 'tpuMaterial',
        label: 'TPU Saddle Shore Hardness',
        affectsGeometry: false,
        options: [
          { value: 'TPU_95A_HF', label: 'TPU 95A HF', patch: { tpuColorId: 'tpu-yellow' } },
          { value: 'TPU_85A', label: 'TPU 85A Soft', patch: { tpuColorId: 'tpu85-yellow' } },
        ],
      },
      {
        kind: 'swatch',
        key: 'rigidColorId',
        label: 'Hook Body Swatch',
        family: (c) => c.rigidMaterial,
      },
      {
        kind: 'swatch',
        key: 'tpuColorId',
        label: 'TPU Saddle Swatch',
        family: (c) => c.tpuMaterial,
      },
    ],
  },
];
