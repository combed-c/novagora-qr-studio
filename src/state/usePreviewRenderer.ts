/**
 * Dibuja la vista previa con requestAnimationFrame: cualquier número de cambios
 * dentro del mismo frame produce UN solo renderQR con el estado más reciente.
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { renderQR } from '../engine';
import { PREVIEW_SIZE, type AppState, type Rect, type RenderResult } from '../types';
import { errorMessage } from './format';
import type { DragTarget } from './studioReducer';

export interface PreviewGeometry {
  /** Lado del canvas en px internos. */
  size: number;
  /** Área de datos en px internos. */
  qrRect: Rect;
  moduleCount: number;
  tooLong: boolean;
}

export type PreviewPhase = 'loading' | 'ready' | 'error';

export interface PreviewRenderInfo {
  phase: PreviewPhase;
  geometry: PreviewGeometry | null;
  error: string | null;
}

interface Options {
  canvas: HTMLCanvasElement | null;
  app: AppState;
  activeDrag: DragTarget | null;
  /** Se rellena con el último RenderResult (lo usa el arrastre para mapear coordenadas). */
  resultRef: RefObject<RenderResult | null>;
  onRendered: (result: RenderResult | null, app: AppState, error?: unknown) => void;
}

function sameGeometry(a: PreviewGeometry | null, b: PreviewGeometry): boolean {
  return (
    !!a &&
    a.size === b.size &&
    a.moduleCount === b.moduleCount &&
    a.tooLong === b.tooLong &&
    a.qrRect.x === b.qrRect.x &&
    a.qrRect.y === b.qrRect.y &&
    a.qrRect.size === b.qrRect.size
  );
}

export function usePreviewRenderer({
  canvas,
  app,
  activeDrag,
  resultRef,
  onRendered,
}: Options): PreviewRenderInfo {
  const [phase, setPhase] = useState<PreviewPhase>('loading');
  const [geometry, setGeometry] = useState<PreviewGeometry | null>(null);
  const [error, setError] = useState<string | null>(null);

  const latest = useRef({ canvas, app, activeDrag, onRendered });
  const frame = useRef(0);

  useLayoutEffect(() => {
    latest.current = { canvas, app, activeDrag, onRendered };
  });

  useEffect(() => {
    if (!canvas || frame.current) return; // ya hay un frame pendiente: leerá el estado más reciente
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const cur = latest.current;
      if (!cur.canvas) return;
      try {
        const result = renderQR(cur.canvas, cur.app, cur.app.output.scale, {
          size: PREVIEW_SIZE,
          preview: true,
          activeDrag: cur.activeDrag,
        });
        resultRef.current = result;
        const next: PreviewGeometry = {
          size: result.size,
          qrRect: result.qrRect,
          moduleCount: result.moduleCount,
          tooLong: result.tooLong,
        };
        setGeometry((prev) => (sameGeometry(prev, next) ? prev : next));
        setPhase('ready');
        setError(null);
        cur.onRendered(result, cur.app);
      } catch (err) {
        resultRef.current = null;
        setPhase('error');
        setError(errorMessage(err));
        cur.onRendered(null, cur.app, err);
        if (import.meta.env.DEV) console.error('[preview] renderQR falló', err);
      }
    });
  }, [canvas, app, activeDrag, resultRef]);

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    [],
  );

  return { phase, geometry, error };
}
