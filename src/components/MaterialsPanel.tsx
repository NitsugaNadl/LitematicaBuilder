import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Eye, EyeOff, Layers, Package, Search } from 'lucide-react';
import { formatBlockName, formatStackCount, getBlockVisual } from '../data/blockColors';
import { MaterialEntry, Schematic } from '../types/schematic';
import { vanillaAtlas } from '../viewer/vanillaTextures';

interface MaterialsPanelProps {
  schematic: Schematic;
  activeLayer: number;
  highlightedBlock: string | null;
  checkedMaterials: Set<string>;
  completedLayers: Set<number>;
  hideCompleted: boolean;
  onToggleHideCompleted: () => void;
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
  hideCompleted,
  onToggleHideCompleted,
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
  const [copiedMsg, setCopiedMsg] = useState(false);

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

          <div className="export-row">
            <button
              className="mini-btn"
              onClick={handleCopyMarkdown}
              title="Copiar lista en formato Markdown"
              disabled={materials.length === 0}
            >
              <Copy size={12} />
              {copiedMsg ? '¡Copiado!' : 'MD'}
            </button>
            <button
              className="mini-btn"
              onClick={handleExportTxt}
              title="Descargar lista como .TXT"
              disabled={materials.length === 0}
            >
              <Download size={12} />
              TXT
            </button>
            <button
              className="mini-btn"
              onClick={handleExportCsv}
              title="Descargar lista como .CSV (Excel/Sheets)"
              disabled={materials.length === 0}
            >
              <Download size={12} />
              CSV
            </button>
            <button
              className={`mini-btn ${hideCompleted ? 'active' : ''}`}
              onClick={onToggleHideCompleted}
              title="Ocultar en el 3D los bloques/capas marcados como listos (Tecla H)"
            >
              <EyeOff size={12} />
              {hideCompleted ? 'Ocultando' : 'Ocultar'}
            </button>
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
