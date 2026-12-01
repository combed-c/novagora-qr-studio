/**
 * Píldora de estado de escaneo sobre la estera. Siempre visible.
 * En aviso/error es un botón que abre un popover (Esc o clic fuera lo cierran).
 */
import { memo, useEffect, useId, useRef, useState } from 'react';
import { MODULES_OK_MAX, scanCause } from '../../state/scanStatus';
import type { ScanView } from '../../state/useScanCheck';
import './preview.css';

/** Consejo cuando la configuración es arriesgada (la estimación ya ve riesgo). */
export const SCAN_TIP = 'Para que se lea mejor, sube la protección de escaneo o baja la opacidad.';
/** Consejo cuando el código es denso (enlace largo). */
export const SCAN_TIP_DENSE =
  'Acorta el enlace (por ejemplo, quita los parámetros de seguimiento como «utm_…» y comprueba que sigue funcionando): el código tendrá menos puntos y se podrá leer a menor tamaño.';
/** Consejo cuando la configuración es buena pero la comprobación no lee a ningún tamaño (código no denso). */
export const SCAN_TIP_UNREADABLE = 'Sube la protección de escaneo o prueba con una imagen con menos detalle.';
/** Consejo cuando la configuración es buena pero no se lee a todos los tamaños. */
export const SCAN_TIP_SIZE = 'Úsalo a mayor tamaño (en pantalla o impreso) o sube un poco la protección de escaneo.';

function labelFor(scan: ScanView): { glyph: string; text: string } {
  switch (scan.state) {
    case 'ok':
      return { glyph: '✓', text: 'Se puede escanear' };
    case 'warn':
    case 'bad':
      return { glyph: '⚠', text: 'Difícil de leer' };
    case 'tooLong':
      return { glyph: '', text: 'Enlace demasiado largo' };
    case 'error':
      return { glyph: '', text: 'No se ha podido comprobar' };
    default:
      return { glyph: '', text: 'Comprobando…' };
  }
}

function dense(scan: ScanView): boolean {
  return scan.moduleCount > MODULES_OK_MAX;
}

function detailFor(scan: ScanView): string[] {
  const lines: string[] = [];
  const cause = scan.estimate ? scanCause(scan.estimate, scan.check) : null;
  if (cause === 'config') {
    lines.push(
      scan.estimate === 'bad'
        ? `Probablemente no se lea: el ${scan.riskPct} % de los puntos no contrasta lo suficiente con la imagen.`
        : `Puede costar leerlo: el ${scan.riskPct} % de los puntos no contrasta lo suficiente con la imagen.`,
    );
  }
  if (scan.check === 'warn' && scan.minPx) {
    lines.push(`Se lee bien a partir de ${scan.minPx} px de lado en pantalla; más pequeño puede fallar.`);
  } else if (scan.check === 'bad') {
    lines.push('No se ha podido leer el código en la comprobación automática.');
  }
  if (dense(scan) && cause === 'config') {
    lines.push('El enlace es largo y el código tiene muchos puntos; acortarlo ayuda.');
  }
  return lines;
}

function tipFor(scan: ScanView): string {
  const cause = scan.estimate ? scanCause(scan.estimate, scan.check) : null;
  if (cause === 'size') {
    if (dense(scan)) return SCAN_TIP_DENSE;
    return scan.check === 'bad' ? SCAN_TIP_UNREADABLE : SCAN_TIP_SIZE;
  }
  return SCAN_TIP;
}

export const ScanBadge = memo(function ScanBadge({ scan }: { scan: ScanView }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const { glyph, text } = labelFor(scan);
  const interactive = scan.state === 'warn' || scan.state === 'bad';
  const isOpen = open && interactive;

  useEffect(() => {
    if (!isOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen]);

  const content = (
    <>
      <span className="scan__dot" aria-hidden="true" />
      {glyph ? (
        <span className="scan__glyph" aria-hidden="true">
          {glyph}
        </span>
      ) : null}
      <span className="scan__text">{text}</span>
      {scan.source === 'estimate' && interactive ? <span className="sr-only"> (estimación)</span> : null}
    </>
  );

  return (
    <div className="scan" ref={wrapRef} data-state={scan.state}>
      <div role="status" aria-live="polite" className="scan__status">
        {interactive ? (
          <button
            ref={btnRef}
            type="button"
            className="scan__pill scan__pill--button"
            aria-expanded={isOpen}
            aria-controls={`${id}-pop`}
            onClick={() => setOpen((o) => !o)}
          >
            {content}
            <span className="sr-only">. Ver consejo</span>
          </button>
        ) : (
          <span className="scan__pill">{content}</span>
        )}
      </div>
      {interactive ? (
        <div id={`${id}-pop`} className="scan__pop" hidden={!isOpen} role="group" aria-label="Detalle de escaneo">
          {detailFor(scan).map((l) => (
            <p key={l}>{l}</p>
          ))}
          <p className="scan__tip">{tipFor(scan)}</p>
          <p className="scan__note">Es una estimación: antes de imprimir, pruébalo con dos móviles distintos.</p>
        </div>
      ) : null}
    </div>
  );
});
