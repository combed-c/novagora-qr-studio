import type { CSSProperties } from 'react';
import { capacityLevel } from '../../state/capacity';
import { formatThousands, unitName } from '../../state/format';
import type { CodeView } from '../../state/useCodeView';
import { ErrorIcon, WarnIcon } from '../Icons';

/** La regla: cuánto del código ocupa el dato. `measure` es orientativo; si no cabe lo dice `encode`. */
export function CapacityMeter({ code }: { code: CodeView }) {
  const { usage, job, pending, phase } = code;
  const level = capacityLevel(code);
  const ratio = !usage ? 0 : level === 'full' ? 1 : Math.min(1, usage.used / usage.max);
  const extra = usage ? usage.used - usage.max : 0;
  const matrix = phase === 'ready' && !pending ? job?.matrix : null;

  return (
    <div className="meter" data-level={level} style={{ '--p': `${ratio * 100}%` } as CSSProperties}>
      <span className="meter__bar" aria-hidden="true" />
      <p className="meter__row">
        {usage ? (
          <>
            <span className="sr-only">
              Espacio usado: {formatThousands(usage.used)} de {formatThousands(usage.max)} {unitName(usage.unit)}
            </span>
            <span aria-hidden="true">
              <span className="meter__num">
                {formatThousands(usage.used)} / {formatThousands(usage.max)}
              </span>{' '}
              {unitName(usage.unit)}
            </span>
          </>
        ) : (
          <span>—</span>
        )}
        {usage && level === 'low' ? (
          <span className="meter__alert">
            <WarnIcon /> Queda poco espacio
          </span>
        ) : null}
        {usage && level === 'full' ? (
          <span className="meter__alert">
            <ErrorIcon /> {extra > 0 ? `Sobran ${formatThousands(extra)} ${unitName(usage.unit, extra)}` : 'No cabe'}
          </span>
        ) : null}
        {matrix ? (
          <span className="meter__size">
            {matrix.width} × {matrix.height} módulos
          </span>
        ) : null}
      </p>
    </div>
  );
}
