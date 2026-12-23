import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  Layers,
  Package,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { formatBlockName, formatStackCount, getBlockVisual } from '../data/blockColors';
import { Coord3, MaterialEntry, Schematic } from '../types/schematic';
import { vanillaAtlas } from '../viewer/vanillaTextures';

interface MaterialsPanelProps {
  schematic: Schematic;
  activeLayer: number;
  highlightedBlock: string | null;
  checkedMaterials: Set<string>;
  completedLayers: Set<number>;
  hideCompleted: boolean;
  worldOffset: Coord3;
  onChangeWorldOffset: (offset: Coord3) => void;
  onToggleHideCompleted: () => void;
  onToggleHighlight: (blockName: string) => void;
  onToggleCheckedMaterial: (blockName: string) => void;
  onSelectLayer: (layer: number) => void;
  onToggleLayerComplete: (layer: number) => void;
  onClose: () => void;
  vanillaReadyVersion: number;
}

export const MaterialsPanel: React.FC<MaterialsPanelProps> = ({
  schematic,
  activeLayer,
  highlightedBlock,
  checkedMaterials,
  completedLayers,
  hideCompleted,
  worldOffset,
  onChangeWorldOffset,
  onToggleHideCompleted,
  onToggleHighlight,
  onToggleCheckedMaterial,
  onSelectLayer,
  onToggleLayerComplete,
  onClose,
  vanillaReadyVersion,
}) => {
  void vanillaReadyVersion;
  const [tab, setTab] = useState<'materials' | 'layers'>('materials');
  const [scope, setScope] = useState<'layer' | 'total'>('total');
  const [query, setQuery] = useState('');
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [showOffset, setShowOffset] = useState(false);

  const materials = useMemo<MaterialEntry[]>(() => {
    const sourceMap =
      scope === 'total'
        ? schematic.totalMaterials
        : (schematic.layerMaterials[activeLayer] ?? new Map<string, number>());

    const q = query.trim().toLowerCase();
    const list: MaterialEntry[] = [];

    for (const [name, count] of sourceMap.entries()) {
      if (count <= 0) continue;
      const displayName = formatBlockName(name);
      if (q && !displayName.toLowerCase().includes(q) && !name.toLowerCase().includes(q)) {
        continue;
      }
      const vis = getBlockVisual(name);
      list.push({
        name,
        displayName,
        count,
        color: vis.color,
        translucent: Boolean(vis.translucent),
      });
    }

    list.sort((a, b) => b.count - a.count || a.displayName.localeCompare(b.displayName));
    return list;
  }, [schematic, scope, activeLayer, query]);

  const totalNonEmptyLayers = useMemo(() => {
    let n = 0;
    for (let y = 0; y < schematic.size.y; y++) {
      if (schematic.layerBlockCounts[y] > 0) n++;
    }
    return Math.max(1, n);
  }, [schematic]);

  const completedCount = completedLayers.size;
  const progressPct = Math.min(100, Math.round((completedCount / totalNonEmptyLayers) * 100));

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyMarkdown = () => {
    const scopeLabel = scope === 'total' ? 'Total' : `Capa Y=${activeLayer}`;
    const lines = [
      `# Materiales — ${schematic.metadata.name} (${scopeLabel})`,
      '',
      ...materials.map((m) => {
        const mark = checkedMaterials.has(m.name) ? 'x' : ' ';
        return `- [${mark}] **${m.displayName}** — ${formatStackCount(m.count)} (${m.count})`;
      }),
    ];
    navigator.clipboard?.writeText(lines.join('\n')).then(() => {
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 1800);
    });
  };

  const handleExportCsv = () => {
    const header = 'Bloque,ID,Cantidad,Shulkers,Stacks,Sueltos,Listo';
    const rows = materials.map((m) => {
      const sb = Math.floor(m.count / 1728);
      const st = Math.floor((m.count % 1728) / 64);
      const rem = m.count % 64;
      const done = checkedMaterials.has(m.name) ? 'Si' : 'No';
      return `"${m.displayName}","${m.name}",${m.count},${sb},${st},${rem},${done}`;
    });
    const suffix = scope === 'total' ? 'total' : `capa_Y${activeLayer}`;
    const safeName = schematic.metadata.name.replace(/[^a-z0-9_-]/gi, '_');
    downloadFile([header, ...rows].join('\n'), `${safeName}_materiales_${suffix}.csv`, 'text/csv;charset=utf-8');
  };

  const handleExportTxt = () => {
    const scopeLabel = scope === 'total' ? 'Total' : `Capa Y=${activeLayer}`;
    const lines = [
      `LitematicaBuilder — ${schematic.metadata.name} (${scopeLabel})`,
      `Dimensiones: ${schematic.size.x}x${schematic.size.y}x${schematic.size.z}`,
      '----------------------------------------',
      ...materials.map((m) => {
        const mark = checkedMaterials.has(m.name) ? '[x]' : '[ ]';
        return `${mark} ${m.displayName.padEnd(28)} ${formatStackCount(m.count).padStart(12)} (${m.count})`;
      }),
    ];
    const suffix = scope === 'total' ? 'total' : `capa_Y${activeLayer}`;
    const safeName = schematic.metadata.name.replace(/[^a-z0-9_-]/gi, '_');
    downloadFile(lines.join('\n'), `${safeName}_materiales_${suffix}.txt`, 'text/plain;charset=utf-8');
  };

  return (
    <aside className="floating-drawer">
      <div className="drawer-header">
        <div className="drawer-tabs">
          <button
            className={tab === 'materials' ? 'active' : ''}
            onClick={() => setTab('materials')}
          >
            <Package size={14} />
            Materiales
          </button>
          <button className={tab === 'layers' ? 'active' : ''} onClick={() => setTab('layers')}>
            <Layers size={14} />
            Capas
            <span className="tab-badge mono">
              {completedCount}/{schematic.size.y}
            </span>
          </button>
        </div>
        <button className="icon-close-btn" onClick={onClose} title="Ocultar panel">
          <X size={15} />
        </button>
      </div>

      {tab === 'materials' ? (
        <div className="drawer-body">
          <div className="scope-pill">
            <button
              className={scope === 'total' ? 'active' : ''}
              onClick={() => setScope('total')}
            >
              Total
            </button>
            <button
              className={scope === 'layer' ? 'active' : ''}
              onClick={() => setScope('layer')}
            >
              Capa Y={activeLayer}
            </button>
          </div>

          <div className="search-field">
            <Search size={14} />
            <input
              type="text"
              placeholder="Filtrar bloques..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button className="clear-input-btn" onClick={() => setQuery('')}>
                <X size={12} />
              </button>
            )}
          </div>

          <div className="drawer-actions">
            <button
              className="chip-btn"
              onClick={handleCopyMarkdown}
              title="Copiar lista Markdown"
              disabled={materials.length === 0}
            >
              <Copy size={11} />
              {copiedMsg ? 'Copiado' : 'MD'}
            </button>
            <button
              className="chip-btn"
              onClick={handleExportTxt}
              title="Descargar .TXT"
              disabled={materials.length === 0}
            >
              <Download size={11} />
              TXT
            </button>
            <button
              className="chip-btn"
              onClick={handleExportCsv}
              title="Descargar .CSV"
              disabled={materials.length === 0}
            >
              <Download size={11} />
              CSV
            </button>
            <button
              className={`chip-btn ${hideCompleted ? 'active' : ''}`}
              onClick={onToggleHideCompleted}
              title="Ocultar bloques listos en el 3D (H)"
            >
              <EyeOff size={11} />
              {hideCompleted ? 'Ocultos' : 'Ocultar'}
            </button>
          </div>

          {highlightedBlock && (
            <div className="highlight-chip">
              <span>Resaltando: {formatBlockName(highlightedBlock)}</span>
              <button onClick={() => onToggleHighlight(highlightedBlock)}>
                <X size={12} />
              </button>
            </div>
          )}

          <div className="drawer-list">
            {materials.length === 0 ? (
              <div className="empty-state">Sin bloques en esta vista.</div>
            ) : (
              materials.map((mat) => {
                const isChecked = checkedMaterials.has(mat.name);
                const isHighlighted = highlightedBlock === mat.name;
                return (
                  <div
                    key={mat.name}
                    className={`list-item ${isHighlighted ? 'highlighted' : ''} ${isChecked ? 'checked' : ''}`}
                  >
                    <button
                      className="check-circle"
                      onClick={() => onToggleCheckedMaterial(mat.name)}
                      title="Marcar material listo"
                    >
                      {isChecked && <Check size={11} />}
                    </button>

                    <button
                      className="item-main"
                      onClick={() => onToggleHighlight(mat.name)}
                      title="Resaltar en 3D"
                    >
                      <img
                        className="block-thumb"
                        src={vanillaAtlas.getSwatchDataUrl(mat.name)}
                        alt={mat.displayName}
                      />
                      <span className="item-title">{mat.displayName}</span>
                      <span className="item-count mono" title={`${mat.count} bloques`}>
                        {formatStackCount(mat.count)}
                      </span>
                      <span className="item-eye">
                        {isHighlighted ? <Eye size={13} /> : <EyeOff size={13} />}
                      </span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="drawer-body">
          <div className="drawer-list">
            {Array.from({ length: schematic.size.y }, (_, idx) => schematic.size.y - 1 - idx).map(
              (y) => {
                const count = schematic.layerBlockCounts[y];
                const isDone = completedLayers.has(y);
                const isActive = y === activeLayer;
                return (
                  <div
                    key={y}
                    className={`list-item ${isActive ? 'highlighted' : ''} ${isDone ? 'checked' : ''}`}
                  >
                    <button
                      className="check-circle"
                      onClick={() => onToggleLayerComplete(y)}
                      title="Marcar capa construida"
                    >
                      {isDone && <Check size={11} />}
                    </button>
                    <button className="item-main layer-item" onClick={() => onSelectLayer(y)}>
                      <span className="mono">
                        Y={y} <small className="muted">(F3: {y + worldOffset.y})</small>
                      </span>
                      <span className="muted mono">{count}</span>
                    </button>
                  </div>
                );
              },
            )}
          </div>
        </div>
      )}

      <div className="drawer-footer">
        <button
          className="offset-toggle-btn"
          onClick={() => setShowOffset((v) => !v)}
        >
          <span className="offset-toggle-left">
            <SlidersHorizontal size={12} />
            Coordenadas F3 ({worldOffset.x}, {worldOffset.y}, {worldOffset.z})
          </span>
          {showOffset ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>

        {showOffset && (
          <div className="offset-grid">
            <label>
              <span className="axis-x">X</span>
              <input
                type="number"
                value={worldOffset.x}
                onChange={(e) =>
                  onChangeWorldOffset({ ...worldOffset, x: parseInt(e.target.value, 10) || 0 })
                }
              />
            </label>
            <label>
              <span className="axis-y">Y</span>
              <input
                type="number"
                value={worldOffset.y}
                onChange={(e) =>
                  onChangeWorldOffset({ ...worldOffset, y: parseInt(e.target.value, 10) || 0 })
                }
              />
            </label>
            <label>
              <span className="axis-z">Z</span>
              <input
                type="number"
                value={worldOffset.z}
                onChange={(e) =>
                  onChangeWorldOffset({ ...worldOffset, z: parseInt(e.target.value, 10) || 0 })
                }
              />
            </label>
          </div>
        )}

        <div className="progress-row">
          <div className="progress-track">
            <div className="progress-bar-fill" style={{ width: `${progressPct}%` }} />
          </div>
          <span className="mono muted">{progressPct}%</span>
        </div>

        <button
          className="primary-cta"
          onClick={() => {
            onToggleLayerComplete(activeLayer);
            if (!completedLayers.has(activeLayer) && activeLayer < schematic.size.y - 1) {
              onSelectLayer(activeLayer + 1);
            }
          }}
          title="Atajo: Barra espaciadora"
        >
          <Check size={14} />
          {completedLayers.has(activeLayer)
            ? `Capa Y=${activeLayer} lista`
            : `Completar Y=${activeLayer} y subir`}
        </button>
      </div>
    </aside>
  );
};
