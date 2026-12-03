/**
 * Slider de pista ancha (design.md §5). El <input type=range> nativo da teclado y AT;
 * el puntero se gestiona aquí para:
 *   - ratón/lápiz: clic fija valor y arrastre con captura;
 *   - táctil: solo captura si |dx| > 6 y domina sobre dy (deja hacer scroll vertical);
 *     un toque (< 8px) fija el valor.
 * Doble clic en la pista y botón ↺ (focusable) restablecen el valor por defecto.
 */
import { memo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import type { SliderFormat } from '../../types';
import { formatSliderValue } from '../../state/format';
import { ResetIcon } from '../Icons';
import './ui.css';

interface Props<K extends string> {
  id: string;
  name: K;
  label: string;
  min: number;
  max: number;
  step: number;
  /** Constante de módulo si es una función: una nueva en cada render rompería `memo`. */
  format: SliderFormat | ((value: number) => string);
  value: number;
  defaultValue: number;
  disabled?: boolean;
  onChange: (name: K, value: number) => void;
}

interface TouchGesture {
  pointerId: number;
  x: number;
  y: number;
  started: boolean;
}

function SliderInner<K extends string>({
  id,
  name,
  label,
  min,
  max,
  step,
  format,
  value,
  defaultValue,
  disabled,
  onChange,
}: Props<K>) {
  const trackRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const touch = useRef<TouchGesture | null>(null);
  const mouseDrag = useRef<number | null>(null);
  const [active, setActive] = useState(false);

  const pct = ((value - min) / (max - min)) * 100;
  const text = typeof format === 'function' ? format(value) : formatSliderValue(value, format);
  const dirty = value !== defaultValue;

  const valueAt = (clientX: number) => {
    const box = trackRef.current!.getBoundingClientRect();
    const t = Math.min(1, Math.max(0, (clientX - box.left) / box.width));
    const raw = min + t * (max - min);
    const decimals = (String(step).split('.')[1] ?? '').length;
    return Number((Math.round((raw - min) / step) * step + min).toFixed(decimals));
  };

  const set = (v: number) => {
    if (v !== value) onChange(name, v);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    if (e.pointerType === 'touch') {
      touch.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, started: false };
      return;
    }
    e.preventDefault(); // evita selección de texto; el foco se da a mano
    inputRef.current?.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    mouseDrag.current = e.pointerId;
    setActive(true);
    set(valueAt(e.clientX));
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (mouseDrag.current === e.pointerId) {
      set(valueAt(e.clientX));
      return;
    }
    const g = touch.current;
    if (!g || g.pointerId !== e.pointerId) return;
    if (!g.started) {
      const dx = Math.abs(e.clientX - g.x);
      const dy = Math.abs(e.clientY - g.y);
      if (dx > 6 && dx > dy) {
        g.started = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        inputRef.current?.focus({ preventScroll: true });
        setActive(true);
      } else if (dy > 8) {
        touch.current = null; // es un scroll vertical
        return;
      } else {
        return;
      }
    }
    set(valueAt(e.clientX));
  };

  const end = (e: PointerEvent<HTMLDivElement>) => {
    if (mouseDrag.current === e.pointerId) {
      mouseDrag.current = null;
      setActive(false);
    }
    const g = touch.current;
    if (g && g.pointerId === e.pointerId) {
      touch.current = null;
      if (!g.started && e.type === 'pointerup') {
        const moved = Math.hypot(e.clientX - g.x, e.clientY - g.y);
        if (moved < 8) {
          inputRef.current?.focus({ preventScroll: true });
          set(valueAt(e.clientX));
        }
      }
      setActive(false);
    }
  };

  const reset = () => {
    if (!disabled) set(defaultValue);
  };

  return (
    <div className="slider" data-dirty={dirty || undefined} data-disabled={disabled || undefined}>
      <div
        ref={trackRef}
        className="slider__track"
        data-active={active || undefined}
        style={{ '--p': `${pct}%` } as CSSProperties}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={end}
        onPointerCancel={end}
        onDoubleClick={reset}
      >
        <span className="slider__fill" aria-hidden="true" />
        <label htmlFor={id} className="slider__label">
          {label}
        </label>
        <span className="slider__value" aria-hidden="true">
          {text}
        </span>
        <input
          ref={inputRef}
          id={id}
          className="slider__input"
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          aria-valuetext={text}
          onChange={(e) => set(Number(e.currentTarget.value))}
        />
      </div>
      {dirty ? (
        <button
          type="button"
          className="slider__reset"
          aria-label={`Restablecer ${label}`}
          title="Restablecer"
          disabled={disabled}
          onClick={reset}
        >
          <ResetIcon />
        </button>
      ) : null}
    </div>
  );
}

export const Slider = memo(SliderInner) as typeof SliderInner;
