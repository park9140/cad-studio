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

export type MouseAspectRatio = '4:3' | '1:1' | '16:10';
export type VeneerLayoutMode = 'strip-135mm' | 'split-2pc' | 'continuous-L';
export type UndersideRibMode = 'domed-ribs' | 'solid';
export type FlatDeckPrintMode = 'flat-bottom' | 'flat-deck-supports';
export type LocatingFitIndicator = '1-tick' | '2-tick' | '3-tick' | '4-tick' | 'custom';
export type M3NutFitIndicator = '1-tick' | '2-tick' | '3-tick' | 'custom';
export type M3CountersinkFitIndicator = '1-tick' | '2-tick' | '3-tick' | 'custom';
export type TpuFootFitIndicator = '1-tick' | '2-tick' | '3-tick' | 'custom';
export const FLAT_DECK_BASE_LIFT_MM = 1.4;

export interface NuphyDeskKitConfig {
  printerProfile: PrinterProfileId;
  // NuPhy Air75 V2 tray bay & ergonomic flush alignment
  kbWidthMm: number;
  kbDepthMm: number;
  kbClearanceMm: number;
  kbKeyTopHeightMm: number;
  kbBayFrontFloorMm: number;
  kbBayRearFloorMm: number;
  // Tapered lapboard ergonomics & 4:3 mousing deck
  wristRestDepthMm: number;
  mouseAspectRatio: MouseAspectRatio;
  undersideRibMode: UndersideRibMode;
  flatDeckPrintMode: FlatDeckPrintMode;
  frontEdgeHeightMm: number;
  kbFrontTopMm: number;
  trayHeightMm: number;
  outerCornerRadiusMm: number;
  // Hardwood veneer inlay & Glowforge laser kerf
  includeVeneerPockets: boolean;
  veneerLayout: VeneerLayoutMode;
  veneerStripWidthMm: number;
  veneerStripLengthMm: number;
  veneerThicknessMm: number;
  veneerCornerRadiusMm: number;
  laserKerfMm: number;
  veneerPocketWallInsetMm: number;
  printedTrayShrinkagePct: number;
  // Printed 45° locating features + M3×16 flat-head cap screws & captive M3 hex nuts (legacy M2 keys kept)
  locatingFitIndicator: LocatingFitIndicator;
  locatingClearanceMm: number;
  m2ThreadHoleDiaMm: number;
  m2ClearanceDiaMm: number;
  m3CountersinkFitIndicator: M3CountersinkFitIndicator;
  m3ClearanceDiaMm: number;
  m3NutFitIndicator: M3NutFitIndicator;
  m3NutFlatsMm: number;
  // HyperX Pulsefire Haste 2 form-fitting wall cradle + tray press-fit TPU feet
  mouseWidthMm: number;
  mouseHeightMm: number;
  cradlePocketDepthMm: number;
  cabinetScrewShankMm: number;
  cabinetScrewHeadDiaMm: number;
  includeCradleTpuPad: boolean;
  includeTrayTpuFeet: boolean;
  tpuFootFitIndicator: TpuFootFitIndicator;
  tpuFootSocketDiaMm: number;
  // Materials & swatches (non-geometric)
  rigidMaterial: BoxRigidMaterial;
  tpuMaterial: BoxTpuMaterial;
  rigidColorId: string;
  tpuColorId: string;
}

