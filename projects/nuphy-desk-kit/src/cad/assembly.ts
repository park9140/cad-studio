import type {
  AssemblyPartPlacement,
  AssemblyPhaseInfo,
  BedJobSpec,
  ReferenceSolidBox,
} from '@cad-studio/cad-core';
import {
  computeDerivedSpecs,
  type FlatDeckPartId,
  getFlatDeckLiftMm,
  hasVeneerPockets,
  type NuphyDeskKitConfig,
  TRAY_LAYOUT_CONSTANTS,
} from './params';
import type { PartId } from './parts';

export function getReferenceSolids(config: NuphyDeskKitConfig): ReferenceSolidBox[] {
  const specs = computeDerivedSpecs(config);
  const xStart = -specs.totalTrayWidthMm * 0.5;
  const zOriginY = -specs.totalTrayDepthMm * 0.5;
  const cradleX = xStart + specs.totalTrayWidthMm + 95;

  return [
    {
      key: 'wall-strip',
      size: [140, 140, 12],
      position: [cradleX, 60, zOriginY - 38],
      colorHex: '#1e293b',
      opacity: 0.85,
    },
  ];
}

export function getAssemblyPlacements(
  config: NuphyDeskKitConfig
): AssemblyPartPlacement<PartId>[] {
  const specs = computeDerivedSpecs(config);
  const L = TRAY_LAYOUT_CONSTANTS;
  const x0 = -specs.totalTrayWidthMm * 0.5;
  const zRearRef = specs.totalTrayDepthMm * 0.5;

  const xLeftCap = x0;
  const xKbLeft = x0 + L.leftCapWidthMm;
  const xKbRight = xKbLeft + specs.kbLeftPartWidthMm;
  const xMouseDeck = xKbRight + specs.kbRightPartWidthMm;

  const rotFlat: [number, number, number] = [-Math.PI * 0.5, 0, 0];
  const isFlatDeck = config.flatDeckPrintMode === 'flat-deck-supports';
  const alpha = specs.kbSlopeRad;
  const flatDeckPose = (
    xPart: number,
    partId: FlatDeckPartId
  ): { position: [number, number, number]; rotation: [number, number, number] } => {
    if (!isFlatDeck) {
      return { position: [xPart, 0, zRearRef], rotation: rotFlat };
    }
    const zLift = getFlatDeckLiftMm(config, partId);
    return {
      position: [xPart, -zLift * Math.cos(alpha), zRearRef - zLift * Math.sin(alpha)],
      rotation: [-Math.PI * 0.5 + alpha, 0, 0],
    };
  };

  const leftCapPose = flatDeckPose(xLeftCap, 'tray_left_cap');
  const kbLeftFrontPose = flatDeckPose(xKbLeft, 'tray_kb_left_front');
  const kbRightFrontPose = flatDeckPose(xKbRight, 'tray_kb_right_front');
  const mouseDeckPose = flatDeckPose(xMouseDeck, 'tray_mouse_deck');

  const cradleX = x0 + specs.totalTrayWidthMm + 95;
  const wallFrontZ = -specs.totalTrayDepthMm * 0.5 - 32;
  // Maps B-Rep (x, y, z) -> Three.js (-x, z, +y) so cradle stands upright against wallFrontZ facing +Z
  const rotWallUpright: [number, number, number] = [-Math.PI * 0.5, 0, Math.PI];

  const placements: AssemblyPartPlacement<PartId>[] = [
    {
      key: 'tray-left-cap',
      partId: 'tray_left_cap',
      materialKey: 'rigid',
      position: leftCapPose.position,
      rotation: leftCapPose.rotation,
      explodeOffset: [-48, 0, 0],
      phaseStep: 4,
      mountOffset: [-42, 0, 0],
    },
    {
      key: 'tray-kb-left-front',
      partId: 'tray_kb_left_front',
      materialKey: 'rigid',
      position: kbLeftFrontPose.position,
      rotation: kbLeftFrontPose.rotation,
      explodeOffset: [-22, 0, 12],
      phaseStep: 2,
    },
    {
      key: 'tray-kb-left-rear',
      partId: 'tray_kb_left_rear',
      materialKey: 'rigid',
      position: [xKbLeft, 0, -zRearRef],
      rotation: [0, 0, 0],
      explodeOffset: [-22, 0, -14],
      phaseStep: 2,
    },
    {
      key: 'tray-kb-right-front',
      partId: 'tray_kb_right_front',
      materialKey: 'rigid',
      position: kbRightFrontPose.position,
      rotation: kbRightFrontPose.rotation,
      explodeOffset: [10, 0, 12],
      phaseStep: 2,
      mountOffset: [18, 0, 0],
    },
    {
      key: 'tray-kb-right-rear',
      partId: 'tray_kb_right_rear',
      materialKey: 'rigid',
      position: [xKbRight, 0, -zRearRef],
      rotation: [0, 0, 0],
      explodeOffset: [10, 0, -14],
      phaseStep: 2,
      mountOffset: [18, 0, 0],
    },
    {
      key: 'tray-mouse-deck',
      partId: 'tray_mouse_deck',
      materialKey: 'rigid',
      position: mouseDeckPose.position,
      rotation: mouseDeckPose.rotation,
      explodeOffset: [42, 0, 0],
      phaseStep: 2,
      mountOffset: [34, 0, 0],
    },
    {
      key: 'mouse-cradle',
      partId: 'mouse_wall_cradle',
      materialKey: 'rigid',
      position: [cradleX, 15, wallFrontZ],
      rotation: rotWallUpright,
      explodeOffset: [75, 22, 0],
      phaseStep: 5,
      mountOffset: [0, 0, 28],
    },
    {
      key: 'test-kb-fit-frame',
      partId: 'test_kb_fit_frame',
      materialKey: 'secondary',
      position: [x0 - 140, 0, zRearRef - 10],
      rotation: rotFlat,
      explodeOffset: [-45, 0, 0],
      phaseStep: 1,
    },
    {
      key: 'test-kb-mid-profile',
      partId: 'test_kb_mid_profile',
      materialKey: 'secondary',
      position: [x0 - 185, 0, zRearRef],
      rotation: rotFlat,
      explodeOffset: [-55, 0, 0],
      phaseStep: 1,
    },
    {
      key: 'test-mouse-butt-gauge',
      partId: 'test_mouse_butt_gauge',
      materialKey: 'secondary',
      position: [x0 - 55, 0, zRearRef - 155],
      rotation: rotFlat,
      explodeOffset: [-30, 0, -25],
      phaseStep: 1,
    },
    {
      key: 'test-locating-male',
      partId: 'test_locating_male',
      materialKey: 'secondary',
      position: [x0 - 95, 0, zRearRef - 24],
      rotation: rotFlat,
      explodeOffset: [-34, 0, 12],
      phaseStep: 1,
    },
    {
      key: 'test-locating-female',
      partId: 'test_locating_female',
      materialKey: 'secondary',
      position: [x0 - 74, 0, zRearRef - 24],
      rotation: rotFlat,
      explodeOffset: [-26, 0, 12],
      phaseStep: 1,
    },
    {
      key: 'test-m2-fixture',
      partId: 'test_m2_screw_fixture',
      materialKey: 'secondary',
      position: [x0 - 130, 0, zRearRef - 115],
      rotation: rotFlat,
      explodeOffset: [-30, 0, -12],
      phaseStep: 1,
    },
  ];

  if (config.includeCradleTpuPad) {
    placements.push({
      key: 'mouse-cradle-tpu-pad',
      partId: 'mouse_cradle_tpu_pad',
      materialKey: 'tpu',
      position: [cradleX, 15 + 4.6, wallFrontZ + 12.4],
      rotation: rotWallUpright,
      explodeOffset: [75, 42, 0],
      phaseStep: 5,
      mountOffset: [0, 32, 0],
    });
  }

  if (config.includeTrayTpuFeet) {
    const footSpecs: Array<[string, number, number, number]> = [
      ['foot-fl', xKbLeft + 24.0, 28.0, -32],
      ['foot-rl', xLeftCap + 8.4, 160.0, -48],
      ['foot-fc', xKbRight + specs.kbRightPartWidthMm - 28.0, 28.0, 10],
      ['foot-rc', xMouseDeck + 28.0, specs.totalTrayDepthMm - 28.0, 42],
      ['foot-fr', xMouseDeck + specs.mouseDeckPartWidthMm - 20.0, 32.0, 42],
      ['foot-rr', xMouseDeck + specs.mouseDeckPartWidthMm - 20.0, specs.totalTrayDepthMm - 32.0, 42],
    ];
    for (const [key, fx, fyCad, expX] of footSpecs) {
      placements.push({
        key,
        partId: 'tray_tpu_foot',
        materialKey: 'tpu',
        position: [fx, -2.2, zRearRef - fyCad],
        rotation: rotFlat,
        explodeOffset: [expX, -24, 0],
        phaseStep: 2,
        mountOffset: [0, -22, 0],
      });
    }
  }

  return placements;
}

