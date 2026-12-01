/**
 * Escenario de la vista previa: cabecera (título · modo de arrastre · escaneo) y lienzo
 * sobre la estera. El canvas interno mide PREVIEW_SIZE y se escala por CSS; los overlays
 * se posicionan en % a partir de RenderResult.qrRect.
 */
import type { CSSProperties, HTMLAttributes } from 'react';
import { PREVIEW_SIZE, type AppState } from '../../types';
import type { DragMode } from '../../state/studioReducer';
import type { PreviewRenderInfo } from '../../state/usePreviewRenderer';
import { describeTarget, type DragView } from '../../state/usePreviewDrag';
import type { ScanView } from '../../state/useScanCheck';
import { DragModeControl } from './DragModeControl';
import { ScanBadge } from './ScanBadge';
import './preview.css';

const INSTRUCTIONS =
  'Arrastra dentro del contorno para mover el sujeto y fuera para mover la imagen. ' +
  'Con el teclado, usa las flechas; Mayúsculas + flechas avanza de 10 en 10; Alt (⌥ en Mac) + flechas mueve la imagen.';

interface Props {
  app: AppState;
  dragMode: DragMode;
  onDragMode: (mode: DragMode) => void;
  compact: boolean;
  canvasRef: (el: HTMLCanvasElement | null) => void;
  info: PreviewRenderInfo;
  drag: DragView;
  dragHandlers: HTMLAttributes<HTMLDivElement>;
  scan: ScanView;
  announcement: string;
}

const pct = (v: number, size: number) => `${(v / size) * 100}%`;

export function PreviewStage({
  app,
  dragMode,
  onDragMode,
  compact,
  canvasRef,
  info,
  drag,
  dragHandlers,
  scan,
  announcement,
}: Props) {
  const { phase, geometry } = info;
  const tooLong = !!geometry?.tooLong;
  const hasImage = !!app.image;
  const hasSubject = app.subject.shape !== 'off';
  const draggable = phase === 'ready' && !tooLong && (hasImage || hasSubject);

  const cursor = drag.active
    ? drag.active === 'image'
      ? 'grabbing'
      : 'move'
    : drag.hover === 'subject'
      ? 'move'
      : drag.hover === 'image'
        ? 'grab'
        : undefined;

  const rect = geometry && !tooLong ? geometry.qrRect : null;
  const size = geometry?.size ?? PREVIEW_SIZE;
  const rectStyle = rect
    ? ({
        '--qr-x': pct(rect.x, size),
        '--qr-y': pct(rect.y, size),
        '--qr-s': pct(rect.size, size),
      } as CSSProperties)
    : undefined;

  return (
    <div className="stage-top">
      <div className="stage__head">
        <h2 className="stage__title">Vista previa</h2>
        <DragModeControl
          value={dragMode}
          hasImage={hasImage}
          hasSubject={hasSubject}
          compact={compact}
          onChange={onDragMode}
        />
        <ScanBadge scan={scan} />
      </div>

      <div className="stage__canvas">
        <div
          className="paper"
          data-format={app.output.format}
          data-phase={phase}
          data-too-long={tooLong || undefined}
          style={rectStyle}
        >
          <span className="crop crop--tl" aria-hidden="true" />
          <span className="crop crop--tr" aria-hidden="true" />
          <span className="crop crop--bl" aria-hidden="true" />
          <span className="crop crop--br" aria-hidden="true" />

          <canvas
            ref={canvasRef}
            className="paper__canvas"
            width={PREVIEW_SIZE}
            height={PREVIEW_SIZE}
            aria-hidden="true"
          />

          <div
            className="paper__hit"
            tabIndex={0}
            role="group"
            aria-roledescription="lienzo de vista previa"
            aria-label="Vista previa del código"
            aria-describedby="preview-instructions"
            data-draggable={draggable || undefined}
            data-cursor={cursor}
            {...dragHandlers}
          >
            {rect && drag.active === 'image' ? <span className="ov-frame" aria-hidden="true" /> : null}
            {rect && drag.active && drag.snapX ? <span className="ov-guide ov-guide--v" aria-hidden="true" /> : null}
            {rect && drag.active && drag.snapY ? <span className="ov-guide ov-guide--h" aria-hidden="true" /> : null}
            {drag.active ? (
              <span className="ov-chip" aria-hidden="true">
                {describeTarget(drag.active, app)}
              </span>
            ) : null}

            {phase === 'loading' ? <span className="ov-loading">Cargando…</span> : null}

            {phase === 'ready' && !tooLong && !hasImage ? (
              <span className="ov-empty">Tu imagen aparecerá aquí</span>
            ) : null}

            {phase === 'error' ? (
              <div className="ov-error" role="alert">
                <p className="ov-error__title">No se ha podido dibujar la vista previa</p>
                <p className="ov-error__detail">Recarga la página; si sigue fallando, prueba con otra imagen.</p>
              </div>
            ) : tooLong ? (
              <div className="ov-error" role="alert">
                <p className="ov-error__title">El enlace es demasiado largo</p>
                <p className="ov-error__detail">
                  Acórtalo o quita los parámetros de seguimiento para que quepa en el código.
                </p>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <p id="preview-instructions" className="sr-only">
        {INSTRUCTIONS}
      </p>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