export const DEFAULT_CONFIG: NuphyDeskKitConfig = {
  printerProfile: 'bambu-p3c',
  kbWidthMm: 316.4,
  kbDepthMm: 132.5,
  kbClearanceMm: 0.4,
  kbKeyTopHeightMm: 24.0,
  kbBayFrontFloorMm: 1.0, // Keyboard sits naturally tilted on uniform 1.0 mm floor along tapered top deck
  kbBayRearFloorMm: 1.0,
  wristRestDepthMm: 50.8, // 2.00" exact wrist rest below keyboard
  mouseAspectRatio: '4:3',
  undersideRibMode: 'domed-ribs',
  flatDeckPrintMode: 'flat-bottom',
  frontEdgeHeightMm: 14.0, // Matches co-planar front height (+1/16" above Air75 V2 aluminum deck)
  kbFrontTopMm: 16.1, // 1.0 mm bay floor + 13.5 mm Air75 front frame + 1.6 mm (1/16")
  trayHeightMm: 21.2, // 1.0 mm bay floor + 18.6 mm rear frame projection + 1.6 mm (1/16")
  outerCornerRadiusMm: 14.0, // Sleek R14 mm lap-friendly outer corners
  includeVeneerPockets: true,
  veneerLayout: 'strip-135mm',
  veneerStripWidthMm: 135.0, // 135 mm veneer strip height / cross-grain width
  veneerStripLengthMm: 304.8, // 1 ft (12") veneer strip length / grain direction
  veneerThicknessMm: 0.8,
  veneerCornerRadiusMm: 10.0, // Concentric w/ R14 mm outer corners across 4.0 mm bezel
  laserKerfMm: 0.2, // Measured Glowforge material kerf (0.10 mm/edge)
  veneerPocketWallInsetMm: 0.45, // FDM inner-wall offset + drop-in ease across each pocket axis
  printedTrayShrinkagePct: 0.24, // Calibrated PLA linear shrinkage from wrist rest test (~0.76 mm over 314.8 mm)
  locatingFitIndicator: '2-tick', // 2-tick step on Test 3B (0.05 mm) calibrated on P3C
  locatingClearanceMm: 0.05, // Calibrated on P3C: 1-tick 0.15 mm test measured 0.40 mm side-to-side play → 0.05 mm tightens to ~0.20 mm total play w/ flush seam closure
  m2ThreadHoleDiaMm: 1.85, // legacy compat
  m2ClearanceDiaMm: 2.25, // legacy compat
  m3CountersinkFitIndicator: '2-tick', // 2-tick countersink (3.40 mm) calibrated on Test 4
  m3ClearanceDiaMm: 3.4, // Calibrated on P3C (2nd countersink on Test 4 = best M3×16 ISO 10642 fit)
  m3NutFitIndicator: '2-tick', // 2-tick nut slot (5.80 mm) calibrated on Test 4
  m3NutFlatsMm: 5.8, // Calibrated on P3C (2-dash slot on Test 4 = best DIN 934 M3 hex nut fit)
  mouseWidthMm: 66.8, // HyperX Pulsefire Haste 2 max rear width
  mouseHeightMm: 38.2, // HyperX Pulsefire Haste 2 max body hump height
  cradlePocketDepthMm: 6.4, // 1/4" (6.35 mm) gentle form-fitting rear-edge pocket
  cabinetScrewShankMm: 4.4, // #8 cabinet flat-base domed-top wood screw shank clearance
  cabinetScrewHeadDiaMm: 11.5, // #8 cabinet screw flat-base washer head diameter
  includeCradleTpuPad: true,
  includeTrayTpuFeet: true,
  tpuFootFitIndicator: '2-tick', // 2-tick boss (6.4 mm) press-fit snap on Test 4 Section D
  tpuFootSocketDiaMm: 6.4, // 0.2 mm elastic press-fit grip on 6.6 mm TPU foot stem
  rigidMaterial: 'PETG_HF',
  tpuMaterial: 'TPU_95A_HF',
  rigidColorId: 'petg-orange',
  tpuColorId: 'tpu-black',
};

export const TRAY_LAYOUT_CONSTANTS = {
  leftCapWidthMm: 12.5,
  rightDividerWidthMm: 2.2,
  frontRimMm: 4.0,
  midDividerMm: 4.5,
  rearWallMm: 11.0,
  rightRimMm: 2.4,
  veneerFrontMarginMm: 4.0,
  usbCutoutStartFromKbLeftMm: 12.0,
  usbCutoutWidthMm: 36.0,
  switchCutoutInsetFromKbRightMm: 13.0,
  switchCutoutWidthMm: 45.0,
  rearBrowAddHeightMm: 5.4,
  rearBrowOverhangMm: 5.0,
  deckAboveKbFrameMm: 1.5875,
  kbLipSlideClearZMm: 0.35,
  rearUpperLocatorZMm: 17.6,
  rearBrowLocatorZMm: 23.1,
  rearCutoutZMinMm: 8.5,
  rearCutoutZMaxMm: 19.6,
  m2ScrewZMm: 6.8,
  m3WristZMm: 6.4,
  m3RearZMm: 12.2,
} as const;

export interface NuphyDeskDerivedSpecs {
  printer: PrinterProfileSpec;
  kbSlotWidthMm: number;
  kbSlotDepthMm: number;
  wristPocketWidthMm: number;
  wristPocketDepthMm: number;
  wristTrueSurfaceDepthMm: number;
  mouseAreaHeightMm: number;
  mouseTrueSurfaceHeightMm: number;
  mouseAreaWidthMm: number;
  coplanarFrontHeightMm: number;
  wristSlopeRad: number;
  kbSlopeRad: number;
  mouseSlopeRad: number;
  totalTrayWidthMm: number;
  totalTrayDepthMm: number;
  kbLeftPartWidthMm: number;
  kbRightPartWidthMm: number;
  mouseDeckPartWidthMm: number;
  maxSinglePartXMm: number;
  maxSinglePartYMm: number;
  allPartsFitBed: boolean;
  mouseDeckFitsBed: boolean;
  fitsGlowforgeBasicBed: boolean;
  veneerPocketDepthMm: number;
  totalM2ScrewsRequired: number;
  totalCabinetScrewsRequired: number;
  warnings: string[];
  colors: {
    rigidHex: string;
    rigidName: string;
    tpuHex: string;
    tpuName: string;
  };
}

export function hasVeneerPockets(config: NuphyDeskKitConfig): boolean {
  return config.flatDeckPrintMode !== 'flat-deck-supports' || config.includeVeneerPockets;
}

