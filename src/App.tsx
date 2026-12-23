import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Ruler, Upload } from 'lucide-react';
import { InspectorBar } from './components/InspectorBar';
import { MaterialsPanel } from './components/MaterialsPanel';
import { TopBar } from './components/TopBar';
import { createDemoHouseSchematic } from './data/demoHouse';
import { parseSchematicFile } from './parser/schematicLoader';
import {
  CameraPreset,
  Coord3,
  HoveredBlock,
  MeasurePoints,
  Schematic,
  ViewMode,
} from './types/schematic';
import { parseResourcePackZip } from './viewer/resourcePack';
import { vanillaAtlas } from './viewer/vanillaTextures';

// Lazy-load Three.js viewport so main app bundle stays tiny
const Viewport3D = React.lazy(() =>
  import('./viewer/Viewport3D').then((m) => ({ default: m.Viewport3D })),
);

interface SavedProgress {
  completedLayers: number[];
  checkedMaterials: string[];
  worldOffset: Coord3;
  activeLayer: number;
}

const STORAGE_PREFIX = 'litematicabuilder_progress_v1_';

function loadProgress(id: string, maxY: number): SavedProgress {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + id);
    if (!raw) {
      return {
        completedLayers: [],
        checkedMaterials: [],
        worldOffset: { x: 0, y: 64, z: 0 },
        activeLayer: Math.min(2, maxY),
      };
    }
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    return {
      completedLayers: Array.isArray(parsed.completedLayers) ? parsed.completedLayers : [],
      checkedMaterials: Array.isArray(parsed.checkedMaterials) ? parsed.checkedMaterials : [],
      worldOffset: parsed.worldOffset ?? { x: 0, y: 64, z: 0 },
      activeLayer:
        typeof parsed.activeLayer === 'number'
          ? Math.max(0, Math.min(maxY, parsed.activeLayer))
          : 0,
    };
  } catch {
    return {
      completedLayers: [],
      checkedMaterials: [],
      worldOffset: { x: 0, y: 64, z: 0 },
      activeLayer: 0,
    };
  }
}

