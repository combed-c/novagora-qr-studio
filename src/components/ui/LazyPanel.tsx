/**
 * Como React.lazy, pero un fallo de red no desmonta la página (se perdería lo escrito):
 * enseña «Reintentar» en el hueco del panel.
 */
import { useEffect, useState, type ComponentType } from 'react';
import { Button } from './Button';
import { Notice, Spinner } from './Notice';

export function lazyPanel<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
  let ready: ComponentType<P> | null = null;

  return function LazyPanel(props: P) {
    const [Panel, setPanel] = useState<ComponentType<P> | null>(() => ready);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
      if (ready) return;
      let live = true;
      load().then(
        (component) => {
          ready = component;
          if (live) setPanel(() => component);
        },
        () => {
          if (live) setFailed(true);
        },
      );
      return () => {
        live = false;
      };
    }, [attempt]);

    if (Panel) return <Panel {...props} />;
    if (!failed) {
      return (
        <p className="loading">
          <Spinner /> Cargando…
        </p>
      );
    }
    const retry = () => {
      setFailed(false);
      setAttempt((n) => n + 1);
    };
    return (
      <Notice tone="warn" title="No se ha podido cargar este apartado" actions={<Button onClick={retry}>Reintentar</Button>}>
        Revisa la conexión. Lo que has escrito sigue aquí.
      </Notice>
    );
  };
}
