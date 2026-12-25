import type { DeclarativeCadProject } from '@cad-studio/cad-core';
import prebuiltDefaultMeshesUrl from './assets/prebuilt-default-meshes.bfm?url';
import {
  getAssemblyPhases,
  getAssemblyPlacements,
  getBedJobs,
  getReferenceSolids,
} from './cad/assembly';
import { computeMaterialAndBomReport } from './cad/bom';
import { cadClient } from './cad/cadClient';
import {
  type CedarSlatHookConfig,
  computeDerivedSpecs,
  DEFAULT_CONFIG,
  PARAMETER_SECTIONS,
} from './cad/params';
import type { PartId } from './cad/parts';

export const PROJECT: DeclarativeCadProject<CedarSlatHookConfig, PartId> = {
  id: 'cedar-slat-hook',
  title: 'Cedar Slat Toggle Hook',
  getSubtitle: (c) =>
    `4-Part Split-Pin Toggle • ${c.quantity}× Hooks • ${c.boardThickMinMm}–${c.boardThickMaxMm} mm Cedar / ${c.gapMinMm}–${c.gapMaxMm} mm Gap • 0.00 g Supports`,
  defaultConfig: DEFAULT_CONFIG,
  parameterSections: PARAMETER_SECTIONS,
  parts: [
    {
      id: 'hook_body',
      name: 'Hook Body (Side-Print)',
      role: 'Load-bearing through-slat saddle, recessed wall pads, curved J-hook & chamfered square through-slot (0.00 g supports)',
      quantity: (c) => c.quantity,
      isMultiMaterial3mf: () => true,
    },
    {
      id: 'spring_back',
      name: 'Spring Back (Flat Side-Print)',
      role: 'Detached 50 mm rear toggle wing w/ twin 1.15 mm compliant leaf springs & central square through-socket (0.00 g supports)',
      quantity: (c) => c.quantity,
      isMultiMaterial3mf: () => true,
    },
    {
      id: 'square_pin',
      name: 'Square Split-Pin Bar',
      role: 'Flat-printed square bar w/ rear T-stop flange, split barbed tines & inner wedge-detent bumps (0.00 g supports)',
      quantity: (c) => c.quantity,
      isMultiMaterial3mf: () => true,
    },
    {
      id: 'lock_wedge',
      name: 'Lock Wedge (Front Drive)',
      role: 'Flat-printed tapered locking wedge w/ detent pockets & grooved pull cap to flare split barbs open (0.00 g supports)',
      quantity: (c) => c.quantity,
      isMultiMaterial3mf: () => true,
    },
    {
      id: 'test_fit_coupon',
      name: 'Square-Slot Fit Coupon',
      role: '3 stepped horizontal square through-slots (1/2/3 tactile dashes) matched to hook_body & spring_back orientation',
      isTestCoupon: true,
      quantity: () => 1,
    },
  ],
  prebuiltMeshesUrl: prebuiltDefaultMeshesUrl,
  cadClient,
  getPrinter: (c) => computeDerivedSpecs(c).printer,
  getPrinterProfileId: (c) => c.printerProfile,
  getWarnings: (c) => computeDerivedSpecs(c).warnings,
  getStatusBadges: (c) => {
    const specs = computeDerivedSpecs(c);
    return [
      {
        label: `${specs.printer.shortName} ${specs.printer.bedLabel} Fit`,
        ok: specs.allPartsFitBed,
      },
      { label: '0.00 g Supports (All 4 Parts)', ok: true },
      { label: 'Split-Pin + Wedge Lock', ok: true },
      {
        label: `Drywall Clear ${specs.drywallClearanceMinMm} mm`,
        ok: specs.drywallClearanceMinMm >= 2.0,
      },
    ];
  },
  getPaletteColors: (c) => {
    const colors = computeDerivedSpecs(c).colors;
    return {
      rigidHex: colors.bodyHex,
      tpuHex: colors.toggleHex,
      accentHex: colors.toggleHex,
    };
  },
  cameraDefaults: {
    assemblyPos: [95, 45, 135],
    assemblyTarget: [0, -8, 0],
  },
  getAssemblyPlacements,
  getReferenceSolids,
  getBedJobs,
  getAssemblyPhases,
  computeBomReport: computeMaterialAndBomReport,
  bomCsvFilename: 'cedar_slat_hook_bom.csv',
};
