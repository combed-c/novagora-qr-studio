/**
 * Descarga con comprobación obligatoria. Al pulsar se espera a que el código en pantalla y su
 * comprobación correspondan EXACTAMENTE al estado actual, y se exporta ese mismo CodeJob.
 * Cualquier cambio mientras se espera, o con un diálogo abierto, cancela la descarga.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { brand } from '../config/brand';
import { exportCode, getCodeSize } from '../engine/render/index';
import { EXPORT_CONFIRM_PIXELS, type CodeState, type ExportFormat } from '../types';
import { downloadFileName } from './format';
import type { CodeJob, CodePhase } from './useCodeView';
import type { CheckedJob, ScanView } from './useScanCheck';

const WAIT_MS = 15_000;
const POLL_MS = 50;
const DONE_MS = 1700;
const REVOKE_MS = 1500;

interface Options {
  app: CodeState;
  exportFormat: ExportFormat;
  phase: CodePhase;
  pending: boolean;
  job: CodeJob | null;
  scan: ScanView;
  onError: (message: string) => void;
}

export type DownloadStep = 'idle' | 'checking' | 'busy' | 'done';

export interface DownloadDialog {
  kind: 'bad' | 'unknown' | 'memory';
  job: CodeJob;
  checked: CheckedJob | null;
  /** Px del PNG. */
  size: { width: number; height: number };
}

interface OpenDialog extends DownloadDialog {
  app: CodeState;
  exportFormat: ExportFormat;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function save(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_MS);
}

/** La comprobación del código actual; 'wait' si está en camino; 'blocked' si no hay código. */
function currentCheck({ phase, pending, job, scan }: Options): CheckedJob | 'wait' | 'blocked' {
  if (pending || phase === 'preparing') return 'wait';
  if (phase !== 'ready' || !job) return 'blocked';
  const { state, checked } = scan;
  return checked?.job === job && checked.status === state ? checked : 'wait';
}

export function useDownload(options: Options) {
  const { app, exportFormat } = options;
  const latest = useRef(options);
  const token = useRef(0);
  const [step, setStep] = useState<DownloadStep>('idle');
  const [downloaded, setDownloaded] = useState(false);
  const [open, setOpen] = useState<OpenDialog | null>(null);

  useLayoutEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    if (step !== 'done') return;
    const t = setTimeout(() => setStep('idle'), DONE_MS);
    return () => clearTimeout(t);
  }, [step]);

  useEffect(
    () => () => {
      token.current++;
    },
    [],
  );

  const run = useCallback(async ({ matrix, input }: CodeJob) => {
    const { exportFormat: file, app: state, onError } = latest.current;
    setOpen(null);
    setStep('busy');
    try {
      const blob = await exportCode(matrix, input, file, state.output.scale);
      save(blob, downloadFileName(brand.filePrefix, input.format === 'stamp', new Date(), file));
      setDownloaded(true);
      setStep('done');
    } catch (err) {
      if (import.meta.env.DEV) console.error('[export] exportCode falló', err);
      setStep('idle');
      onError(
        file === 'png'
          ? 'No se ha podido generar el PNG. Prueba con una escala menor.'
          : 'No se ha podido generar el SVG. Prueba con PNG.',
      );
    }
  }, []);

  const show = useCallback((kind: DownloadDialog['kind'], job: CodeJob, checked: CheckedJob | null) => {
    const { app: state, exportFormat: file } = latest.current;
    const size = getCodeSize(job.matrix, job.input, state.output.scale);
    setStep('idle');
    setOpen({ kind, job, checked, size, app: state, exportFormat: file });
  }, []);

  /** La lectura ya está decidida: falta avisar si el PNG es enorme. */
  const proceed = useCallback(
    (job: CodeJob) => {
      const { app: state, exportFormat: file } = latest.current;
      const { width, height } = getCodeSize(job.matrix, job.input, state.output.scale);
      if (file === 'png' && width * height > EXPORT_CONFIRM_PIXELS) show('memory', job, null);
      else void run(job);
    },
    [run, show],
  );

  /** `anyway`: con un código que no se lee, abre el diálogo en vez de no hacer nada. */
  const request = useCallback(
    async (anyway: boolean) => {
      const t = ++token.current;
      const { app: state, exportFormat: file } = latest.current;
      const changed = () => latest.current.app !== state || latest.current.exportFormat !== file;
      const deadline = performance.now() + WAIT_MS;
      let check = currentCheck(latest.current);
      while (check === 'wait' && performance.now() < deadline) {
        setStep('checking');
        await sleep(POLL_MS);
        if (t !== token.current) return;
        if (changed()) return setStep('idle');
        check = currentCheck(latest.current);
      }
      if (check === 'blocked') return setStep('idle');
      if (check === 'wait') {
        const { job, pending, onError } = latest.current;
        if (job && !pending) return show('unknown', job, null);
        setStep('idle');
        return onError('El código tarda demasiado en prepararse. Revisa la conexión y vuelve a intentarlo.');
      }
      if (check.status === 'unknown') return show('unknown', check.job, check);
      if (check.status !== 'bad') return proceed(check.job);
      if (anyway) return show('bad', check.job, check);
      setStep('idle');
    },
    [proceed, show],
  );

  const close = useCallback(() => setOpen(null), []);
  const dialog = open && open.app === app && open.exportFormat === exportFormat ? open : null;
  const confirm = () => {
    if (!dialog) return;
    if (dialog.kind === 'memory') void run(dialog.job);
    else proceed(dialog.job);
  };

  return { step, downloaded, dialog: dialog as DownloadDialog | null, request, confirm, close };
}

export type DownloadFlow = ReturnType<typeof useDownload>;