export function computeDerivedSpecs(config: NuphyDeskKitConfig): NuphyDeskDerivedSpecs {
  const printer = PRINTER_PROFILES[config.printerProfile];
  const L = TRAY_LAYOUT_CONSTANTS;

  const kbSlotWidthMm = Number((config.kbWidthMm + config.kbClearanceMm).toFixed(2));
  const kbSlotDepthMm = Number((config.kbDepthMm + config.kbClearanceMm).toFixed(2));

  const kbLeftPartWidthMm = Number((kbSlotWidthMm * 0.5).toFixed(2));
  const kbRightPartWidthMm = Number((kbSlotWidthMm * 0.5).toFixed(2));

  // Mouse surface height spans full front-of-wrist-rest to rear-of-keyboard height (~4 mm hairline bezels)
  const mouseAreaHeightMm = Number(
    (config.kbDepthMm + config.wristRestDepthMm + L.midDividerMm).toFixed(2)
  );
  const ratioFactor =
    config.mouseAspectRatio === '4:3'
      ? 4 / 3
      : config.mouseAspectRatio === '16:10'
        ? 1.6
        : 1.0;
  const mouseAreaWidthMm = Number((mouseAreaHeightMm * ratioFactor).toFixed(2));
  const mouseDeckPartWidthMm = Number(
    (L.rightDividerWidthMm + mouseAreaWidthMm + L.rightRimMm).toFixed(2)
  );
  const maxSinglePartXMm = Math.max(
    L.leftCapWidthMm,
    kbLeftPartWidthMm,
    kbRightPartWidthMm,
    mouseDeckPartWidthMm
  );

  const totalTrayWidthMm = Number(
    (L.leftCapWidthMm + kbLeftPartWidthMm + kbRightPartWidthMm + mouseDeckPartWidthMm).toFixed(2)
  );
  const totalTrayDepthMm = Number(
    (L.frontRimMm + config.wristRestDepthMm + L.midDividerMm + kbSlotDepthMm + L.rearWallMm).toFixed(2)
  );

  // Wrist rest veneer inlay spans across kbLeft + kbRight minus sleek 1.0 mm hairline side margin
  const wristPocketWidthMm = Number((kbSlotWidthMm - 2.0).toFixed(2));
  const wristPocketDepthMm = Number((config.wristRestDepthMm - 0.8).toFixed(2));
  const veneerPocketsEnabled = hasVeneerPockets(config);
  const veneerPocketDepthMm = veneerPocketsEnabled
    ? Number((config.veneerThicknessMm + 0.15).toFixed(2))
    : 0;

  // Single continuous co-planar deck plane defined by front/rear keycap tops (wrist rest = keys = mouse surface)
  const yFrontCrown = 3.5;
  const yRearCrown = totalTrayDepthMm - 3.5;
  const kbStart = L.frontRimMm + config.wristRestDepthMm + L.midDividerMm;
  const deckSlopeTan =
    Math.max(0, config.trayHeightMm - config.kbFrontTopMm) / Math.max(40, yRearCrown - kbStart);
  const deckSlopeRad = Math.atan(deckSlopeTan);
  const coplanarFrontHeightMm = Number(
    Math.max(10.0, config.kbFrontTopMm - (kbStart - yFrontCrown) * deckSlopeTan).toFixed(3)
  );
  const wristSlopeRad = deckSlopeRad;
  const kbSlopeRad = deckSlopeRad;
  const mouseSlopeRad = deckSlopeRad;
  const wristTrueSurfaceDepthMm = Number((wristPocketDepthMm / Math.cos(wristSlopeRad)).toFixed(2));
  const mouseTrueSurfaceHeightMm = Number((mouseAreaHeightMm / Math.cos(mouseSlopeRad)).toFixed(2));

  const safeBedX = printer.bedXMm - 16;
  const safeBedY = printer.bedYMm - 16;
  const mouseDeckFitsBed =
    mouseDeckPartWidthMm <= printer.bedXMm - 0.4 && totalTrayDepthMm <= safeBedY;
  const kbHalfFitsBed =
    Math.max(kbLeftPartWidthMm, kbRightPartWidthMm) <= safeBedX && totalTrayDepthMm <= safeBedY;
  const allPartsFitBed =
    mouseDeckFitsBed &&
    kbHalfFitsBed &&
    config.trayHeightMm + L.rearBrowAddHeightMm <= printer.bedZMm;

  // Standard Glowforge Basic/Plus bed cuttable bounds ~495 x 279 mm
  const fitsGlowforgeBasicBed =
    config.veneerLayout === 'strip-135mm'
      ? config.veneerStripLengthMm <= 495 && config.veneerStripWidthMm <= 279
      : config.veneerLayout === 'split-2pc'
        ? Math.max(wristPocketWidthMm, mouseAreaWidthMm) + config.laserKerfMm <= 495 &&
          wristTrueSurfaceDepthMm + 8 + mouseTrueSurfaceHeightMm + config.laserKerfMm <= 279
        : totalTrayWidthMm - L.leftCapWidthMm <= 495;

  const warnings: string[] = [];
  if (!mouseDeckFitsBed) {
    warnings.push(
      `Mouse deck (${mouseDeckPartWidthMm.toFixed(1)} × ${totalTrayDepthMm.toFixed(1)} mm) exceeds ${printer.name} bed (${printer.bedXMm}×${printer.bedYMm} mm). Lower wrist rest depth or use 1:1 mouse aspect.`
    );
  }
  if (veneerPocketsEnabled && !fitsGlowforgeBasicBed) {
    warnings.push(
      config.veneerLayout === 'continuous-L'
        ? `Continuous L-shaped veneer (${(totalTrayWidthMm - L.leftCapWidthMm).toFixed(0)} mm wide) requires Glowforge Pro passthrough slot or "135 mm × 1 ft Strips" mode.`
        : config.veneerLayout === 'strip-135mm'
          ? `Veneer strip stock (${config.veneerStripLengthMm.toFixed(1)} × ${config.veneerStripWidthMm.toFixed(1)} mm) exceeds 495 × 279 mm standard Glowforge bed.`
          : `Veneer cutouts exceed 495 × 279 mm standard Glowforge bed.`
    );
  }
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
    kbSlotWidthMm,
    kbSlotDepthMm,
    wristPocketWidthMm,
    wristPocketDepthMm,
    wristTrueSurfaceDepthMm,
    mouseAreaHeightMm,
    mouseTrueSurfaceHeightMm,
    mouseAreaWidthMm,
    coplanarFrontHeightMm,
    wristSlopeRad,
    kbSlopeRad,
    mouseSlopeRad,
    totalTrayWidthMm,
    totalTrayDepthMm,
    kbLeftPartWidthMm,
    kbRightPartWidthMm,
    mouseDeckPartWidthMm,
    maxSinglePartXMm,
    maxSinglePartYMm: totalTrayDepthMm,
    allPartsFitBed,
    mouseDeckFitsBed,
    fitsGlowforgeBasicBed,
    veneerPocketDepthMm,
    totalM2ScrewsRequired: 9, // 9× M3×16 ISO 10642 flat-head screws + 9× captive M3 hex nuts (3 seams)
    totalCabinetScrewsRequired: 2, // 2x cabinet flat-base domed-top wood screws for mouse wall cradle
    warnings,
    colors: {
      rigidHex: rigidSw?.hex ?? '#FB7E1B',
      rigidName: rigidSw?.name ?? 'Orange',
      tpuHex: tpuSw?.hex ?? '#17191D',
      tpuName: tpuSw?.name ?? 'Black',
    },
  };
}

