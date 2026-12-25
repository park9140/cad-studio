import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Layers, Minimize2 } from 'lucide-react';
import type {
  AssemblyPartPlacement,
  BedJobSpec,
  DeclarativeCadProject,
  SerializedPartMesh,
  ViewportMaterialKey,
} from '@cad-studio/cad-core';
import { buildPrinterBedBase } from './bedVisualizer';
import {
  buildGeometryBundles,
  easeOutCubic,
  makePartInstance,
  phaseFraction,
  type PartGeometryBundle,
} from './geometryUtils';

export type DeclarativeViewMode = 'assembly' | 'bed';

interface DeclarativeViewportProps<TConfig extends object, TPartId extends string> {
  project: DeclarativeCadProject<TConfig, TPartId>;
  config: TConfig;
  meshes: Partial<Record<TPartId, SerializedPartMesh<TPartId>>>;
  viewMode: DeclarativeViewMode;
  timelineProgress: number;
  explodeFactor: number;
  showEdges: boolean;
  onChangeViewMode: (m: DeclarativeViewMode) => void;
  onChangeExplodeFactor: (v: number) => void;
  onToggleEdges: () => void;
  isBuildingCad: boolean;
  buildStatusText: string;
  focusModelMode: boolean;
  onExitFocusMode: () => void;
}

interface AnimatedInstance<TPartId extends string> {
  group: THREE.Group;
  spec: AssemblyPartPlacement<TPartId>;
}

interface AnimatedRefInstance {
  object: THREE.Object3D;
  position: [number, number, number];
  explodeOffset?: [number, number, number];
  phaseStep?: number;
  mountOffset?: [number, number, number];
}

interface SceneAnimState<TPartId extends string> {
  assemblyGroup: THREE.Group;
  bedGroup: THREE.Group;
  instances: AnimatedInstance<TPartId>[];
  refInstances: AnimatedRefInstance[];
}

interface ViewportVisibilityState {
  viewMode: DeclarativeViewMode;
  timelineProgress: number;
  explodeFactor: number;
  showEdges: boolean;
}

function applyVisibilityAndAnimation<TPartId extends string>(
  refs: SceneAnimState<TPartId>,
  floorGrid: THREE.GridHelper | null,
  state: ViewportVisibilityState
): void {
  refs.assemblyGroup.visible = state.viewMode === 'assembly';
  refs.bedGroup.visible = state.viewMode === 'bed';
  if (floorGrid) {
    floorGrid.visible = state.viewMode === 'assembly';
  }

  refs.assemblyGroup.traverse((o) => {
    if (o.userData.isCadEdge) o.visible = state.showEdges;
  });
  refs.bedGroup.traverse((o) => {
    if (o.userData.isCadEdge) o.visible = state.showEdges;
  });

  for (const inst of refs.instances) {
    const step = inst.spec.phaseStep ?? 1;
    const frac = easeOutCubic(phaseFraction(state.timelineProgress, step));
    inst.group.visible = frac > 0.02;

    const exp = inst.spec.explodeOffset ?? [0, 0, 0];
    const mount = inst.spec.mountOffset ?? [0, 0, 0];
    inst.group.position.set(
      inst.spec.position[0] + exp[0] * state.explodeFactor + mount[0] * (1 - frac),
      inst.spec.position[1] + exp[1] * state.explodeFactor + mount[1] * (1 - frac),
      inst.spec.position[2] + exp[2] * state.explodeFactor + mount[2] * (1 - frac)
    );
  }

  for (const refInst of refs.refInstances) {
    const step = refInst.phaseStep ?? 1;
    const frac = easeOutCubic(phaseFraction(state.timelineProgress, step));
    refInst.object.visible = frac > 0.02;

    const exp = refInst.explodeOffset ?? [0, 0, 0];
    const mount = refInst.mountOffset ?? [0, 0, 0];
    refInst.object.position.set(
      refInst.position[0] + exp[0] * state.explodeFactor + mount[0] * (1 - frac),
      refInst.position[1] + exp[1] * state.explodeFactor + mount[1] * (1 - frac),
      refInst.position[2] + exp[2] * state.explodeFactor + mount[2] * (1 - frac)
    );
  }
}

