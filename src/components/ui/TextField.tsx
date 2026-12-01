import { ErrorIcon, WarnIcon } from '../Icons';
import './ui.css';

export type MetaTone = 'neutral' | 'warn' | 'error';

interface Props {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  meta?: string;
  metaTone?: MetaTone;
  /** Texto de ayuda/validación bajo el campo. */
  message?: string;
  messageTone?: MetaTone;
  placeholder?: string;
  className?: string;
}

export function TextField({
  id,
  label,
  value,
  onChange,
  onBlur,
  meta,
  metaTone = 'neutral',
  message,
  messageTone,
  placeholder,
  className,
}: Props) {
  const metaId = `${id}-meta`;
  const msgId = `${id}-msg`;
  const describedBy = [meta ? metaId : null, message ? msgId : null].filter(Boolean).join(' ');
  return (
    <div className="field">
      <div className="field__head">
        <label htmlFor={id} className="field__label">
          {label}
        </label>
        {meta ? (
          <span id={metaId} className="field__meta" data-tone={metaTone}>
            {metaTone === 'warn' ? <WarnIcon /> : metaTone === 'error' ? <ErrorIcon /> : null}
            {meta}
          </span>
        ) : null}
      </div>
      <input
        id={id}
        className={`field__input${className ? ` ${className}` : ''}`}
        type="url"
        inputMode="url"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        placeholder={placeholder}
        value={value}
        aria-describedby={describedBy || undefined}
        aria-invalid={metaTone === 'error' || undefined}
        onChange={(e) => onChange(e.currentTarget.value)}
        onBlur={onBlur}
      />
      {message ? (
        <p id={msgId} className="field__msg" data-tone={messageTone ?? metaTone}>
          {message}
        </p>
      ) : null}
    </div>
  );
}
