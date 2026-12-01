import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Mensajes para una región aria-live, con throttle: como mucho uno cada `intervalMs`
 * (el último gana), para no saturar al lector de pantalla con las flechas.
 */
export function useAnnouncer(intervalMs = 500) {
  const [message, setMessage] = useState('');
  const pending = useRef<string | null>(null);
  const lastAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(() => {
    timer.current = undefined;
    if (pending.current === null) return;
    lastAt.current = performance.now();
    setMessage(pending.current);
    pending.current = null;
  }, []);

  const announce = useCallback(
    (text: string) => {
      pending.current = text;
      if (timer.current !== undefined) return;
      const wait = Math.max(0, intervalMs - (performance.now() - lastAt.current));
      timer.current = setTimeout(flush, wait);
    },
    [flush, intervalMs],
  );

  useEffect(() => () => clearTimeout(timer.current), []);

  return { message, announce };
}
