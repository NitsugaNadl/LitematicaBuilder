import React from 'react';
import { Clock, FileBox, Sparkles, Trash2, X } from 'lucide-react';
import { HistoryMeta } from '../storage/schematicHistory';

interface HistoryModalProps {
  items: HistoryMeta[];
  activeSchematicId: string;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onClose: () => void;
}

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Hace instantes';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Hace ${diffHr} h`;
  const diffDays = Math.floor(diffHr / 24);
  return `Hace ${diffDays} d`;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  items,
  activeSchematicId,
  onSelect,
  onDelete,
  onClearAll,
  onClose,
}) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <Clock size={16} className="accent-icon" />
            <h3>Historial reciente</h3>
            <span className="modal-count mono">{items.length}</span>
          </div>
          <div className="modal-header-actions">
            {items.length > 0 && (
              <button className="text-danger-btn" onClick={onClearAll}>
                Limpiar todo
              </button>
            )}
            <button className="icon-close-btn" onClick={onClose}>
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="modal-body">
          {items.length === 0 ? (
            <div className="modal-empty">
              <FileBox size={28} />
              <p>Todavía no abriste ningún archivo.</p>
              <span>
                Los planos que cargues (.litematic, .schem, .schematic, .nbt, .mcstructure,
                .blueprint, .bp) y las construcciones generadas por IA se guardan acá
                automáticamente.
              </span>
            </div>
          ) : (
            <div className="history-list">
              {items.map((item) => {
                const isCurrent = item.id === activeSchematicId;
                return (
                  <div key={item.id} className={`history-row ${isCurrent ? 'current' : ''}`}>
                    <button
                      className="history-main"
                      onClick={() => onSelect(item.id)}
                      title={`Abrir ${item.displayName}`}
                    >
                      <div className={`history-badge ${item.source === 'ai' ? 'ai' : ''}`}>
                        {item.source === 'ai' ? <Sparkles size={13} /> : <FileBox size={13} />}
                      </div>
                      <div className="history-info">
                        <div className="history-name-line">
                          <strong>{item.displayName}</strong>
                          <span className={`format-tag mono ${item.source === 'ai' ? 'ai' : ''}`}>
                            {item.format}
                          </span>
                        </div>
                        <div className="history-meta mono">
                          <span>
                            {item.size.x}×{item.size.y}×{item.size.z}
                          </span>
                          <span>·</span>
                          <span>{item.totalBlocks.toLocaleString()} bloques</span>
                          <span>·</span>
                          <span>{formatRelativeTime(item.openedAt)}</span>
                        </div>
                      </div>
                    </button>

                    <button
                      className="history-del-btn"
                      onClick={() => onDelete(item.id)}
                      title="Quitar del historial"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