export function DeclarativeViewport<TConfig extends object, TPartId extends string>({
  project,
  config,
  meshes,
  viewMode,
  timelineProgress,
  explodeFactor,
  showEdges,
  onChangeViewMode,
  onChangeExplodeFactor,
  onToggleEdges,
  isBuildingCad,
  buildStatusText,
  focusModelMode,
  onExitFocusMode,
}: DeclarativeViewportProps<TConfig, TPartId>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const floorGridRef = useRef<THREE.GridHelper | null>(null);
  const rootGroupRef = useRef<THREE.Group | null>(null);
  const animRef = useRef<SceneAnimState<TPartId> | null>(null);
  const viewStateRef = useRef<ViewportVisibilityState>({
    viewMode,
    timelineProgress,
    explodeFactor,
    showEdges,
  });
  viewStateRef.current = { viewMode, timelineProgress, explodeFactor, showEdges };

  const bedJobs: BedJobSpec<TPartId>[] = useMemo(() => project.getBedJobs(config), [project, config]);
  const [selectedJobId, setSelectedJobId] = useState<string>(() => bedJobs[0]?.id ?? 'default');
  const [controlsOpen, setControlsOpen] = useState(true);

  useEffect(() => {
    if (!bedJobs.some((j) => j.id === selectedJobId)) {
      setSelectedJobId(bedJobs[0]?.id ?? 'default');
    }
  }, [bedJobs, selectedJobId]);

  const activeBedJob = bedJobs.find((j) => j.id === selectedJobId) ?? bedJobs[0];

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c1118');
    sceneRef.current = scene;

    const camDefaults = project.cameraDefaults ?? {
      assemblyPos: [180, 145, 210] as [number, number, number],
      assemblyTarget: [0, 15, 0] as [number, number, number],
    };
    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.5,
      6000
    );
    camera.position.set(...camDefaults.assemblyPos);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
    renderer.shadowMap.enabled = true;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(...camDefaults.assemblyTarget);
    controlsRef.current = controls;

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.85));
    const key = new THREE.DirectionalLight(0xffffff, 1.55);
    key.position.set(180, 260, 180);
    key.castShadow = true;
    scene.add(key);

    const floorGrid = new THREE.GridHelper(640, 24, 0x334155, 0x1e293b);
    floorGrid.position.y = -48;
    scene.add(floorGrid);
    floorGridRef.current = floorGrid;

    const resizeObs = new ResizeObserver(() => {
      if (!container) return;
      camera.aspect = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
    });
    resizeObs.observe(container);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      controls.dispose();
      renderer.dispose();
      floorGridRef.current = null;
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [project]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (rootGroupRef.current) {
      scene.remove(rootGroupRef.current);
      rootGroupRef.current = null;
    }

    const printer = project.getPrinter(config);
    const colors = project.getPaletteColors(config);
    const bundles = buildGeometryBundles(meshes);
    const root = new THREE.Group();
    const disposables: Array<{ dispose(): void }> = [];
    for (const bundle of Object.values(bundles) as Array<PartGeometryBundle | undefined>) {
      if (!bundle) continue;
      disposables.push(bundle.meshGeo, bundle.edgeGeo);
    }
    const trackGeo = <T extends THREE.BufferGeometry>(g: T) => {
      disposables.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T) => {
      disposables.push(m);
      return m;
    };

    const mats: Record<ViewportMaterialKey, THREE.Material> = {
      rigid: trackMat(
        new THREE.MeshStandardMaterial({ color: colors.rigidHex, roughness: 0.42, metalness: 0.08 })
      ),
      tpu: trackMat(
        new THREE.MeshStandardMaterial({ color: colors.tpuHex, roughness: 0.58, metalness: 0.04 })
      ),
      accent: trackMat(
        new THREE.MeshStandardMaterial({
          color: colors.accentHex ?? '#38bdf8',
          roughness: 0.45,
          metalness: 0.1,
        })
      ),
      secondary: trackMat(
        new THREE.MeshStandardMaterial({
          color: colors.secondaryHex ?? '#64748b',
          roughness: 0.5,
          metalness: 0.1,
        })
      ),
    };
    const edgeMat = trackMat(
      new THREE.LineBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.45 })
    ) as THREE.LineBasicMaterial;

    // 1. Assembly group
    const assemblyGroup = new THREE.Group();
    const refSolids = project.getReferenceSolids?.(config) ?? [];
    for (const ref of refSolids) {
      const m = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(ref.size[0], ref.size[1], ref.size[2])),
        trackMat(
          new THREE.MeshStandardMaterial({
            color: ref.colorHex,
            roughness: 0.82,
            transparent: (ref.opacity ?? 1) < 1,
            opacity: ref.opacity ?? 1,
          })
        )
      );
      m.position.set(...ref.position);
      if (ref.rotation) m.rotation.set(...ref.rotation);
      m.receiveShadow = true;
      assemblyGroup.add(m);
    }

    const refInstances: AnimatedRefInstance[] = [];
    const customRefs = project.buildReferenceScene?.(config, {
      group: assemblyGroup,
      trackDisposable: (d) => disposables.push(d),
    });
    if (customRefs) {
      for (const r of customRefs) {
        refInstances.push({
          object: r.object as THREE.Object3D,
          position: r.position,
          explodeOffset: r.explodeOffset,
          phaseStep: r.phaseStep,
          mountOffset: r.mountOffset,
        });
      }
    }

    const instances: AnimatedInstance<TPartId>[] = [];
    for (const placement of project.getAssemblyPlacements(config)) {
      const g = makePartInstance(bundles[placement.partId], mats[placement.materialKey], edgeMat, [
        24,
        24,
        24,
      ]);
      if (placement.rotation) {
        g.rotation.set(...placement.rotation);
      }
      g.position.set(...placement.position);
      assemblyGroup.add(g);
      instances.push({ group: g, spec: placement });
    }

    // 2. Printer Bed group (CAD Z-up -> Three Y-up via rotation.x = -PI/2)
    const bedGroup = new THREE.Group();
    bedGroup.rotation.x = -Math.PI * 0.5;
    buildPrinterBedBase(bedGroup, printer, trackGeo, trackMat);

    if (activeBedJob) {
      for (const bp of activeBedJob.placements) {
        const g = makePartInstance(bundles[bp.partId], mats[bp.materialKey], edgeMat);
        if (bp.rotation) {
          g.rotation.set(...bp.rotation);
        }
        g.position.set(...bp.position);
        bedGroup.add(g);
      }
      if (activeBedJob.showPrimeTower && printer.hasPrimeTower) {
        const halfY = printer.bedYMm * 0.5;
        const towerRigid = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(30, 18, 25)), mats.rigid);
        towerRigid.position.set(-printer.bedXMm * 0.35, halfY - 18, 12.5);
        bedGroup.add(towerRigid);
      }
    }

    root.add(assemblyGroup, bedGroup);
    scene.add(root);
    rootGroupRef.current = root;
    animRef.current = { assemblyGroup, bedGroup, instances, refInstances };
    applyVisibilityAndAnimation(animRef.current, floorGridRef.current, viewStateRef.current);

    return () => {
      disposables.forEach((d) => d.dispose());
    };
  }, [project, config, meshes, activeBedJob]);

  useEffect(() => {
    const refs = animRef.current;
    if (!refs) return;
    applyVisibilityAndAnimation(refs, floorGridRef.current, {
      viewMode,
      timelineProgress,
      explodeFactor,
      showEdges,
    });
  }, [project, activeBedJob, viewMode, timelineProgress, explodeFactor, showEdges, config, meshes]);

  useEffect(() => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const camDefaults = project.cameraDefaults ?? {
      assemblyPos: [180, 145, 210] as [number, number, number],
      assemblyTarget: [0, 15, 0] as [number, number, number],
      bedPos: [220, 240, 270] as [number, number, number],
      bedTarget: [0, 35, 0] as [number, number, number],
    };
    if (viewMode === 'bed') {
      cam.position.set(...(camDefaults.bedPos ?? [220, 240, 270]));
      ctrl.target.set(...(camDefaults.bedTarget ?? [0, 35, 0]));
    } else {
      cam.position.set(...camDefaults.assemblyPos);
      ctrl.target.set(...camDefaults.assemblyTarget);
    }
  }, [viewMode, project]);

  const printer = project.getPrinter(config);

  return (
    <div className="viewport-shell">
      <div ref={containerRef} className="three-canvas-host" />
      {focusModelMode ? (
        <button type="button" className="exit-focus-pill" onClick={onExitFocusMode}>
          <Minimize2 size={14} />
          <span>Show UI</span>
        </button>
      ) : (
        <>
          <div className="viewport-top-bar">
            <div className="view-pill-group">
              <button
                type="button"
                className={`view-pill ${viewMode === 'assembly' ? 'active' : ''}`}
                onClick={() => onChangeViewMode('assembly')}
              >
                Assembly View
              </button>
              <button
                type="button"
                className={`view-pill ${viewMode === 'bed' ? 'active' : ''}`}
                onClick={() => onChangeViewMode('bed')}
              >
                {printer.shortName} Bed ({printer.bedLabel})
              </button>
            </div>
            <div className="viewport-status-chip">
              <span className={`dot ${isBuildingCad ? 'pulse' : 'ok'}`} />
              <span>{isBuildingCad ? buildStatusText : 'brepjs OCCT Ready'}</span>
            </div>
          </div>

          {viewMode === 'bed' && bedJobs.length > 1 && (
            <div className="floating-hud u1-hud">
              <div className="hud-header-row">
                <div className="hud-title">
                  {printer.name} Build Plates ({printer.bedXMm} × {printer.bedYMm} × {printer.bedZMm} mm)
                </div>
              </div>
              <div className="u1-job-tabs">
                {bedJobs.map((job) => (
                  <button
                    key={job.id}
                    type="button"
                    className={`u1-job-btn ${(activeBedJob?.id ?? '') === job.id ? 'active' : ''}`}
                    onClick={() => setSelectedJobId(job.id)}
                  >
                    {job.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!controlsOpen ? (
            <button type="button" className="floating-layers-pill" onClick={() => setControlsOpen(true)}>
              <Layers size={13} />
              <span>View Controls</span>
            </button>
          ) : (
            <div className="layer-dock">
              <div className="layer-dock-head">
                <div className="layer-explode-row">
                  <span>Explode</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={explodeFactor}
                    onChange={(e) => onChangeExplodeFactor(parseFloat(e.target.value))}
                  />
                </div>
                <button type="button" className="hud-close-btn" onClick={() => setControlsOpen(false)}>
                  ×
                </button>
              </div>
              <div className="layer-chips">
                <button
                  type="button"
                  className={`layer-chip ${showEdges ? 'on' : ''}`}
                  onClick={onToggleEdges}
                >
                  B-Rep Edges
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
