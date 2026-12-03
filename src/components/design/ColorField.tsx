import { useEffect, useId, useRef, useState } from 'react';
import { CheckboxField, FieldError } from '../ui/fields';
import './design.css';

/** Tintas del muestrario: todas con 7,9:1 o más sobre blanco (design.md §2.1). */
const INKS = [
  { name: 'Negro', color: '#000000' },
  { name: 'Pizarra', color: '#17212b' },
  { name: 'Estera', color: '#1e5b4a' },
  { name: 'Azul tinta', color: '#1f3a6e' },
  { name: 'Burdeos', color: '#6b1f2e' },
  { name: 'Berenjena', color: '#4a2460' },
] as const;

/** '#RGB' o '#RRGGBB', con o sin '#', a '#rrggbb'; null si no lo es. */
function parseHex(text: string): string | null {
  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text.trim())?.[1].toLowerCase();
  if (!hex) return null;
  return `#${hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex}`;
}

interface Props {
  label: string;
  value: string;
  swatches?: boolean;
  onChange: (color: string) => void;
}

export function ColorField({ label, value, swatches, onChange }: Props) {
  const id = useId();
  /** Lo que se está escribiendo; null = se muestra el color aplicado. */
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const frame = useRef(0);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const apply = (color: string) => {
    setInvalid(false);
    if (color !== value) onChange(color);
  };
  // El selector nativo emite muchos cambios: uno por frame como mucho.
  const fromPicker = (color: string) => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      setDraft(null);
      apply(color);
    });
  };
  const type = (text: string) => {
    setDraft(text);
    setInvalid(false);
    // Con 3 cifras puede faltar el resto: se espera a salir del campo.
    const color = text.replace('#', '').length === 6 ? parseHex(text) : null;
    if (color) apply(color);
  };
  const settle = () => {
    if (draft === null) return;
    const color = parseHex(draft);
    if (color) {
      setDraft(null);
      apply(color);
    } else setInvalid(true);
  };

  return (
    <fieldset className="group">
      <legend className="field__label">{label}</legend>
      {swatches ? (
        <div className="inks">
          {INKS.map((ink) => (
            <label key={ink.color} className="ink" title={ink.name}>
              <input
                type="radio"
                className="sr-only"
                name={`${id}-ink`}
                checked={value === ink.color}
                onChange={() => {
                  setDraft(null);
                  apply(ink.color);
                }}
              />
              <span className="ink__dot" style={{ background: ink.color }} />
              <span className="sr-only">{ink.name}</span>
            </label>
          ))}
        </div>
      ) : null}
      <div className="color">
        <input
          type="color"
          className="color__picker"
          aria-label={`${label}: abrir selector`}
          value={value}
          onChange={(e) => fromPicker(e.currentTarget.value)}
        />
        <input
          type="text"
          className="field__input color__hex"
          aria-label={`${label}, código hexadecimal`}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${id}-err` : undefined}
          autoComplete="off"
          spellCheck={false}
          maxLength={7}
          value={draft ?? value}
          onChange={(e) => type(e.currentTarget.value)}
          onBlur={settle}
          onKeyDown={(e) => {
            if (e.key === 'Enter') settle();
            if (e.key === 'Escape') {
              setDraft(null);
              setInvalid(false);
            }
          }}
        />
      </div>
      {invalid ? <FieldError id={`${id}-err`}>Escribe un color como #1E5B4A.</FieldError> : null}
    </fieldset>
  );
}

interface InheritProps {
  label: string;
  value: string | null;
  /** Color del que parte al dejar de heredar. */
  inherited: string;
  onChange: (color: string | null) => void;
}

/** Color que por defecto sigue al del código (null). */
export function InheritColorField({ label, value, inherited, onChange }: InheritProps) {
  const id = useId();
  return (
    <div className="group" role="group" aria-label={label}>
      <CheckboxField
        id={id}
        label={`${label}: igual que el código`}
        checked={value === null}
        onChange={(on) => onChange(on ? null : inherited)}
      />
      {value === null ? null : <ColorField label={label} value={value} onChange={onChange} />}
    </div>
  );
}
