import type { ReactNode } from 'react';
import { ErrorIcon, InfoIcon, WarnIcon } from '../Icons';
import './ui.css';

const ICONS = { info: InfoIcon, warn: WarnIcon, error: ErrorIcon };

interface Props {
  id?: string;
  tone: 'info' | 'warn' | 'error';
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
}

/** Aviso en bloque. No lleva `role`: lo anuncia quien lo usa. */
export function Notice({ id, tone, title, children, actions }: Props) {
  const Icon = ICONS[tone];
  return (
    <div id={id} className="notice" data-tone={tone} tabIndex={id ? -1 : undefined}>
      <p className="notice__title">
        <Icon />
        <span>{title}</span>
      </p>
      {children ? <div className="notice__body">{children}</div> : null}
      {actions ? <div className="notice__actions">{actions}</div> : null}
    </div>
  );
}

/** Aviso corto bajo un control. */
export function WarnLine({ children }: { children: ReactNode }) {
  return (
    <p className="field__msg" data-tone="warn">
      <WarnIcon />
      <span>{children}</span>
    </p>
  );
}

export function Spinner() {
  return <span className="spinner" aria-hidden="true" />;
}
