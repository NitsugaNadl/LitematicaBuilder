import React, { useRef } from 'react';
import {
  Box,
  Compass,
  EyeOff,
  FolderOpen,
  Grid3x3,
  Home,
  Layers,
  Map as MapIcon,
  Palette,
  RotateCcw,
  Ruler,
  Slice,
  X,
} from 'lucide-react';
import { CameraPreset, Schematic, ViewMode } from '../types/schematic';

interface TopBarProps {
  schematic: Schematic;
  viewMode: ViewMode;
  showGrid: boolean;
  ghostOpacity: number;
  hideCompleted: boolean;
  measureMode: boolean;
  activePackName: string | null;
  onFileSelected: (file: File) => void;
  onResourcePackSelected: (file: File) => void;
  onClearResourcePack: () => void;
  onLoadDemo: () => void;
  onChangeViewMode: (mode: ViewMode) => void;
  onToggleGrid: () => void;
  onToggleHideCompleted: () => void;
  onToggleMeasureMode: () => void;
  onChangeGhostOpacity: (opacity: number) => void;
  onCameraPreset: (preset: CameraPreset) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  schematic,
  viewMode,
  showGrid,
  ghostOpacity,
  hideCompleted,
  measureMode,
  activePackName,
  onFileSelected,
  onResourcePackSelected,
  onClearResourcePack,
  onLoadDemo,
  onChangeViewMode,
  onToggleGrid,
  onToggleHideCompleted,
  onToggleMeasureMode,
  onChangeGhostOpacity,
  onCameraPreset,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const packInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand">
          <div className="brand-mark">
            <Box size={16} />
          </div>
          <span className="brand-name">LitematicaBuilder</span>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept=".litematic,.schem,.schematic,.nbt"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFileSelected(file);
            e.target.value = '';
          }}
        />
        <button
          className="btn btn-primary"
          onClick={() => inputRef.current?.click()}
          title="Abrir archivo .litematic, .schem, .schematic o .nbt"
        >
          <FolderOpen size={15} />
          Abrir plano
        </button>

        <input
          ref={packInputRef}
          type="file"
          accept=".zip"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onResourcePackSelected(file);
            e.target.value = '';
          }}
        />
        {activePackName ? (
          <div className="pack-pill" title={`Resource Pack activo: ${activePackName}`}>
            <Palette size={13} />
            <span className="pack-pill-name">{activePackName}</span>
            <button onClick={onClearResourcePack} title="Volver a texturas Minecraft Original">
              <X size={12} />
            </button>
          </div>
        ) : (
          <button
            className="btn btn-ghost"
            onClick={() => packInputRef.current?.click()}
            title="Cargar Resource Pack personalizado (.zip)"
          >
            <Palette size={15} />
            Pack .zip
          </button>
        )}

        <button className="btn btn-ghost" onClick={onLoadDemo} title="Cargar casa medieval de ejemplo">
          <Home size={15} />
          Ejemplo
        </button>

        <div className="schematic-pill" title={`Autor: ${schematic.metadata.author}`}>
          <span className="schematic-title">{schematic.metadata.name}</span>
          <span className="schematic-dims">
            {schematic.size.x}×{schematic.size.y}×{schematic.size.z} ·{' '}
            {schematic.metadata.totalBlocks.toLocaleString()} bloques
          </span>
        </div>
      </div>

      <div className="topbar-center">
        <div className="segmented" role="group" aria-label="Modo de vista">
          <button
            className={viewMode === 'full' ? 'active' : ''}
            onClick={() => onChangeViewMode('full')}
            title="Vista 3D completa (Tecla 1)"
          >
            <Box size={14} />
            3D
          </button>
          <button
            className={viewMode === 'upToY' ? 'active' : ''}
            onClick={() => onChangeViewMode('upToY')}
            title="Hasta capa Y con inferiores en modo fantasma (Tecla 2)"
          >
            <Layers size={14} />
            Hasta Y
          </button>
          <button
            className={viewMode === 'singleY' ? 'active' : ''}
            onClick={() => onChangeViewMode('singleY')}
            title="Solo capa Y actual (Tecla 3)"
          >
            <Slice size={14} />
            Solo Y
          </button>
          <button
            className={viewMode === 'topDown2D' ? 'active' : ''}
            onClick={() => onChangeViewMode('topDown2D')}
            title="Plano cenital 2D de la capa actual (Tecla 4)"
          >
            <MapIcon size={14} />
            Plano 2D
          </button>
        </div>

        {viewMode === 'upToY' && (
          <label className="ghost-control" title="Opacidad de las capas inferiores">
            <span>Fantasma</span>
            <input
              type="range"
              min={0.06}
              max={0.65}
              step={0.02}
              value={ghostOpacity}
              onChange={(e) => onChangeGhostOpacity(parseFloat(e.target.value))}
            />
            <span className="mono">{Math.round(ghostOpacity * 100)}%</span>
          </label>
        )}
      </div>

      <div className="topbar-right">
        <div className="camera-presets" title="Orientación de cámara">
          <Compass size={14} className="muted-icon" />
          <button onClick={() => onCameraPreset('north')}>N</button>
          <button onClick={() => onCameraPreset('south')}>S</button>
          <button onClick={() => onCameraPreset('east')}>E</button>
          <button onClick={() => onCameraPreset('west')}>O</button>
          <button onClick={() => onCameraPreset('iso')} title="Resetear cámara (Tecla R)">
            <RotateCcw size={13} />
          </button>
        </div>

        <button
          className={`btn btn-icon ${measureMode ? 'btn-active' : 'btn-ghost'}`}
          onClick={onToggleMeasureMode}
          title="Regla de medición entre 2 bloques (Tecla M)"
        >
          <Ruler size={15} />
        </button>

        <button
          className={`btn btn-icon ${hideCompleted ? 'btn-active' : 'btn-ghost'}`}
          onClick={onToggleHideCompleted}
          title="Ocultar capas y materiales marcados como listos (Tecla H)"
        >
          <EyeOff size={15} />
        </button>

        <button
          className={`btn btn-icon ${showGrid ? 'btn-active' : 'btn-ghost'}`}
          onClick={onToggleGrid}
          title="Mostrar/ocultar grilla (Tecla G)"
        >
          <Grid3x3 size={15} />
        </button>
      </div>
    </header>
  );
};
