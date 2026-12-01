/**
 * Estado de escaneo en dos fases (research §8):
 *   1. Estimación inmediata tras cada render, a partir de RenderResult.risk.
 *   2. Comprobación real con debounce y cancelación por versión: render aparte
 *      (Card, VERIFY_SIZE, sin contorno) + verifyScan a tamaños relativos a los módulos.
 * Estado mostrado = peor(estimación, última comprobación real): ver src/state/scanStatus.ts.
 * Mientras se recomprueba se conserva la última comprobación real (sin parpadeo), salvo si
 * cambia la imagen o el enlace codificado: entonces se descarta (QA-012).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { renderQR } from '../engine';
import { verifyScanForModules } from '../verify';
import { VERIFY_SIZE, type AppState, type RenderResult, type ScanStatus } from '../types';
import { combineScanStatus, estimateStatus, sameCheckContext, type CheckContext } from './scanStatus';

export { MODULES_OK_MAX, RISK_OK, RISK_WARN, estimateStatus } from './scanStatus';

export const SCAN_DEBOUNCE_MS = 300;

export type ScanState = 'checking' | ScanStatus | 'tooLong' | 'error';

export interface ScanView {
  /** Estado mostrado: peor(estimación, última comprobación real). */
  state: ScanState;
  /** 'estimate' = aún no hay comprobación real; 'check' = ya la hay (puede ser de un render anterior). */
  source: 'estimate' | 'check';
  /** Estimación del render actual (null si no aplica). */
  estimate: ScanStatus | null;
  /** Última comprobación real (null si todavía no hay). */
  check: ScanStatus | null;
  /** Porcentaje entero de puntos en riesgo (estimación). */
  riskPct: number;
  moduleCount: number;
  minPx: number | null;
}

export const INITIAL_SCAN: ScanView = {
  state: 'checking',
  source: 'estimate',
  estimate: null,
  check: null,
  riskPct: 0,
  moduleCount: 0,
  minPx: null,
};

interface LastCheck {
  status: ScanStatus;
  minPx: number | null;
}

function sameView(a: ScanView, b: ScanView): boolean {
  return (
    a.state === b.state &&
    a.source === b.source &&
    a.estimate === b.estimate &&
    a.check === b.check &&
    a.riskPct === b.riskPct &&
    a.moduleCount === b.moduleCount &&
    a.minPx === b.minPx
  );
}

/** Lienzo de verificación con backing optimizado para getImageData (QA-009). */
function createVerifyCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  // El primer getContext fija los atributos: el motor y verify reutilizan este contexto.
  c.getContext('2d', { willReadFrequently: true });
  return c;
}

export function useScanCheck() {
  const [scan, setScanRaw] = useState<ScanView>(INITIAL_SCAN);
  const version = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const verifyCanvas = useRef<HTMLCanvasElement | null>(null);
  const lastCheck = useRef<LastCheck | null>(null);
  /** Imagen y texto del último render: si cambian, lastCheck ya no vale (QA-012). */
  const checkCtx = useRef<CheckContext | null>(null);

  const setScan = useCallback((next: ScanView) => {
    setScanRaw((prev) => (sameView(prev, next) ? prev : next));
  }, []);

  const onRendered = useCallback(
    (result: RenderResult | null, app: AppState) => {
      const v = ++version.current;
      clearTimeout(timer.current);

      if (!result) {
        lastCheck.current = null;
        setScan({ ...INITIAL_SCAN, state: 'error' });
        return;
      }
      if (result.tooLong) {
        lastCheck.current = null;
        setScan({ ...INITIAL_SCAN, state: 'tooLong' });
        return;
      }

      const ctx: CheckContext = { image: app.image, text: result.encodedText };
      if (!sameCheckContext(checkCtx.current, ctx)) lastCheck.current = null;
      checkCtx.current = ctx;

      const est = estimateStatus(result.risk);
      const base = {
        estimate: est,
        riskPct: Math.round(result.risk * 100),
        moduleCount: result.moduleCount,
      };
      const prev = lastCheck.current;
      setScan({
        ...base,
        state: combineScanStatus(est, prev?.status ?? null),
        source: prev ? 'check' : 'estimate',
        check: prev?.status ?? null,
        minPx: prev?.minPx ?? null,
      });

      timer.current = setTimeout(async () => {
        try {
          const c = (verifyCanvas.current ??= createVerifyCanvas());
          const vr = renderQR(c, app, 1, { size: VERIFY_SIZE, format: 'card' });
          if (vr.tooLong || v !== version.current) return;
          const res = await verifyScanForModules(c, vr.encodedText, vr.moduleCount);
          if (v !== version.current) return; // llegó otro render mientras tanto
          if (res.method === 'none') return; // sin decodificador: se queda la estimación
          lastCheck.current = { status: res.status, minPx: res.minReadablePx };
          setScan({
            ...base,
            state: combineScanStatus(est, res.status),
            source: 'check',
            check: res.status,
            minPx: res.minReadablePx,
          });
        } catch (err) {
          // Verificación no disponible (p. ej. stub): se mantiene la estimación.
          if (import.meta.env.DEV) console.warn('[scan] verificación no disponible', err);
        }
      }, SCAN_DEBOUNCE_MS);
    },
    [setScan],
  );

  useEffect(
    () => () => {
      version.current++;
      clearTimeout(timer.current);
    },
    [],
  );

  return { scan, onRendered };
}
