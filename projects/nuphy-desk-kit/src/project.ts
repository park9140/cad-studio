import type { DeclarativeCadProject } from '@cad-studio/cad-core';
import prebuiltDefaultMeshesUrl from './assets/prebuilt-default-meshes.bfm?url';
import {
  getAssemblyPhases,
  getAssemblyPlacements,
  getBedJobs,
  getReferenceSolids,
} from './cad/assembly';
import { buildNuphyDeskReferenceScene } from './cad/referenceModels';
import { computeMaterialAndBomReport } from './cad/bom';
import { cadClient } from './cad/cadClient';
import {
  computeDerivedSpecs,
  DEFAULT_CONFIG,
  hasVeneerPockets,
  type NuphyDeskKitConfig,
  PARAMETER_SECTIONS,
} from './cad/params';
import type { PartId } from './cad/parts';
import {
  buildGlowforgeAllCutSvg,
  buildGlowforgeVeneerStripSvgs,
  buildGlowforgeVeneerSvg,
  getVeneerSvgSummary,
} from './cad/veneerSvg';

export const PROJECT: DeclarativeCadProject<NuphyDeskKitConfig, PartId> = {
  id: 'nuphy-desk-kit',
  title: 'NuPhy Air75 V2 Tray & Pulsefire Cradle',
  getSubtitle: (c) => {
    const s = computeDerivedSpecs(c);
    const mouseLabel = hasVeneerPockets(c) ? '4:3 Veneer Mouse Area' : '4:3 Mouse Area';
    return `Flush NuPhy Air75 V2 + ${mouseLabel} (${s.totalTrayWidthMm.toFixed(0)}×${s.totalTrayDepthMm.toFixed(0)} mm) • HyperX Pulsefire Haste 2 Wall Cradle`;
  },
  defaultConfig: DEFAULT_CONFIG,
  parameterSections: PARAMETER_SECTIONS,
  parts: [
    {
      id: 'test_kb_fit_frame',
      name: 'Test 1: NuPhy Air75 V2 Skeleton Corner Slice',
      role: 'Shaved 1:1 right-end corner gauge w/ relieved middle spine checking bay depth, R3.4 mm corner & flush deck in Z-up print axis',
      isTestCoupon: true,
      quantity: () => 1,
    },
    {
      id: 'test_kb_mid_profile',
      name: 'Test 5: Full Mid-Keyboard Wrap-Over Profile',
      role: '14 mm full-depth cross-section (wrist rest, front lip, 1 mm floor & tight-to-deck rear C-overhang) printing flat on its side to wrap directly over the NuPhy Air75 V2',
      isTestCoupon: true,
      quantity: () => 1,
    },
    {
      id: 'test_mouse_butt_gauge',
      name: 'Test 2: Pulsefire Haste 2 Thin Rear-Curve Gauge',
      role: 'Minimal 3.2 mm shell gauge printed upright matching wall-cradle curve & angle w/ open bottom inspection slot',
      isTestCoupon: true,
      quantity: () => 1,
    },
    {
      id: 'test_locating_male',
      name: 'Test 3A: 45° Locating Pyramid Male Plug',
      role: 'Orientation-matched 1:1 Front locating boss gauge (14×16×14.5 mm) printing flat on Z=0 to test flush seam engagement',
      isTestCoupon: true,
      quantity: () => 1,
    },
    {
      id: 'test_locating_female',
      name: 'Test 3B: 4-Tick Locating Socket Bar (0.00 / 0.05 / 0.10 / 0.15 mm)',
      role: 'Orientation-matched 4-tick 45° locating socket bar (12×64×14.5 mm, 1/2/3/4 top ticks) matching Step 1 fit selector',
      isTestCoupon: true,
      quantity: () => 1,
    },
    {
      id: 'test_m2_screw_fixture',
      name: 'Test 4: 3-Tick M3 Nut, Countersink, #8 Cabinet & 3-Tick TPU Bar',
      role: 'Shaved calibration bar w/ 3-tick M3 hex nut slots (5.65/5.80/5.95 mm), 3-tick M3 countersinks (3.25/3.40/3.55 mm), #8 cabinet seat & 3-tick Z=0 TPU sockets (6.2/6.4/6.6 mm)',
      isTestCoupon: true,
      quantity: () => 1,
    },
    {
      id: 'tray_left_cap',
      name: 'Tray Left Retaining End Cap (12.5 mm Slim)',
      role: 'Slim 12.5 mm R14 rounded cap w/ 1/8" vertical rim & 60° floating taper clear of keyboard bay + 3× M3×16 bolts',
      quantity: () => 1,
    },
    {
      id: 'tray_kb_left_front',
      name: 'Keyboard Bay Left Front + Wrist Rest',
      role: 'Co-planar domed-rib wrist rest + front keyboard ledge w/ integrated 45° locating pyramids & captive M3 nut slots',
      quantity: () => 1,
    },
    {
      id: 'tray_kb_left_rear',
      name: 'Keyboard Bay Left Rear Wall (USB-C Window)',
      role: 'Rear retaining rail w/ enclosed 45°-haunched USB-C window, printed 45° locating features & captive M3 nuts',
      quantity: () => 1,
    },
    {
      id: 'tray_kb_right_front',
      name: 'Keyboard Bay Right Front + Wrist Rest',
      role: 'Co-planar domed-rib wrist rest, front bezel stop, printed 45° locating bosses, captive M3 nuts & TPU foot',
      quantity: () => 1,
    },
    {
      id: 'tray_kb_right_rear',
      name: 'Keyboard Bay Right Rear C-Channel Rail (Switches)',
      role: 'Prints back-face down w/ C-legs up (0 g supports) — 5 mm tight C-lip, 45 mm toggle window & 45° locating features',
      quantity: () => 1,
    },
    {
      id: 'tray_mouse_deck',
      name: '1-Piece 4:3 Mousing Deck (Domed-Ribbed)',
      role: 'Monolithic 255×203 mm mousing deck forming right keyboard bay wall w/ <= 44° domed channels, 2× torsional bulkheads, R14 outer corners & R10 veneer pocket',
      quantity: () => 1,
    },
    {
      id: 'mouse_wall_cradle',
      name: 'HyperX Pulsefire Haste 2 Contoured Wall Cradle',
      role: 'Sculpted <= 45° rear-curve pocket cradling mouse hump + 3.2° lean-back spine w/ 2× #8 cabinet screw seats',
      quantity: () => 1,
      isMultiMaterial3mf: (c) => c.includeCradleTpuPad,
    },
    {
      id: 'mouse_cradle_tpu_pad',
      name: 'Cradle Compliant TPU Grip Liner',
      role: 'Optional anti-slip TPU T-anchor floor cushion inside the Pulsefire Haste 2 cradle',
      quantity: (c) => (c.includeCradleTpuPad ? 1 : 0),
      isMultiMaterial3mf: () => true,
    },
    {
      id: 'tray_tpu_foot',
      name: 'Press-Fit Anti-Slip TPU Tray Foot',
      role: 'Barbed elastic press-fit TPU rubber foot snapping cleanly into 6× conical underside tray sockets',
      quantity: (c) => (c.includeTrayTpuFeet ? 6 : 0),
    },
  ],
  prebuiltMeshesUrl: prebuiltDefaultMeshesUrl,
  cadClient,
  getPrinter: (c) => computeDerivedSpecs(c).printer,
  getPrinterProfileId: (c) => c.printerProfile,
  getWarnings: (c) => computeDerivedSpecs(c).warnings,
  getStatusBadges: (c) => {
    const s = computeDerivedSpecs(c);
    const sum = getVeneerSvgSummary(c);
    return [
      { label: `${s.printer.shortName} Fit (Max ${s.maxSinglePartXMm.toFixed(0)}×${s.maxSinglePartYMm.toFixed(0)} mm)`, ok: s.allPartsFitBed },
      { label: `4:3 Mouse (${s.mouseAreaWidthMm.toFixed(0)}×${s.mouseAreaHeightMm.toFixed(0)} mm)`, ok: true },
      {
        label: !hasVeneerPockets(c)
          ? 'Seamless Flat Top (No Veneer Pockets)'
          : !s.fitsGlowforgeBasicBed
            ? 'Requires Glowforge Pro Passthrough'
            : c.veneerLayout === 'strip-135mm'
              ? `Glowforge ${c.veneerStripWidthMm.toFixed(0)}×${c.veneerStripLengthMm.toFixed(0)} mm Strips (${sum.stripCount}×)`
              : `Glowforge SVG (+${c.laserKerfMm.toFixed(2)} mm Kerf)`,
        ok: !hasVeneerPockets(c) || s.fitsGlowforgeBasicBed,
      },
      {
        label:
          c.flatDeckPrintMode === 'flat-deck-supports'
            ? 'Flat Top Deck (Built-In Supports)'
            : '0.0 g Supports (<=44° Domed Ribs)',
        ok: true,
      },
      { label: '6× Fit Validation Prints', ok: true },
      { label: 'Printed 45° Locators + M3×16', ok: true },
    ];
  },
  getPaletteColors: (c) => {
    const colors = computeDerivedSpecs(c).colors;
    return { rigidHex: colors.rigidHex, tpuHex: colors.tpuHex, secondaryHex: '#64748b' };
  },
  getAssemblyPlacements,
  getReferenceSolids,
  buildReferenceScene: buildNuphyDeskReferenceScene,
  getBedJobs,
  getAssemblyPhases,
  computeBomReport: computeMaterialAndBomReport,
  bomBannerNote: (c) =>
    `Fasteners & Alignment: Integrated self-supporting 45° printed locating pyramids + 9× M3×16 ISO 10642 flat-head screws + 9× captive M3 hex nuts (3 seams, NINDEJIN 304SS kit, 0 print pauses) + ${c.cabinetScrewHeadDiaMm} mm cabinet screws (2× mouse cradle).`,
  bomCsvFilename: 'nuphy_desk_kit_bom.csv',
  extraExports: [
    {
      id: 'glowforge-veneer-all4-cut',
      label: 'Glowforge Single-Upload All 4 Tiles (Color-Coded .SVG)',
      description:
        'Clean single-upload Glowforge App SVG (zero text/guides) with distinct stroke colors for Mouse Top, Mouse Bottom & Wrist Left+Right.',
      generate: (c) => ({
        filename: 'nuphy_veneer_all4_cut.svg',
        blob: new Blob([buildGlowforgeAllCutSvg(c)], { type: 'image/svg+xml;charset=utf-8' }),
      }),
    },
    {
      id: 'glowforge-veneer-strip-1',
      label: 'Glowforge Strip 1 — Mouse Top Half (135 × 304.8 mm .SVG)',
      description:
        'Ready-to-cut 135 mm × 1 ft veneer strip SVG for Mouse Pad Top Half with calibrated shrinkage, wall inset & kerf compensation.',
      generate: (c) => {
        const strips = buildGlowforgeVeneerStripSvgs(c);
        const item = strips[0];
        return {
          filename: item.filename,
          blob: new Blob([item.svg], { type: 'image/svg+xml;charset=utf-8' }),
        };
      },
    },
    {
      id: 'glowforge-veneer-strip-2',
      label: 'Glowforge Strip 2 — Mouse Bottom Half (135 × 304.8 mm .SVG)',
      description:
        'Ready-to-cut 135 mm × 1 ft veneer strip SVG for Mouse Pad Bottom Half with calibrated shrinkage, wall inset & kerf compensation.',
      generate: (c) => {
        const strips = buildGlowforgeVeneerStripSvgs(c);
        const item = strips[1] ?? strips[strips.length - 1];
        return {
          filename: item.filename,
          blob: new Blob([item.svg], { type: 'image/svg+xml;charset=utf-8' }),
        };
      },
    },
    {
      id: 'glowforge-veneer-strip-3',
      label: 'Glowforge Strip 3 — Wrist Rest Left + Right (135 × 304.8 mm .SVG)',
      description:
        'Ready-to-cut 135 mm × 1 ft veneer strip SVG containing both Wrist Rest Halves with calibrated shrinkage, wall inset & kerf compensation.',
      generate: (c) => {
        const strips = buildGlowforgeVeneerStripSvgs(c);
        const item = strips[2] ?? strips[strips.length - 1];
        return {
          filename: item.filename,
          blob: new Blob([item.svg], { type: 'image/svg+xml;charset=utf-8' }),
        };
      },
    },
    {
      id: 'glowforge-veneer-svg',
      label: 'Glowforge All Strips Combined Overview (.SVG)',
      description:
        'Combined SVG showing all strips stacked with #FF0000 kerf-compensated cut paths and #0000FF 135 × 304.8 mm stock frames.',
      generate: (c) => {
        const sum = getVeneerSvgSummary(c);
        const svgText = buildGlowforgeVeneerSvg(c);
        return {
          filename: `nuphy_veneer_${sum.layout}_kerf_${c.laserKerfMm.toFixed(2)}mm.svg`,
          blob: new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }),
        };
      },
    },
  ],
  cameraDefaults: {
    assemblyPos: [260, 290, 420],
    assemblyTarget: [0, 10, 0],
    bedPos: [220, 260, 290],
    bedTarget: [0, 15, 0],
  },
};
