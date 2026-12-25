export type PrinterProfileId = 'bambu-p3c' | 'snapmaker-u1';

export interface PrinterProfileSpec {
  id: PrinterProfileId;
  name: string;
  shortName: string;
  subtitle: string;
  bedXMm: number;
  bedYMm: number;
  bedZMm: number;
  bedLabel: string;
  slicerName: string;
  toolheadCount: number;
  hasPrimeTower: boolean;
  primeRigidPerPlateG: number;
  primeTpuPerPlateG: number;
  clutchPrimeRigidG: number;
  clutchPrimeTpuG: number;
  boxExtraMinEach: number;
  tpuExtraMinEach: number;
  clutchExtraMinRigid: number;
  clutchExtraMinTpu: number;
  bedMarginFor2UpY: number;
}

export const SNAPMAKER_U1_BED_MM = 270;

export const PRINTER_PROFILES: Record<PrinterProfileId, PrinterProfileSpec> = {
  'bambu-p3c': {
    id: 'bambu-p3c',
    name: 'Bambu Lab P3C',
    shortName: 'P3C',
    subtitle: '7-Slot Swaptek Tool Changer (5× 0.4 mm + AMS 3P)',
    bedXMm: 256,
    bedYMm: 256,
    bedZMm: 260,
    bedLabel: '256×256×260',
    slicerName: 'Bambu Studio',
    toolheadCount: 5,
    hasPrimeTower: false,
    primeRigidPerPlateG: 0.9,
    primeTpuPerPlateG: 0.9,
    clutchPrimeRigidG: 0.9,
    clutchPrimeTpuG: 0.9,
    boxExtraMinEach: 3,
    tpuExtraMinEach: 2,
    clutchExtraMinRigid: 4,
    clutchExtraMinTpu: 2,
    bedMarginFor2UpY: 14,
  },
  'snapmaker-u1': {
    id: 'snapmaker-u1',
    name: 'Snapmaker U1',
    shortName: 'U1',
    subtitle: '4-Toolhead CoreXY (270³ mm PEI)',
    bedXMm: 270,
    bedYMm: 270,
    bedZMm: 270,
    bedLabel: '270³',
    slicerName: 'Snapmaker Orca 2.4.2',
    toolheadCount: 4,
    hasPrimeTower: true,
    primeRigidPerPlateG: 9.8,
    primeTpuPerPlateG: 4.26,
    clutchPrimeRigidG: 6.38,
    clutchPrimeTpuG: 4.29,
    boxExtraMinEach: 12,
    tpuExtraMinEach: 4,
    clutchExtraMinRigid: 20,
    clutchExtraMinTpu: 7,
    bedMarginFor2UpY: 32,
  },
};
