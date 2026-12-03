/**
 * Apartado 05: formato, archivo, escala y descarga. El botón principal nunca descarga un código
 * sin una comprobación del estado actual (ver useDownload).
 */
import { useId, type ReactNode } from 'react';
import { brand } from '../../config/brand';
import { getCodeSize } from '../../engine/render/index';
import { EXPORT_SCALES, type ExportFormat, type ExportScale, type OutputFormat, type ScanFix } from '../../types';
import { formatThousands } from '../../state/format';
import type { CodeJob, CodePhase } from '../../state/useCodeView';
import type { DownloadFlow } from '../../state/useDownload';
import type { ScanView } from '../../state/useScanCheck';
import { CardGlyph, CheckIcon, DownloadIcon, ReaderIcon, StampGlyph } from '../Icons';
import type { ScanState } from '../preview/ScanBadge';
import { ScanFixes } from '../preview/ScanFixes';
import { Button } from '../ui/Button';
import { Notice, Spinner } from '../ui/Notice';
import { SegmentedControl, type SegmentOption } from '../ui/SegmentedControl';
import { sectionNumber } from '../controls/ids';
import './export.css';

const FORMAT_OPTIONS: readonly SegmentOption<OutputFormat>[] = [
  {
    value: 'card',
    label: (
      <>
        <CardGlyph />
        Card
      </>
    ),
    description: 'Tarjeta: borde liso',
  },
  {
    value: 'stamp',
    label: (
      <>
        <StampGlyph />
        Stamp
      </>
    ),
    description: 'Sello: borde perforado con huecos transparentes',
  },
];

const FILE_OPTIONS: readonly SegmentOption<ExportFormat>[] = [
  { value: 'png', label: 'PNG', description: 'Imagen en píxeles' },
  { value: 'svg', label: 'SVG', description: 'Vectorial, para imprenta' },
];

const SCALE_OPTIONS: readonly SegmentOption<ExportScale>[] = EXPORT_SCALES.map((s) => ({
  value: s,
  label: <span className="scale-num">{s}×</span>,
}));

interface Props {
  format: OutputFormat;
  scale: ExportScale;
  file: ExportFormat;
  phase: CodePhase;
  job: CodeJob | null;
  scanState: ScanState;
  scan: ScanView;
  /** Nota si el tipo necesita un lector específico. */
  readerNote: string | null;
  /** Por qué no hay nada que descargar. */
  block: string | null;
  download: DownloadFlow;
  canReset: boolean;
  onFormat: (format: OutputFormat) => void;
  onFile: (format: ExportFormat) => void;
  onScale: (scale: ExportScale) => void;
  onReset: () => void;
  onApplyFix: (fix: ScanFix) => void;
  onGoToContent: () => void;
  onRetry: () => void;
}

