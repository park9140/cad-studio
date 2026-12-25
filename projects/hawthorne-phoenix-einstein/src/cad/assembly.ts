import type {
  AssemblyPartPlacement,
  AssemblyPhaseInfo,
  BedJobSpec,
  ReferenceSolidBox,
} from '@cad-studio/cad-core';
import { computeDerivedSpecs, type HawthorneEinsteinConfig } from './params';
import type { PartId } from './parts';

/**
 * Assembly viewport placements (Three.js Y-up).
 * Parts are exported face-down on CAD Z = 0..2*layerHeight (mirrored along X when `mirrorForBedFace` is true).
 * In the Studio assembly view, rotate `[Math.PI / 2, 0, Math.PI]` and lift to `Y = 2 * layerHeight`
 * so the printed bed face points straight UP (+Y) reading forward upright ("HAWTHORNE ELEMENTARY").
 */
export function getAssemblyPlacements(
  config: HawthorneEinsteinConfig
): AssemblyPartPlacement<PartId>[] {
  const specs = computeDerivedSpecs(config);
  const totalH = config.layerHeightMm * 2;
  const swatchOffsetX = specs.designWidthMm * 0.5 + 68;

  // Flip printed bed-face upward when mirrored for bed-side viewing; otherwise stand Z-up flat
  const faceUpRot: [number, number, number] = config.mirrorForBedFace
    ? [Math.PI * 0.5, 0, Math.PI]
    : [-Math.PI * 0.5, 0, 0];
  const yLift = config.mirrorForBedFace ? totalH : 0;

  const isThreeColor = config.interlacePattern === 'three-color-solid';
  const placements: AssemblyPartPlacement<PartId>[] = [
    {
      key: 'emblem-yellow',
      partId: 'emblem_yellow',
      materialKey: 'rigid',
      position: [0, yLift, 0],
      rotation: faceUpRot,
      explodeOffset: [0, 0, 0],
      phaseStep: 2,
    },
    {
      key: 'emblem-red',
      partId: 'emblem_red',
      materialKey: 'secondary',
      position: [0, yLift, 0],
      rotation: faceUpRot,
      explodeOffset: [0, 8, 0],
      phaseStep: 3,
    },
  ];
  if (isThreeColor) {
    placements.push({
      key: 'emblem-orange',
      partId: 'emblem_orange',
      materialKey: 'accent',
      position: [0, yLift, 0],
      rotation: faceUpRot,
      explodeOffset: [0, 4, 0],
      phaseStep: 3,
    });
  }
  placements.push(
    {
      key: 'swatch-yellow',
      partId: 'test_swatch_yellow',
      materialKey: 'rigid',
      position: [swatchOffsetX, yLift, 0],
      rotation: faceUpRot,
      explodeOffset: [16, 0, 0],
      phaseStep: 1,
    },
    {
      key: 'swatch-red',
      partId: 'test_swatch_red',
      materialKey: 'secondary',
      position: [swatchOffsetX, yLift, 0],
      rotation: faceUpRot,
      explodeOffset: [16, 8, 0],
      phaseStep: 1,
    }
  );
  return placements;
}

export function getReferenceSolids(_config: HawthorneEinsteinConfig): ReferenceSolidBox[] {
  return [];
}

/**
 * Printer Bed jobs (CAD Z-up, flat on build plate Z = 0, face-down).
 */