export type FlatDeckPartId =
  | 'tray_left_cap'
  | 'tray_kb_left_front'
  | 'tray_kb_right_front'
  | 'tray_mouse_deck';

export function getFlatDeckPartYMax(
  config: NuphyDeskKitConfig,
  partId: FlatDeckPartId
): number {
  const specs = computeDerivedSpecs(config);
  const L = TRAY_LAYOUT_CONSTANTS;
  if (partId === 'tray_kb_left_front' || partId === 'tray_kb_right_front') {
    return L.frontRimMm + config.wristRestDepthMm + L.midDividerMm + 18.0;
  }
  if (partId === 'tray_left_cap') {
    return specs.totalTrayDepthMm - 2.2;
  }
  const rearTaperTopZ = Math.max(2.0, config.trayHeightMm - 3.175);
  return specs.totalTrayDepthMm - rearTaperTopZ * Math.tan(Math.PI / 6);
}

export function getFlatDeckLiftMm(
  config: NuphyDeskKitConfig,
  partId: FlatDeckPartId
): number {
  const specs = computeDerivedSpecs(config);
  const yMax = getFlatDeckPartYMax(config, partId);
  return Number((yMax * Math.sin(specs.kbSlopeRad) + FLAT_DECK_BASE_LIFT_MM).toFixed(3));
}

