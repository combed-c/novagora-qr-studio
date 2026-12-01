import type { ReactNode } from 'react';
import { ChevronIcon } from '../Icons';
import './controls.css';

interface Props {
  id: string;
  n: number;
  title: string;
  open: boolean;
  onToggle: (id: string) => void;
  children: ReactNode;
}

/** Sección plegable (≥ 768px). En móvil se usa SectionPanel dentro de pestañas. */
export function Section({ id, n, title, open, onToggle, children }: Props) {
  return (
    <section className="section" aria-labelledby={`${id}-title`} data-open={open || undefined}>
      <h2 className="section__heading">
        <button
          id={`${id}-title`}
          type="button"
          className="section__toggle"
          aria-expanded={open}
          aria-controls={`${id}-body`}
          onClick={() => onToggle(id)}
        >
          <span className="section__num" aria-hidden="true">
            {String(n).padStart(2, '0')}
          </span>
          <span className="section__title">{title}</span>
          <ChevronIcon className="section__chevron" />
        </button>
      </h2>
      <div id={`${id}-body`} className="section__body" inert={!open}>
        <div className="section__inner">
          <div className="section__content">{children}</div>
        </div>
      </div>
    </section>
  );
}
