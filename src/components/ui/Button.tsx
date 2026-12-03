import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import './ui.css';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** `danger` = ghost con texto de error. */
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: ReactNode;
  state?: 'idle' | 'busy' | 'done';
  ref?: Ref<HTMLButtonElement>;
}

/** Con `aria-disabled` sigue siendo enfocable: quien lo usa debe ignorar el clic. */
export function Button({
  variant = 'secondary',
  icon,
  state = 'idle',
  className = '',
  children,
  type = 'button',
  ...rest
}: Props) {
  return (
    <button
      type={type}
      className={`btn btn--${variant} ${className}`}
      data-state={state}
      aria-busy={state === 'busy' || undefined}
      {...rest}
    >
      {icon ? <span className="btn__icon">{icon}</span> : null}
      <span className="btn__text">{children}</span>
    </button>
  );
}
