import React, { useState } from 'react';
import { Check, KeyRound, Loader2, Sparkles, Wand2, X } from 'lucide-react';
import { generateBuildFromPrompt } from '../ai/aiBuilder';
import { Schematic } from '../types/schematic';

interface AiBuilderModalProps {
  onGenerated: (schematic: Schematic, prompt: string) => void;
  onClose: () => void;
}

const EXAMPLE_PROMPTS = [
  'Casa medieval de 2 pisos con sótano y chimenea',
  'Casa moderna blanca de 2 pisos con pileta y balcón',
  'Templo japonés de madera de cerezo con jardín',
  'Cabaña nórdica de abeto con sótano bodega',
  'Torre medieval de piedra y pizarra con faroles',
  'Invernadero de cristal con flores y faroles',
];

const API_KEY_STORAGE = 'litematicabuilder_gemini_key';

export const AiBuilderModal: React.FC<AiBuilderModalProps> = ({ onGenerated, onClose }) => {
  const [prompt, setPrompt] = useState('');
  const [decorateInterior, setDecorateInterior] = useState(true);
  const [includeBasement, setIncludeBasement] = useState(false);
  const [apiKey, setApiKey] = useState<string>(() => localStorage.getItem(API_KEY_STORAGE) ?? '');
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!prompt.trim() || isGenerating) return;
    setError(null);
    setIsGenerating(true);
    try {
      if (apiKey.trim()) {
        localStorage.setItem(API_KEY_STORAGE, apiKey.trim());
      } else {
        localStorage.removeItem(API_KEY_STORAGE);
      }
      const schematic = await generateBuildFromPrompt(prompt, {
        decorateInterior,
        forceBasement: includeBasement,
        geminiApiKey: apiKey,
      });
      onGenerated(schematic, prompt.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo generar la construcción.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card ai-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <Sparkles size={16} className="accent-icon" />
            <h3>Constructor IA</h3>
          </div>
          <button className="icon-close-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form className="modal-body ai-body" onSubmit={handleGenerate}>
          <p className="ai-subtitle">
            Describí la casa o estructura que querés construir (incluyendo pisos, sótano,
            materiales o jardín) y la generamos en 3D con sus capas y materiales.
          </p>

          <textarea
            className="ai-textarea"
            rows={3}
            placeholder="Ej: Casa medieval de 2 pisos con sótano, chimenea y jardín..."
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            autoFocus
          />

          <div className="ai-options-row">
            <button
              type="button"
              className={`ai-toggle-pill ${decorateInterior ? 'active' : ''}`}
              onClick={() => setDecorateInterior((v) => !v)}
            >
              <span className="toggle-check">{decorateInterior && <Check size={11} />}</span>
              <span>Decorar interiores</span>
            </button>

            <button
              type="button"
              className={`ai-toggle-pill ${includeBasement ? 'active' : ''}`}
              onClick={() => setIncludeBasement((v) => !v)}
              title="También se activa automáticamente si mencionás 'sótano' o 'subsuelo' en el prompt"
            >
              <span className="toggle-check">{includeBasement && <Check size={11} />}</span>
              <span>Incluir sótano</span>
            </button>
          </div>

          <div className="ai-suggestions">
            {EXAMPLE_PROMPTS.map((ex) => (
              <button
                key={ex}
                type="button"
                className="suggestion-chip"
                onClick={() => setPrompt(ex)}
              >
                {ex}
              </button>
            ))}
          </div>

          <div className="ai-key-section">
            <button
              type="button"
              className="offset-toggle-btn"
              onClick={() => setShowKeyInput((v) => !v)}
            >
              <span className="offset-toggle-left">
                <KeyRound size={12} />
                {apiKey.trim()
                  ? 'Gemini API Key configurada (clic para editar)'
                  : 'Opcional: conectar tu API Key de Gemini'}
              </span>
            </button>

            {showKeyInput && (
              <input
                type="password"
                className="ai-key-input mono"
                placeholder="AIza... (se guarda solo en tu navegador)"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
              />
            )}
          </div>

          {error && <div className="ai-error">{error}</div>}

          <button
            type="submit"
            className="pill-btn primary full-width ai-submit"
            disabled={!prompt.trim() || isGenerating}
          >
            {isGenerating ? (
              <>
                <Loader2 size={15} className="spin" />
                Construyendo...
              </>
            ) : (
              <>
                <Wand2 size={15} />
                Construir en 3D
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
