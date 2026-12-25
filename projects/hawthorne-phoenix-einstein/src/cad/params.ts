import {
  findSwatchById,
  type ParameterSection,
  PRINTER_PROFILES,
  type PrinterProfileId,
  type PrinterProfileSpec,
} from '@cad-studio/cad-core';
import { ARTWORK_ASPECT } from './artworkVectors';

export type { PrinterProfileId, PrinterProfileSpec };
export { PRINTER_PROFILES };

export type InterlacePattern =
  | 'three-color-solid'
  | 'optical-z-stack'
  | 'cross-weave-90'
  | 'phase-shift-overlap'
  | 'layer1-stripes-solid-yellow'
  | 'layer1-stripes-solid-red';

export type SwatchTick3 = '1-tick' | '2-tick' | '3-tick' | 'custom';
export type LayerHeightPreset = 0.08 | 0.12 | 0.16 | 0.2 | 0.24;
export type PrintFilamentMaterial = 'PLA_SNAPSPEED' | 'PETG_HF';

export interface HawthorneEinsteinConfig {
  printerProfile: PrinterProfileId;
  // Step 1 calibration swatch indicators (affectsGeometry: false; drive numeric params via patch)
  orangeBalanceIndicator: SwatchTick3;
  hatGapIndicator: SwatchTick3;
  // Emblem scale & 2-layer face-down orientation
  designHeightMm: number;
  layerHeightMm: LayerHeightPreset;
  mirrorForBedFace: boolean;
  includeText: boolean;
  keepTextWhole: boolean;
  // Aperiodic Einstein Hat tiling (independent of designHeightMm)
  einsteinSubdivisionEnabled: boolean;
  hatTileSizeMm: number;
  tileGapMm: number;
  hatRotationDeg: number;
  collapseSmallTiles: boolean;
  minTileFillRatio: number;
  // Interlaced Orange (Yellow + Red optical weave)
  interlacePattern: InterlacePattern;
  interlaceStripeWidthMm: number;
  interlaceAngleDeg: number;
  redWeightRatio: number;
  // Filaments & swatches (non-geometric)
  filamentMaterial: PrintFilamentMaterial;
  yellowColorId: string;
  redColorId: string;
}

export const DEFAULT_CONFIG: HawthorneEinsteinConfig = {
  printerProfile: 'bambu-p3c',
  orangeBalanceIndicator: '1-tick',
  hatGapIndicator: '2-tick',
  designHeightMm: 127.0, // 5.00" exact — compact, razor-sharp with zero geometry stripes & tip collapse
  layerHeightMm: 0.08, // 2 × 0.08 mm = 0.16 mm total — Bambu Lab P3C 0.4 mm nozzle factory minimum
  mirrorForBedFace: true,
  includeText: true,
  keepTextWhole: true,
  einsteinSubdivisionEnabled: true,
  hatTileSizeMm: 6.0, // 6.0 mm independent Einstein Hat monotile size
  tileGapMm: 0.16, // Tightest verified P3C 0.4 mm clean-release gap
  hatRotationDeg: 0,
  collapseSmallTiles: true,
  minTileFillRatio: 0.65,
  interlacePattern: 'three-color-solid',
  interlaceStripeWidthMm: 0.5, // Used only when switching to a striped fallback pattern
  interlaceAngleDeg: 45,
  redWeightRatio: 0.3, // Subtle bed-side red boost ratio for striped fallback patterns
  filamentMaterial: 'PLA_SNAPSPEED',
  yellowColorId: 'pla-yellow',
  redColorId: 'pla-red',
};

export interface DerivedSpecs {
  printer: PrinterProfileSpec;
  designWidthMm: number;
  designHeightMm: number;
  totalThicknessMm: number;
  allPartsFitBed: boolean;
  approxHatCount: number;
  warnings: string[];
  colors: {
    yellowHex: string;
    yellowName: string;
    redHex: string;
    redName: string;
  };
}

