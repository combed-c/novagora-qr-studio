import { memo, useId, useState } from 'react';
import type { FaqItem } from '../config/faq';
import './site.css';

/** Acordeón: uno abierto a la vez; clic en el abierto lo cierra. */
export const Faq = memo(function Faq({ items }: { items: readonly FaqItem[] }) {
  const id = useId();
  const [open, setOpen] = useState<number | null>(null);

  return (
    <section className="faq" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="faq__title">
        Preguntas frecuentes
      </h2>
      <div className="faq__list">
        {items.map((item, i) => {
          const isOpen = open === i;
          return (
            <div key={item.q} className="faq__item" data-open={isOpen || undefined}>
              <h3 className="faq__q">
                <button
                  id={`${id}-q${i}`}
                  type="button"
                  className="faq__btn"
                  aria-expanded={isOpen}
                  aria-controls={`${id}-a${i}`}
                  onClick={() => setOpen(isOpen ? null : i)}
                >
                  <span>{item.q}</span>
                  <span className="faq__icon" aria-hidden="true" />
                </button>
              </h3>
              <div
                id={`${id}-a${i}`}
                role="region"
                aria-labelledby={`${id}-q${i}`}
                className="faq__panel"
                inert={!isOpen}
              >
                <div className="faq__inner">
                  <p className="faq__a">{item.a}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
});
