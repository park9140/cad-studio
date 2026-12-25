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
  computeDerivedSpecs,
  DEFAULT_CONFIG,
  type HawthorneEinsteinConfig,
  PARAMETER_SECTIONS,
} from './cad/params';
import type { PartId } from './cad/parts';

export const PROJECT: DeclarativeCadProject<HawthorneEinsteinConfig, PartId> = {
  id: 'hawthorne-phoenix-einstein',
  title: 'Hawthorne Phoenix Einstein Tile',
  getSubtitle: (c) => {
    const s = computeDerivedSpecs(c);
    return `2-Layer Face-Down Mosaic • ${(s.designHeightMm / 25.4).toFixed(2)}" Tall • ${c.einsteinSubdivisionEnabled ? `${c.hatTileSizeMm.toFixed(1)} mm Einstein Hats` : 'Continuous'} • Yellow + Red Woven Orange`;
  },
  defaultConfig: DEFAULT_CONFIG,
  parameterSections: PARAMETER_SECTIONS,
  parts: [
    {
      id: 'emblem_yellow',
      name: 'Hawthorne Emblem — Yellow (T1)',
      role: '2-layer Yellow wing, H outline, phoenix eye, uncut text & interlaced orange strands',
      quantity: () => 1,
      isMultiMaterial3mf: () => true,
    },
    {
      id: 'emblem_red',
      name: 'Hawthorne Emblem — Red (T2)',
      role: '2-layer Red wing & perpendicular/shifted interlaced orange strands w/ zero overlap',
      quantity: () => 1,
      isMultiMaterial3mf: () => true,
    },
    {
      id: 'emblem_orange',
      name: 'Hawthorne Emblem — Orange (T3)',
      role: 'Separate solid Orange phoenix body region for direct color/mix assignment in Bambu Studio',
      quantity: (c) => (c.interlacePattern === 'three-color-solid' ? 1 : 0),
      isMultiMaterial3mf: () => true,
    },
    {
      id: 'test_swatch_yellow',
      name: 'Test 1 Swatch — Yellow (T1)',
      role: 'Plate 1 calibration card (3 orange weave ratios + 3 Einstein Hat gap tests w/ 1/2/3 notches)',
      isTestCoupon: true,
      quantity: () => 1,
      isMultiMaterial3mf: () => true,
    },
    {
      id: 'test_swatch_red',
      name: 'Test 1 Swatch — Red (T2)',
      role: 'Paired Red weave & Hat gap layer for the Plate 1 face-down calibration swatch',
      isTestCoupon: true,
      quantity: () => 1,
      isMultiMaterial3mf: () => true,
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
      { label: `2 Layers (${specs.totalThicknessMm.toFixed(2)} mm) • 0.0 g Supports`, ok: true },
      { label: c.mirrorForBedFace ? 'Bed-Side Face Mirrored' : 'Direct Top-Up', ok: true },
      {
        label: c.einsteinSubdivisionEnabled
          ? `${c.hatTileSizeMm.toFixed(1)} mm Aperiodic Hat Tiles`
          : 'Continuous Sheet',
        ok: true,
      },
    ];
  },
  getPaletteColors: (c) => {
    const colors = computeDerivedSpecs(c).colors;
    return {
      rigidHex: colors.yellowHex,
      tpuHex: colors.redHex,
      secondaryHex: colors.redHex,
      accentHex: '#F97316',
    };
  },
  getAssemblyPlacements,
  getReferenceSolids,
  getBedJobs,
  getAssemblyPhases,
  computeBomReport: computeMaterialAndBomReport,
  bomCsvFilename: 'hawthorne_phoenix_einstein_bom.csv',
};
