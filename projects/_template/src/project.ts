import type { DeclarativeCadProject } from '@cad-studio/cad-core';
import prebuiltDefaultMeshesUrl from './assets/prebuilt-default-meshes.bfm?url';
import { getAssemblyPhases, getAssemblyPlacements, getBedJobs, getReferenceSolids } from './cad/assembly';
import { computeMaterialAndBomReport } from './cad/bom';
import { cadClient } from './cad/cadClient';
import {
  computeDerivedSpecs,
  DEFAULT_CONFIG,
  PARAMETER_SECTIONS,
  type TemplateProjectConfig,
} from './cad/params';
import type { PartId } from './cad/parts';

export const PROJECT: DeclarativeCadProject<TemplateProjectConfig, PartId> = {
  id: 'starter-template',
  title: 'Snap-Fit Wall Hook Studio',
  getSubtitle: (c) =>
    `Declarative B-Rep Project • ${c.quantity}× Hooks • ${c.hookWidthMm} × ${c.hookDepthMm} × ${c.backplateHeightMm} mm`,
  defaultConfig: DEFAULT_CONFIG,
  parameterSections: PARAMETER_SECTIONS,
  parts: [
    {
      id: 'wall_hook_body',
      name: 'Wall Hook Body (T1)',
      role: 'Side-printed cantilever hook w/ 45° gusset, T-slot TPU lock & twin #6 countersinks (0.0 g supports)',
      quantity: (c) => c.quantity,
      isMultiMaterial3mf: () => true,
    },
    {
      id: 'grip_pad_tpu',
      name: 'Compliant TPU Grip Saddle (T2)',
      role: 'Anti-slip upper saddle cushion w/ T-anchor interlock rib',
      quantity: (c) => c.quantity,
      isMultiMaterial3mf: () => true,
    },
    {
      id: 'test_fit_coupon',
      name: 'Test 1: #6 Screw & T-Slot Coupon',
      role: 'Minimal ~8 g calibration block to verify countersink depth & TPU fit before batch printing',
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
      { label: 'Side-Print Cantilever • 0.0 g Supports', ok: true },
      { label: `Unified #6 × 1-1/4" Screws (${specs.screwsTotal}×)`, ok: true },
    ];
  },
  getPaletteColors: (c) => {
    const colors = computeDerivedSpecs(c).colors;
    return { rigidHex: colors.rigidHex, tpuHex: colors.tpuHex };
  },
  getAssemblyPlacements,
  getReferenceSolids,
  getBedJobs,
  getAssemblyPhases,
  computeBomReport: computeMaterialAndBomReport,
  bomCsvFilename: 'snap_fit_wall_hook_bom.csv',
};