export function getBedJobs(config: NuphyDeskKitConfig): BedJobSpec<PartId>[] {
  const specs = computeDerivedSpecs(config);
  const halfY = specs.totalTrayDepthMm * 0.5;

  return [
    {
      id: 'validation-prints',
      label: 'Plate 1: Compact 6× Validation Gauges (Incl. Locating Pair & Mid-KB)',
      placements: [
        { key: 'p1-kb-mid', partId: 'test_kb_mid_profile', materialKey: 'secondary', position: [-112, -101.6, 0] },
        { key: 'p1-kb', partId: 'test_kb_fit_frame', materialKey: 'secondary', position: [-68, -70, 0] },
        { key: 'p1-mouse', partId: 'test_mouse_butt_gauge', materialKey: 'secondary', position: [26, 20, 0] },
        { key: 'p1-loc-male', partId: 'test_locating_male', materialKey: 'secondary', position: [-20, -24, 0] },
        { key: 'p1-loc-female', partId: 'test_locating_female', materialKey: 'secondary', position: [76, -32, 0] },
        { key: 'p1-m2', partId: 'test_m2_screw_fixture', materialKey: 'secondary', position: [-32, -72, 0] },
      ],
    },
    {
      id: 'kb-bay-1plate',
      label: 'Plate 2: Complete Keyboard Bay (5 Parts on 1 Plate)',
      placements: [
        {
          key: 'p2-cap',
          partId: 'tray_left_cap',
          materialKey: 'rigid',
          position: [-98.0, -101.6, 0],
        },
        {
          key: 'p2-kb-left-front',
          partId: 'tray_kb_left_front',
          materialKey: 'rigid',
          position: [-72.0, -119.0, 0],
        },
        {
          key: 'p2-kb-right-front',
          partId: 'tray_kb_right_front',
          materialKey: 'rigid',
          position: [-72.0, -34.0, 0],
        },
        {
          key: 'p2-kb-left-rear',
          partId: 'tray_kb_left_rear',
          materialKey: 'rigid',
          position: [-72.0, 51.0, 0],
        },
        {
          key: 'p2-kb-right-rear',
          partId: 'tray_kb_right_rear',
          materialKey: 'rigid',
          position: [-72.0, 89.0, 0],
        },
      ],
    },
    {
      id: 'mouse-deck-1pc',
      label: `Plate 3: 1-Piece 4:3 Mouse Deck (${specs.mouseDeckPartWidthMm.toFixed(0)}×${specs.totalTrayDepthMm.toFixed(0)} mm)`,
      placements: [
        {
          key: 'p3-mouse-deck',
          partId: 'tray_mouse_deck',
          materialKey: 'rigid',
          position: [-specs.mouseDeckPartWidthMm * 0.5, -halfY, 0],
        },
      ],
    },
    {
      id: 'cradle',
      label: 'Plate 4: HyperX Mouse Cradle + TPU Liner & 6× Base Feet',
      placements: [
        {
          key: 'p4-cradle',
          partId: 'mouse_wall_cradle',
          materialKey: 'rigid',
          position: [0, -45, 0],
        },
        ...(config.includeCradleTpuPad
          ? [
              {
                key: 'p4-tpu',
                partId: 'mouse_cradle_tpu_pad' as PartId,
                materialKey: 'tpu' as const,
                position: [0, 32, 0] as [number, number, number],
              },
            ]
          : []),
        ...(config.includeTrayTpuFeet
          ? [-50, -30, -10, 10, 30, 50].map((fx, i) => ({
              key: `p4-foot-${i + 1}`,
              partId: 'tray_tpu_foot' as PartId,
              materialKey: 'tpu' as const,
              position: [fx, 76, 0] as [number, number, number],
            }))
          : []),
      ],
      showPrimeTower: config.includeCradleTpuPad || config.includeTrayTpuFeet,
    },
  ];
}

