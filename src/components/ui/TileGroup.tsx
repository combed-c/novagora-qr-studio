import type { ReactNode } from 'react';
import './ui.css';

export interface Tile<V extends string> {
  value: V;
  label: string;
  icon: ReactNode;
}

interface Props<V extends string> {
  legend: string;
  name: string;
  options: readonly Tile<V>[];
  value: V;
  onChange: (value: V) => void;
}

/** Casillas con dibujo: radios nativos ocultos a la vista. */
export function TileGroup<V extends string>({ legend, name, options, value, onChange }: Props<V>) {
  return (
    <fieldset className="group">
      <legend className="field__label">{legend}</legend>
      <div className="tiles">
        {options.map((o) => (
          <label key={o.value} className="tile">
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={o.value}
              checked={o.value === value}
              onChange={() => onChange(o.value)}
            />
            {o.icon}
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