export function getBedJobs(config: HawthorneEinsteinConfig): BedJobSpec<PartId>[] {
  const specs = computeDerivedSpecs(config);
  const bedHalf = specs.printer.bedXMm * 0.5;
  const bothFitSinglePlate =
    specs.designWidthMm + 24 <= specs.printer.bedXMm &&
    specs.designHeightMm + 48 <= specs.printer.bedYMm;

  const isThreeColor = config.interlacePattern === 'three-color-solid';
  const emblemPlacements: BedJobSpec<PartId>['placements'] = [
    { key: 'p2-em-y', partId: 'emblem_yellow', materialKey: 'rigid', position: [0, 0, 0] },
    { key: 'p2-em-r', partId: 'emblem_red', materialKey: 'secondary', position: [0, 0, 0] },
    ...(isThreeColor
      ? [{ key: 'p2-em-o', partId: 'emblem_orange' as PartId, materialKey: 'accent' as const, position: [0, 0, 0] as [number, number, number] }]
      : []),
  ];

  const jobs: BedJobSpec<PartId>[] = [
    {
      id: 'calibration-swatch',
      label: 'Plate 1: 2-Layer Orange Weave & Hat Gap Swatch (Face-Down)',
      showPrimeTower: true,
      placements: [
        { key: 'p1-sw-y', partId: 'test_swatch_yellow', materialKey: 'rigid', position: [0, 0, 0] },
        { key: 'p1-sw-r', partId: 'test_swatch_red', materialKey: 'secondary', position: [0, 0, 0] },
      ],
    },
    {
      id: 'full-emblem',
      label: `Plate 2: Hawthorne Phoenix (${(specs.designHeightMm / 25.4).toFixed(2)}" • ${config.einsteinSubdivisionEnabled ? `${config.hatTileSizeMm.toFixed(1)} mm Hats` : 'Continuous'})`,
      showPrimeTower: true,
      placements: emblemPlacements,
    },
  ];

  if (bothFitSinglePlate && bedHalf > 100) {
    jobs.push({
      id: 'combined-plate',
      label: 'Combined Plate: Emblem + Calibration Swatch',
      showPrimeTower: true,
      placements: [
        { key: 'pc-em-y', partId: 'emblem_yellow', materialKey: 'rigid', position: [0, 12, 0] },
        { key: 'pc-em-r', partId: 'emblem_red', materialKey: 'secondary', position: [0, 12, 0] },
        ...(isThreeColor
          ? [{ key: 'pc-em-o', partId: 'emblem_orange' as PartId, materialKey: 'accent' as const, position: [0, 12, 0] as [number, number, number] }]
          : []),
        { key: 'pc-sw-y', partId: 'test_swatch_yellow', materialKey: 'rigid', position: [0, -specs.designHeightMm * 0.5 - 16, 0] },
        { key: 'pc-sw-r', partId: 'test_swatch_red', materialKey: 'secondary', position: [0, -specs.designHeightMm * 0.5 - 16, 0] },
      ],
    });
  }

  return jobs;
}

export function getAssemblyPhases(config: HawthorneEinsteinConfig): AssemblyPhaseInfo[] {
  return [
    {
      step: 1,
      title: '1. Print 2-Layer Orange Weave & Hat Gap Swatch',
      shortLabel: 'Test Swatch',
      summary:
        'Print Plate 1 face-down in Yellow (T1) and Red (T2). Flip it over to inspect 1/2/3 notches for orange weave balance (36% / 48% / 60% Red) and tight P3C Einstein Hat tile gap separation (0.12 / 0.16 / 0.22 mm).',
      partsUsed: ['test_swatch_yellow', 'test_swatch_red'],
      fastenersUsed: 'Yellow + Red filament (0.0 g supports)',
      proTip: 'Match your preferred bed-side orange swatch & cleanest Hat gap notch in Step 1 before printing the full emblem.',
    },
    {
      step: 2,
      title: '2. Lay Yellow Weave, Wing, H & Lettering (T1)',
      shortLabel: 'Yellow T1',
      summary: `Yellow (T1) prints across 2 layers (${(config.layerHeightMm * 2).toFixed(2)} mm total) for the left wing, H border, eye, uncut lettering, and interlaced orange strands clipped to aperiodic ${config.hatTileSizeMm.toFixed(1)} mm Einstein Hat tiles.`,
      partsUsed: ['emblem_yellow'],
      fastenersUsed: 'T1 Yellow Filament',
      proTip: 'Use Arachne wall generator and a clean smooth or textured PEI sheet for razor-sharp bed-side lettering.',
    },
    {
      step: 3,
      title: '3. Interlace Red Weave Across Hat Tiles (T2)',
      shortLabel: 'Red T2 + Flip',
      summary: `Red (T2) interlocks directly alongside Yellow with zero overlap (${config.interlacePattern}) to form optical woven orange on Layer 1 & Layer 2, then lift off the bed and flip to reveal the finished mosaic.`,
      partsUsed: ['emblem_red'],
      fastenersUsed: 'T2 Red Filament',
      proTip: 'Drag the Explode slider to inspect Layer 1 & Layer 2 alignment between the interlaced Yellow and Red Einstein Hat tiles.',
    },
  ];
}
