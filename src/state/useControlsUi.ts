/**
 * Estado de interfaz que debe sobrevivir al cambio de layout (cruzar 768 px remonta los paneles:
 * pestañas en móvil, acordeones en escritorio). Vive en Studio, por encima del remontaje (QA-011).
 */
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ContentTypeId } from '../types';

export type SectionId = 'content' | 'type' | 'design' | 'image' | 'export';

type Flags = Readonly<Record<string, boolean>>;

const INITIAL_OPEN: Flags = { content: true, image: true };

/** Enfoca cuando el apartado ya se ha abierto (dos frames: React y `inert`). */
export function focusSoon(id: string): void {
  requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(id)?.focus()));
}

export function useControlsUi() {
  const [activeTab, setTab] = useState<SectionId>('content');
  /** Acordeones (por SectionId) y Disclosures (por id propio). */
  const [open, setOpen] = useState<Flags>(INITIAL_OPEN);
  /** Apartados abiertos alguna vez: los pesados no se cargan antes. */
  const [visited, setVisited] = useState<Flags>(INITIAL_OPEN);
  /** Campos ya tocados, `contenido.campo`. */
  const [touched, setTouched] = useState<Flags>({});

  const setActiveTab = useCallback((id: SectionId) => {
    setTab(id);
    setVisited((v) => (v[id] ? v : { ...v, [id]: true }));
  }, []);
  const setOpenFlag = useCallback((id: string, value: boolean) => {
    setOpen((o) => (!!o[id] === value ? o : { ...o, [id]: value }));
    if (value) setVisited((v) => (v[id] ? v : { ...v, [id]: true }));
  }, []);
  const touch = useCallback((content: ContentTypeId, names: readonly string[]) => {
    setTouched((prev) =>
      names.every((n) => prev[`${content}.${n}`])
        ? prev
        : { ...prev, ...Object.fromEntries(names.map((n) => [`${content}.${n}`, true])) },
    );
  }, []);

  /** Abre el apartado en los dos layouts y enfoca su cabecera o el elemento pedido. */
  const goTo = useCallback(
    (section: SectionId, focusId?: string) => {
      setActiveTab(section);
      setOpenFlag(section, true);
      focusSoon(focusId ?? `sec-${section}`);
    },
    [setActiveTab, setOpenFlag],
  );

  return useMemo(
    () => ({ activeTab, setActiveTab, open, setOpenFlag, visited, touched, touch, goTo }),
    [activeTab, setActiveTab, open, setOpenFlag, visited, touched, touch, goTo],
  );
}

export type ControlsUi = ReturnType<typeof useControlsUi>;

export const ControlsUiContext = createContext<ControlsUi | null>(null);

export function useUi(): ControlsUi {
  const ui = useContext(ControlsUiContext);
  if (!ui) throw new Error('Falta ControlsUiContext');
  return ui;
}
