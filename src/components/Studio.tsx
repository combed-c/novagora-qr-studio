/**
 * Herramienta completa: estado global, render de la vista previa, escaneo, arrastre y
 * layout (escritorio: controles | escenario; móvil: escenario sticky → pestañas → bandeja).
 */
import { useCallback, useRef, useState } from 'react';
import type { ExportScale, OutputFormat, RenderResult } from '../types';
import type { DragMode } from '../state/studioReducer';
import { NARROW_QUERY, useMediaQuery } from '../state/useMediaQuery';
import { useAnnouncer } from '../state/useAnnouncer';
import { useControlsUi } from '../state/useControlsUi';
import { usePreviewDrag } from '../state/usePreviewDrag';
import { usePreviewRenderer } from '../state/usePreviewRenderer';
import { useScanCheck } from '../state/useScanCheck';
import { useStudioState } from '../state/useStudioState';
import { ControlsPanel } from './controls/ControlsPanel';
import { ExportBar } from './export/ExportBar';
import { PreviewStage } from './preview/PreviewStage';
import { Toast, type ToastData } from './Toast';
import './site.css';

type StudioToast = ToastData & { kind: 'reset' | 'info' };

export function Studio() {
  const { state, dispatch, canReset } = useStudioState();
  const { app, dragMode } = state;
  const isNarrow = useMediaQuery(NARROW_QUERY);
  // Borrador del enlace, pestaña y acordeones: por encima del remontaje de ControlsPanel.
  const controlsUi = useControlsUi(app.url);

  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const resultRef = useRef<RenderResult | null>(null);
  const toastSeq = useRef(0);
  const [toast, setToast] = useState<StudioToast | null>(null);

  const { message: announcement, announce } = useAnnouncer();
  const { scan, onRendered } = useScanCheck();
  const drag = usePreviewDrag({ canvas, resultRef, app, dragMode, dispatch, announce });
  const info = usePreviewRenderer({
    canvas,
    app,
    activeDrag: drag.view.active,
    resultRef,
    onRendered,
  });

  const onDragMode = useCallback((mode: DragMode) => dispatch({ type: 'setDragMode', mode }), [dispatch]);
  const onFormat = useCallback(
    (format: OutputFormat) => {
      dispatch({ type: 'setFormat', format });
      announce(format === 'stamp' ? 'Formato: sello con borde perforado' : 'Formato: tarjeta');
    },
    [dispatch, announce],
  );
  const onScale = useCallback((scale: ExportScale) => dispatch({ type: 'setScale', scale }), [dispatch]);

  const showToast = useCallback((t: Omit<StudioToast, 'id'>) => {
    setToast({ ...t, id: ++toastSeq.current });
  }, []);
  const dismissToast = useCallback((id: number) => setToast((t) => (t?.id === id ? null : t)), []);

  const onReset = useCallback(() => {
    dispatch({ type: 'resetAll' });
    showToast({
      kind: 'reset',
      message: 'Valores restablecidos',
      action: { label: 'Deshacer', onClick: () => dispatch({ type: 'undoReset' }) },
    });
  }, [dispatch, showToast]);
  const onExportError = useCallback(
    (message: string) => showToast({ kind: 'info', message }),
    [showToast],
  );

  // El «Deshacer» deja de tener sentido si se ha vuelto a tocar algún ajuste.
  const visibleToast = toast?.kind === 'reset' && !state.undo ? null : toast;
  const canDownload = info.phase === 'ready' && !info.geometry?.tooLong;

  const stage = (
    <PreviewStage
      app={app}
      dragMode={dragMode}
      onDragMode={onDragMode}
      compact={isNarrow}
      canvasRef={setCanvas}
      info={info}
      drag={drag.view}
      dragHandlers={drag.handlers}
      scan={scan}
      announcement={announcement}
    />
  );
  const exportBar = (
    <ExportBar
      app={app}
      canDownload={canDownload}
      canReset={canReset}
      onFormat={onFormat}
      onScale={onScale}
      onReset={onReset}
      onError={onExportError}
    />
  );
  const controls = <ControlsPanel app={app} dispatch={dispatch} isNarrow={isNarrow} ui={controlsUi} />;

  return (
    <>
      {isNarrow ? (
        <div className="tool tool--narrow">
          {stage}
          {controls}
          {exportBar}
        </div>
      ) : (
        <div className="tool">
          <div className="tool__controls">{controls}</div>
          <div className="tool__stage">
            {stage}
            {exportBar}
          </div>
        </div>
      )}
      <Toast toast={visibleToast} onDismiss={dismissToast} />
    </>
  );
}
