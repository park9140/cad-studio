import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Package,
  Printer,
  ShoppingBag,
  Sliders,
} from 'lucide-react';
import {
  computeSchemaGeometryFingerprint,
  type DeclarativeCadProject,
  loadPrebuiltDefaultMeshes,
  type SerializedPartMesh,
} from '@cad-studio/cad-core';
import { AssemblyTimeline } from './AssemblyTimeline';
import { BomPanel } from './BomPanel';
import { downloadBlob } from './FormControls';
import { GenericModelsPrintPanel } from './GenericModelsPrintPanel';
import { MaterialsPanel } from './MaterialsPanel';
import { SchemaConfigPanel } from './SchemaConfigPanel';
import { StudioShell } from './StudioShell';
import { DeclarativeViewport, type DeclarativeViewMode } from '../three/DeclarativeViewport';

type RightTab = 'configure' | 'models' | 'materials' | 'bom';

interface DeclarativeCadStudioProps<TConfig extends object, TPartId extends string> {
  project: DeclarativeCadProject<TConfig, TPartId>;
}

/**
 * Schema-driven parametric CAD studio runtime.
 * Renders deterministic user parameter controls (sliders/toggles/swatches), prebuilt B-Rep startup,
 * lazy OCCT rebuilds, WebGL assembly & printer bed views, BOM, and STL/STEP/3MF exports.
 */
