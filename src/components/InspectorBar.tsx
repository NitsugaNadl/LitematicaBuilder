import React from 'react';
import { Crosshair, Pin, Ruler } from 'lucide-react';
import { formatBlockName } from '../data/blockColors';
import { Coord3, HoveredBlock, MeasurePoints } from '../types/schematic';
import { vanillaAtlas } from '../viewer/vanillaTextures';

interface InspectorBarProps {
  hoveredBlock: HoveredBlock | null;
  selectedBlock: HoveredBlock | null;
  worldOffset: Coord3;
  measureMode: boolean;
  measurePoints: MeasurePoints;
  onClearMeasure: () => void;
  onChangeWorldOffset: (offset: Coord3) => void;
  onClearSelection: () => void;
  vanillaReadyVersion: number;
}

export const InspectorBar: React.FC<InspectorBarProps> = ({
  hoveredBlock,
  selectedBlock,
  worldOffset,
  measureMode,
  measurePoints,
  onClearMeasure,
  onChangeWorldOffset,
  onClearSelection,
  vanillaReadyVersion,
}) => {
  void vanillaReadyVersion;
  const active = selectedBlock ?? hoveredBlock;
  const propsEntries = active ? Object.entries(active.state.properties) : [];

  const measureInfo =
    measurePoints.a && measurePoints.b
      ? (() => {
          const dx = Math.abs(measurePoints.b.x - measurePoints.a.x);
          const dy = Math.abs(measurePoints.b.y - measurePoints.a.y);
          const dz = Math.abs(measurePoints.b.z - measurePoints.a.z);
          const dist = Math.hypot(dx, dy, dz).toFixed(2);
          return { dx, dy, dz, spanX: dx + 1, spanY: dy + 1, spanZ: dz + 1, dist };
        })()
      : null;

  return (
    <footer className="inspector-bar">
      <div className="inspector-block">
        {active ? (
          <>
            <img
              className="block-thumb lg"
              src={vanillaAtlas.getSwatchDataUrl(active.state.name)}
              alt={formatBlockName(active.state.name)}
            />
            <div className="inspector-info">
              <div className="inspector-title">
                <strong>{formatBlockName(active.state.name)}</strong>
                <span className="mono muted">{active.state.name}</span>
                {selectedBlock && (
                  <button
                    className="pin-badge"
                    onClick={onClearSelection}
                    title="Bloque fijado (clic para soltar)"
                  >
                    <Pin size={11} /> Fijado ×
                  </button>
                )}
              </div>
              <div className="inspector-meta mono">
                <span>
                  Local: X:{active.x} Y:{active.y} Z:{active.z}
                </span>
                <span className="sep">·</span>
                <span className="f3-coords">
                  F3 Mundo: X:{active.x + worldOffset.x} Y:{active.y + worldOffset.y} Z:
                  {active.z + worldOffset.z}
                </span>
                {propsEntries.length > 0 && (
                  <>
                    <span className="sep">·</span>
                    <span className="props-list">
                      {propsEntries.map(([k, v]) => `${k}=${v}`).join(', ')}
                    </span>
                  </>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="inspector-empty">
            {measureMode ? <Ruler size={14} /> : <Crosshair size={14} />}
            <span>
              {measureMode
                ? 'Modo Regla activo: hacé clic en dos bloques para medir distancia y dimensiones'
                : 'Pasá el mouse o hacé clic sobre cualquier bloque para ver sus propiedades y coordenadas F3'}
            </span>
          </div>
        )}
      </div>

      {measureInfo && (
        <div className="measure-pill mono" title="Medición activa entre bloque A y B">
          <Ruler size={12} />
          <span>
            {measureInfo.spanX}×{measureInfo.spanY}×{measureInfo.spanZ} blq
          </span>
          <span className="sep">·</span>
          <span>Dist: {measureInfo.dist}</span>
          <button onClick={onClearMeasure} title="Limpiar medición">
            ×
          </button>
        </div>
      )}

      <div
        className="offset-controls"
        title="Coordenada origen (0,0,0) de la casa en tu mundo de Minecraft"
      >
        <span className="offset-label">Offset F3</span>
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
    </footer>
  );
};
