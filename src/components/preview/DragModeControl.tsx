import { memo, useId, useMemo } from 'react';
import type { DragMode } from '../../state/studioReducer';
import { SegmentedControl, type SegmentOption } from '../ui/SegmentedControl';
import './preview.css';

interface Props {
  value: DragMode;
  hasImage: boolean;
  hasSubject: boolean;
  compact: boolean;
  onChange: (mode: DragMode) => void;
}

export const DragModeControl = memo(function DragModeControl({
  value,
  hasImage,
  hasSubject,
  compact,
  onChange,
}: Props) {
  const id = useId();
  const options = useMemo<SegmentOption<DragMode>[]>(
    () => [
      { value: 'auto', label: 'Auto', description: 'Mueve lo que está bajo el puntero' },
      { value: 'image', label: 'Imagen', disabled: !hasImage },
      { value: 'subject', label: 'Sujeto', disabled: !hasSubject },
    ],
    [hasImage, hasSubject],
  );

  if (compact) {
    return (
      <label className="dragmode-select">
        <span className="dragmode-select__label">Arrastrar:</span>
        <select value={value} onChange={(e) => onChange(e.currentTarget.value as DragMode)}>
          {options.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {o.label as string}
            </option>
          ))}
        </select>
      </label>
    );
  }

  return (
    <div className="dragmode">
      <span id={`${id}-l`} className="dragmode__label">
        Arrastrar
      </span>
      <SegmentedControl
        name={`${id}-opts`}
        label="Arrastrar"
        labelledBy={`${id}-l`}
        options={options}
        value={value}
        onChange={onChange}
        variant="mat"
      />
    </div>
  );
});
