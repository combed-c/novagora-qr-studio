/**
 * Semáforo de lectura sobre la estera. Con aviso, error o sin verificar es un botón que abre un
 * popover con el porqué y las mejoras (Esc o clic fuera lo cierran).
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { ScanFix } from '../../types';
import { estimateStatus } from '../../state/scanStatus';
import type { ScanView } from '../../state/useScanCheck';
import { DashIcon, ScanBadIcon, ScanOkIcon, ScanUnknownIcon, WarnIcon } from '../Icons';
import { Button } from '../ui/Button';
import { Spinner } from '../ui/Notice';
import { ScanFixes } from './ScanFixes';
import './preview.css';

export type ScanState = ScanView['state'] | 'none';

const LABELS: Record<ScanState, { icon: ReactNode; text: string }> = {
  ok: { icon: <ScanOkIcon />, text: 'Se lee' },
  warn: { icon: <WarnIcon width="16" height="16" />, text: 'Lectura difícil' },
  bad: { icon: <ScanBadIcon />, text: 'No se lee' },
  unknown: { icon: <ScanUnknownIcon />, text: 'Sin verificar' },
  checking: { icon: <Spinner />, text: 'Comprobando…' },
  loadingReader: { icon: <Spinner />, text: 'Cargando lector…' },
  none: { icon: <DashIcon />, text: 'Sin código' },
};

const isBusy = (state: ScanState) => state === 'checking' || state === 'loadingReader';

function detailsFor(state: ScanState, { checked, riskPct }: ScanView): string[] {
  if (state === 'bad') return ['No se ha podido leer a ningún tamaño.'];
  if (state === 'unknown') {
    return [
      navigator.onLine
        ? 'El lector no se ha podido cargar o ha fallado. No sabemos si se lee.'
        : 'Estás sin conexión: el lector se descarga la primera vez.',
    ];
  }
  if (state !== 'warn') return [];
  const lines: string[] = [];
  const result = checked?.result;
  if (result?.status === 'warn') {
    lines.push('Se ha leído, pero no a todos los tamaños.');
    if (result.minReadablePx) lines.push(`Úsalo a partir de ${result.minReadablePx} px de lado.`);
  }
  if (estimateStatus(riskPct / 100) === 'warn' || !lines.length) {
    lines.push(`El ${riskPct} % de los puntos contrasta poco con la imagen.`);
  }
  return lines;
}

interface Props {
  state: ScanState;
  scan: ScanView;
  phoneReadable: boolean;
  onApply: (fix: ScanFix) => void;
  onGoToContent: () => void;
  onRetry: () => void;
}

/** Ancla del foco tras aplicar una mejora. */
const PILL_ID = 'scan-pill';

export function ScanBadge({ state, scan, phoneReadable, onApply, onGoToContent, onRetry }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const interactive = state === 'warn' || state === 'bad' || state === 'unknown';
  // Se cierra solo al mejorar; mientras se recomprueba sigue abierto.
  if (open && !interactive && !isBusy(state)) setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      document.getElementById(PILL_ID)?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const { icon, text } = LABELS[state];
  const label = state === 'ok' && !phoneReadable ? 'Se lee con un lector' : text;
  const fixes = scan.checked?.status === state ? scan.checked.fixes : [];

  return (
    <div className="scan" ref={wrapRef} data-state={state}>
      {interactive ? (
        <button
          id={PILL_ID}
          type="button"
          className="scan__pill scan__pill--button"
          aria-expanded={open}
          aria-controls={`${id}-pop`}
          onClick={() => setOpen((o) => !o)}
        >
          {icon}
          {label}
          <span className="sr-only">. Ver detalle</span>
        </button>
      ) : (
        <span id={PILL_ID} className="scan__pill" tabIndex={-1}>
          {icon}
          {label}
        </span>
      )}
      {/* Solo estados finales: recomprobar con cada cambio no debe hablar. */}
      <span role="status" className="sr-only">
        {isBusy(state) || state === 'none' ? '' : label}
      </span>
      {open ? (
        <div id={`${id}-pop`} className="scan__pop" role="group" aria-label="Detalle de la lectura">
          {detailsFor(state, scan).map((line) => (
            <p key={line}>{line}</p>
          ))}
          {isBusy(state) ? <p>{label}</p> : null}
          {fixes.length ? (
            <>
              <p className="scan__tip">Para mejorarlo</p>
              <ScanFixes
                fixes={fixes}
                onApply={(fix) => {
                  onApply(fix);
                  document.getElementById(PILL_ID)?.focus();
                }}
                onGoToContent={() => {
                  setOpen(false);
                  onGoToContent();
                }}
              />
            </>
          ) : null}
          {state === 'unknown' ? <Button onClick={onRetry}>Volver a comprobar</Button> : null}
          <p className="scan__note">
            Es una comprobación automática: antes de imprimir, pruébalo con{' '}
            {phoneReadable ? 'dos móviles distintos' : 'el lector que vayas a usar'}.
          </p>
        </div>
      ) : null}
    </div>
  );
}
