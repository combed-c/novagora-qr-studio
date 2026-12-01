import { useEffect } from 'react';
import './site.css';

export interface ToastData {
  id: number;
  message: string;
  action?: { label: string; onClick: () => void };
}

interface Props {
  toast: ToastData | null;
  onDismiss: (id: number) => void;
  /** ms; por defecto 6 s (--dur-toast). */
  duration?: number;
}

/** Región role=status siempre montada; el contenido cambia. */
export function Toast({ toast, onDismiss, duration = 6000 }: Props) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => onDismiss(toast.id), duration);
    return () => clearTimeout(t);
  }, [toast, onDismiss, duration]);

  return (
    <div className="toast-region" role="status" aria-live="polite">
      {toast ? (
        <div className="toast" key={toast.id}>
          <span className="toast__msg">{toast.message}</span>
          {toast.action ? (
            <button
              type="button"
              className="toast__action"
              onClick={() => {
                toast.action!.onClick();
                onDismiss(toast.id);
              }}
            >
              {toast.action.label}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
