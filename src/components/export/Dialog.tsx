import { useEffect, useId, useRef, type ReactNode } from 'react';
import './export.css';

interface Props {
  title: string;
  message: string;
  children?: ReactNode;
  /** El primero recibe el foco: debe ser la opción segura. */
  actions: ReactNode;
  onCancel: () => void;
}

/** Modal sobre <dialog> nativo: foco atrapado, Esc y vuelta del foco gratis. Se monta abierto. */
export function Dialog({ title, message, children, actions, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLElement>('.dialog__actions button')?.focus();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={`${id}-t`}
      aria-describedby={`${id}-m`}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel(); // clic en el fondo
      }}
    >
      <div className="dialog__body">
        <h2 id={`${id}-t`} className="dialog__title">
          {title}
        </h2>
        <p id={`${id}-m`} className="dialog__msg">
          {message}
        </p>
        {children}
        <div className="dialog__actions">{actions}</div>
      </div>
    </dialog>
  );
}
