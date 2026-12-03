/**
 * Escenario de la vista previa: cabecera (título · modo de arrastre · lectura) y papel sobre la
 * estera. El papel toma la proporción del dibujo (--paper-ar) y los overlays se posicionan en %
 * a partir de CodeRenderResult.codeRect.
 */
import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import type { CodeRenderResult, CodeState } from '../../types';
import { fitTitle } from '../../state/fitActions';
import type { DragMode } from '../../state/studioReducer';
import type { CodePhase, CodeView } from '../../state/useCodeView';
import { describeTarget, type DragView } from '../../state/usePreviewDrag';
import { Button } from '../ui/Button';
import { Spinner } from '../ui/Notice';
import { DragModeControl } from './DragModeControl';
import './preview.css';

const INSTRUCTIONS =
  'Arrastra dentro del contorno para mover el sujeto y fuera para mover la imagen. ' +
  'Con el teclado, usa las flechas; Mayúsculas + flechas avanza de 10 en 10; Alt (⌥ en Mac) + flechas mueve la imagen.';

interface Props {
  app: CodeState;
  code: CodeView;
  phase: CodePhase;
  geometry: CodeRenderResult | null;
  dragMode: DragMode;
  onDragMode: (mode: DragMode) => void;
  compact: boolean;
  canvasRef: (el: HTMLCanvasElement | null) => void;
  drag: DragView;
  dragHandlers: HTMLAttributes<HTMLDivElement>;
  badge: ReactNode;
  announcement: string;
  onSeeOptions: () => void;
  /** Nombre del tipo siempre disponible, para el botón «Usar …». */
  fallbackName: string;
  onFallback: () => void;
}

const pct = (v: number, size: number) => `${(v / size) * 100}%`;

function cursorFor({ active, hover }: DragView): string | undefined {
  if (active) return active === 'image' ? 'grabbing' : 'move';
  return hover ? { subject: 'move', image: 'grab' }[hover] : undefined;
}

interface PlateProps {
  title: string;
  alert?: boolean;
  children: ReactNode;
}

function Plate({ title, alert, children }: PlateProps) {
  return (
    <div className="plate" role={alert ? 'alert' : undefined}>
      <p className="plate__title">{title}</p>
      {children}
    </div>
  );
}

export function PreviewStage({
  app,
  code,
  phase,
  geometry,
  dragMode,
  onDragMode,
  compact,
  canvasRef,
  drag,
  dragHandlers,
  badge,
  announcement,
  onSeeOptions,
  fallbackName,
  onFallback,
}: Props) {
  const { symbology, hasImage, noFit, firstLoad, failures } = code;
  const { name } = symbology;
  const draggable = phase === 'ready' && hasImage;
  const plate = phase === 'nofit' || phase === 'libraryError' || phase === 'renderError';
  const shown = plate ? null : geometry;
  const ar = shown ? shown.width / shown.height : 1;
  const offline = !navigator.onLine;

  const style = {
    '--paper-ar': ar,
    ...(shown && {
      '--qr-x': pct(shown.codeRect.x, shown.width),
      '--qr-y': pct(shown.codeRect.y, shown.height),
      '--qr-w': pct(shown.codeRect.width, shown.width),
      '--qr-h': pct(shown.codeRect.height, shown.height),
    }),
  } as CSSProperties;

  return (
    <div className="stage-top">
      <div className="stage__head">
        <h2 className="stage__title">Vista previa</h2>
        {hasImage ? (
          <DragModeControl
            value={dragMode}
            hasSubject={app.subject.shape !== 'off'}
            compact={compact}
            onChange={onDragMode}
          />
        ) : null}
        {badge}
      </div>

      <div className="stage__canvas">
        <div
          className="paper"
          data-format={app.output.format}
          data-phase={phase}
          data-blank={shown ? undefined : true}
          data-transparent={(code.design.transparent && !hasImage) || undefined}
          style={style}
        >
          <span className="crop crop--tl" aria-hidden="true" />
          <span className="crop crop--tr" aria-hidden="true" />
          <span className="crop crop--bl" aria-hidden="true" />
          <span className="crop crop--br" aria-hidden="true" />

          <canvas ref={canvasRef} className="paper__canvas" width={1} height={1} aria-hidden="true" />

          {draggable ? (
            <div
              className="paper__hit"
              tabIndex={0}
              role="group"
              aria-roledescription="lienzo de vista previa"
              aria-label={`Vista previa: código ${name}`}
              aria-describedby="preview-instructions"
              data-cursor={cursorFor(drag)}
              {...dragHandlers}
            >
              {drag.active === 'image' ? <span className="ov-frame" aria-hidden="true" /> : null}
              {drag.active && drag.snapX ? <span className="ov-guide ov-guide--v" aria-hidden="true" /> : null}
              {drag.active && drag.snapY ? <span className="ov-guide ov-guide--h" aria-hidden="true" /> : null}
              {drag.active ? (
                <span className="ov-chip" aria-hidden="true">
                  {describeTarget(drag.active, app)}
                </span>
              ) : null}
            </div>
          ) : plate ? null : (
            <div className="paper__hit" role="img" aria-label={`Vista previa: código ${name}`} />
          )}

          {phase === 'preparing' ? (
            <span className="ov-pill">
              <Spinner />
              {firstLoad ? `Cargando ${name}… Solo la primera vez.` : `Preparando ${name}…`}
            </span>
          ) : null}
          {phase === 'incomplete' ? <span className="ov-pill">Completa el contenido</span> : null}
        </div>

        {phase === 'nofit' && noFit ? (
          <Plate title={fitTitle(noFit.reason, name, app)}>
            <Button onClick={onSeeOptions}>Ver opciones</Button>
          </Plate>
        ) : null}
        {phase === 'libraryError' ? (
          <Plate alert title={`No se ha podido cargar ${name}`}>
            <p className="plate__detail">
              {offline
                ? `Estás sin conexión y ${name} se descarga la primera vez. Cuando vuelva, lo intentamos de nuevo.`
                : 'Puede ser un fallo puntual de la red.'}
              {failures > 1 ? ' Si sigue igual, recarga la página. Perderás lo que has escrito: cópialo antes.' : ''}
            </p>
            <Button onClick={code.retry}>Reintentar</Button>
            <Button onClick={onFallback}>Usar {fallbackName}</Button>
          </Plate>
        ) : null}
        {phase === 'renderError' ? (
          <Plate alert title="No se ha podido dibujar la vista previa">
            <p className="plate__detail">Recarga la página; si sigue fallando, prueba con otra imagen.</p>
          </Plate>
        ) : null}
      </div>

      {draggable ? (
        <p id="preview-instructions" className="sr-only">
          {INSTRUCTIONS}
        </p>
      ) : null}
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