export const App: React.FC = () => {
  const [schematic, setSchematic] = useState<Schematic>(() => createDemoHouseSchematic());
  const [viewMode, setViewMode] = useState<ViewMode>('full');
  const [activeLayer, setActiveLayer] = useState<number>(3);
  const [ghostOpacity, setGhostOpacity] = useState<number>(0.24);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [hideCompleted, setHideCompleted] = useState<boolean>(false);
  const [measureMode, setMeasureMode] = useState<boolean>(false);
  const [measurePoints, setMeasurePoints] = useState<MeasurePoints>({ a: null, b: null });

  const [highlightedBlock, setHighlightedBlock] = useState<string | null>(null);
  const [hoveredBlock, setHoveredBlock] = useState<HoveredBlock | null>(null);
  const [selectedBlock, setSelectedBlock] = useState<HoveredBlock | null>(null);
  const [completedLayers, setCompletedLayers] = useState<Set<number>>(new Set());
  const [checkedMaterials, setCheckedMaterials] = useState<Set<string>>(new Set());
  const [worldOffset, setWorldOffset] = useState<Coord3>({ x: 0, y: 64, z: 0 });
  const [cameraPresetRequest, setCameraPresetRequest] = useState<{
    preset: CameraPreset;
    seq: number;
  } | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [vanillaReadyVersion, setVanillaReadyVersion] = useState<number>(0);
  const [packVersion, setPackVersion] = useState<number>(0);
  const [activePackName, setActivePackName] = useState<string | null>(null);
  const [textureStatus, setTextureStatus] = useState<string>('Cargando texturas MC...');

  const maxLayer = Math.max(0, schematic.size.y - 1);

  // Preload official vanilla Minecraft PNG textures (or active Resource Pack overrides)
  useEffect(() => {
    let cancelled = false;
    const packName = vanillaAtlas.getActivePackName();
    setTextureStatus(packName ? `Cargando pack "${packName}"...` : 'Cargando texturas MC...');
    vanillaAtlas
      .preloadForSchematic(schematic)
      .then(({ loaded }) => {
        if (cancelled) return;
        setVanillaReadyVersion((v) => v + 1);
        if (packName) {
          setTextureStatus(`Pack: ${packName}`);
        } else {
          setTextureStatus(
            loaded > 0 ? 'Texturas: Minecraft Original' : 'Texturas: Modo Offline',
          );
        }
      })
      .catch(() => {
        if (!cancelled) setTextureStatus('Texturas: Modo Offline');
      });
    return () => {
      cancelled = true;
    };
  }, [schematic, packVersion]);

  // Restore saved progress when schematic changes
  useEffect(() => {
    const saved = loadProgress(schematic.id, maxLayer);
    setCompletedLayers(new Set(saved.completedLayers));
    setCheckedMaterials(new Set(saved.checkedMaterials));
    setWorldOffset(saved.worldOffset);
    setActiveLayer(saved.activeLayer);
    setHighlightedBlock(null);
    setSelectedBlock(null);
    setHoveredBlock(null);
    setMeasurePoints({ a: null, b: null });
  }, [schematic.id, maxLayer]);

  // Persist progress to localStorage
  useEffect(() => {
    try {
      const payload: SavedProgress = {
        completedLayers: Array.from(completedLayers),
        checkedMaterials: Array.from(checkedMaterials),
        worldOffset,
        activeLayer,
      };
      localStorage.setItem(STORAGE_PREFIX + schematic.id, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [schematic.id, completedLayers, checkedMaterials, worldOffset, activeLayer]);

  const handleLoadResourcePack = useCallback(async (file: File) => {
    setErrorMsg(null);
    setLoadingMsg(`Cargando Resource Pack ${file.name}...`);
    try {
      const buffer = await file.arrayBuffer();
      const pack = await parseResourcePackZip(buffer, file.name);
      vanillaAtlas.applyResourcePack(pack.name, pack.textures);
      setActivePackName(pack.name);
      setPackVersion((v) => v + 1);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al leer el Resource Pack .zip';
      setErrorMsg(msg);
    } finally {
      setLoadingMsg(null);
    }
  }, []);

  const handleClearResourcePack = useCallback(() => {
    vanillaAtlas.clearResourcePack();
    setActivePackName(null);
    setPackVersion((v) => v + 1);
  }, []);

  const handleLoadFile = useCallback(
    async (file: File) => {
      if (file.name.toLowerCase().endsWith('.zip')) {
        await handleLoadResourcePack(file);
        return;
      }

      setErrorMsg(null);
      setLoadingMsg(`Cargando ${file.name}...`);
      try {
        const buffer = await file.arrayBuffer();
        const parsed = await parseSchematicFile(buffer, file.name);
        setSchematic(parsed);
        setViewMode('full');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al leer el archivo de esquema';
        setErrorMsg(msg);
      } finally {
        setLoadingMsg(null);
      }
    },
    [handleLoadResourcePack],
  );

  const handleLoadDemo = useCallback(() => {
    setErrorMsg(null);
    setSchematic(createDemoHouseSchematic());
    setViewMode('full');
  }, []);

  const triggerCameraPreset = useCallback((preset: CameraPreset) => {
    setCameraPresetRequest((prev) => ({ preset, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const toggleLayerComplete = useCallback((layer: number) => {
    setCompletedLayers((prev) => {
      const next = new Set(prev);
      if (next.has(layer)) next.delete(layer);
      else next.add(layer);
      return next;
    });
  }, []);

  const toggleCheckedMaterial = useCallback((blockName: string) => {
    setCheckedMaterials((prev) => {
      const next = new Set(prev);
      if (next.has(blockName)) next.delete(blockName);
      else next.add(blockName);
      return next;
    });
  }, []);

  const toggleHighlight = useCallback((blockName: string) => {
    setHighlightedBlock((prev) => (prev === blockName ? null : blockName));
  }, []);

  const handleMeasureClick = useCallback((pos: Coord3) => {
    setMeasurePoints((prev) => {
      if (!prev.a || (prev.a && prev.b)) {
        return { a: pos, b: null };
      }
      return { a: prev.a, b: pos };
    });
  }, []);

  // PC Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'ArrowUp' || e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        setActiveLayer((y) => Math.min(maxLayer, y + 1));
      } else if (e.key === 'ArrowDown' || e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        setActiveLayer((y) => Math.max(0, y - 1));
      } else if (e.key === '1') {
        setViewMode('full');
      } else if (e.key === '2') {
        setViewMode('upToY');
      } else if (e.key === '3') {
        setViewMode('singleY');
      } else if (e.key === '4') {
        setViewMode('topDown2D');
      } else if (e.key === 'g' || e.key === 'G') {
        setShowGrid((v) => !v);
      } else if (e.key === 'h' || e.key === 'H') {
        setHideCompleted((v) => !v);
      } else if (e.key === 'm' || e.key === 'M') {
        setMeasureMode((v) => !v);
      } else if (e.key === 'r' || e.key === 'R') {
        triggerCameraPreset('iso');
      } else if (e.key === 'Escape') {
        setSelectedBlock(null);
        setHighlightedBlock(null);
        setMeasurePoints({ a: null, b: null });
        setMeasureMode(false);
      } else if (e.key === ' ') {
        e.preventDefault();
        setCompletedLayers((prev) => {
          const next = new Set(prev);
          next.add(activeLayer);
          return next;
        });
        setActiveLayer((y) => Math.min(maxLayer, y + 1));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [maxLayer, activeLayer, triggerCameraPreset]);

  // Global drag & drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget === e.target) setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleLoadFile(file);
  };

  return (
    <div
      className="app-shell"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <TopBar
        schematic={schematic}
        viewMode={viewMode}
        showGrid={showGrid}
        ghostOpacity={ghostOpacity}
        hideCompleted={hideCompleted}
        measureMode={measureMode}
        activePackName={activePackName}
        onFileSelected={handleLoadFile}
        onResourcePackSelected={handleLoadResourcePack}
        onClearResourcePack={handleClearResourcePack}
        onLoadDemo={handleLoadDemo}
        onChangeViewMode={setViewMode}
        onToggleGrid={() => setShowGrid((v) => !v)}
        onToggleHideCompleted={() => setHideCompleted((v) => !v)}
        onToggleMeasureMode={() => setMeasureMode((v) => !v)}
        onChangeGhostOpacity={setGhostOpacity}
        onCameraPreset={triggerCameraPreset}
      />

      <main className="workspace">
        <section className="viewport-area">
          <Suspense fallback={<div className="viewport-loading">Cargando visor 3D...</div>}>
            <Viewport3D
              schematic={schematic}
              viewMode={viewMode}
              activeLayer={activeLayer}
              ghostOpacity={ghostOpacity}
              showGrid={showGrid}
              highlightedBlock={highlightedBlock}
              cameraPresetRequest={cameraPresetRequest}
              onHoverBlock={setHoveredBlock}
              onSelectBlock={(blk) =>
                setSelectedBlock((prev) =>
                  prev && blk && prev.x === blk.x && prev.y === blk.y && prev.z === blk.z
                    ? null
                    : blk,
                )
              }
              selectedBlock={selectedBlock}
              vanillaReadyVersion={vanillaReadyVersion}
              worldOffset={worldOffset}
              completedLayers={completedLayers}
              checkedMaterials={checkedMaterials}
              hideCompleted={hideCompleted}
              measureMode={measureMode}
              measurePoints={measurePoints}
              onMeasureClick={handleMeasureClick}
            />
          </Suspense>

          {/* Axis legend & texture status pill */}
          <div className="viewport-overlay-tl">
            <div className="axis-legend mono">
              <span className="status-dot" />
              <span className="axis-x">+X Este</span>
              <span className="axis-z">+Z Sur</span>
              <span className="axis-y">
                Y={activeLayer} (F3: {activeLayer + worldOffset.y})
              </span>
              <span className="muted">· {textureStatus}</span>
            </div>

            {measureMode && (
              <div className="measure-hud mono">
                <Ruler size={13} />
                {!measurePoints.a ? (
                  <span>Clic en el bloque A para iniciar medición</span>
                ) : !measurePoints.b ? (
                  <span>
                    Punto A ({measurePoints.a.x + worldOffset.x}, {measurePoints.a.y + worldOffset.y},{' '}
                    {measurePoints.a.z + worldOffset.z}) → Clic en bloque B
                  </span>
                ) : (
                  <span>
                    ΔX:{Math.abs(measurePoints.b.x - measurePoints.a.x) + 1} · ΔY:
                    {Math.abs(measurePoints.b.y - measurePoints.a.y) + 1} · ΔZ:
                    {Math.abs(measurePoints.b.z - measurePoints.a.z) + 1} · Dist:{' '}
                    {Math.hypot(
                      measurePoints.b.x - measurePoints.a.x,
                      measurePoints.b.y - measurePoints.a.y,
                      measurePoints.b.z - measurePoints.a.z,
                    ).toFixed(2)}{' '}
                    blq
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Bottom-left unobtrusive keycap shortcuts */}
          <div className="viewport-overlay-bl">
            <div className="shortcut-hints">
              <span>
                <kbd>↑↓</kbd> Capa
              </span>
              <span>
                <kbd>1-4</kbd> Vista
              </span>
              <span>
                <kbd>Espacio</kbd> Listo
              </span>
              <span>
                <kbd>M</kbd> Regla
              </span>
              <span>
                <kbd>H</kbd> Ocultar
              </span>
              <span>
                <kbd>G</kbd> Grilla
              </span>
              <span>
                <kbd>R</kbd> Centrar
              </span>
            </div>
          </div>

          {/* Vertical Layer Slider */}
          <div className="layer-slider-dock">
            <button
              className="layer-step-btn"
              onClick={() => setActiveLayer((y) => Math.min(maxLayer, y + 1))}
              disabled={activeLayer >= maxLayer}
              title="Subir 1 capa (↑ o E)"
            >
              <ChevronUp size={18} />
            </button>

            <div className="layer-readout mono">
              <div className="layer-readout-main">
                <span className="layer-label">Y</span>
                <strong>{activeLayer}</strong>
                <span className="layer-max">/{maxLayer}</span>
              </div>
              <span className="layer-f3-sub">F3 {activeLayer + worldOffset.y}</span>
            </div>

            <div className="vertical-range-wrap">
              <input
                type="range"
                className="vertical-range"
                min={0}
                max={maxLayer}
                step={1}
                value={activeLayer}
                onChange={(e) => {
                  const next = parseInt(e.target.value, 10);
                  setActiveLayer(next);
                  if (viewMode === 'full') setViewMode('upToY');
                }}
              />
            </div>

            <button
              className="layer-step-btn"
              onClick={() => setActiveLayer((y) => Math.max(0, y - 1))}
              disabled={activeLayer <= 0}
              title="Bajar 1 capa (↓ o Q)"
            >
              <ChevronDown size={18} />
            </button>
          </div>

          {errorMsg && (
            <div className="toast toast-error">
              <span>{errorMsg}</span>
              <button onClick={() => setErrorMsg(null)}>×</button>
            </div>
          )}

          {loadingMsg && <div className="toast toast-info">{loadingMsg}</div>}
        </section>

        <MaterialsPanel
          schematic={schematic}
          activeLayer={activeLayer}
          highlightedBlock={highlightedBlock}
          checkedMaterials={checkedMaterials}
          completedLayers={completedLayers}
          hideCompleted={hideCompleted}
          onToggleHideCompleted={() => setHideCompleted((v) => !v)}
          onToggleHighlight={toggleHighlight}
          onToggleCheckedMaterial={toggleCheckedMaterial}
          onSelectLayer={(y) => {
            setActiveLayer(y);
            if (viewMode === 'full') setViewMode('upToY');
          }}
          onToggleLayerComplete={toggleLayerComplete}
          vanillaReadyVersion={vanillaReadyVersion}
        />
      </main>

      <InspectorBar
        hoveredBlock={hoveredBlock}
        selectedBlock={selectedBlock}
        worldOffset={worldOffset}
        measureMode={measureMode}
        measurePoints={measurePoints}
        onClearMeasure={() => setMeasurePoints({ a: null, b: null })}
        onChangeWorldOffset={setWorldOffset}
        onClearSelection={() => setSelectedBlock(null)}
        vanillaReadyVersion={vanillaReadyVersion}
      />

      {isDragging && (
        <div className="drop-overlay">
          <div className="drop-card">
            <Upload size={40} />
            <h2>Soltá tu plano o Resource Pack aquí</h2>
            <p>
              Soporta <strong>.litematic</strong>, <strong>.schem</strong>,{' '}
              <strong>.schematic</strong>, <strong>.nbt</strong> y Resource Packs{' '}
              <strong>.zip</strong> — 100% local en tu navegador.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
