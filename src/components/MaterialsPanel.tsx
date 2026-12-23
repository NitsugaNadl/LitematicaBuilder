import React, { useMemo, useState } from 'react';
import { Check, Eye, EyeOff, Layers, Package, Search } from 'lucide-react';
import { formatBlockName, formatStackCount, getBlockVisual } from '../data/blockColors';
import { MaterialEntry, Schematic } from '../types/schematic';
import { vanillaAtlas } from '../viewer/vanillaTextures';

interface MaterialsPanelProps {
  schematic: Schematic;
  activeLayer: number;
  highlightedBlock: string | null;
  checkedMaterials: Set<string>;
  completedLayers: Set<number>;
  onToggleHighlight: (blockName: string) => void;
  onToggleCheckedMaterial: (blockName: string) => void;
  onSelectLayer: (layer: number) => void;
  onToggleLayerComplete: (layer: number) => void;
  vanillaReadyVersion: number;
}

export const MaterialsPanel: React.FC<MaterialsPanelProps> = ({
  schematic,
  activeLayer,
  highlightedBlock,
  checkedMaterials,
  completedLayers,
  onToggleHighlight,
  onToggleCheckedMaterial,
  onSelectLayer,
  onToggleLayerComplete,
  vanillaReadyVersion,
}) => {
  void vanillaReadyVersion;
  const [tab, setTab] = useState<'materials' | 'layers'>('materials');
  const [scope, setScope] = useState<'layer' | 'total'>('layer');
  const [query, setQuery] = useState('');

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

  return (
    <aside className="sidebar">
      <div className="sidebar-tabs">
        <button
          className={tab === 'materials' ? 'active' : ''}
          onClick={() => setTab('materials')}
        >
          <Package size={14} />
          Materiales
        </button>
        <button className={tab === 'layers' ? 'active' : ''} onClick={() => setTab('layers')}>
          <Layers size={14} />
          Capas ({completedCount}/{schematic.size.y})
        </button>
      </div>

      {tab === 'materials' ? (
        <div className="sidebar-body">
          <div className="scope-row">
            <button
              className={scope === 'layer' ? 'active' : ''}
              onClick={() => setScope('layer')}
            >
              Solo capa Y={activeLayer}
            </button>
            <button
              className={scope === 'total' ? 'active' : ''}
              onClick={() => setScope('total')}
            >
              Total casa
            </button>
          </div>

          <div className="search-box">
            <Search size={14} />
            <input
              type="text"
              placeholder="Buscar bloque..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          {highlightedBlock && (
            <div className="highlight-banner">
              <span>Resaltando: {formatBlockName(highlightedBlock)}</span>
              <button onClick={() => onToggleHighlight(highlightedBlock)}>Quitar</button>
            </div>
          )}

          <div className="materials-list">
            {materials.length === 0 ? (
              <div className="empty-state">No hay bloques en esta vista.</div>
            ) : (
              materials.map((mat) => {
                const isChecked = checkedMaterials.has(mat.name);
                const isHighlighted = highlightedBlock === mat.name;
                return (
                  <div
                    key={mat.name}
                    className={`material-row ${isHighlighted ? 'highlighted' : ''} ${isChecked ? 'checked' : ''}`}
                  >
                    <button
                      className="check-btn"
                      onClick={() => onToggleCheckedMaterial(mat.name)}
                      title="Marcar material como listo"
                    >
                      {isChecked && <Check size={12} />}
                    </button>

                    <button
                      className="material-main"
                      onClick={() => onToggleHighlight(mat.name)}
                      title="Clic para resaltar estos bloques en el 3D"
                    >
                      <img
                        className="block-thumb"
                        src={vanillaAtlas.getSwatchDataUrl(mat.name)}
                        alt={mat.displayName}
                      />
                      <span className="material-name">{mat.displayName}</span>
                      <span className="material-count mono" title={`${mat.count} bloques`}>
                        {formatStackCount(mat.count)}
                      </span>
                      <span className="highlight-icon">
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
        <div className="sidebar-body">
          <div className="layers-list">
            {Array.from({ length: schematic.size.y }, (_, idx) => schematic.size.y - 1 - idx).map(
              (y) => {
                const count = schematic.layerBlockCounts[y];
                const isDone = completedLayers.has(y);
                const isActive = y === activeLayer;
                return (
                  <div
                    key={y}
                    className={`layer-row ${isActive ? 'active' : ''} ${isDone ? 'done' : ''}`}
                  >
                    <button
                      className="check-btn"
                      onClick={() => onToggleLayerComplete(y)}
                      title="Marcar capa como construida"
                    >
                      {isDone && <Check size={12} />}
                    </button>
                    <button className="layer-main" onClick={() => onSelectLayer(y)}>
                      <span className="mono">Capa Y={y}</span>
                      <span className="layer-blocks">{count} bloques</span>
                    </button>
                  </div>
                );
              },
            )}
          </div>
        </div>
      )}

      <div className="sidebar-footer">
        <div className="progress-header">
          <span>Progreso</span>
          <span className="mono">
            {completedCount}/{schematic.size.y} ({progressPct}%)
          </span>
        </div>
        <div className="progress-bar">
          <div className="progress-fill" style={{ width: `${progressPct}%` }} />
        </div>
        <button
          className="btn btn-success full-width"
          onClick={() => {
            onToggleLayerComplete(activeLayer);
            if (!completedLayers.has(activeLayer) && activeLayer < schematic.size.y - 1) {
              onSelectLayer(activeLayer + 1);
            }
          }}
          title="Atajo: Barra espaciadora"
        >
          <Check size={15} />
          {completedLayers.has(activeLayer)
            ? `Capa Y=${activeLayer} completada`
            : `Marcar Y=${activeLayer} lista y subir`}
        </button>
      </div>
    </aside>
  );
};