export const PARAMETER_SECTIONS: ReadonlyArray<ParameterSection<NuphyDeskKitConfig>> = [
  {
    id: 'printer',
    title: 'Target 3D Printer',
    fields: [{ kind: 'printer', key: 'printerProfile', affectsGeometry: false }],
  },
  {
    id: 'calibration-indicators',
    title: 'Step 1 · Match Fit by Test Piece Indicator (Tests 3 & 4)',
    fields: [
      {
        kind: 'segmented',
        key: 'locatingFitIndicator',
        label: 'Test 3A/3B · 45° Locating Pyramid Pocket Fit (Tactile Ticks)',
        affectsGeometry: false,
        vertical: true,
        options: [
          { value: '1-tick', label: '1 Tick — 0.00 mm (Zero-Gap Tightest)', patch: { locatingClearanceMm: 0.0 } },
          { value: '2-tick', label: '2 Ticks — 0.05 mm (Calibrated P3C Snug)', patch: { locatingClearanceMm: 0.05 } },
          { value: '3-tick', label: '3 Ticks — 0.10 mm (Medium Slip)', patch: { locatingClearanceMm: 0.1 } },
          { value: '4-tick', label: '4 Ticks — 0.15 mm (Loose / Easy Align)', patch: { locatingClearanceMm: 0.15 } },
          { value: 'custom', label: 'Custom Clearance...' },
        ],
        note: 'Push Test 3A (male wedge) into each pocket on Test 3B (4-tick female bar). Select the tick count that pulls faces flush with minimal side-to-side play.',
      },
      {
        kind: 'slider',
        key: 'locatingClearanceMm',
        label: 'Custom 45° Locating Socket Clearance',
        min: 0.0,
        max: 0.40,
        step: 0.05,
        unit: 'mm',
        visibleWhen: (c) => c.locatingFitIndicator === 'custom',
        note: 'Caliper formula: push Test 3A into a Test 3B pocket and measure total side-to-side play ΔX; subtract ΔX / 2 from that pocket clearance (e.g. 0.40 mm play on 0.15 mm → ~0.05 mm).',
      },
      {
        kind: 'segmented',
        key: 'm3NutFitIndicator',
        label: 'Test 4A · Captive M3 DIN 934 Hex Nut Pocket (Bottom Ticks)',
        affectsGeometry: false,
        vertical: true,
        options: [
          { value: '1-tick', label: '1 Tick — 5.65 mm (Firm Press-In Nut)', patch: { m3NutFlatsMm: 5.65 } },
          { value: '2-tick', label: '2 Ticks — 5.80 mm (Calibrated Zero-Pause Fit)', patch: { m3NutFlatsMm: 5.8 } },
          { value: '3-tick', label: '3 Ticks — 5.95 mm (Easy Slip / Matte Filament)', patch: { m3NutFlatsMm: 5.95 } },
          { value: 'custom', label: 'Custom Nut Flats...' },
        ],
        note: 'Section A on Test 4 (1–3 bottom ticks): press an M3 hex nut in from underneath and pick the tick count that stays put when inverted without splitting walls.',
      },
      {
        kind: 'slider',
        key: 'm3NutFlatsMm',
        label: 'Custom Captive M3 Hex Nut Flat Slot Width',
        min: 5.50,
        max: 6.10,
        step: 0.05,
        unit: 'mm',
        visibleWhen: (c) => c.m3NutFitIndicator === 'custom',
        note: 'Caliper formula: measure M3 hex nut across opposite flats (~5.50 mm nominal) and add +0.25 to +0.35 mm for your filament’s horizontal hole shrinkage.',
      },
      {
        kind: 'segmented',
        key: 'm3CountersinkFitIndicator',
        label: 'Test 4B · M3×16 ISO 10642 Flat-Head Bore (Front Ticks)',
        affectsGeometry: false,
        vertical: true,
        options: [
          { value: '1-tick', label: '1 Tick — 3.25 mm (Tight Alignment Bore)', patch: { m3ClearanceDiaMm: 3.25 } },
          { value: '2-tick', label: '2 Ticks — 3.40 mm (Calibrated Free Slide)', patch: { m3ClearanceDiaMm: 3.4 } },
          { value: '3-tick', label: '3 Ticks — 3.55 mm (Extra Easy Clearance)', patch: { m3ClearanceDiaMm: 3.55 } },
          { value: 'custom', label: 'Custom Screw Bore...' },
        ],
        note: 'Section B on Test 4 (1–3 front-edge ticks): thread an M3×16 flat-head screw through each pocket and select the tick count where it slides freely and seats flush.',
      },
      {
        kind: 'slider',
        key: 'm3ClearanceDiaMm',
        label: 'Custom M3×16 ISO 10642 Clearance Bore',
        min: 3.1,
        max: 3.65,
        step: 0.05,
        unit: 'mm',
        visibleWhen: (c) => c.m3CountersinkFitIndicator === 'custom',
        note: 'Caliper formula: measure screw thread major OD (~2.95 mm) and printed Test 4 bore ID; set CAD bore +0.40–0.45 mm above screw OD so seams pull cleanly together.',
      },
      {
        kind: 'toggle',
        key: 'includeTrayTpuFeet',
        label: '6× Press-Fit TPU Anti-Slip Tray Feet',
      },
      {
        kind: 'segmented',
        key: 'tpuFootFitIndicator',
        label: 'Test 4D · Z=0 TPU Foot Undercut Socket (Boss Ticks)',
        affectsGeometry: false,
        vertical: true,
        visibleWhen: (c) => c.includeTrayTpuFeet,
        options: [
          { value: '1-tick', label: '1 Tick — 6.2 mm (Tight Elastic Lock)', patch: { tpuFootSocketDiaMm: 6.2 } },
          { value: '2-tick', label: '2 Ticks — 6.4 mm (Calibrated Thumb Snap)', patch: { tpuFootSocketDiaMm: 6.4 } },
          { value: '3-tick', label: '3 Ticks — 6.6 mm (Light Easy Insert)', patch: { tpuFootSocketDiaMm: 6.6 } },
          { value: 'custom', label: 'Custom Socket Bore...' },
        ],
        note: 'Section D on Test 4 (1–3 top boss ticks): push a printed TPU foot into each underside Z=0 socket and pick the tick count with a crisp snap that resists pulling out.',
      },
      {
        kind: 'slider',
        key: 'tpuFootSocketDiaMm',
        label: 'Custom TPU Foot Press-Fit Socket Bore',
        min: 5.8,
        max: 8.4,
        step: 0.1,
        unit: 'mm',
        visibleWhen: (c) => c.includeTrayTpuFeet && c.tpuFootFitIndicator === 'custom',
        note: 'Caliper formula: measure printed TPU foot stem waist OD (~6.6 mm nominal) and subtract 0.2–0.3 mm for biconical press-fit grip.',
      },
      {
        kind: 'summary',
        id: 'calibration-tick-summary',
        renderLines: (c) => [
          `Test 3B Locating Pocket: ${c.locatingFitIndicator.toUpperCase()} → ${c.locatingClearanceMm.toFixed(2)} mm/face clearance`,
          `Test 4A M3 Hex Nut Slot: ${c.m3NutFitIndicator.toUpperCase()} → ${c.m3NutFlatsMm.toFixed(2)} mm across flats`,
          `Test 4B M3×16 Countersink Bore: ${c.m3CountersinkFitIndicator.toUpperCase()} → Ø${c.m3ClearanceDiaMm.toFixed(2)} mm`,
          c.includeTrayTpuFeet
            ? `Test 4D TPU Foot Socket: ${c.tpuFootFitIndicator.toUpperCase()} → Ø${c.tpuFootSocketDiaMm.toFixed(1)} mm Z=0 bore`
            : 'Tray TPU Feet: Disabled',
        ],
      },
    ],
  },
  {
    id: 'calibration-calipers',
    title: 'Step 2 · Caliper Calibration from Test Pieces (Tests 1, 2 & 5)',
    fields: [
      {
        kind: 'slider',
        key: 'kbClearanceMm',
        label: 'Test 1 (Edge Bay Frame) · Total KB W & D Clearance',
        min: 0.2,
        max: 0.8,
        step: 0.1,
        unit: 'mm',
        note: 'Caliper check: measure your NuPhy Air75 V2 width & depth vs. printed Test 1 inside walls (target +0.4 mm total = ~0.2 mm per side drop-in clearance).',
      },
      {
        kind: 'slider',
        key: 'kbFrontTopMm',
        label: 'Test 2 (Mid-KB Wedge) · Front Top Deck Height',
        min: 14.5,
        max: 21.5,
        step: 0.1,
        unit: 'mm',
        note: 'Caliper check: place Test 2 beside the KB front edge; measure tabletop-to-front-aluminum-bezel (~13.5 mm) + 1.0 mm bay floor + 1.6 mm (1/16") co-planar reveal.',
      },
      {
        kind: 'slider',
        key: 'trayHeightMm',
        label: 'Test 2 (Mid-KB Wedge) · Rear Top Deck Height',
        min: 19.5,
        max: 26.5,
        step: 0.1,
        unit: 'mm',
        note: 'Caliper check: measure tabletop-to-rear-aluminum-bezel with feet folded (~18.6 mm) + 1.0 mm bay floor + 1.6 mm (1/16") rear reveal so keycaps clear cleanly.',
      },
      {
        kind: 'slider',
        key: 'mouseWidthMm',
        label: 'Test 5 (Mouse Butt Gauge) · Caliper Rear Belly Width',
        min: 60.0,
        max: 76.0,
        step: 0.2,
        unit: 'mm',
        note: 'Caliper check: measure the widest rear palm swell across your mouse belly (HyperX Pulsefire Haste 2 = 66.8 mm); Test 5 adds +0.6 mm wrap clearance.',
      },
      {
        kind: 'slider',
        key: 'mouseHeightMm',
        label: 'Test 5 (Mouse Butt Gauge) · Caliper Hump Arch Height',
        min: 34.0,
        max: 46.0,
        step: 0.2,
        unit: 'mm',
        note: 'Caliper check: measure peak mouse hump height off a flat desk (HyperX Pulsefire Haste 2 = 38.2 mm), then test-seat the mouse rear into Test 5.',
      },
      {
        kind: 'summary',
        id: 'caliper-checklist',
        renderLines: (c) => {
          const s = computeDerivedSpecs(c);
          return [
            `Test 1 Target KB Aperture: ${s.kbSlotWidthMm.toFixed(2)} × ${s.kbSlotDepthMm.toFixed(2)} mm (${c.kbClearanceMm.toFixed(1)} mm total clearance)`,
            `Test 2 Deck Heights: ${c.kbFrontTopMm.toFixed(1)} mm front → ${c.trayHeightMm.toFixed(1)} mm rear (${((s.kbSlopeRad * 180) / Math.PI).toFixed(1)}° slope)`,
            `Test 5 Cradle Pocket Aperture: ${(c.mouseWidthMm + 0.6).toFixed(1)} mm W × ${(c.mouseHeightMm + 0.4).toFixed(1)} mm H (${c.cradlePocketDepthMm.toFixed(1)} mm deep)`,
          ];
        },
      },
    ],
  },
  {
    id: 'tray-layout',
    title: 'Tray Layout, Print Orientation & Surface Finish',
    fields: [
      {
        kind: 'slider',
        key: 'wristRestDepthMm',
        label: 'Wrist Rest Depth (2" = 50.8 mm)',
        min: 38.0,
        max: 58.0,
        step: 0.4,
        unit: 'mm',
        formatValue: (v) => `${v.toFixed(1)} mm (${(v / 25.4).toFixed(2)}")`,
      },
      {
        kind: 'segmented',
        key: 'mouseAspectRatio',
        label: 'Mousing Surface Aspect Ratio',
        options: [
          { value: '4:3', label: '4:3 Wide' },
          { value: '1:1', label: '1:1 Compact' },
          { value: '16:10', label: '16:10 Extra' },
        ],
      },
      {
        kind: 'segmented',
        key: 'undersideRibMode',
        label: 'Underside Hollowing & Ribbing',
        options: [
          { value: 'domed-ribs', label: 'Domed Long-Axis Ribs' },
          { value: 'solid', label: 'Solid (Slicer Infill)' },
        ],
        note: 'Self-supporting <= 44° long-axis domed vaults + cross-axis torsional bulkheads replace solid infill under the wrist rest and mouse pad.',
      },
      {
        kind: 'segmented',
        key: 'flatDeckPrintMode',
        label: 'Top Deck Print Orientation',
        options: [
          { value: 'flat-bottom', label: 'Flat Base (0 g Supports)' },
          { value: 'flat-deck-supports', label: 'Flat Top Deck (Built-In Supports)' },
        ],
        note: 'Tilts the top deck -2.1° so the veneer pocket & top surface print dead flat (zero stair-stepping) on snap-off rib-aligned breakaway fins.',
      },
      {
        kind: 'toggle',
        key: 'includeVeneerPockets',
        label: 'Recessed Hardwood Veneer Inlay Pockets',
        visibleWhen: (c) => c.flatDeckPrintMode === 'flat-deck-supports',
        note: 'Disable in Flat Top Deck mode to print a seamless, dead-flat wrist rest and 4:3 mouse surface without veneer pockets.',
      },
      {
        kind: 'slider',
        key: 'outerCornerRadiusMm',
        label: 'Lap-Friendly Outer Corner Radius',
        min: 8.0,
        max: 18.0,
        step: 2.0,
        unit: 'mm',
      },
      {
        kind: 'summary',
        id: 'tray-summary',
        renderLines: (c) => {
          const s = computeDerivedSpecs(c);
          return [
            `Total Tray: ${s.totalTrayWidthMm.toFixed(1)} × ${s.totalTrayDepthMm.toFixed(1)} × ${c.trayHeightMm.toFixed(1)} mm`,
            `Co-Planar Surface (+1/16" above KB deck): ${s.coplanarFrontHeightMm.toFixed(1)} mm front → ${c.kbFrontTopMm.toFixed(1)} mm KB front → ${c.trayHeightMm.toFixed(1)} mm rear (${((s.kbSlopeRad * 180) / Math.PI).toFixed(1)}°)`,
            `Max Single Part: ${s.maxSinglePartXMm.toFixed(1)} × ${s.maxSinglePartYMm.toFixed(1)} mm (Fits ${s.printer.shortName} ${s.printer.bedLabel} mm bed)`,
            `4:3 Mouse Area: ${s.mouseAreaWidthMm.toFixed(1)} × ${s.mouseAreaHeightMm.toFixed(1)} mm (1-Piece Deck ${s.mouseDeckPartWidthMm.toFixed(1)} × ${s.totalTrayDepthMm.toFixed(1)} mm)`,
          ];
        },
      },
    ],
  },
  {
    id: 'veneer-glowforge',
    title: 'Step 3 · Hardwood Veneer Inlay & Glowforge Calipers',
    fields: [
      {
        kind: 'segmented',
        key: 'veneerLayout',
        label: 'Veneer Inlay Cutout Mode',
        visibleWhen: (c) => hasVeneerPockets(c),
        options: [
          { value: 'strip-135mm', label: '135 mm × 1 ft Strips (Auto-Split)' },
          { value: 'split-2pc', label: 'Split 2-Piece (Wide Sheet)' },
          { value: 'continuous-L', label: 'Continuous L (Pro Passthrough)' },
        ],
      },
      {
        kind: 'slider',
        key: 'veneerStripWidthMm',
        label: 'Veneer Strip Width / Max Height',
        min: 80.0,
        max: 280.0,
        step: 1.0,
        unit: 'mm',
        affectsGeometry: false,
        visibleWhen: (c) => hasVeneerPockets(c) && c.veneerLayout === 'strip-135mm',
      },
      {
        kind: 'slider',
        key: 'veneerStripLengthMm',
        label: 'Veneer Strip Length (1 ft = 304.8 mm)',
        min: 150.0,
        max: 495.0,
        step: 0.2,
        unit: 'mm',
        affectsGeometry: false,
        visibleWhen: (c) => hasVeneerPockets(c) && c.veneerLayout === 'strip-135mm',
        formatValue: (v) => `${v.toFixed(1)} mm (${(v / 25.4).toFixed(2)}")`,
      },
      {
        kind: 'slider',
        key: 'veneerThicknessMm',
        label: 'Caliper Veneer Thickness (+0.15 mm Glue Clear)',
        min: 0.5,
        max: 1.6,
        step: 0.1,
        unit: 'mm',
        visibleWhen: (c) => hasVeneerPockets(c),
        note: 'Caliper check: measure your wood veneer sheet thickness (~0.6–0.8 mm w/ 3M backer); tray recesses +0.15 mm deeper for flush-seat glue room.',
      },
      {
        kind: 'slider',
        key: 'laserKerfMm',
        label: 'Caliper Glowforge Kerf (+kerf/2 per edge)',
        min: 0.0,
        max: 0.35,
        step: 0.02,
        unit: 'mm',
        affectsGeometry: false,
        visibleWhen: (c) => hasVeneerPockets(c),
        note: 'Caliper test: cut a known 20 mm veneer square; Kerf = 20.00 - Measured_OD (~0.20 mm on Glowforge). Offsets SVG paths outward without changing printed tray STLs.',
      },
      {
        kind: 'slider',
        key: 'veneerPocketWallInsetMm',
        label: 'Caliper Printed Pocket Wall Inset + Drop-In Ease',
        min: 0.0,
        max: 1.0,
        step: 0.05,
        unit: 'mm',
        affectsGeometry: false,
        visibleWhen: (c) => hasVeneerPockets(c),
        note: 'Caliper test: measure printed inside pocket span between outer bezel lips vs. CAD nominal; Inset = (CAD_span - Measured_span) / 2 + ~0.15 mm drop-in ease.',
      },
      {
        kind: 'slider',
        key: 'printedTrayShrinkagePct',
        label: 'Caliper Tray Long-Axis Shrinkage Compensation',
        min: 0.0,
        max: 0.6,
        step: 0.02,
        unit: '%',
        affectsGeometry: false,
        visibleWhen: (c) => hasVeneerPockets(c),
        formatValue: (v, c) => {
          const s = computeDerivedSpecs(c);
          return `${v.toFixed(2)}% (−${((s.wristPocketWidthMm * v) / 100).toFixed(2)} mm over ${s.wristPocketWidthMm.toFixed(1)} mm)`;
        },
        note: 'Caliper test: measure full printed tray outer X width; Shrinkage % = (Nominal_W - Measured_W) / Nominal_W × 100% (~0.24% PLA). Prevents center butt-seam overlap.',
      },
    ],
  },
  {
    id: 'cradle',
    title: 'Mouse Wall Cradle & Cabinet Screw Calipers (Test 4C)',
    fields: [
      {
        kind: 'slider',
        key: 'cradlePocketDepthMm',
        label: 'Rear-Edge Cradle Pocket Depth (1/4" = 6.4 mm)',
        min: 4.5,
        max: 14.0,
        step: 0.5,
        unit: 'mm',
        formatValue: (v) => `${v.toFixed(1)} mm (${(v / 25.4).toFixed(2)}")`,
      },
      {
        kind: 'slider',
        key: 'cabinetScrewShankMm',
        label: 'Test 4C · Caliper Cabinet Screw Shank Bore',
        min: 3.6,
        max: 5.2,
        step: 0.2,
        unit: 'mm',
        note: 'Caliper check: measure your #8 cabinet screw thread OD (~4.1 mm) and add +0.2–0.3 mm, then verify slip fit in Test 4 Section C.',
      },
      {
        kind: 'slider',
        key: 'cabinetScrewHeadDiaMm',
        label: 'Test 4C · Caliper Cabinet Washer-Head Seat Dia',
        min: 9.0,
        max: 13.5,
        step: 0.5,
        unit: 'mm',
        note: 'Caliper check: measure flat washer-head OD with calipers (~11.0 mm) and add +0.5 mm; test flat seating in Test 4 Section C before mounting.',
      },
      {
        kind: 'toggle',
        key: 'includeCradleTpuPad',
        label: 'Include TPU Anti-Slip Saddle Liner in Cradle',
        affectsGeometry: false,
      },
    ],
  },
  {
    id: 'materials',
    title: 'Filaments & Colors (High-Visibility Orange / Black Default)',
    fields: [
      {
        kind: 'segmented',
        key: 'rigidMaterial',
        label: 'Rigid Body Material',
        affectsGeometry: false,
        options: [
          { value: 'PETG_HF', label: 'PETG HF', patch: { rigidColorId: 'petg-orange' } },
          { value: 'PLA_SNAPSPEED', label: 'PLA Basic / SnapSpeed', patch: { rigidColorId: 'pla-orange' } },
          { value: 'ASA', label: 'ASA (High-Temp)', patch: { rigidColorId: 'asa-orange' } },
        ],
      },
      {
        kind: 'segmented',
        key: 'tpuMaterial',
        label: 'TPU Cradle Pad & Foot Hardness',
        affectsGeometry: false,
        options: [
          { value: 'TPU_95A_HF', label: 'TPU 95A HF', patch: { tpuColorId: 'tpu-black' } },
          { value: 'TPU_85A', label: 'TPU 85A Soft', patch: { tpuColorId: 'tpu85-black' } },
        ],
      },
      {
        kind: 'swatch',
        key: 'rigidColorId',
        label: 'Tray & Cradle Swatch',
        family: (c) => c.rigidMaterial,
      },
      {
        kind: 'swatch',
        key: 'tpuColorId',
        label: 'TPU Feet & Cushion Swatch',
        family: (c) => c.tpuMaterial,
        visibleWhen: (c) => c.includeCradleTpuPad || c.includeTrayTpuFeet,
      },
    ],
  },
];
