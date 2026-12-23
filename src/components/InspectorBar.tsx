import React from 'react';
import { Crosshair, Pin } from 'lucide-react';
import { formatBlockName, getBlockVisual } from '../data/blockColors';
import { Coord3, HoveredBlock } from '../types/schematic';

interface InspectorBarProps {
  hoveredBlock: HoveredBlock | null;
  selectedBlock: HoveredBlock | null;
  worldOffset: Coord3;
  onChangeWorldOffset: (offset: Coord3) => void;
  onClearSelection: () => void;
}

export const InspectorBar: React.FC<InspectorBarProps> = ({
  hoveredBlock,
  selectedBlock,
  worldOffset,
  onChangeWorldOffset,
  onClearSelection,
}) => {
  const active = selectedBlock ?? hoveredBlock;
  const propsEntries = active ? Object.entries(active.state.properties) : [];
  const vis = active ? getBlockVisual(active.state.name) : null;

  return (
    <footer className="inspector-bar">
      <div className="inspector-block">
        {active && vis ? (
          <>
            <span
              className="color-swatch lg"
              style={{ backgroundColor: vis.color, opacity: vis.translucent ? 0.65 : 1 }}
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
            <Crosshair size={14} />
            <span>Pasá el mouse o hacé clic sobre cualquier bloque para ver sus propiedades y coordenadas F3</span>
          </div>
        )}
      </div>

      <div className="offset-controls" title="Coordenada origen (0,0,0) de la casa en tu mundo de Minecraft">
        <span className="offset-label">Offset F3:</span>
        <label>
          X
          <input
            type="number"
            value={worldOffset.x}
            onChange={(e) =>
              onChangeWorldOffset({ ...worldOffset, x: parseInt(e.target.value, 10) || 0 })
            }
          />
        </label>
        <label>
          Y
          <input
            type="number"
            value={worldOffset.y}
            onChange={(e) =>
              onChangeWorldOffset({ ...worldOffset, y: parseInt(e.target.value, 10) || 0 })
            }
          />
        </label>
        <label>
          Z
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
