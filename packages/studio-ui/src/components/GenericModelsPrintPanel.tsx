import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileArchive,
  Layers,
} from 'lucide-react';
import type {
  DeclarativePartSpec,
  PrinterProfileSpec,
  ProjectExtraExport,
  SerializedPartMesh,
} from '@cad-studio/cad-core';
import { downloadBlob } from './FormControls';

interface GenericModelsPrintPanelProps<TConfig, TPartId extends string> {
  title: string;
  config: TConfig;
  printer: PrinterProfileSpec;
  parts: ReadonlyArray<DeclarativePartSpec<TConfig, TPartId>>;
  meshes: Partial<Record<TPartId, SerializedPartMesh<TPartId>>>;
  onExportPart: (partId: TPartId, format: 'stl' | 'step' | '3mf') => Promise<void>;
  onExportAllZip: () => Promise<void>;
  onViewBed: () => void;
  extraExports?: ReadonlyArray<ProjectExtraExport<TConfig>>;
}

export function GenericModelsPrintPanel<TConfig, TPartId extends string>({
  title,
  config,
  printer,
  parts,
  meshes,
  onExportPart,
  onExportAllZip,
  onViewBed,
  extraExports,
}: GenericModelsPrintPanelProps<TConfig, TPartId>) {
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const testParts = parts.filter((p) => p.isTestCoupon);
  const prodParts = parts.filter((p) => !p.isTestCoupon);

  const triggerExport = async (partId: TPartId, format: 'stl' | 'step' | '3mf') => {
    setBusyKey(`${partId}:${format}`);
    try {
      await onExportPart(partId, format);
    } finally {
      setBusyKey(null);
    }
  };

  const renderCard = (spec: DeclarativePartSpec<TConfig, TPartId>) => {
    const m = meshes[spec.id];
    const dims = m
      ? [
          m.bbox.xMax - m.bbox.xMin,
          m.bbox.yMax - m.bbox.yMin,
          m.bbox.zMax - m.bbox.zMin,
        ]
      : null;
    const fits = dims
      ? dims[0] <= printer.bedXMm && dims[1] <= printer.bedYMm && dims[2] <= printer.bedZMm
      : true;
    const isMultiMat = spec.isMultiMaterial3mf?.(config) ?? false;

    return (
      <div key={spec.id} className="part-card">
        <div className="part-card-top">
          <div>
            <div className="part-title-row">
              <strong>{spec.name}</strong>
              <span className="qty-chip">×{spec.quantity(config)}</span>
            </div>
            <p className="part-role">{spec.role}</p>
          </div>
          <span className={`fit-badge ${fits ? 'ok' : 'warn'}`}>
            {fits ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
            {fits ? `${printer.shortName} Fit` : 'Oversize'}
          </span>
        </div>
        {m && dims && (
          <div className="part-metrics">
            <span>{dims[0].toFixed(1)} × {dims[1].toFixed(1)} × {dims[2].toFixed(1)} mm</span>
            <span>{(m.volumeMm3 / 1000).toFixed(2)} cm³ solid</span>
          </div>
        )}
        <div className="part-export-btns">
          <button type="button" disabled={!!busyKey} onClick={() => triggerExport(spec.id, 'stl')}>
            <Download size={12} /> {busyKey === `${spec.id}:stl` ? '...' : 'STL'}
          </button>
          <button type="button" disabled={!!busyKey} onClick={() => triggerExport(spec.id, 'step')}>
            <Download size={12} /> {busyKey === `${spec.id}:step` ? '...' : 'STEP'}
          </button>
          <button
            type="button"
            className={isMultiMat ? 'accent-btn' : ''}
            disabled={!!busyKey}
            onClick={() => triggerExport(spec.id, '3mf')}
          >
            <Layers size={12} /> {busyKey === `${spec.id}:3mf` ? '...' : isMultiMat ? 'Multi-Mat 3MF' : '3MF'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="panel-scroll">
      <div className="export-hero-card">
        <div>
          <h3>{title} CAD Bundle</h3>
          <p>
            All {parts.length} parametric brepjs B-Rep solids in Z-up print-bed orientation (STEP,
            binary STL, multi-material .3MF for {printer.name}).
          </p>
        </div>
        <button
          type="button"
          className="primary-action-btn"
          disabled={busyKey === 'ALL_ZIP'}
          onClick={async () => {
            setBusyKey('ALL_ZIP');
            try {
              await onExportAllZip();
            } finally {
              setBusyKey(null);
            }
          }}
        >
          <FileArchive size={16} />
          <span>{busyKey === 'ALL_ZIP' ? 'Packaging...' : 'Download CAD Kit (.zip)'}</span>
        </button>
      </div>

      {testParts.length > 0 && (
        <section className="cfg-section">
          <div className="section-head-inline">
            <h3>Pre-Print Fit Calibration Kit</h3>
            <button type="button" className="ghost-link-btn" onClick={onViewBed}>
              Preview on {printer.shortName} Bed →
            </button>
          </div>
          <div className="parts-list">{testParts.map(renderCard)}</div>
        </section>
      )}

      <section className="cfg-section">
        <div className="section-head-inline">
          <h3>Emitted Exact B-Rep Solids</h3>
          <button type="button" className="ghost-link-btn" onClick={onViewBed}>
            Preview on {printer.shortName} Bed →
          </button>
        </div>
        <div className="parts-list">{prodParts.map(renderCard)}</div>
      </section>

      {extraExports && extraExports.length > 0 && (
        <section className="cfg-section">
          <h3>Laser / Companion Vector Exports</h3>
          <div className="parts-list">
            {extraExports.map((exp) => (
              <div key={exp.id} className="part-card">
                <div className="part-card-top">
                  <div>
                    <div className="part-title-row">
                      <strong>{exp.label}</strong>
                    </div>
                    <p className="part-role">{exp.description}</p>
                  </div>
                </div>
                <div className="part-export-btns">
                  <button
                    type="button"
                    className="accent-btn"
                    onClick={() => {
                      const { blob, filename } = exp.generate(config);
                      downloadBlob(blob, filename);
                    }}
                  >
                    <Download size={12} /> Download
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
