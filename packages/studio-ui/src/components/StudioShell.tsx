import React from 'react';
import {
  AlertTriangle,
  Box,
  Maximize2,
  PanelRightClose,
  PanelRightOpen,
  X,
} from 'lucide-react';

export interface StudioTabItem<TTab extends string = string> {
  id: TTab;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
}

interface StudioShellProps<TTab extends string = string> {
  brandTitle: string;
  brandSubtitle: string;
  statusBadges: React.ReactNode;
  cadError: string | null;
  warnings: ReadonlyArray<string>;
  viewport: React.ReactNode;
  timeline?: React.ReactNode;
  tabs: ReadonlyArray<StudioTabItem<TTab>>;
  activeTab: TTab;
  onChangeTab: (tab: TTab) => void;
  tabContent: React.ReactNode;
  drawerTitle?: string;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  focusModelMode: boolean;
  onToggleFocusMode: (next: boolean) => void;
}

export function StudioShell<TTab extends string = string>({
  brandTitle,
  brandSubtitle,
  statusBadges,
  cadError,
  warnings,
  viewport,
  timeline,
  tabs,
  activeTab,
  onChangeTab,
  tabContent,
  drawerTitle = 'CAD Config, Exports & BOM',
  inspectorOpen,
  onToggleInspector,
  focusModelMode,
  onToggleFocusMode,
}: StudioShellProps<TTab>) {
  return (
    <div className="app-shell">
      {!focusModelMode && (
        <header className="studio-header">
          <div className="header-top-row">
            <div className="brand-block">
              <div className="brand-logo">
                <Box size={18} />
              </div>
              <div className="brand-text-wrap">
                <h1>{brandTitle}</h1>
                <span className="brand-sub">{brandSubtitle}</span>
              </div>
            </div>

            <div className="header-panel-actions">
              <button
                type="button"
                className="header-action-btn"
                onClick={() => onToggleFocusMode(true)}
                title="Collapse All UI for Unobstructed 3D View"
                aria-label="Focus 3D Model"
              >
                <Maximize2 size={14} />
                <span>Focus 3D</span>
              </button>
              <button
                type="button"
                className={`header-action-btn ${inspectorOpen ? 'active' : ''}`}
                onClick={onToggleInspector}
                title={inspectorOpen ? 'Collapse Side Panel' : 'Open Side Panel'}
                aria-label={inspectorOpen ? 'Collapse Side Panel' : 'Open Side Panel'}
              >
                {inspectorOpen ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
                <span>{inspectorOpen ? 'Hide Panels' : 'Panels'}</span>
              </button>
            </div>
          </div>

          <div className="status-badges">{statusBadges}</div>
        </header>
      )}

      <div className={`studio-main ${!inspectorOpen || focusModelMode ? 'inspector-collapsed' : ''}`}>
        <div className="viewport-column">
          {!focusModelMode && cadError && (
            <div className="error-banner">
              <AlertTriangle size={15} />
              <span>CAD Kernel Error: {cadError}</span>
            </div>
          )}

          {!focusModelMode && warnings.length > 0 && (
            <div className="warning-banner">
              <AlertTriangle size={14} />
              <span>{warnings[0]}</span>
            </div>
          )}

          {viewport}
          {!focusModelMode && timeline}
        </div>

        {!focusModelMode && inspectorOpen && (
          <div
            className="mobile-drawer-scrim"
            onClick={onToggleInspector}
            aria-hidden="true"
          />
        )}

        {!focusModelMode && inspectorOpen && (
          <aside className="inspector-column" aria-label="Design Inspector">
            <div className="inspector-drawer-bar">
              <div className="drawer-handle-pill" />
              <span className="drawer-title">{drawerTitle}</span>
              <button
                type="button"
                className="drawer-close-btn"
                onClick={onToggleInspector}
                aria-label="Close Side Panel"
              >
                <X size={15} />
                <span>Collapse</span>
              </button>
            </div>

            <nav className="inspector-tabs" role="tablist">
              {tabs.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === t.id}
                    className={`tab-btn ${activeTab === t.id ? 'active' : ''}`}
                    onClick={() => onChangeTab(t.id)}
                  >
                    <Icon size={14} />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </nav>

            {tabContent}
          </aside>
        )}
      </div>
    </div>
  );
}
