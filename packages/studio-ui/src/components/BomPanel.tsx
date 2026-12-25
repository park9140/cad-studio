import React, { useState } from 'react';
import { Download, ExternalLink, Info, ShoppingCart } from 'lucide-react';
import { type BomLineItem, exportBomCsv, type MaterialAndBomReport } from '@cad-studio/cad-core';

interface BomPanelProps {
  report: MaterialAndBomReport;
  priceOverrides: Record<string, number>;
  onUpdatePrice: (itemId: string, price: number) => void;
  onResetPrices: () => void;
  bannerNote?: React.ReactNode;
  csvFilename?: string;
}

type CategoryFilter = 'All' | BomLineItem['category'];

export const BomPanel: React.FC<BomPanelProps> = ({
  report,
  priceOverrides,
  onUpdatePrice,
  onResetPrices,
  bannerNote,
  csvFilename = 'cad_project_bom.csv',
}) => {
  const [filter, setFilter] = useState<CategoryFilter>('All');

  const categoriesPresent = Array.from(new Set(report.bomItems.map((i) => i.category)));
  const filterOptions: CategoryFilter[] = ['All', ...categoriesPresent];

  const visibleItems =
    filter === 'All'
      ? report.bomItems
      : report.bomItems.filter((item) => item.category === filter);

  const handleDownloadCsv = () => {
    const csv = exportBomCsv(report, priceOverrides);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = csvFilename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="panel-scroll">
      <div className="bom-total-banner">
        <div>
          <span className="bom-banner-label">Estimated Complete Build Cost</span>
          <strong className="bom-banner-price">${report.totalEstimatedCostUsd.toFixed(2)}</strong>
        </div>
        <div className="bom-banner-actions">
          {Object.keys(priceOverrides).length > 0 && (
            <button type="button" className="ghost-link-btn" onClick={onResetPrices}>
              Reset Prices
            </button>
          )}
          <button type="button" className="secondary-btn" onClick={handleDownloadCsv}>
            <Download size={14} /> Export CSV
          </button>
        </div>
      </div>

      {bannerNote && <div className="unified-screw-banner">{bannerNote}</div>}

      <div className="filter-pills">
        {filterOptions.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`filter-pill ${filter === cat ? 'active' : ''}`}
            onClick={() => setFilter(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="bom-list">
        {visibleItems.map((item) => {
          const unitPrice = priceOverrides[item.id] ?? item.defaultUnitPriceUsd;
          const lineTotal = unitPrice * item.packsNeeded;
          return (
            <div key={item.id} className="bom-card">
              <div className="bom-card-top">
                <span className={`cat-badge cat-${item.category.toLowerCase()}`}>
                  {item.category}
                </span>
                <span className="bom-req-qty">Need: <strong>{item.requiredQtyLabel}</strong></span>
              </div>

              <div className="bom-item-name">{item.name}</div>
              <div className="bom-item-spec">{item.spec}</div>

              {item.note && (
                <div className="bom-note">
                  <Info size={13} />
                  <span>{item.note}</span>
                </div>
              )}

              <div className="bom-card-footer">
                <div className="bom-pricing-inputs">
                  <span>{item.packsNeeded}× {item.packLabel}</span>
                  <label className="unit-price-edit" title="Edit unit price">
                    <span>$</span>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={unitPrice}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!Number.isNaN(v) && v >= 0) onUpdatePrice(item.id, v);
                      }}
                    />
                  </label>
                  <strong className="line-total">${lineTotal.toFixed(2)}</strong>
                </div>

                <a
                  href={item.amazonUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="amazon-buy-btn"
                >
                  <ShoppingCart size={13} />
                  <span>{item.amazonUrl.includes('bambulab.com') ? 'Bambu Store' : 'Buy on Amazon'}</span>
                  <ExternalLink size={11} />
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
