import { useCallback, type ReactNode } from 'react';
import type { AppState } from '../../types';
import type { StudioAction } from '../../state/studioReducer';
import type { ControlsUi } from '../../state/useControlsUi';
import { ContentControls } from './ContentControls';
import { ImageControls } from './ImageControls';
import { Section } from './Section';
import { SectionTabs, type TabDef } from './SectionTabs';
import { SubjectControls } from './SubjectControls';
import './controls.css';

const TABS: readonly TabDef[] = [
  { id: 'sec-content', title: 'Contenido' },
  { id: 'sec-image', title: 'Imagen' },
  { id: 'sec-subject', title: 'Sujeto' },
];

interface Props {
  app: AppState;
  dispatch: (action: StudioAction) => void;
  isNarrow: boolean;
  /** Estado de interfaz elevado a Studio: sobrevive al remontaje al cruzar 768 px. */
  ui: ControlsUi;
}

export function ControlsPanel({ app, dispatch, isNarrow, ui }: Props) {
  const { activeTab, setActiveTab, open, toggle, urlDraft, setUrlDraft } = ui;
  const onUrl = useCallback((url: string) => dispatch({ type: 'setUrl', url }), [dispatch]);

  const content: Record<string, ReactNode> = {
    'sec-content': <ContentControls url={app.url} draft={urlDraft} onDraft={setUrlDraft} onCommit={onUrl} />,
    'sec-image': <ImageControls image={app.image} adjust={app.adjust} dispatch={dispatch} />,
    'sec-subject': <SubjectControls subject={app.subject} dispatch={dispatch} />,
  };

  if (isNarrow) {
    return (
      <div className="controls controls--tabs">
        <SectionTabs tabs={TABS} active={activeTab} onChange={setActiveTab} />
        {TABS.map((t) => (
          // Paneles siempre montados (solo ocultos) para no perder estado local (borrador, archivo).
          <section
            key={t.id}
            id={`${t.id}-panel`}
            role="tabpanel"
            aria-labelledby={`${t.id}-tab`}
            className="tabpanel"
            hidden={t.id !== activeTab}
          >
            <h2 className="sr-only">{t.title}</h2>
            {content[t.id]}
          </section>
        ))}
      </div>
    );
  }

  return (
    <div className="controls">
      {TABS.map((t, i) => (
        <Section key={t.id} id={t.id} n={i + 1} title={t.title} open={open[t.id]} onToggle={toggle}>
          {content[t.id]}
        </Section>
      ))}
    </div>
  );
}
