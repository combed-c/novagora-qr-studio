/**
 * Dibuja la vista previa con requestAnimationFrame: cualquier número de cambios
 * dentro del mismo frame produce UN solo renderCode con el trabajo más reciente.
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { renderCode } from '../engine/render/index';
import { PREVIEW_SIZE, type CodeRenderResult } from '../types';
import type { DragTarget } from './studioReducer';
import type { CodeJob } from './useCodeView';

interface Options {
  canvas: HTMLCanvasElement | null;
  job: CodeJob | null;
  activeDrag: DragTarget | null;
  /** Se rellena con el último resultado (lo usa el arrastre para mapear coordenadas). */
  resultRef: RefObject<CodeRenderResult | null>;
  onRendered: (job: CodeJob, result: CodeRenderResult) => void;
}

export interface PreviewRender {
  /** Medidas del último dibujo (null si aún no hay ninguno). */
  geometry: CodeRenderResult | null;
  /** Trabajo que no se ha podido dibujar. */
  failed: CodeJob | null;
}

function sameGeometry(a: CodeRenderResult | null, b: CodeRenderResult): boolean {
  return (
    !!a &&
    a.width === b.width &&
    a.height === b.height &&
    a.codeRect.x === b.codeRect.x &&
    a.codeRect.y === b.codeRect.y &&
    a.codeRect.width === b.codeRect.width &&
    a.codeRect.height === b.codeRect.height
  );
}

export function usePreviewRenderer({ canvas, job, activeDrag, resultRef, onRendered }: Options): PreviewRender {
  const [geometry, setGeometry] = useState<CodeRenderResult | null>(null);
  const [failed, setFailed] = useState<CodeJob | null>(null);

  const latest = useRef({ canvas, job, activeDrag, onRendered });
  const frame = useRef(0);
  /** Último trabajo dibujado y dónde: si el lienzo se remonta sin código nuevo, se repite. */
  const drawn = useRef<{ canvas: HTMLCanvasElement; job: CodeJob } | null>(null);

  useLayoutEffect(() => {
    latest.current = { canvas, job, activeDrag, onRendered };
  });

  useEffect(() => {
    if (!canvas || frame.current) return; // ya hay un frame pendiente: leerá lo más reciente
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const cur = latest.current;
      const target = cur.job ?? (drawn.current?.canvas === cur.canvas ? null : drawn.current?.job);
      if (!cur.canvas || !target) return;
      try {
        const result = renderCode(cur.canvas, target.matrix, target.input, {
          size: PREVIEW_SIZE,
          preview: true,
          activeDrag: cur.activeDrag,
        });
        drawn.current = { canvas: cur.canvas, job: target };
        resultRef.current = result;
        setGeometry((prev) => (sameGeometry(prev, result) ? prev : result));
        setFailed(null);
        if (cur.job) cur.onRendered(cur.job, result);
      } catch (err) {
        setFailed(target);
        if (import.meta.env.DEV) console.error('[preview] renderCode falló', err);
      }
    });
  }, [canvas, job, activeDrag, resultRef]);

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    [],
  );

  return { geometry, failed };
}
