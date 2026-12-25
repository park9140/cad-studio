import type {
  ParameterField,
  ParameterSection,
  PrinterProfileId,
} from '@cad-studio/cad-core';
import { PrinterSelector, SwatchRow } from './FormControls';

interface SchemaConfigPanelProps<TConfig extends object> {
  sections: ReadonlyArray<ParameterSection<TConfig>>;
  config: TConfig;
  onChange: (patch: Partial<TConfig>) => void;
}

export function SchemaConfigPanel<TConfig extends object>({
  sections,
  config,
  onChange,
}: SchemaConfigPanelProps<TConfig>) {
  const rec = config as Record<string, unknown>;

  const renderField = (field: ParameterField<TConfig>) => {
    if (field.visibleWhen && !field.visibleWhen(config)) return null;

    if (field.kind === 'printer') {
      return (
        <PrinterSelector
          key={`printer:${field.key}`}
          printerProfile={rec[field.key] as PrinterProfileId}
          onChange={(pid) => onChange({ [field.key]: pid } as Partial<TConfig>)}
        />
      );
    }

    if (field.kind === 'swatch') {
      const fam = typeof field.family === 'function' ? field.family(config) : field.family;
      return (
        <SwatchRow
          key={`swatch:${field.key}`}
          label={field.label}
          family={fam}
          selectedId={String(rec[field.key] ?? '')}
          onSelect={(id) => onChange({ [field.key]: id } as Partial<TConfig>)}
        />
      );
    }

    if (field.kind === 'summary') {
      const lines = field.renderLines(config);
      return (
        <div key={`summary:${field.id}`} className="pinwheel-summary-box">
          {lines.map((line, i) => (
            <span key={i}>{line}</span>
          ))}
        </div>
      );
    }

    if (field.kind === 'slider') {
      const val = Number(rec[field.key] ?? field.min);
      const formatted = field.formatValue
        ? field.formatValue(val, config)
        : `${val}${field.unit ? ` ${field.unit}` : ''}`;
      const isInteger = Number.isInteger(field.step);

      return (
        <label key={`slider:${field.key}`} className="slider-field">
          <div className="slider-head">
            <span>{field.label}</span>
            <strong>{formatted}</strong>
          </div>
          <input
            type="range"
            min={field.min}
            max={field.max}
            step={field.step}
            value={val}
            onChange={(e) => {
              const nextVal = isInteger
                ? parseInt(e.target.value, 10)
                : parseFloat(e.target.value);
              onChange({ [field.key]: nextVal } as Partial<TConfig>);
            }}
          />
          {field.note && <span className="field-sub-note">{field.note}</span>}
        </label>
      );
    }

    if (field.kind === 'segmented') {
      const currentVal = rec[field.key];
      return (
        <div
          key={`seg:${field.key}`}
          className={`seg-row ${field.vertical ? 'vertical' : ''}`}
        >
          <span className="field-label">{field.label}</span>
          <div className={`seg-control ${field.vertical ? 'vertical' : ''}`}>
            {field.options.map((opt) => (
              <button
                key={String(opt.value)}
                type="button"
                className={currentVal === opt.value ? 'active' : ''}
                onClick={() =>
                  onChange({
                    ...(opt.patch ?? {}),
                    [field.key]: opt.value,
                  } as Partial<TConfig>)
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
          {field.note && <span className="field-sub-note">{field.note}</span>}
        </div>
      );
    }

    // Toggle
    const checked = Boolean(rec[field.key]);
    return (
      <div key={`toggle:${field.key}`} className="toggle-row">
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => onChange({ [field.key]: e.target.checked } as Partial<TConfig>)}
          />
          <span>{field.label}</span>
        </label>
        {field.note && <span className="field-sub-note">{field.note}</span>}
      </div>
    );
  };

  return (
    <div className="panel-scroll">
      {sections.map((section) => {
        if (section.visibleWhen && !section.visibleWhen(config)) return null;
        // Printer field renders its own full <section className="cfg-section">
        if (section.fields.length === 1 && section.fields[0].kind === 'printer') {
          return renderField(section.fields[0]);
        }
        return (
          <section key={section.id} className="cfg-section">
            <h3>{section.title}</h3>
            {section.fields.map(renderField)}
          </section>
        );
      })}
    </div>
  );
}
