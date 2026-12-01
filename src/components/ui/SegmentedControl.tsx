import { memo, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import './ui.css';

export interface SegmentOption<V extends string | number> {
  value: V;
  label: ReactNode;
  /** Descripción accesible adicional (aria-describedby oculto). */
  description?: string;
  disabled?: boolean;
}

interface Props<V extends string | number> {
  name: string;
  /** Etiqueta accesible del radiogroup. */
  label: string;
  /** id de un elemento visible que etiqueta el grupo (prioritario sobre label). */
  labelledBy?: string;
  options: readonly SegmentOption<V>[];
  value: V;
  onChange: (value: V) => void;
  variant?: 'light' | 'mat';
  className?: string;
}

function SegmentedControlInner<V extends string | number>({
  name,
  label,
  labelledBy,
  options,
  value,
  onChange,
  variant = 'light',
  className,
}: Props<V>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );

  const move = (from: number, dir: 1 | -1) => {
    const n = options.length;
    for (let step = 1; step <= n; step++) {
      const i = (from + dir * step + n) % n;
      if (!options[i].disabled) {
        onChange(options[i].value);
        refs.current[i]?.focus();
        return;
      }
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      move(i, 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      move(i, -1);
    }
  };

  return (
    <div
      role="radiogroup"
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      className={`seg seg--${variant}${className ? ` ${className}` : ''}`}
      style={{ '--seg-count': options.length, '--seg-index': index } as CSSProperties}
    >
      <span className="seg__chip" aria-hidden="true" />
      {options.map((o, i) => {
        const checked = o.value === value;
        const descId = o.description ? `${name}-${String(o.value)}-desc` : undefined;
        return (
          <button
            key={String(o.value)}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-describedby={descId}
            aria-disabled={o.disabled || undefined}
            disabled={o.disabled}
            tabIndex={i === index ? 0 : -1}
            className="seg__opt"
            onClick={() => !o.disabled && onChange(o.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            {o.label}
          </button>
        );
      })}
      {options.map((o) =>
        o.description ? (
          <span key={`d-${String(o.value)}`} id={`${name}-${String(o.value)}-desc`} hidden>
            {o.description}
          </span>
        ) : null,
      )}
    </div>
  );
}

export const SegmentedControl = memo(SegmentedControlInner) as typeof SegmentedControlInner;