export function getAssemblyPhases(config: NuphyDeskKitConfig): AssemblyPhaseInfo[] {
  const specs = computeDerivedSpecs(config);
  return [
    {
      step: 1,
      title: '1. Print All 6 Minimal-Material Fit Gauges',
      shortLabel: '6 Fit Gauges',
      summary:
        'Print the shaved validation plate in true production orientation: test_kb_mid_profile (14 mm wrap-over cross-section), test_kb_fit_frame (air75 depth & R3.4 corner), test_mouse_butt_gauge (Pulsefire rear curve), test_locating_male + test_locating_female (45° locating pyramid plug + 4-tick 0.00/0.05/0.10/0.15 mm socket bar) & test_m2_screw_fixture (3-tick M3 nut, 3-tick countersink, #8 cabinet & 3-tick TPU bar).',
      partsUsed: [
        'test_kb_mid_profile',
        'test_kb_fit_frame',
        'test_mouse_butt_gauge',
        'test_locating_male',
        'test_locating_female',
        'test_m2_screw_fixture',
      ],
      fastenersUsed: 'Test-fit real keyboard & mouse + printed 45° locating pair + M3×16 & M3 nut + cabinet screw + TPU foot',
      proTip: 'Every feature prints in its exact tray/cradle orientation so tolerances match production 1:1 with ~70% less waste filament.',
    },
    {
      step: 2,
      title: '2. Mate Locating Seams, Bolt M3×16 & Fit TPU Feet',
      shortLabel: 'Locate + Bolt',
      summary: `Print all vaulted tray pieces with 0.0 g supports & 0 print pauses (max ${specs.maxSinglePartXMm.toFixed(0)}×${specs.maxSinglePartYMm.toFixed(0)} mm). Snap the integrated 45° pyramidal locating bosses cleanly into their mating sockets, drop captive M3 hex nuts into pockets, tighten 6× M3×16 bolts, and press-fit 6× TPU feet.`,
      partsUsed: [
        'tray_kb_left_front',
        'tray_kb_left_rear',
        'tray_kb_right_front',
        'tray_kb_right_rear',
        'tray_mouse_deck',
        ...(config.includeTrayTpuFeet ? ['6× tray_tpu_foot'] : []),
      ],
      fastenersUsed: '6× M3×16 ISO 10642 flat-head bolts + 6× captive M3 hex nuts (0 pauses)',
      proTip: 'Drive Seams 2 & 3 rear M3×16 bolts from inside the open rear keyboard wall BEFORE sliding in the NuPhy Air75 V2.',
    },
    hasVeneerPockets(config)
      ? {
          step: 3,
          title: '3. Laser & Glue Glowforge Hardwood Veneer',
          shortLabel: 'Veneer Inlay',
          summary:
            config.veneerLayout === 'strip-135mm'
              ? `Cut the ${config.laserKerfMm.toFixed(2)} mm kerf-compensated Strip 1–3 Glowforge SVGs (${config.veneerStripWidthMm.toFixed(0)} × ${config.veneerStripLengthMm.toFixed(1)} mm max stock: 2× mouse planks + 2× wrist halves) and butt-joint flush into the ${specs.veneerPocketDepthMm.toFixed(2)} mm recessed wrist rest & 4:3 mousing pockets.`
              : `Cut the ${config.laserKerfMm.toFixed(2)} mm kerf-compensated Glowforge SVG (${config.veneerLayout}) and glue/press into the ${specs.veneerPocketDepthMm.toFixed(2)} mm recessed wrist rest & 4:3 mousing pockets.`,
          partsUsed:
            config.veneerLayout === 'strip-135mm'
              ? ['Strip 1–3 Glowforge 135×304.8 mm veneer cuts', 'Wood glue / 3M 467MP']
              : ['Glowforge hardwood veneer cutout(s)', 'Wood glue / 3M 467MP'],
          fastenersUsed: 'Adhesive lamination inside R10 pocket (butt-joined seams)',
          proTip: 'Pre-finish & align bookmatched butt seams with blue painter tape before pressing onto PSA backing.',
        }
      : {
          step: 3,
          title: '3. Peel Away Built-In Flat-Deck Supports',
          shortLabel: 'Peel Supports',
          summary:
            'Snap off the rib-aligned 0.84 mm breakaway support fins along the 6 mm perforation teeth on the underside of tray_left_cap, front wrist halves, and tray_mouse_deck, leaving a seamless dead-flat top deck with zero stair-stepping.',
          partsUsed: ['tray_left_cap', 'tray_kb_left_front', 'tray_kb_right_front', 'tray_mouse_deck'],
          fastenersUsed: 'None — flush-snap peel-away fins along underside ribs',
          proTip: 'Flex each fin sideways with flush cutters or needle-nose pliers along the 6 mm snap teeth to leave clean domed ribs.',
        },
    {
      step: 4,
      title: '4. Slide In NuPhy Air75 V2 & Lock Left Cap',
      shortLabel: 'Slide NuPhy',
      summary:
        'Slide the NuPhy Air75 V2 in from the open left channel so the wrist rest & mouse surface sit 1/16" above its aluminum deck while keycaps rise proudly above, R3.4 mm bezels tuck under 45° retaining lips; slide on slim 12.5 mm tray_left_cap and drive 3× M3×16 bolts into captive M3 nuts.',
      partsUsed: ['NuPhy Air75 V2', 'tray_left_cap'],
      fastenersUsed: '3× M3×16 ISO 10642 flat-head bolts + 3× captive M3 hex nuts',
      proTip: 'Enclosed 45°-haunched rear windows expose far-left USB-C & right Win/Mac toggles while the integrated upper brow & locating pyramid keep the top rail rigid.',
    },
    {
      step: 5,
      title: '5. Mount HyperX Pulsefire Haste 2 Wall Cradle',
      shortLabel: 'Mouse Cradle',
      summary:
        'Anchor mouse_wall_cradle using 2× cabinet flat-base domed-top wood screws at Z=50/84 mm above the sculpted cup; the Pulsefire Haste 2 settles cleanly up under its curved rear hump inside the contoured cradle.',
      partsUsed: [
        'mouse_wall_cradle',
        ...(config.includeCradleTpuPad ? ['mouse_cradle_tpu_pad'] : []),
      ],
      fastenersUsed: '2× #8 Cabinet flat-base domed-top wood screws',
      proTip: 'Sculpted cradle sides & rear-curve pocket sweep <= 45° for 0.0 g supports while holding the mouse steady one-handed.',
    },
  ];
}
