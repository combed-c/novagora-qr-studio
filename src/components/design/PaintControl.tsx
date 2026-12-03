import { useId } from 'react';
import { formatDegrees } from '../../state/format';
import type { Paint } from '../../types';
import { SegmentedControl, type SegmentOption } from '../ui/SegmentedControl';
import { Slider } from '../ui/Slider';
import { ColorField } from './ColorField';
import { DEFAULT_ANGLE, withKind } from './paint';

const KINDS: readonly SegmentOption<Paint['kind']>[] = [
  { value: 'solid', label: 'Liso' },
  { value: 'linear', label: 'Lineal' },
  { value: 'radial', label: 'Radial' },
];

interface Props {
  label: string;
  value: Paint;
  onChange: (paint: Paint) => void;
}

export function PaintControl({ label, value, onChange }: Props) {
  const id = useId();
  return (
    <div className="group" role="group" aria-labelledby={id}>
      <span id={id} className="field__label">
        {label}
      </span>
      <SegmentedControl
        name={`${id}-kind`}
        label={label}
        labelledBy={id}
        options={KINDS}
        value={value.kind}
        onChange={(kind) => onChange(withKind(value, kind))}
      />
      {value.kind === 'solid' ? null : (
        <ColorField label="Segundo color" value={value.to} onChange={(to) => onChange({ ...value, to })} />
      )}
      {value.kind === 'linear' ? (
        <Slider
          id={`${id}-angle`}
          name="angle"
          label="Ángulo"
          min={0}
          max={345}
          step={15}
          format={formatDegrees}
          value={value.angle}
          defaultValue={DEFAULT_ANGLE}
          onChange={(_, angle) => onChange({ ...value, angle })}
        />
      ) : null}
    </div>
  );
}
