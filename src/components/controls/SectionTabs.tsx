import { useRef, type CSSProperties, type KeyboardEvent } from 'react';
import '../ui/ui.css';
import './controls.css';

export interface TabDef {
  id: string;
  title: string;
}

interface Props {
  tabs: readonly TabDef[];
  active: string;
  onChange: (id: string) => void;
}

/** Pestañas de secciones en móvil (role=tablist, activación automática con flechas). */
export function SectionTabs({ tabs, active, onChange }: Props) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.max(
    0,
    tabs.findIndex((t) => t.id === active),
  );

  const go = (i: number) => {
    const n = tabs.length;
    const next = (i + n) % n;
    onChange(tabs[next].id);
    refs.current[next]?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const map: Record<string, number> = {
      ArrowRight: i + 1,
      ArrowLeft: i - 1,
      Home: 0,
      End: tabs.length - 1,
    };
    if (e.key in map) {
      e.preventDefault();
      go(map[e.key]);
    }
  };

  return (
    <div
      role="tablist"
      aria-label="Ajustes"
      className="seg tabs"
      style={{ '--seg-count': tabs.length, '--seg-index': index } as CSSProperties}
    >
      <span className="seg__chip" aria-hidden="true" />
      {tabs.map((t, i) => (
        <button
          key={t.id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          id={`${t.id}-tab`}
          type="button"
          role="tab"
          className="seg__opt"
          aria-selected={t.id === active}
          aria-controls={`${t.id}-panel`}
          tabIndex={t.id === active ? 0 : -1}
          onClick={() => onChange(t.id)}
          onKeyDown={(e) => onKeyDown(e, i)}
        >
          {t.title}
        </button>
      ))}
    </div>
  );
}
