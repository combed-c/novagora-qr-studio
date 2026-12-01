/**
 * Estado de interfaz del panel de controles que debe sobrevivir al cambio de layout
 * (cruzar 768 px remonta ControlsPanel: pestañas en móvil, acordeones en escritorio).
 * Vive en Studio, por encima del punto de remontaje (QA-011).
 */
import { useCallback, useState } from 'react';

export interface ControlsUi {
  /** Texto del campo Enlace aún no confirmado (debounce). */
  urlDraft: string;
  setUrlDraft: (value: string) => void;
  /** Pestaña activa en móvil. */
  activeTab: string;
  setActiveTab: (id: string) => void;
  /** Acordeones abiertos en escritorio. */
  open: Record<string, boolean>;
  toggle: (id: string) => void;
}

export function useControlsUi(initialUrl: string): ControlsUi {
  const [urlDraft, setUrlDraft] = useState(initialUrl);
  const [activeTab, setActiveTab] = useState<string>('sec-content');
  const [open, setOpen] = useState<Record<string, boolean>>({
    'sec-content': true,
    'sec-image': true,
    'sec-subject': true,
  });
  const toggle = useCallback((id: string) => setOpen((o) => ({ ...o, [id]: !o[id] })), []);
  return { urlDraft, setUrlDraft, activeTab, setActiveTab, open, toggle };
}
