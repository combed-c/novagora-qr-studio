import { memo, useId } from 'react';
import './ui.css';

interface Props {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

export const Toggle = memo(function Toggle({ label, hint, checked, disabled, onChange }: Props) {
  const id = useId();
  return (
    <div className="toggle" data-disabled={disabled || undefined}>
      <span className="toggle__text">
        <span id={`${id}-l`} className="toggle__label">
          {label}
        </span>
        {hint ? (
          <span id={`${id}-h`} className="toggle__hint">
            {hint}
          </span>
        ) : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-l`}
        aria-describedby={hint ? `${id}-h` : undefined}
        disabled={disabled}
        className="toggle__switch"
        onClick={() => onChange(!checked)}
      >
        <span className="toggle__knob" aria-hidden="true" />
      </button>
    </div>
  );
});
