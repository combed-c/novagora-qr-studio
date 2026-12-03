/**
 * Del estado al código dibujable: contentPayload → encode (asíncrono) → CodeJob.
 * Los resultados viejos se descartan. Mientras llega el nuevo se conserva el anterior en pantalla
 * (`pending`), que nunca se puede descargar.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { contentPayload } from '../content';
import { resolveDesign } from '../engine/render/index';
import { getSymbology } from '../engine/symbologies/index';
import type {
  CapacityUsage,
  CodeMatrix,
  CodePayload,
  CodeState,
  ContentTypeId,
  FieldErrors,
  RenderInput,
  ResolvedDesign,
  Symbology,
  SymbologyId,
} from '../types';
import type { FitReason } from './fitActions';

/** Espera tras el último cambio de contenido o de tipo antes de codificar. */
export const ENCODE_DEBOUNCE_MS = 250;
/** Por debajo de esto no se enseña ningún indicador de carga. */
const SLOW_MS = 300;

/** Todo lo que hace falta para dibujar, comprobar y exportar. Su identidad cambia si cambia algo. */
export interface CodeJob {
  symbology: Symbology;
  matrix: CodeMatrix;
  input: RenderInput;
}

export type CodePhase = 'preparing' | 'ready' | 'incomplete' | 'nofit' | 'libraryError' | 'renderError';

interface Request {
  symbology: Symbology;
  content: ContentTypeId;
  /** null = faltan datos o no son válidos. */
  payload: CodePayload | null;
  ecc: string | null;
  attempt: number;
}

type Outcome =
  | { phase: 'ready'; matrix: CodeMatrix }
  | { phase: 'incomplete' }
  | { phase: 'nofit'; reason: FitReason; message: string | null }
  | { phase: 'libraryError' };

export interface CodeView {
  symbology: Symbology;
  /** Imagen cargada y admitida por el tipo. */
  hasImage: boolean;
  design: ResolvedDesign;
  payload: CodePayload | null;
  errors: FieldErrors;
  /** null sin datos válidos. */
  usage: CapacityUsage | null;
  phase: CodePhase;
  /** El resultado en pantalla todavía no corresponde al estado actual. */
  pending: boolean;
  /** Lo que se dibuja. null si no hay código. */
  job: CodeJob | null;
  noFit: { reason: FitReason; message: string | null } | null;
  /** Primera vez que se usa este tipo en la sesión. */
  firstLoad: boolean;
  /** Fallos seguidos al cargar la librería. */
  failures: number;
  retry: () => void;
  /** Codifica ya, sin esperar: al salir de un campo o elegir en una lista. */
  commit: () => void;
}

async function evaluate({ symbology, content, payload, ecc }: Request): Promise<Outcome> {
  if (!symbology.capabilities.contents.includes(content)) {
    return { phase: 'nofit', reason: 'content', message: null };
  }
  if (!payload) return { phase: 'incomplete' };
  const result = await symbology.encode(payload, { ecc });
  if (result.ok) return { phase: 'ready', matrix: result.matrix };
  return result.reason === 'library'
    ? { phase: 'libraryError' }
    : { phase: 'nofit', reason: result.reason, message: result.message };
}

export function useCodeView(app: CodeState): CodeView {
  const { content, design: wanted, image, adjust, subject } = app;
  const { format } = app.output;
  const symbology = getSymbology(app.symbology);
  const hasImage = !!image && symbology.capabilities.image;
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<{ request: Request; outcome: Outcome } | null>(null);
  const [slow, setSlow] = useState<Request | null>(null);
  const [failures, setFailures] = useState(0);
  const [loaded, setLoaded] = useState<readonly SymbologyId[]>([]);

  const { payload, errors } = useMemo(() => contentPayload(content), [content]);
  const design = useMemo(
    () => resolveDesign(wanted, symbology.capabilities, hasImage),
    [wanted, symbology, hasImage],
  );
  const request = useMemo<Request>(
    () => ({ symbology, content: content.type, payload, ecc: design.ecc, attempt }),
    [symbology, content.type, payload, design.ecc, attempt],
  );

  const previous = useRef<Request | null>(null);
  const immediate = useRef(true);
  const runPending = useRef<(() => void) | null>(null);

  useEffect(() => {
    let live = true;
    let slowTimer: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      runPending.current = null;
      slowTimer = setTimeout(() => setSlow(request), SLOW_MS);
      const outcome = await evaluate(request);
      clearTimeout(slowTimer);
      if (!live) return;
      setSettled({ request, outcome });
      if (outcome.phase === 'libraryError') setFailures((n) => n + 1);
      if (outcome.phase !== 'ready') return;
      setFailures(0);
      const { id } = request.symbology;
      setLoaded((ids) => (ids.includes(id) ? ids : [...ids, id]));
    };
    const prev = previous.current;
    const wait = !!prev && (prev.payload !== request.payload || prev.symbology !== request.symbology);
    const timer = setTimeout(() => void run(), wait && !immediate.current ? ENCODE_DEBOUNCE_MS : 0);
    runPending.current = () => {
      clearTimeout(timer);
      void run();
    };
    previous.current = request;
    immediate.current = false;
    return () => {
      live = false;
      runPending.current = null;
      clearTimeout(timer);
      clearTimeout(slowTimer);
    };
  }, [request]);

  const commit = useCallback(() => {
    immediate.current = true; // por si el cambio se despacha después de esta llamada
    runPending.current?.();
  }, []);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  const pending = settled?.request !== request;
  const outcome = settled?.outcome ?? null;
  const phase: CodePhase = !outcome || (pending && slow === request) ? 'preparing' : outcome.phase;

  // Sin conexión: al volver se reintenta una vez.
  useEffect(() => {
    if (phase !== 'libraryError') return;
    window.addEventListener('online', retry, { once: true });
    return () => window.removeEventListener('online', retry);
  }, [phase, retry]);

  const shown = settled?.request.symbology ?? symbology;
  const matrix = outcome?.phase === 'ready' ? outcome.matrix : null;
  const job = useMemo<CodeJob | null>(() => {
    if (!matrix) return null;
    const active = shown.capabilities.image ? image : null;
    const input: RenderInput = {
      design: resolveDesign(wanted, shown.capabilities, !!active),
      image: active,
      adjust,
      subject,
      format,
    };
    return { symbology: shown, matrix, input };
  }, [shown, matrix, wanted, image, adjust, subject, format]);

  const usage = useMemo(
    () => (payload ? symbology.measure(payload, { ecc: design.ecc }) : null),
    [payload, symbology, design.ecc],
  );

  return {
    symbology,
    hasImage,
    design,
    payload,
    errors,
    usage,
    phase,
    pending,
    job,
    noFit: outcome?.phase === 'nofit' ? outcome : null,
    firstLoad: !loaded.includes(symbology.id),
    failures,
    retry,
    commit,
  };
}