export function DeclarativeCadStudio<TConfig extends object, TPartId extends string>({
  project,
}: DeclarativeCadStudioProps<TConfig, TPartId>) {
  const [config, setConfig] = useState<TConfig>(project.defaultConfig);
  const [activeTab, setActiveTab] = useState<RightTab>('configure');
  const [meshes, setMeshes] = useState<Partial<Record<TPartId, SerializedPartMesh<TPartId>>>>({});
  const [isBuildingCad, setIsBuildingCad] = useState(true);
  const [buildStatusText, setBuildStatusText] = useState('Loading prebuilt B-Rep meshes...');
  const [cadError, setCadError] = useState<string | null>(null);

  const phases = useMemo(() => project.getAssemblyPhases(config), [project, config]);
  const [viewMode, setViewMode] = useState<DeclarativeViewMode>('assembly');
  const [timelineProgress, setTimelineProgress] = useState(() => Math.max(1, phases.length));
  const [isPlaying, setIsPlaying] = useState(false);
  const [playSpeed, setPlaySpeed] = useState(1);
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [showEdges, setShowEdges] = useState(true);
  const [priceOverrides, setPriceOverrides] = useState<Record<string, number>>({});

  const [inspectorOpen, setInspectorOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 900 : true
  );
  const [timelineOpen, setTimelineOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 900 : true
  );
  const [focusModelMode, setFocusModelMode] = useState(false);

  const defaultGeoSig = useMemo(
    () => computeSchemaGeometryFingerprint(project.defaultConfig, project.parameterSections),
    [project]
  );
  const geoSig = useMemo(
    () => computeSchemaGeometryFingerprint(config, project.parameterSections),
    [project, config]
  );

  const latestReqSigRef = useRef('');
  const prebuiltCacheRef = useRef<Partial<Record<TPartId, SerializedPartMesh<TPartId>>> | null>(null);

  useEffect(() => {
    latestReqSigRef.current = geoSig;
    let cancelled = false;

    const runLiveOcctBuild = async () => {
      setIsBuildingCad(true);
      setCadError(null);
      setBuildStatusText('Loading OCCT kernel & rebuilding B-Rep...');
      try {
        const res = await project.cadClient.buildAll(config, (c, t, part) => {
          if (!cancelled && latestReqSigRef.current === geoSig) {
            setBuildStatusText(`B-Rep ${c + 1}/${t}: ${part}`);
          }
        });
        if (!cancelled && latestReqSigRef.current === geoSig) {
          setMeshes(res.parts);
          setIsBuildingCad(false);
          setBuildStatusText(`Built in ${(res.elapsedMs / 1000).toFixed(2)}s`);
        }
      } catch (err) {
        if (!cancelled && latestReqSigRef.current === geoSig) {
          setIsBuildingCad(false);
          setCadError(err instanceof Error ? err.message : String(err));
        }
      }
    };

    if (geoSig === defaultGeoSig) {
      if (prebuiltCacheRef.current) {
        setMeshes(prebuiltCacheRef.current);
        setCadError(null);
        setIsBuildingCad(false);
        setBuildStatusText('Prebuilt B-Rep ready');
        return;
      }
      setIsBuildingCad(true);
      setCadError(null);
      void loadPrebuiltDefaultMeshes<TPartId>(project.prebuiltMeshesUrl, geoSig).then((prebuilt) => {
        if (cancelled || latestReqSigRef.current !== geoSig) return;
        if (prebuilt) {
          prebuiltCacheRef.current = prebuilt;
          setMeshes(prebuilt);
          setIsBuildingCad(false);
          setBuildStatusText('Prebuilt B-Rep ready');
        } else {
          void runLiveOcctBuild();
        }
      });
      return () => {
        cancelled = true;
      };
    }

    const timer = setTimeout(() => void runLiveOcctBuild(), 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [geoSig, defaultGeoSig, project]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isPlaying) return;
    let lastTs = performance.now();
    let rafId = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      setTimelineProgress((prev) => {
        const next = prev + dt * 0.65 * playSpeed;
        if (next >= phases.length) {
          setIsPlaying(false);
          return phases.length;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, playSpeed, phases.length]);

  const handlePatchConfig = useCallback((patch: Partial<TConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleExportPart = useCallback(
    async (partId: TPartId, format: 'stl' | 'step' | '3mf') => {
      setIsBuildingCad(true);
      setBuildStatusText(`Initializing OCCT & exporting ${partId}.${format}...`);
      try {
        const { blob, filename } = await project.cadClient.exportPart(config, partId, format);
        downloadBlob(blob, filename);
      } finally {
        setIsBuildingCad(false);
      }
    },
    [project, config]
  );

  const handleExportAllZip = useCallback(async () => {
    setIsBuildingCad(true);
    setBuildStatusText('Initializing OCCT & packaging CAD ZIP...');
    try {
      const { blob, filename } = await project.cadClient.exportAllZip(config);
      downloadBlob(blob, filename);
    } finally {
      setIsBuildingCad(false);
    }
  }, [project, config]);

  const printer = project.getPrinter(config);
  const warnings = project.getWarnings(config);
  const badges = project.getStatusBadges(config);
  const bomReport = useMemo(() => project.computeBomReport(config, meshes), [project, config, meshes]);

  return (
    <StudioShell
      brandTitle={project.title}
      brandSubtitle={project.getSubtitle(config)}
      statusBadges={
        <>
          {badges.map((b) => (
            <span key={b.label} className={`eng-pill ${b.ok ? 'ok' : 'warn'}`}>
              {b.ok ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
              {b.label}
            </span>
          ))}
        </>
      }
      cadError={cadError}
      warnings={warnings}
      tabs={[
        { id: 'configure', label: 'Configure', icon: Sliders },
        { id: 'models', label: 'Models & Print', icon: Printer },
        { id: 'materials', label: 'Materials', icon: Package },
        { id: 'bom', label: 'BOM', icon: ShoppingBag },
      ]}
      activeTab={activeTab}
      onChangeTab={setActiveTab}
      inspectorOpen={inspectorOpen}
      onToggleInspector={() => setInspectorOpen((p) => !p)}
      focusModelMode={focusModelMode}
      onToggleFocusMode={setFocusModelMode}
      tabContent={
        <>
          {activeTab === 'configure' && (
            <SchemaConfigPanel
              sections={project.parameterSections}
              config={config}
              onChange={handlePatchConfig}
            />
          )}
          {activeTab === 'models' && (
            <GenericModelsPrintPanel
              title={project.title}
              config={config}
              printer={printer}
              parts={project.parts}
              meshes={meshes}
              onExportPart={handleExportPart}
              onExportAllZip={handleExportAllZip}
              onViewBed={() => setViewMode('bed')}
              extraExports={project.extraExports}
            />
          )}
          {activeTab === 'materials' && <MaterialsPanel report={bomReport} />}
          {activeTab === 'bom' && (
            <BomPanel
              report={bomReport}
              priceOverrides={priceOverrides}
              onUpdatePrice={(id, p) => setPriceOverrides((prev) => ({ ...prev, [id]: p }))}
              onResetPrices={() => setPriceOverrides({})}
              bannerNote={project.bomBannerNote?.(config, bomReport)}
              csvFilename={project.bomCsvFilename ?? `${project.id}_bom.csv`}
            />
          )}
        </>
      }
      viewport={
        <DeclarativeViewport
          project={project}
          config={config}
          meshes={meshes}
          viewMode={viewMode}
          timelineProgress={timelineProgress}
          explodeFactor={explodeFactor}
          showEdges={showEdges}
          onChangeViewMode={setViewMode}
          onChangeExplodeFactor={setExplodeFactor}
          onToggleEdges={() => setShowEdges((p) => !p)}
          isBuildingCad={isBuildingCad}
          buildStatusText={buildStatusText}
          focusModelMode={focusModelMode}
          onExitFocusMode={() => setFocusModelMode(false)}
        />
      }
      timeline={
        <AssemblyTimeline
          phases={phases}
          progress={timelineProgress}
          isPlaying={isPlaying}
          speed={playSpeed}
          isOpen={timelineOpen}
          onToggleOpen={() => setTimelineOpen((p) => !p)}
          onChangeProgress={(v) => {
            setIsPlaying(false);
            setTimelineProgress(v);
          }}
          onTogglePlay={() => {
            if (!isPlaying && timelineProgress >= phases.length - 0.05) {
              setTimelineProgress(0);
            }
            setIsPlaying((p) => !p);
          }}
          onReset={() => {
            setIsPlaying(false);
            setTimelineProgress(0);
          }}
          onChangeSpeed={setPlaySpeed}
        />
      }
    />
  );
}