export function ExportBar(props: Props) {
  const { format, scale, file, job, scanState, readerNote, block, download, canReset } = props;
  const id = useId();
  const fileName = file.toUpperCase();
  const bad = scanState === 'bad' && !block;
  const blocked = bad || !!block;
  // «Descargado» era del código anterior: no se enseña en un botón bloqueado.
  const step = blocked && download.step === 'done' ? 'idle' : download.step;
  const busy = step === 'checking' || step === 'busy';
  const size = job && !block ? getCodeSize(job.matrix, job.input, scale) : null;
  const embedded = !!job && !!(job.input.image || job.input.design.logo);

  const field = (key: string, label: string, control: (labelId: string) => ReactNode) => (
    <div className="export__field">
      <span id={`${id}-${key}`} className="export__label">
        {label}
      </span>
      {control(`${id}-${key}`)}
    </div>
  );

  return (
    <section className="export" aria-labelledby={`${id}-title`}>
      <div className="export__head">
        <h2 id={`${id}-title`} className="export__title">
          <span className="section__num" aria-hidden="true">
            {sectionNumber(5)}
          </span>
          Exportar
        </h2>
        <p className="export__size">
          <span className="sr-only">Tamaño del archivo: </span>
          {file === 'svg'
            ? 'Vectorial'
            : size
              ? `${formatThousands(size.width)} × ${formatThousands(size.height)} px`
              : '—'}
        </p>
      </div>

      <div className="export__out">
        {field('fmt', 'Formato', (labelId) => (
          <SegmentedControl
            name={`${id}-fmt-opts`}
            label="Formato"
            labelledBy={labelId}
            options={FORMAT_OPTIONS}
            value={format}
            onChange={props.onFormat}
          />
        ))}
        {field('file', 'Archivo', (labelId) => (
          <SegmentedControl
            name={`${id}-file-opts`}
            label="Archivo"
            labelledBy={labelId}
            options={FILE_OPTIONS}
            value={file}
            onChange={props.onFile}
          />
        ))}
        {file === 'png' ? (
          field('scale', 'Escala', (labelId) => (
            <SegmentedControl
              name={`${id}-scale-opts`}
              label="Escala"
              labelledBy={labelId}
              options={SCALE_OPTIONS}
              value={scale}
              onChange={props.onScale}
              className="export__scale"
            />
          ))
        ) : (
          <p className="export__vector">
            {embedded
              ? 'La imagen va incrustada y no gana detalle al ampliar'
              : 'Vectorial: se amplía sin perder nitidez'}
          </p>
        )}
      </div>

      {readerNote ? (
        <p className="export__reader">
          <ReaderIcon />
          <span>{readerNote}</span>
        </p>
      ) : null}

      <ExportNotice {...props} id={`${id}-notice`} />

      <div className="export__actions">
        <Button variant="ghost" disabled={!canReset} onClick={props.onReset}>
          Restablecer valores
        </Button>
        {bad ? (
          <Button variant="danger" onClick={() => void download.request(true)}>
            Descargar de todos modos…
          </Button>
        ) : null}
        <Button
          variant="primary"
          className="export__download"
          state={busy ? 'busy' : step === 'done' ? 'done' : 'idle'}
          aria-disabled={blocked || undefined}
          aria-describedby={blocked ? `${id}-notice` : undefined}
          icon={busy ? <Spinner /> : step === 'done' ? <CheckIcon /> : <DownloadIcon />}
          onClick={() => {
            if (!blocked && !busy) void download.request(false);
          }}
        >
          {step === 'checking'
            ? 'Comprobando…'
            : step === 'busy'
              ? 'Generando…'
              : step === 'done'
                ? 'Descargado'
                : `Descargar ${fileName}`}
        </Button>
      </div>

      {download.downloaded && brand.supportUrl ? (
        <a className="export__support" href={brand.supportUrl} target="_blank" rel="noopener">
          {brand.supportLabel}
          <span className="sr-only"> (se abre en otra pestaña)</span>
        </a>
      ) : null}
    </section>
  );
}

function ExportNotice({ id, phase, scanState, scan, block, onApplyFix, onGoToContent, onRetry }: Props & { id: string }) {
  if (block) {
    return (
      <p id={id} className="export__block">
        {block}
        {phase === 'incomplete' ? <Button onClick={onGoToContent}>Ir a Contenido</Button> : null}
      </p>
    );
  }
  if (scanState === 'unknown') {
    return (
      <Notice
        id={id}
        tone="info"
        title="No se ha podido comprobar si se lee."
        actions={<Button onClick={onRetry}>Volver a comprobar</Button>}
      />
    );
  }
  if (scanState !== 'warn' && scanState !== 'bad') return null;
  const fixes = scan.checked?.status === scanState ? scan.checked.fixes.slice(0, 1) : [];
  return (
    <Notice
      id={id}
      tone={scanState === 'bad' ? 'error' : 'warn'}
      title={scanState === 'bad' ? 'No se lee: corrígelo antes de descargar.' : 'Puede costar leerlo.'}
    >
      {fixes.length ? <ScanFixes fixes={fixes} onApply={onApplyFix} onGoToContent={onGoToContent} /> : null}
    </Notice>
  );
}