export function computeDerivedSpecs(config: HawthorneEinsteinConfig): DerivedSpecs {
  const printer = PRINTER_PROFILES[config.printerProfile];
  const designHeightMm = config.designHeightMm;
  const designWidthMm = Number((designHeightMm * ARTWORK_ASPECT).toFixed(2));
  const totalThicknessMm = Number((config.layerHeightMm * 2).toFixed(2));
  const allPartsFitBed =
    designWidthMm <= printer.bedXMm - 16 && designHeightMm <= printer.bedYMm - 16;

  // Approximate filled logo area (~44% of bbox) divided by un-gapped Hat area (3.4641 * (tileSize/3)^2)
  const hatAreaMm2 = 3.4641 * Math.pow(Math.max(1.5, config.hatTileSizeMm) / 3.0, 2);
  const logoAreaApproxMm2 = designWidthMm * designHeightMm * 0.44;
  const approxHatCount = config.einsteinSubdivisionEnabled
    ? Math.max(1, Math.round(logoAreaApproxMm2 / hatAreaMm2))
    : 1;

  const warnings: string[] = [];
  if (!allPartsFitBed) {
    warnings.push(
      `Emblem (${designWidthMm.toFixed(1)} × ${designHeightMm.toFixed(1)} mm) exceeds ${printer.shortName} safe print area (${printer.bedXMm - 16} × ${printer.bedYMm - 16} mm).`
    );
  }
  if (config.einsteinSubdivisionEnabled && config.tileGapMm < 0.1) {
    warnings.push(
      `Gap (${config.tileGapMm.toFixed(2)} mm) is below Bambu Studio's default 0.098 mm fuse threshold (2 × 0.049 mm slice_closing_radius) — tiles will weld solid unless Slice gap closing radius is lowered to 0.01 mm.`
    );
  }
  if (config.einsteinSubdivisionEnabled && config.hatTileSizeMm <= 3.0 && config.tileGapMm > 0.3) {
    warnings.push(
      `At ${config.hatTileSizeMm.toFixed(1)} mm tile size, a ${config.tileGapMm.toFixed(2)} mm gap narrows Hat necks under 0.56 mm — consider a 0.2 mm nozzle or 0.12–0.22 mm gap.`
    );
  }
  if (
    config.interlacePattern !== 'three-color-solid' &&
    config.interlacePattern !== 'optical-z-stack' &&
    config.interlaceStripeWidthMm < 0.4
  ) {
    warnings.push(
      `Stripe width (${config.interlaceStripeWidthMm.toFixed(2)} mm) is below a standard 0.40 mm nozzle line width; Arachne wall generator or a 0.2 mm nozzle is recommended.`
    );
  }

  const ySw = findSwatchById(config.yellowColorId);
  const rSw = findSwatchById(config.redColorId);

  return {
    printer,
    designWidthMm,
    designHeightMm,
    totalThicknessMm,
    allPartsFitBed,
    approxHatCount,
    warnings,
    colors: {
      yellowHex: ySw?.hex ?? '#F4C032',
      yellowName: ySw?.name ?? 'Yellow',
      redHex: rSw?.hex ?? '#E72F1D',
      redName: rSw?.name ?? 'Red',
    },
  };
}

