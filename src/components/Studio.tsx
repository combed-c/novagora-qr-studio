/**
 * Herramienta completa: estado, código (useCodeView), dibujo, lectura, descarga y layout.
 * ≥ 768: controles | escenario + bandeja. Móvil: escenario y pestañas fijos, panel debajo.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getContentType } from '../content';
import { checkDesign } from '../engine/render/index';
import { SYMBOLOGIES, getSymbology } from '../engine/symbologies/index';
import { capacityLevel } from '../state/capacity';
import { drawnDesign, presetOf } from '../state/designInfo';
import { fitTitle } from '../state/fitActions';
import type { DragMode, StateChange } from '../state/studioReducer';
import { useAnnouncer } from '../state/useAnnouncer';
import { useCodeView } from '../state/useCodeView';
import { ControlsUiContext, focusSoon, useControlsUi, type SectionId } from '../state/useControlsUi';
import { useDownload } from '../state/useDownload';
import { NARROW_QUERY, useMediaQuery } from '../state/useMediaQuery';
import { usePreviewDrag } from '../state/usePreviewDrag';
import { usePreviewRenderer } from '../state/usePreviewRenderer';
import { useScanCheck } from '../state/useScanCheck';
import { useStudioState } from '../state/useStudioState';
import type {
  CodeRenderResult,
  DesignSettings,
  ExportFormat,
  ExportScale,
  OutputFormat,
  ScanFix,
  SymbologyId,
} from '../types';
import { ContentControls } from './controls/ContentControls';
import { ImageControls } from './controls/ImageControls';
import { Section } from './controls/Section';
import { SectionTabs } from './controls/SectionTabs';
import { CONTENT_SELECT_ID, FIT_NOTICE_ID, fieldId, moreId } from './controls/ids';
import { DownloadDialogs } from './export/DownloadDialogs';
import { ExportBar } from './export/ExportBar';
import { PreviewStage } from './preview/PreviewStage';
import { ScanBadge, type ScanState } from './preview/ScanBadge';
import { Toast, type ToastData } from './Toast';
import { lazyPanel } from './ui/LazyPanel';
import './site.css';

const SymbologyControls = lazyPanel(() => import('./controls/SymbologyControls').then((m) => m.SymbologyControls));
const DesignControls = lazyPanel(() => import('./design/DesignControls').then((m) => m.DesignControls));

const ANNOUNCE_CAPACITY_MS = 800;

interface Panel {
  id: SectionId;
  title: string;
  summary: string;
  alert: boolean;
  body: ReactNode;
}

export function Studio() {
  const { state, dispatch, canReset } = useStudioState();
  const { app, dragMode, exportFormat } = state;
  const isNarrow = useMediaQuery(NARROW_QUERY);
  const ui = useControlsUi();
  const { goTo, touch } = ui;
  const { message: announcement, announce } = useAnnouncer();

  /* ---------- Código, dibujo y lectura ---------- */

  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const resultRef = useRef<CodeRenderResult | null>(null);
  const code = useCodeView(app);
  const { symbology, hasImage, design, job, commit } = code;
  const caps = symbology.capabilities;
  const { view: scan, onRendered, retry: retryScan } = useScanCheck();
  const drag = usePreviewDrag({ canvas, resultRef, app, enabled: hasImage, dragMode, dispatch, announce });
  const { geometry, failed } = usePreviewRenderer({
    canvas,
    job,
    activeDrag: drag.view.active,
    resultRef,
    onRendered,
  });
  const phase = code.phase === 'ready' && job && failed === job ? 'renderError' : code.phase;
  const scanState: ScanState = phase === 'ready' ? scan.state : phase === 'preparing' ? 'checking' : 'none';

  /* ---------- Avisos ---------- */

  const toastSeq = useRef(0);
  const [toast, setToast] = useState<(ToastData & { undo: boolean }) | null>(null);
  const showToast = useCallback((message: string, undo = false) => {
    const action = undo ? { label: 'Deshacer', onClick: () => dispatch({ type: 'undo' }) } : undefined;
    setToast({ id: ++toastSeq.current, message, undo, action });
  }, [dispatch]);
  const dismissToast = useCallback((id: number) => setToast((t) => (t?.id === id ? null : t)), []);

  const level = capacityLevel(code);
  const announced = useRef(level);
  useEffect(() => {
    const t = setTimeout(() => {
      if (announced.current === level) return;
      announced.current = level;
      if (level === 'low') announce('Queda poco espacio');
      if (level === 'full') announce(`No cabe en ${symbology.name}`);
    }, ANNOUNCE_CAPACITY_MS);
    return () => clearTimeout(t);
  }, [level, symbology, announce]);

  /* ---------- Acciones ---------- */

  const onDragMode = useCallback((mode: DragMode) => dispatch({ type: 'setDragMode', mode }), [dispatch]);
  const onFormat = useCallback(
    (format: OutputFormat) => {
      dispatch({ type: 'setFormat', format });
      announce(format === 'stamp' ? 'Formato: sello con borde perforado' : 'Formato: tarjeta');
    },
    [dispatch, announce],
  );
  const onFile = useCallback((format: ExportFormat) => dispatch({ type: 'setExportFormat', format }), [dispatch]);
  const onScale = useCallback((scale: ExportScale) => dispatch({ type: 'setScale', scale }), [dispatch]);
  const onSymbology = useCallback(
    (id: SymbologyId) => {
      dispatch({ type: 'setSymbology', symbology: id });
      announce(`Tipo de código: ${getSymbology(id).name}`);
    },
    [dispatch, announce],
  );
  const onPatchDesign = useCallback(
    (patch: Partial<DesignSettings>) => dispatch({ type: 'patchDesign', patch }),
    [dispatch],
  );
  /** Cambio de un clic, con «Deshacer». */
  const onApply = useCallback(
    (change: StateChange, message: string) => {
      dispatch({ type: 'apply', change });
      showToast(message, true);
      if (!change.symbology) return;
      commit();
      focusSoon(CONTENT_SELECT_ID);
    },
    [dispatch, showToast, commit],
  );
  const onApplyFix = useCallback(
    ({ design: patch, adjust, subject }: ScanFix) =>
      onApply({ design: patch, adjust, subject }, 'Cambio aplicado'),
    [onApply],
  );
  const onReset = useCallback(() => {
    dispatch({ type: 'resetAll' });
    showToast('Valores restablecidos', true);
  }, [dispatch, showToast]);
  const onResetDesign = useCallback(() => {
    dispatch({ type: 'resetDesign' });
    showToast('Diseño restablecido', true);
  }, [dispatch, showToast]);

  const content = getContentType(app.content.type);
  /** Al contenido, marcando lo que falta y con el foco en el primer error. */
  const onGoToContent = () => {
    const first = content.fields.find((f) => code.errors[f.name]);
    touch(content.id, Object.keys(code.errors));
    if (first?.advanced) ui.setOpenFlag(moreId(content.id), true);
    goTo('content', first ? fieldId(content.id, first.name) : CONTENT_SELECT_ID);
  };

  const download = useDownload({
    app,
    exportFormat,
    phase,
    pending: code.pending,
    job,
    scan,
    onError: showToast,
  });

  /* ---------- Apartados ---------- */

  const warnings = useMemo(() => {
    // Con imagen los controles de color, tamaño y fondo no se muestran: sus avisos tampoco.
    const hidden = hasImage ? ['contrast', 'inverted', 'module-size', 'transparent'] : [];
    return checkDesign(drawnDesign(design, hasImage), caps).filter((w) => !hidden.includes(w.id));
  }, [design, hasImage, caps]);

  const fieldErrors = Object.keys(code.errors).some((name) => ui.touched[`${content.id}.${name}`]);
  const imageName = app.image ? (caps.image ? app.image.name : 'No disponible') : '';
  // Los apartados pesados no se cargan hasta abrirlos.
  const panels: Panel[] = [
    {
      id: 'content',
      title: 'Contenido',
      summary: content.label,
      alert: fieldErrors || !!code.noFit,
      body: <ContentControls app={app} code={code} dispatch={dispatch} onApply={onApply} />,
    },
    {
      id: 'type',
      title: 'Tipo',
      summary: symbology.name,
      alert: code.noFit?.reason === 'content',
      body: ui.visited.type ? (
        <SymbologyControls app={app} code={code} onChange={onSymbology} onApply={onApply} />
      ) : null,
    },
    {
      id: 'design',
      title: 'Diseño',
      summary: presetOf(app.design)?.label ?? 'Personalizado',
      alert: warnings.length > 0,
      body: ui.visited.design ? (
        <DesignControls
          design={app.design}
          resolved={design}
          symbology={symbology}
          hasImage={hasImage}
          format={app.output.format}
          warnings={warnings}
          job={job}
          onPatch={onPatchDesign}
          onApply={onApply}
          onReset={onResetDesign}
        />
      ) : null,
    },
    {
      id: 'image',
      title: 'Imagen',
      summary: imageName,
      alert: false,
      body: <ImageControls app={app} code={code} dispatch={dispatch} onApply={onApply} announce={announce} />,
    },
  ];

  const block =
    phase === 'incomplete'
      ? 'Completa el contenido para descargar.'
      : phase === 'nofit' && code.noFit
        ? `${fitTitle(code.noFit.reason, symbology.name, app)}.`
        : phase === 'libraryError'
          ? `No se ha podido cargar ${symbology.name}.`
          : phase === 'renderError'
            ? 'No se ha podido dibujar el código.'
            : null;

  const exportBar = (
    <ExportBar
      format={app.output.format}
      scale={app.output.scale}
      file={exportFormat}
      phase={phase}
      job={job}
      scanState={scanState}
      scan={scan}
      readerNote={
        caps.phoneReadable
          ? null
          : `No cuentes con la cámara del móvil: usa una app o un lector compatible con ${symbology.name}.`
      }
      block={block}
      download={download}
      canReset={canReset}
      onFormat={onFormat}
      onFile={onFile}
      onScale={onScale}
      onReset={onReset}
      onApplyFix={onApplyFix}
      onGoToContent={onGoToContent}
      onRetry={retryScan}
    />
  );

  const fallback = SYMBOLOGIES.find((s) => s.capabilities.phoneReadable) ?? SYMBOLOGIES[0];
  const stage = (
    <PreviewStage
      app={app}
      code={code}
      phase={phase}
      geometry={geometry}
      dragMode={dragMode}
      onDragMode={onDragMode}
      compact={isNarrow}
      canvasRef={setCanvas}
      drag={drag.view}
      dragHandlers={drag.handlers}
      badge={
        <ScanBadge
          state={scanState}
          scan={scan}
          phoneReadable={caps.phoneReadable}
          onApply={onApplyFix}
          onGoToContent={onGoToContent}
          onRetry={retryScan}
        />
      }
      announcement={announcement}
      onSeeOptions={() => goTo('content', FIT_NOTICE_ID)}
      fallbackName={fallback.name}
      onFallback={() => onApply({ symbology: fallback.id }, `Tipo de código: ${fallback.name}`)}
    />
  );

  const narrowTop = useRef<HTMLDivElement>(null);
  const onTab = (id: SectionId) => {
    ui.setActiveTab(id);
    // Con el panel desplazado, el nuevo empieza justo bajo el bloque fijo.
    const top = narrowTop.current;
    const panel = top?.nextElementSibling;
    if (!top || !panel) return;
    const offset = panel.getBoundingClientRect().top - top.offsetHeight;
    if (offset < 0) window.scrollBy({ top: offset, behavior: 'auto' });
  };

  return (
    <ControlsUiContext.Provider value={ui}>
      {isNarrow ? (
        <div className="tool tool--narrow">
          <div className="narrow-top" ref={narrowTop}>
            {stage}
            <SectionTabs
              tabs={[...panels, { id: 'export', title: 'Exportar', alert: false }]}
              active={ui.activeTab}
              onChange={onTab}
            />
          </div>
          <div className="panels">
            {panels.map((p) => (
              // Siempre montados (solo ocultos) para no perder estado local.
              <section
                key={p.id}
                id={`panel-${p.id}`}
                role="tabpanel"
                aria-labelledby={`sec-${p.id}`}
                className="controls"
                hidden={p.id !== ui.activeTab}
              >
                <h2 className="sr-only">{p.title}</h2>
                {p.body}
              </section>
            ))}
            <div id="panel-export" role="tabpanel" aria-labelledby="sec-export" hidden={ui.activeTab !== 'export'}>
              {exportBar}
            </div>
          </div>
        </div>
      ) : (
        <div className="tool">
          <div className="tool__controls">
            <div className="controls">
              {panels.map((p, i) => (
                <Section key={p.id} id={p.id} n={i + 1} title={p.title} summary={p.summary} alert={p.alert}>
                  {p.body}
                </Section>
              ))}
            </div>
          </div>
          <div className="tool__stage">
            {stage}
            {exportBar}
          </div>
        </div>
      )}
      <DownloadDialogs
        download={download}
        onApplyFix={onApplyFix}
        onGoToContent={onGoToContent}
        onRetry={retryScan}
      />
      {/* El «Deshacer» deja de tener sentido si se ha vuelto a tocar algún ajuste. */}
      <Toast toast={toast?.undo && !state.undo ? null : toast} onDismiss={dismissToast} />
    </ControlsUiContext.Provider>
  );
}
