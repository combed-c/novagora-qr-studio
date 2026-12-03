/**
 * Comprobación de lectura del código que se ve: render aparte (mismo formato, sin contorno) y
 * `symbology.verify`, con debounce y descarte de resultados viejos. `checked` dice a qué CodeJob
 * exacto corresponde: la descarga solo se fía de esa comprobación.
 * Combinación con la estimación y anti-parpadeo: ver scanStatus.ts.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { renderCode } from '../engine/render/index';
import type { CodeRenderResult, CodeScanResult, CodeScanStatus, ScanFix } from '../types';
import { combineScanStatus, estimateStatus, sameCheckContext, type CheckContext } from './scanStatus';
import type { CodeJob } from './useCodeView';

const DEBOUNCE_MS = 300;
/** Una recomprobación más corta no cambia la píldora. */
const BUSY_MS = 400;

export interface CheckedJob {
  job: CodeJob;
  /** Con la estimación aplicada. */
  status: CodeScanStatus;
  result: CodeScanResult;
  fixes: readonly ScanFix[];
}

export interface ScanView {
  state: CodeScanStatus | 'checking' | 'loadingReader';
  /** Puntos en riesgo del dibujo actual, en %. */
  riskPct: number;
  /** Última comprobación terminada que aún sirve para el contenido actual. */
  checked: CheckedJob | null;
}

async function verifyJob(job: CodeJob, quietZone: number, risk: number): Promise<CheckedJob> {
  const { symbology, matrix, input } = job;
  try {
    const { getVerifySize, suggestFixes } = await import('../verify/code');
    // Lienzo propio: verify lo lee más tarde y puede haber otra comprobación en marcha.
    const canvas = document.createElement('canvas');
    canvas.getContext('2d', { willReadFrequently: true });
    const drawn = renderCode(canvas, matrix, input, { size: getVerifySize(matrix, quietZone) });
    const result = await symbology.verify(canvas, matrix, drawn.quietZone);
    const status = combineScanStatus(estimateStatus(risk), result.status);
    return { job, status, result, fixes: suggestFixes(status, matrix, input, symbology.capabilities) };
  } catch (err) {
    if (import.meta.env.DEV) console.warn('[scan] no se ha podido comprobar', err);
    const result: CodeScanResult = { status: 'unknown', decoded: null, method: 'none', minReadablePx: null };
    return { job, status: 'unknown', result, fixes: [] };
  }
}

export function useScanCheck() {
  const [view, setView] = useState<ScanView>({ state: 'checking', riskPct: 0, checked: null });
  const version = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const busyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const current = useRef<{ job: CodeJob; drawn: CodeRenderResult } | null>(null);
  const context = useRef<CheckContext | null>(null);
  /** El lector zxing ya ha terminado alguna lectura. */
  const readerReady = useRef(false);

  const start = useCallback((delay: number) => {
    const target = current.current;
    if (!target) return;
    const v = ++version.current;
    const { job, drawn } = target;
    clearTimeout(timer.current);
    clearTimeout(busyTimer.current);
    // La cámara del móvil y jsQR van juntos; el resto de tipos espera a zxing.
    const busy = job.symbology.capabilities.phoneReadable || readerReady.current ? 'checking' : 'loadingReader';
    const showBusy = () => setView((prev) => ({ ...prev, state: busy }));
    timer.current = setTimeout(async () => {
      busyTimer.current = setTimeout(showBusy, BUSY_MS);
      const checked = await verifyJob(job, drawn.quietZone, drawn.risk);
      if (checked.result.method === 'zxing') readerReady.current = true;
      if (v !== version.current) return; // hay un dibujo más nuevo
      clearTimeout(busyTimer.current);
      setView({ state: checked.status, riskPct: Math.round(drawn.risk * 100), checked });
    }, delay);
    return showBusy;
  }, []);

  const onRendered = useCallback(
    (job: CodeJob, drawn: CodeRenderResult) => {
      if (current.current?.job === job) return; // solo ha cambiado el resalte del arrastre
      current.current = { job, drawn };
      const next: CheckContext = {
        symbology: job.symbology.id,
        payload: job.matrix.payload,
        image: job.input.image,
        logo: job.input.design.logo,
      };
      const keep = sameCheckContext(context.current, next);
      context.current = next;
      const showBusy = start(DEBOUNCE_MS);
      const riskPct = Math.round(drawn.risk * 100);
      setView((prev) => {
        const checked = keep ? prev.checked : null;
        const state = checked ? combineScanStatus(estimateStatus(drawn.risk), checked.result.status) : prev.state;
        return { state, riskPct, checked };
      });
      if (!keep) showBusy?.();
    },
    [start],
  );

  const retry = useCallback(() => start(0)?.(), [start]);

  useEffect(
    () => () => {
      version.current++;
      current.current = null;
      clearTimeout(timer.current);
      clearTimeout(busyTimer.current);
    },
    [],
  );

  return { view, onRendered, retry };
}