export const PARAMETER_SECTIONS: ReadonlyArray<ParameterSection<HawthorneEinsteinConfig>> = [
  {
    id: 'printer',
    title: 'Target Multi-Color Printer',
    fields: [{ kind: 'printer', key: 'printerProfile' }],
  },
  {
    id: 'calibration',
    title: 'Step 1 · Match Test Swatch Indicators (Plate 1)',
    fields: [
      {
        kind: 'segmented',
        key: 'orangeBalanceIndicator',
        label: 'Orange Weave Balance (Left 3 Squares · Top Notches)',
        affectsGeometry: false,
        vertical: true,
        options: [
          { value: '1-tick', label: '1 Notch — Pure Thin-Z Optical (0.08 mm Yellow L1 + Red L2 · Zero Stripes)', patch: { interlacePattern: 'optical-z-stack' } },
          { value: '2-tick', label: '2 Notches — Subtle Bed Boost (30% Red L1 + Solid Red L2)', patch: { interlacePattern: 'layer1-stripes-solid-red', redWeightRatio: 0.3 } },
          { value: '3-tick', label: '3 Notches — Deep Fiery Orange (48% Red L1 + Solid Red L2)', patch: { interlacePattern: 'layer1-stripes-solid-red', redWeightRatio: 0.48 } },
          { value: 'custom', label: 'Custom Pattern / Ratio...' },
        ],
        note: 'Print Plate 1 face-down and inspect the bed side of the 3 squares under room light. 1 notch tests pure zero-stripe thin-Z optical transmission (0.08 mm Yellow L1 over solid Red L2); 2 and 3 notches add red bed-side stripes in case an opaque Matte Yellow needs extra warmth.',
      },
      {
        kind: 'slider',
        key: 'redWeightRatio',
        label: 'Custom Red Stripe Area Share',
        min: 0.2,
        max: 0.8,
        step: 0.02,
        unit: '',
        formatValue: (v) => `${Math.round(v * 100)}% Red / ${Math.round((1 - v) * 100)}% Yellow`,
        visibleWhen: (c) =>
          c.orangeBalanceIndicator === 'custom' &&
          c.interlacePattern !== 'three-color-solid' &&
          c.interlacePattern !== 'optical-z-stack',
      },
      {
        kind: 'segmented',
        key: 'hatGapIndicator',
        label: 'Einstein Hat Through-Gap (Right 3 Patches · Top Notches)',
        affectsGeometry: false,
        vertical: true,
        visibleWhen: (c) => c.einsteinSubdivisionEnabled,
        options: [
          { value: '1-tick', label: '1 Notch — 0.12 mm (Ultra-Tight Hairline)', patch: { tileGapMm: 0.12 } },
          { value: '2-tick', label: '2 Notches — 0.16 mm (P3C Tightest Clean Release)', patch: { tileGapMm: 0.16 } },
          { value: '3-tick', label: '3 Notches — 0.22 mm (Forgiving Zero-Stick)', patch: { tileGapMm: 0.22 } },
          { value: 'custom', label: 'Custom Tile Gap...' },
        ],
        note: 'Verified P3C slicer settings: Wall generator = Arachne, Initial layer width = 0.42 mm, Elephant foot compensation = 0.08–0.10 mm (factory P3C 0.18 mm adds +0.36 mm to L1 gap), Slice gap closing radius = 0.01 mm (factory 0.049 mm welds gaps < 0.098 mm).',
      },
      {
        kind: 'slider',
        key: 'tileGapMm',
        label: 'Custom Einstein Hat Separation Gap',
        min: 0.1,
        max: 0.6,
        step: 0.02,
        unit: 'mm',
        visibleWhen: (c) => c.einsteinSubdivisionEnabled && c.hatGapIndicator === 'custom',
      },
    ],
  },
  {
    id: 'emblem',
    title: 'Emblem Scale & 2-Layer Bed-Face Setup',
    fields: [
      {
        kind: 'slider',
        key: 'designHeightMm',
        label: 'Design Height on Bed (Independent of Tile Size)',
        min: 50.8,
        max: 240.0,
        step: 2.54,
        unit: 'mm',
        formatValue: (v) => `${v.toFixed(1)} mm (${(v / 25.4).toFixed(2)}")`,
        note: 'Changes overall artwork size on the build plate without scaling the Einstein Hat monotiles.',
      },
      {
        kind: 'segmented',
        key: 'layerHeightMm',
        label: 'Layer Height (Always 2 Layers Total)',
        options: [
          { value: 0.08, label: '0.08 mm (0.16 Total · Thinnest P3C)' },
          { value: 0.12, label: '0.12 mm (0.24 Total)' },
          { value: 0.16, label: '0.16 mm (0.32 Total)' },
          { value: 0.2, label: '0.20 mm (0.40 Total)' },
          { value: 0.24, label: '0.24 mm (0.48 Total)' },
        ],
      },
      {
        kind: 'toggle',
        key: 'mirrorForBedFace',
        label: 'Mirror X for Bed-Side Viewing Face',
        note: 'Keeps "HAWTHORNE ELEMENTARY", "H", and "RISE UP" reading forward when flipped off the smooth/textured build plate.',
      },
      {
        kind: 'toggle',
        key: 'includeText',
        label: 'Include "HAWTHORNE ELEMENTARY" & "RISE UP" Text',
      },
      {
        kind: 'toggle',
        key: 'keepTextWhole',
        label: 'Keep Thin Lettering Whole (Skip Tile Cuts on Text)',
        visibleWhen: (c) => c.includeText,
        note: 'Protects narrow letter strokes from being sliced into tiny disconnected specks while tiling the phoenix & H emblem.',
      },
      {
        kind: 'summary',
        id: 'emblem-summary',
        renderLines: (c) => {
          const s = computeDerivedSpecs(c);
          return [
            `Emblem Footprint: ${s.designWidthMm.toFixed(1)} × ${s.designHeightMm.toFixed(1)} × ${s.totalThicknessMm.toFixed(2)} mm (${(s.designHeightMm / 25.4).toFixed(2)}" tall)`,
            `Layers: 2 × ${c.layerHeightMm.toFixed(2)} mm (${c.mirrorForBedFace ? 'Bed-Face Mirrored' : 'Direct Top-Up'})`,
            `Einstein Hat Size: ${c.einsteinSubdivisionEnabled ? `${c.hatTileSizeMm.toFixed(1)} mm tiles • ${c.tileGapMm.toFixed(2)} mm gap${c.collapseSmallTiles ? ' • Adaptive Tip Collapse' : ''} (~${s.approxHatCount} tiles)` : 'Disabled (Continuous Sheet)'}`,
            `P3C Slicer Check: Arachne • 0.42 mm L1 width • 0.08–0.10 mm elephant foot • 0.01 mm closing radius`,
          ];
        },
      },
    ],
  },
  {
    id: 'einstein-tiling',
    title: 'Aperiodic Einstein Hat Tile Subdivision',
    fields: [
      {
        kind: 'toggle',
        key: 'einsteinSubdivisionEnabled',
        label: 'Subdivide Print into Interlocking Einstein Hat Tiles',
      },
      {
        kind: 'slider',
        key: 'hatTileSizeMm',
        label: 'Einstein Hat Tile Width (Independent of Emblem)',
        min: 2.5,
        max: 24.0,
        step: 0.5,
        unit: 'mm',
        visibleWhen: (c) => c.einsteinSubdivisionEnabled,
        note: 'True aperiodic "Hat" polykite monotile generated via Smith–Myers–Kaplan–Goodman-Strauss H/T/P/F substitution rules.',
      },
      {
        kind: 'slider',
        key: 'hatRotationDeg',
        label: 'Hat Lattice Rotation',
        min: 0,
        max: 60,
        step: 5,
        unit: '°',
        visibleWhen: (c) => c.einsteinSubdivisionEnabled,
      },
      {
        kind: 'toggle',
        key: 'collapseSmallTiles',
        label: 'Collapse Small Tips & Thin Borders into Single Solids',
        visibleWhen: (c) => c.einsteinSubdivisionEnabled,
        note: 'Merges clipped feather tips, narrow tail feathers, and thin H borders before cutting Hat seams so smaller sizes render cleanly without tiny crumbs.',
      },
      {
        kind: 'slider',
        key: 'minTileFillRatio',
        label: 'Minimum Complete Hat Fill Before Collapsing',
        min: 0.3,
        max: 0.85,
        step: 0.05,
        unit: '',
        formatValue: (v) => `${Math.round(v * 100)}% of full Hat`,
        visibleWhen: (c) => c.einsteinSubdivisionEnabled && c.collapseSmallTiles,
        note: 'Tiles clipped below this fraction of a full Einstein Hat (or narrower than printable wall thickness) fuse into neighboring solids.',
      },
    ],
  },
  {
    id: 'interlace',
    title: 'Interlaced Orange Weave (Red + Yellow)',
    fields: [
      {
        kind: 'segmented',
        key: 'interlacePattern',
        label: '2-Layer Optical Color Mixing Mode',
        vertical: true,
        options: [
          { value: 'three-color-solid', label: '3-Color Split Model (Yellow / Red / Orange — Choose Mixing in Bambu Studio)' },
          { value: 'optical-z-stack', label: 'Thin-Z Optical Stack (Solid Yellow L1 + Solid Red L2 · No Stripes)' },
          { value: 'cross-weave-90', label: '90° Cross-Weave (L1 & L2 Perpendicular)' },
          { value: 'phase-shift-overlap', label: 'Phase-Shifted Overlap (Parallel Lock)' },
          { value: 'layer1-stripes-solid-yellow', label: 'L1 Stripes + Solid Yellow L2 Backing' },
          { value: 'layer1-stripes-solid-red', label: 'L1 Stripes + Solid Red L2 Backing' },
        ],
        note: '3-Color Split Model emits one unified manifold object with 3 separate selectable color regions (Yellow, Red, Orange) so you can assign filaments or Bambu Mixed Filaments directly inside Bambu Studio.',
      },
      {
        kind: 'slider',
        key: 'interlaceStripeWidthMm',
        label: 'Nominal Stripe Width',
        min: 0.35,
        max: 1.2,
        step: 0.05,
        unit: 'mm',
        visibleWhen: (c) =>
          c.interlacePattern !== 'three-color-solid' && c.interlacePattern !== 'optical-z-stack',
        note: 'Pitch = 2 × stripe width. Values >= 0.40 mm slice reliably with a standard 0.4 mm nozzle and Arachne walls.',
      },
      {
        kind: 'slider',
        key: 'interlaceAngleDeg',
        label: 'Primary Stripe Angle',
        min: 0,
        max: 90,
        step: 15,
        unit: '°',
        visibleWhen: (c) =>
          c.interlacePattern !== 'three-color-solid' && c.interlacePattern !== 'optical-z-stack',
      },
    ],
  },
  {
    id: 'materials',
    title: '2-Color Filaments (Yellow T1 + Red T2)',
    fields: [
      {
        kind: 'segmented',
        key: 'filamentMaterial',
        label: 'Filament Family',
        affectsGeometry: false,
        options: [
          { value: 'PLA_SNAPSPEED', label: 'PLA Basic / Matte', patch: { yellowColorId: 'pla-yellow', redColorId: 'pla-red' } },
          { value: 'PETG_HF', label: 'PETG HF', patch: { redColorId: 'petg-red' } },
        ],
      },
      {
        kind: 'swatch',
        key: 'yellowColorId',
        label: 'T1 · Yellow Filament',
        family: () => 'PLA_SNAPSPEED',
      },
      {
        kind: 'swatch',
        key: 'redColorId',
        label: 'T2 · Red Filament',
        family: (c) => c.filamentMaterial,
      },
    ],
  },
];
