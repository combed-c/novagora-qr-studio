import { useRef, type KeyboardEvent } from 'react';
import type { SectionId } from '../../state/useControlsUi';
import './controls.css';

export interface TabDef {
  id: SectionId;
  title: string;
  alert: boolean;
}

interface Props {
  tabs: readonly TabDef[];
  active: SectionId;
  onChange: (id: SectionId) => void;
}

/** Pestañas de apartados en móvil (role=tablist, activación automática con flechas). */
export function SectionTabs({ tabs, active, onChange }: Props) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const target = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (target === undefined) return;
    e.preventDefault();
    const next = (target + tabs.length) % tabs.length;
    onChange(tabs[next].id);
    refs.current[next]?.focus();
  };

  return (
    <div role="tablist" aria-label="Apartados" className="tabs">
      {tabs.map((t, i) => (
        <button
          key={t.id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          id={`sec-${t.id}`}
          type="button"
          role="tab"
          className="tab"
          aria-selected={t.id === active}
          aria-controls={`panel-${t.id}`}
          tabIndex={t.id === active ? 0 : -1}
          onClick={() => onChange(t.id)}
          onKeyDown={(e) => onKeyDown(e, i)}
        >
          {t.title}
          {t.alert ? (
            <span className="tab__alert">
              <span className="sr-only">, con avisos</span>
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
