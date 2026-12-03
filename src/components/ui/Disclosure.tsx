import type { ReactNode } from 'react';
import { useUi } from '../../state/useControlsUi';
import { ChevronIcon, WarnIcon } from '../Icons';
import './ui.css';

interface Props {
  /** Único en la página: guarda abierto/cerrado en useControlsUi. */
  id: string;
  title: string;
  /** Hay avisos dentro: se señala en la cabecera. */
  alert?: boolean;
  /** Estado hasta que el usuario lo toca. */
  defaultOpen?: boolean;
  children: ReactNode;
}

/** Plegable de segundo nivel. */
export function Disclosure({ id, title, alert, defaultOpen = false, children }: Props) {
  const { open, setOpenFlag } = useUi();
  const isOpen = open[id] ?? defaultOpen;
  return (
    <div className="disclosure" data-open={isOpen || undefined}>
      <h3 className="disclosure__heading">
        <button
          id={id}
          type="button"
          className="disclosure__toggle"
          aria-expanded={isOpen}
          aria-controls={`${id}-body`}
          onClick={() => setOpenFlag(id, !isOpen)}
        >
          <ChevronIcon className="disclosure__chevron" />
          {title}
          {alert ? (
            <span className="disclosure__alert">
              <WarnIcon />
              <span className="sr-only">, con avisos</span>
            </span>
          ) : null}
        </button>
      </h3>
      <div id={`${id}-body`} className="fold" data-open={isOpen || undefined} inert={!isOpen}>
        <div className="fold__inner">
          <div className="disclosure__content stack">{children}</div>
        </div>
      </div>
    </div>
  );
}
