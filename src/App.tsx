import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronUp,
  Clock,
  FolderOpen,
  Grid3x3,
  Home,
  Layers,
  Map as MapIcon,
  Package,
  Palette,
  Pin,
  RotateCcw,
  Ruler,
  Slice,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { AiBuilderModal } from './components/AiBuilderModal';
import { HistoryModal } from './components/HistoryModal';
import { MaterialsPanel } from './components/MaterialsPanel';
import { formatBlockName } from './data/blockColors';
import { createDemoHouseSchematic } from './data/demoHouse';
import { parseSchematicFile } from './parser/schematicLoader';
import {
  clearHistory,
  deleteHistoryEntry,
  HistoryMeta,
  listHistory,
  loadHistorySchematic,
  saveFileToHistory,
  saveGeneratedToHistory,
} from './storage/schematicHistory';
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
  const [drawerOpen, setDrawerOpen] = useState<boolean>(true);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [aiModalOpen, setAiModalOpen] = useState<boolean>(false);
  const [historyItems, setHistoryItems] = useState<HistoryMeta[]>([]);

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

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const packInputRef = useRef<HTMLInputElement | null>(null);

  const maxLayer = Math.max(0, schematic.size.y - 1);

  const refreshHistory = useCallback(() => {
    listHistory().then(setHistoryItems).catch(() => {});
  }, []);

  useEffect(() => {
    refreshHistory();
  }, [refreshHistory]);

  useEffect(() => {
    let cancelled = false;
    vanillaAtlas
      .preloadForSchematic(schematic)
      .then(() => {
        if (!cancelled) setVanillaReadyVersion((v) => v + 1);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [schematic, packVersion]);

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
    setLoadingMsg(`Cargando pack ${file.name}...`);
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
        await saveFileToHistory(parsed, file.name, buffer);
        refreshHistory();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al leer el archivo';
        setErrorMsg(msg);
      } finally {
        setLoadingMsg(null);
      }
    },
    [handleLoadResourcePack, refreshHistory],
  );

  const handleSelectHistory = useCallback(
    async (id: string) => {
      setErrorMsg(null);
      setLoadingMsg('Abriendo desde historial...');
      try {
        const loaded = await loadHistorySchematic(id);
        if (loaded) {
          setSchematic(loaded);
          setViewMode('full');
          setHistoryOpen(false);
          refreshHistory();
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'No se pudo abrir desde el historial.');
      } finally {
        setLoadingMsg(null);
      }
    },
    [refreshHistory],
  );

  const handleDeleteHistory = useCallback(
    async (id: string) => {
      await deleteHistoryEntry(id);
      refreshHistory();
    },
    [refreshHistory],
  );

  const handleClearHistory = useCallback(async () => {
    await clearHistory();
    refreshHistory();
  }, [refreshHistory]);

  const handleAiGenerated = useCallback(
    async (generated: Schematic, prompt: string) => {
      setSchematic(generated);
      setViewMode('full');
      setAiModalOpen(false);
      await saveGeneratedToHistory(generated, prompt);
      refreshHistory();
    },
    [refreshHistory],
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

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'ArrowUp' || e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        setActiveLayer((y) => Math.min(maxLayer, y + 1));
        setViewMode((m) => (m === 'full' ? 'upToY' : m));
      } else if (e.key === 'ArrowDown' || e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        setActiveLayer((y) => Math.max(0, y - 1));
        setViewMode((m) => (m === 'full' ? 'upToY' : m));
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

  const inspected = selectedBlock ?? hoveredBlock;
  const inspectedProps = inspected ? Object.entries(inspected.state.properties) : [];

  return (
    <div
      className="studio-root"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragging) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) handleLoadFile(file);
      }}
    >
      {/* Full-bleed 100% Viewport 3D Canvas */}
      <div className="canvas-stage">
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
      </div>

      {/* Hidden file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".litematic,.schem,.schematic,.nbt,.mcstructure,.blueprint,.bp"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleLoadFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={packInputRef}
        type="file"
        accept=".zip"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleLoadResourcePack(f);
          e.target.value = '';
        }}
      />

      {/* Top-Left Minimal Floating Header Pill */}
      <header className="floating-top-left">
        <div className="brand-pill">
          <div className="brand-icon-wrap">
            <Box size={15} />
          </div>
          <div className="brand-meta">
            <strong>{schematic.metadata.name}</strong>
            <span className="mono">
              {schematic.size.x}×{schematic.size.y}×{schematic.size.z} ·{' '}
              {schematic.metadata.totalBlocks.toLocaleString()} blq
            </span>
          </div>
        </div>

        <button
          className="pill-btn primary"
          onClick={() => fileInputRef.current?.click()}
          title="Abrir .litematic, .schem, .schematic, .nbt, .mcstructure, .blueprint o .bp"
        >
          <FolderOpen size={14} />
          Abrir
        </button>

        <button
          className="pill-btn ai-btn"
          onClick={() => setAiModalOpen(true)}
          title="Construir con IA a partir de un prompt"
        >
          <Sparkles size={14} />
          Crear IA
        </button>

        <button
          className="pill-btn"
          onClick={() => setHistoryOpen(true)}
          title="Historial de archivos abiertos"
        >
          <Clock size={14} />
          Historial
          {historyItems.length > 0 && (
            <span className="pill-count mono">{historyItems.length}</span>
          )}
        </button>

        {activePackName ? (
          <div className="pill-btn active-pack" title={`Resource Pack: ${activePackName}`}>
            <Palette size={13} />
            <span className="pack-label">{activePackName}</span>
            <button onClick={handleClearResourcePack} title="Quitar Resource Pack">
              <X size={12} />
            </button>
          </div>
        ) : (
          <button
            className="pill-btn"
            onClick={() => packInputRef.current?.click()}
            title="Cargar Resource Pack (.zip)"
          >
            <Palette size={14} />
            Pack
          </button>
        )}

        <button className="pill-btn icon-only" onClick={handleLoadDemo} title="Casa de ejemplo">
          <Home size={14} />
        </button>
      </header>

      {/* Contextual Floating Inspector / Measure Chip (appears only when needed) */}
      {(inspected || measureMode) && (
        <div className={`floating-inspector ${drawerOpen ? 'with-drawer' : ''}`}>
          {measureMode ? (
            <div className="inspector-chip measure-chip mono">
              <Ruler size={13} />
              {!measurePoints.a ? (
                <span>Regla: hacé clic en el bloque A</span>
              ) : !measurePoints.b ? (
                <span>
                  A ({measurePoints.a.x + worldOffset.x}, {measurePoints.a.y + worldOffset.y},{' '}
                  {measurePoints.a.z + worldOffset.z}) → Clic en bloque B
                </span>
              ) : (
                <>
                  <span>
                    {Math.abs(measurePoints.b.x - measurePoints.a.x) + 1}×
                    {Math.abs(measurePoints.b.y - measurePoints.a.y) + 1}×
                    {Math.abs(measurePoints.b.z - measurePoints.a.z) + 1} blq · Dist:{' '}
                    {Math.hypot(
                      measurePoints.b.x - measurePoints.a.x,
                      measurePoints.b.y - measurePoints.a.y,
                      measurePoints.b.z - measurePoints.a.z,
                    ).toFixed(2)}
                  </span>
                  <button
                    className="chip-x"
                    onClick={() => setMeasurePoints({ a: null, b: null })}
                    title="Limpiar"
                  >
                    <X size={12} />
                  </button>
                </>
              )}
            </div>
          ) : (
            inspected && (
              <div className="inspector-chip">
                <img
                  className="block-thumb"
                  src={vanillaAtlas.getSwatchDataUrl(inspected.state.name)}
                  alt={formatBlockName(inspected.state.name)}
                />
                <strong>{formatBlockName(inspected.state.name)}</strong>
                <span className="coord-tag mono">
                  X:{inspected.x + worldOffset.x} Y:{inspected.y + worldOffset.y} Z:
                  {inspected.z + worldOffset.z}
                </span>
                {inspectedProps.length > 0 && (
                  <span className="prop-tag mono">
                    {inspectedProps
                      .slice(0, 3)
                      .map(([k, v]) => `${k}=${v}`)
                      .join(' · ')}
                  </span>
                )}
                {selectedBlock && (
                  <button
                    className="pin-btn"
                    onClick={() => setSelectedBlock(null)}
                    title="Soltar bloque fijado"
                  >
                    <Pin size={11} />
                    <X size={11} />
                  </button>
                )}
              </div>
            )
          )}
        </div>
      )}

      {/* Minimal Floating Bottom-Center Control Dock */}
      <nav className={`floating-bottom-dock ${drawerOpen ? 'with-drawer' : ''}`}>
        <div className="dock-group">
          <button
            className={viewMode === 'full' ? 'active' : ''}
            onClick={() => setViewMode('full')}
            title="Vista 3D completa (1)"
          >
            <Box size={14} />
            3D
          </button>
          <button
            className={viewMode === 'upToY' ? 'active' : ''}
            onClick={() => setViewMode('upToY')}
            title="Capas hasta Y (2)"
          >
            <Layers size={14} />
            Hasta Y
          </button>
          <button
            className={viewMode === 'singleY' ? 'active' : ''}
            onClick={() => setViewMode('singleY')}
            title="Solo capa Y actual (3)"
          >
            <Slice size={14} />
            Solo Y
          </button>
          <button
            className={viewMode === 'topDown2D' ? 'active' : ''}
            onClick={() => setViewMode('topDown2D')}
            title="Plano 2D con coordenadas F3 (4)"
          >
            <MapIcon size={14} />
            2D
          </button>
        </div>

        {viewMode !== 'full' && (
          <>
            <div className="dock-sep" />
            <div className="dock-layer-ctrl">
              <button
                className="dock-icon-btn"
                onClick={() => setActiveLayer((y) => Math.max(0, y - 1))}
                disabled={activeLayer <= 0}
                title="Bajar capa (↓)"
              >
                <ChevronDown size={15} />
              </button>
              <span className="dock-layer-num mono" title={`Altura F3: ${activeLayer + worldOffset.y}`}>
                Y={activeLayer}
              </span>
              <input
                type="range"
                className="dock-slider"
                min={0}
                max={maxLayer}
                step={1}
                value={activeLayer}
                onChange={(e) => setActiveLayer(parseInt(e.target.value, 10))}
              />
              <button
                className="dock-icon-btn"
                onClick={() => setActiveLayer((y) => Math.min(maxLayer, y + 1))}
                disabled={activeLayer >= maxLayer}
                title="Subir capa (↑)"
              >
                <ChevronUp size={15} />
              </button>
            </div>
          </>
        )}

        {viewMode === 'upToY' && (
          <label className="dock-ghost" title="Opacidad de capas inferiores">
            <input
              type="range"
              min={0.06}
              max={0.6}
              step={0.02}
              value={ghostOpacity}
              onChange={(e) => setGhostOpacity(parseFloat(e.target.value))}
            />
          </label>
        )}

        <div className="dock-sep" />

        <div className="dock-tools">
          <button
            className="dock-icon-btn"
            onClick={() => triggerCameraPreset('iso')}
            title="Centrar cámara (R)"
          >
            <RotateCcw size={14} />
          </button>
          <button
            className={`dock-icon-btn ${measureMode ? 'active' : ''}`}
            onClick={() => setMeasureMode((v) => !v)}
            title="Regla de medición (M)"
          >
            <Ruler size={14} />
          </button>
          <button
            className={`dock-icon-btn ${showGrid ? 'active' : ''}`}
            onClick={() => setShowGrid((v) => !v)}
            title="Grilla (G)"
          >
            <Grid3x3 size={14} />
          </button>
          <button
            className={`dock-icon-btn ${drawerOpen ? 'active' : ''}`}
            onClick={() => setDrawerOpen((v) => !v)}
            title="Mostrar/ocultar Materiales y Capas"
          >
            <Package size={14} />
          </button>
        </div>
      </nav>

      {/* Collapsible Floating Right Drawer */}
      {drawerOpen && (
        <MaterialsPanel
          schematic={schematic}
          activeLayer={activeLayer}
          highlightedBlock={highlightedBlock}
          checkedMaterials={checkedMaterials}
          completedLayers={completedLayers}
          hideCompleted={hideCompleted}
          worldOffset={worldOffset}
          onChangeWorldOffset={setWorldOffset}
          onToggleHideCompleted={() => setHideCompleted((v) => !v)}
          onToggleHighlight={toggleHighlight}
          onToggleCheckedMaterial={toggleCheckedMaterial}
          onSelectLayer={(y) => {
            setActiveLayer(y);
            if (viewMode === 'full') setViewMode('upToY');
          }}
          onToggleLayerComplete={toggleLayerComplete}
          onClose={() => setDrawerOpen(false)}
          vanillaReadyVersion={vanillaReadyVersion}
        />
      )}

      {/* Modals */}
      {historyOpen && (
        <HistoryModal
          items={historyItems}
          activeSchematicId={schematic.id}
          onSelect={handleSelectHistory}
          onDelete={handleDeleteHistory}
          onClearAll={handleClearHistory}
          onClose={() => setHistoryOpen(false)}
        />
      )}

      {aiModalOpen && (
        <AiBuilderModal
          onGenerated={handleAiGenerated}
          onClose={() => setAiModalOpen(false)}
        />
      )}

      {/* Toasts */}
      {errorMsg && (
        <div className="toast toast-error">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)}>×</button>
        </div>
      )}
      {loadingMsg && <div className="toast toast-info">{loadingMsg}</div>}

      {/* Drag & Drop Overlay */}
      {isDragging && (
        <div className="drop-overlay">
          <div className="drop-card">
            <Upload size={36} />
            <h2>Soltá tu archivo aquí</h2>
            <p>
              .litematic · .schem · .schematic · .nbt · .mcstructure · .blueprint · .bp · Pack .zip
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
