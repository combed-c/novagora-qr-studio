/**
 * Bandeja de exportación: formato Card/Stamp, escala, tamaño, restablecer y descarga.
 */
import { memo, useEffect, useId, useState } from 'react';
import { brand } from '../../config/brand';
import { exportPNG, getOutputSize } from '../../engine';
import {
  EXPORT_CONFIRM_PIXELS,
  EXPORT_SCALES,
  type AppState,
  type ExportScale,
  type OutputFormat,
} from '../../types';
import { downloadFileName, formatThousands } from '../../state/format';
import { CardGlyph, CheckIcon, DownloadIcon, StampGlyph } from '../Icons';
import { Button } from '../ui/Button';
import { SegmentedControl, type SegmentOption } from '../ui/SegmentedControl';
import { ConfirmDialog } from './ConfirmDialog';
import './export.css';

const DONE_MS = 1700;
const REVOKE_MS = 1500;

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

const SCALE_OPTIONS: readonly SegmentOption<ExportScale>[] = EXPORT_SCALES.map((s) => ({
  value: s,
  label: <span className="scale-num">{s}×</span>,
}));

type DownloadState = 'idle' | 'busy' | 'done';

interface Props {
  app: AppState;
  canDownload: boolean;
  canReset: boolean;
  onFormat: (format: OutputFormat) => void;
  onScale: (scale: ExportScale) => void;
  onReset: () => void;
  onError: (message: string) => void;
}

function safeOutputSize(app: AppState): number | null {
  try {
    return getOutputSize(app, app.output.scale);
  } catch {
    return null;
  }
}

export const ExportBar = memo(function ExportBar({
  app,
  canDownload,
  canReset,
  onFormat,
  onScale,
  onReset,
  onError,
}: Props) {
  const id = useId();
  const [dl, setDl] = useState<DownloadState>('idle');
  const [downloaded, setDownloaded] = useState(false);
  const [confirmSize, setConfirmSize] = useState<number | null>(null);

  const size = safeOutputSize(app);
  const sizeText = app.image && size ? `${formatThousands(size)} × ${formatThousands(size)} px` : '—';

  useEffect(() => {
    if (dl !== 'done') return;
    const t = setTimeout(() => setDl('idle'), DONE_MS);
    return () => clearTimeout(t);
  }, [dl]);

  const run = async () => {
    setConfirmSize(null);
    setDl('busy');
    try {
      const blob = await exportPNG(app, app.output.scale);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = downloadFileName(brand.filePrefix, app.output.format === 'stamp', new Date());
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), REVOKE_MS);
      setDl('done');
      setDownloaded(true);
    } catch (err) {
      if (import.meta.env.DEV) console.error('[export] exportPNG falló', err);
      setDl('idle');
      onError('No se ha podido generar el PNG. Prueba con una escala menor.');
    }
  };

  const request = () => {
    if (dl === 'busy') return;
    if (size && size * size > EXPORT_CONFIRM_PIXELS) setConfirmSize(size);
    else void run();
  };

  const showSupport = downloaded && !!brand.supportUrl;

  return (
    <div className="export">
      <div className="export__out">
        <div className="export__field">
          <span id={`${id}-fmt`} className="export__label">
            Formato
          </span>
          <SegmentedControl
            name={`${id}-fmt-opts`}
            label="Formato"
            labelledBy={`${id}-fmt`}
            options={FORMAT_OPTIONS}
            value={app.output.format}
            onChange={onFormat}
            className="export__format"
          />
        </div>
        <div className="export__field">
          <span id={`${id}-scale`} className="export__label">
            Escala
          </span>
          <SegmentedControl
            name={`${id}-scale-opts`}
            label="Escala"
            labelledBy={`${id}-scale`}
            options={SCALE_OPTIONS}
            value={app.output.scale}
            onChange={onScale}
            className="export__scale"
          />
        </div>
        <p className="export__size" aria-live="polite">
          <span className="sr-only">Tamaño del PNG: </span>
          <span aria-hidden={sizeText === '—' || undefined}>{sizeText}</span>
          {sizeText === '—' ? <span className="sr-only">sin imagen</span> : null}
        </p>
      </div>

      <div className="export__actions">
        <Button variant="ghost" className="export__reset" disabled={!canReset} onClick={onReset}>
          Restablecer valores
        </Button>
        <Button
          variant="primary"
          className="export__download"
          state={dl}
          disabled={!canDownload}
          icon={dl === 'done' ? <CheckIcon /> : <DownloadIcon />}
          onClick={request}
        >
          {dl === 'busy' ? 'Generando…' : dl === 'done' ? 'Descargado' : 'Descargar PNG'}
        </Button>
      </div>

      {showSupport ? (
        <a className="export__support" href={brand.supportUrl} target="_blank" rel="noopener">
          {brand.supportLabel}
          <span className="sr-only"> (se abre en otra pestaña)</span>
        </a>
      ) : null}

      <ConfirmDialog
        open={confirmSize !== null}
        title="PNG muy grande"
        message={`El PNG medirá ${formatThousands(confirmSize ?? 0)} × ${formatThousands(
          confirmSize ?? 0,
        )} px y puede necesitar mucha memoria. Si tu dispositivo va justo, elige una escala menor.`}
        confirmLabel="Descargar igualmente"
        onConfirm={() => void run()}
        onCancel={() => setConfirmSize(null)}
      />
    </div>
  );
});
