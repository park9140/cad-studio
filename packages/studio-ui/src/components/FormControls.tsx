import React from 'react';
import {
  type FilamentFamily,
  getSwatchesForFamily,
  PRINTER_PROFILES,
  type PrinterProfileId,
} from '@cad-studio/cad-core';

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export const PrinterSelector: React.FC<{
  printerProfile: PrinterProfileId;
  onChange: (id: PrinterProfileId) => void;
}> = ({ printerProfile, onChange }) => {
  const isP3C = printerProfile === 'bambu-p3c';
  return (
    <section className="cfg-section">
      <h3>Target 3D Printer</h3>
      <div className="seg-row vertical">
        <div className="seg-control vertical">
          {(['bambu-p3c', 'snapmaker-u1'] as PrinterProfileId[]).map((pid) => {
            const p = PRINTER_PROFILES[pid];
            return (
              <button
                key={pid}
                type="button"
                className={printerProfile === pid ? 'active' : ''}
                onClick={() => onChange(pid)}
              >
                {p.name} ({p.bedLabel} mm • {p.toolheadCount}-Tool)
              </button>
            );
          })}
        </div>
        <span className="field-sub-note">
          {isP3C
            ? 'Swaptek ~0.038 g/swap (eliminates 27 mm prime tower) • Bambu mix-and-match refill tiers • FlexFeed 85A–95A TPU • 110°C bed + HEPA'
            : '270³ mm PEI bed • 4-toolhead CoreXY w/ 27 mm short prime tower • Snapmaker RFID bulk tiers'}
        </span>
      </div>
    </section>
  );
};

export const SwatchRow: React.FC<{
  label: string;
  family: FilamentFamily;
  selectedId: string;
  onSelect: (id: string) => void;
}> = ({ label, family, selectedId, onSelect }) => {
  const swatches = getSwatchesForFamily(family);
  const current = swatches.find((s) => s.id === selectedId) ?? swatches[0];
  return (
    <div className="swatch-group">
      <div className="swatch-header">
        <span>{label}</span>
        <span className="swatch-active-name">{current.name}</span>
      </div>
      <div className="swatch-grid">
        {swatches.map((s) => (
          <button
            key={s.id}
            type="button"
            title={`${s.name} (${s.hex})`}
            className={`swatch-btn ${s.id === selectedId ? 'selected' : ''}`}
            style={{ backgroundColor: s.hex }}
            onClick={() => onSelect(s.id)}
          />
        ))}
      </div>
    </div>
  );
};
