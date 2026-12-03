import { useEffect, useRef } from 'react';
import { renderCode, resolveDesign } from '../../engine/render/index';
import { SYMBOLOGIES } from '../../engine/symbologies/index';
import {
  DEFAULT_ADJUST,
  DEFAULT_DESIGN,
  DEFAULT_SUBJECT,
  type DesignPreset,
  type DesignPresetId,
} from '../../types';
import { ResetIcon } from '../Icons';
import './design.css';

/** QR de muestra de 21 × 21: no cambia con el tipo ni con el contenido. */
const SAMPLE = { kind: 'text', text: 'muestra' } as const;
const SAMPLE_PX_PER_MODULE = 5;

/** Esquina ampliada de un código real con el preset: un ojo y los módulos de datos que lo rodean. */
function DesignThumb({ preset }: { preset: DesignPreset }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    const [symbology] = SYMBOLOGIES;
    const design = resolveDesign({ ...DEFAULT_DESIGN, ...preset.patch }, symbology.capabilities);
    void symbology.encode(SAMPLE, { ecc: design.ecc }).then((result) => {
      const canvas = ref.current;
      if (!live || !canvas || !result.ok) return;
      const { matrix } = result;
      const side = (matrix.width + 2 * design.quietZone) * SAMPLE_PX_PER_MODULE;
      const input = { design, image: null, adjust: DEFAULT_ADJUST, subject: DEFAULT_SUBJECT, format: 'card' } as const;
      try {
        renderCode(canvas, matrix, input, { size: Math.round(side * Math.min(3, window.devicePixelRatio || 1)) });
      } catch (err) {
        if (import.meta.env.DEV) console.error('[preset] no se ha podido dibujar', err);
      }
      canvas.style.width = `${side}px`;
      // Deja a la vista 1 módulo de margen.
      canvas.style.translate = `${-(design.quietZone - 1) * SAMPLE_PX_PER_MODULE}px ${-(design.quietZone - 1) * SAMPLE_PX_PER_MODULE}px`;
    });
    return () => {
      live = false;
    };
  }, [preset]);
  return (
    <span className="preset__thumb" aria-hidden="true">
      <canvas ref={ref} width={1} height={1} />
    </span>
  );
}

interface Props {
  presets: readonly DesignPreset[];
  activeId: DesignPresetId | null;
  canReset: boolean;
  onApply: (preset: DesignPreset) => void;
  onReset: () => void;
}

export function PresetGrid({ presets, activeId, canReset, onApply, onReset }: Props) {
  return (
    <div className="group" role="group" aria-labelledby="preset-title">
      <p className="field__label" id="preset-title">
        Estilo{activeId ? null : <span className="field__optional"> · Personalizado</span>}
      </p>
      <div className="presets">
        {presets.map((p) => (
          <button
            key={p.id}
            type="button"
            className="preset"
            aria-pressed={p.id === activeId}
            onClick={() => onApply(p)}
          >
            <DesignThumb preset={p} />
            {p.label}
          </button>
        ))}
        <button type="button" className="preset preset--reset" disabled={!canReset} onClick={onReset}>
          <span className="preset__thumb" aria-hidden="true">
            <ResetIcon width="20" height="20" />
          </span>
          Restablecer diseño
        </button>
      </div>
    </div>
  );
}
