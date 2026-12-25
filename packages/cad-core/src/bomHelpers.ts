import {
  type FilamentFamily,
  findSwatchById,
  getPrinterBulkSpoolPrice,
  getPrinterFilamentInfo,
} from './materials';
import type { PrinterProfileSpec } from './printers';
import type {
  BomLineItem,
  MaterialAndBomReport,
  PartMaterialUsage,
  SpoolSummary,
} from './types';

export function rollUpSpools<TPartId extends string>(
  printer: PrinterProfileSpec,
  partUsages: ReadonlyArray<PartMaterialUsage<TPartId>>
): SpoolSummary[] {
  const spoolGroups = new Map<string, { family: FilamentFamily; swatchId: string; grams: number }>();
  for (const u of partUsages) {
    const key = `${u.family}::${u.swatchId}`;
    const existing = spoolGroups.get(key);
    if (existing) {
      existing.grams += u.totalGrams;
    } else {
      spoolGroups.set(key, { family: u.family, swatchId: u.swatchId, grams: u.totalGrams });
    }
  }

  const familyRollCounts: Record<FilamentFamily, number> = {
    PLA_SNAPSPEED: 0,
    PETG_HF: 0,
    TPU_95A_HF: 0,
    ASA: 0,
    TPU_85A: 0,
  };
  const preliminarySpools = Array.from(spoolGroups.entries()).map(([key, g]) => {
    const spoolsNeeded = Math.max(1, Math.ceil((g.grams * 1.05) / 1000));
    familyRollCounts[g.family] += spoolsNeeded;
    return { key, ...g, spoolsNeeded };
  });

  const bambuMixedRefillRolls = familyRollCounts.PLA_SNAPSPEED + familyRollCounts.PETG_HF;
  const isP3C = printer.id === 'bambu-p3c';
  const storeLabel = isP3C ? 'Bambu Store' : 'Amazon';

  return preliminarySpools.map((entry) => {
    const fInfo = getPrinterFilamentInfo(printer.id, entry.family);
    const sw = findSwatchById(entry.swatchId);
    const eligibleRolls =
      isP3C && fInfo.mixMatchRefill ? bambuMixedRefillRolls : familyRollCounts[entry.family];
    const tier = getPrinterBulkSpoolPrice(printer.id, entry.family, eligibleRolls);
    return {
      key: entry.key,
      family: entry.family,
      familyLabel: fInfo.label,
      shortLabel: fInfo.shortLabel,
      packLabel: fInfo.packLabel,
      storeLabel,
      swatchId: entry.swatchId,
      swatchName: sw?.name ?? 'Standard',
      swatchHex: sw?.hex ?? '#D9DFE5',
      gramsNeeded: entry.grams,
      spoolsNeeded: entry.spoolsNeeded,
      unitPriceUsd: tier.unitPriceUsd,
      discountPct: tier.discountPct,
      subtotalUsd: entry.spoolsNeeded * tier.unitPriceUsd,
      amazonSearchUrl: isP3C
        ? fInfo.storeUrl
        : `${fInfo.storeUrl}+${encodeURIComponent(sw?.name ?? '')}`,
      note: fInfo.note,
    };
  });
}

export function spoolsToBomItems(
  printer: PrinterProfileSpec,
  spools: ReadonlyArray<SpoolSummary>
): BomLineItem[] {
  const brandTierLabel = printer.id === 'bambu-p3c' ? 'Bambu bulk tier' : 'Snapmaker bulk tier';
  return spools.map((sp) => ({
    id: `spool-${sp.key}`,
    category: 'Filament',
    name: `${sp.shortLabel} — ${sp.swatchName} (${sp.packLabel})`,
    spec: `Requires ${sp.gramsNeeded.toFixed(0)} g (${sp.discountPct > 0 ? `${sp.discountPct}% ${brandTierLabel}` : 'single-roll retail'})`,
    requiredQtyLabel: `${sp.gramsNeeded.toFixed(0)} g`,
    packLabel: sp.packLabel,
    packsNeeded: sp.spoolsNeeded,
    defaultUnitPriceUsd: sp.unitPriceUsd,
    amazonUrl: sp.amazonSearchUrl,
    note: sp.note,
  }));
}

export function exportBomCsv<TPartId extends string>(
  report: MaterialAndBomReport<TPartId>,
  priceOverrides: Record<string, number> = {}
): string {
  const header = ['Category', 'Item', 'Specification', 'Required Qty', 'Pack Size', 'Packs', 'Unit Price (USD)', 'Line Total (USD)', 'Store Link'];
  const rows = report.bomItems.map((item) => {
    const unit = priceOverrides[item.id] ?? item.defaultUnitPriceUsd;
    const total = unit * item.packsNeeded;
    return [
      item.category,
      `"${item.name.replace(/"/g, '""')}"`,
      `"${item.spec.replace(/"/g, '""')}"`,
      `"${item.requiredQtyLabel}"`,
      `"${item.packLabel}"`,
      String(item.packsNeeded),
      unit.toFixed(2),
      total.toFixed(2),
      item.amazonUrl,
    ].join(',');
  });
  return [header.join(','), ...rows].join('\n');
}
