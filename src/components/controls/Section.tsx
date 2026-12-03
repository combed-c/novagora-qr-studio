import type { ReactNode } from 'react';
import { useUi, type SectionId } from '../../state/useControlsUi';
import { ChevronIcon, WarnIcon } from '../Icons';
import { sectionNumber } from './ids';
import './controls.css';

interface Props {
  id: SectionId;
  n: number;
  title: string;
  /** Valor actual; se ve con la sección cerrada. */
  summary: string;
  alert: boolean;
  children: ReactNode;
}

/** Apartado plegable (≥ 768px). En móvil son pestañas. */
export function Section({ id, n, title, summary, alert, children }: Props) {
  const { open, setOpenFlag } = useUi();
  const isOpen = !!open[id];
  return (
    <section className="section" aria-labelledby={`sec-${id}`} data-open={isOpen || undefined}>
      <h2 className="section__heading">
        <button
          id={`sec-${id}`}
          type="button"
          className="section__toggle"
          aria-expanded={isOpen}
          aria-controls={`sec-${id}-body`}
          onClick={() => setOpenFlag(id, !isOpen)}
        >
          <span className="section__num" aria-hidden="true">
            {sectionNumber(n)}
          </span>
          <span className="section__title">{title}</span>
          {!isOpen && summary ? (
            <span className="section__summary">
              <span className="sr-only">, </span>
              {summary}
            </span>
          ) : null}
          {alert ? (
            <span className="section__alert">
              <WarnIcon />
              <span className="sr-only">, con avisos</span>
            </span>
          ) : null}
          <ChevronIcon className="section__chevron" />
        </button>
      </h2>
      <div id={`sec-${id}-body`} className="fold" data-open={isOpen || undefined} inert={!isOpen}>
        <div className="fold__inner">
          <div className="section__content">{children}</div>
        </div>
      </div>
    </section>
  );
}
