import type { ButtonHTMLAttributes, ReactNode } from 'react';
import './ui.css';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost';
  icon?: ReactNode;
  state?: 'idle' | 'busy' | 'done';
}

export function Button({
  variant = 'secondary',
  icon,
  state = 'idle',
  className,
  children,
  type = 'button',
  ...rest
}: Props) {
  return (
    <button
      type={type}
      className={`btn btn--${variant}${className ? ` ${className}` : ''}`}
      data-state={state}
      aria-busy={state === 'busy' || undefined}
      {...rest}
    >
      {icon ? <span className="btn__icon">{icon}</span> : null}
      <span className="btn__text">{children}</span>
    </button>
  );
}
