/**
 * Estado de la herramienta: reducer puro (sin React) para poder testearlo en Node.
 * AppState es el contrato con el motor; aquí solo se añade estado de UI que
 * participa en «Restablecer valores» (modo de arrastre) y el snapshot de «Deshacer».
 */
import {
  ADJUST_SLIDERS,
  DEFAULT_ADJUST,
  DEFAULT_STATE,
  DEFAULT_SUBJECT,
  EXPORT_SCALES,
  SUBJECT_SLIDERS,
  type AppState,
  type ExportScale,
  type ImageAdjust,
  type LoadedImage,
  type OutputFormat,
  type SliderSpec,
  type SubjectSettings,
  type SubjectShape,
} from '../types';

export type DragMode = 'auto' | 'image' | 'subject';
export type DragTarget = 'image' | 'subject';
export type AdjustKey = keyof ImageAdjust;
export type SubjectNumericKey = (typeof SUBJECT_SLIDERS)[number]['key'];

export interface ResetSnapshot {
  adjust: ImageAdjust;
  subject: SubjectSettings;
  dragMode: DragMode;
}

export interface StudioState {
  app: AppState;
  dragMode: DragMode;
  /** Valores previos al último «Restablecer valores» (para «Deshacer»). */
  undo: ResetSnapshot | null;
}

export type StudioAction =
  | { type: 'setUrl'; url: string }
  | { type: 'setImage'; image: LoadedImage | null }
  | { type: 'setAdjust'; key: AdjustKey; value: number }
  | { type: 'setSubjectValue'; key: SubjectNumericKey; value: number }
  | { type: 'patchAdjust'; patch: Partial<Pick<ImageAdjust, 'posX' | 'posY'>> }
  | { type: 'patchSubject'; patch: Partial<Pick<SubjectSettings, 'x' | 'y'>> }
  | { type: 'setShape'; shape: SubjectShape }
  | { type: 'setShowOutline'; value: boolean }
  | { type: 'setFormat'; format: OutputFormat }
  | { type: 'setScale'; scale: ExportScale }
  | { type: 'setDragMode'; mode: DragMode }
  | { type: 'resetAll' }
  | { type: 'undoReset' };

export const INITIAL_STUDIO_STATE: StudioState = {
  app: DEFAULT_STATE,
  dragMode: 'auto',
  undo: null,
};

const ADJUST_SPEC = new Map<string, SliderSpec<AdjustKey>>(ADJUST_SLIDERS.map((s) => [s.key, s]));
const SUBJECT_SPEC = new Map<string, SliderSpec<SubjectNumericKey>>(
  SUBJECT_SLIDERS.map((s) => [s.key, s]),
);

export function clampToSpec(spec: SliderSpec<string>, value: number): number {
  if (!Number.isFinite(value)) return spec.min;
  const clamped = Math.min(spec.max, Math.max(spec.min, value));
  const stepped = Math.round((clamped - spec.min) / spec.step) * spec.step + spec.min;
  const decimals = (String(spec.step).split('.')[1] ?? '').length;
  return Number(Math.min(spec.max, stepped).toFixed(decimals));
}

function setAdjust(app: AppState, patch: Partial<ImageAdjust>): AppState {
  let changed = false;
  const adjust = { ...app.adjust };
  for (const [key, raw] of Object.entries(patch) as [AdjustKey, number][]) {
    const spec = ADJUST_SPEC.get(key);
    if (!spec) continue;
    const value = clampToSpec(spec, raw);
    if (adjust[key] !== value) {
      adjust[key] = value;
      changed = true;
    }
  }
  return changed ? { ...app, adjust } : app;
}

function setSubjectNumbers(app: AppState, patch: Partial<SubjectSettings>): AppState {
  let changed = false;
  const subject = { ...app.subject };
  for (const [key, raw] of Object.entries(patch) as [SubjectNumericKey, number][]) {
    const spec = SUBJECT_SPEC.get(key);
    if (!spec) continue;
    const value = clampToSpec(spec, raw);
    if (subject[key] !== value) {
      subject[key] = value;
      changed = true;
    }
  }
  return changed ? { ...app, subject } : app;
}

/** Un cambio de ajuste invalida el «Deshacer» pendiente. */
function withApp(state: StudioState, app: AppState, clearUndo = true): StudioState {
  if (app === state.app) return state;
  return { ...state, app, undo: clearUndo ? null : state.undo };
}

function sanitizeDragMode(mode: DragMode, app: AppState): DragMode {
  if (mode === 'image' && !app.image) return 'auto';
  if (mode === 'subject' && app.subject.shape === 'off') return 'auto';
  return mode;
}

export function isDefaultTunables(state: StudioState): boolean {
  const { adjust, subject } = state.app;
  return (
    state.dragMode === 'auto' &&
    (Object.keys(DEFAULT_ADJUST) as AdjustKey[]).every((k) => adjust[k] === DEFAULT_ADJUST[k]) &&
    (Object.keys(DEFAULT_SUBJECT) as (keyof SubjectSettings)[]).every(
      (k) => subject[k] === DEFAULT_SUBJECT[k],
    )
  );
}

export function studioReducer(state: StudioState, action: StudioAction): StudioState {
  switch (action.type) {
    case 'setUrl':
      if (action.url === state.app.url) return state;
      return { ...state, app: { ...state.app, url: action.url } };

    case 'setImage': {
      const app = { ...state.app, image: action.image };
      return { ...state, app, dragMode: sanitizeDragMode(state.dragMode, app) };
    }

    case 'setAdjust':
      return withApp(state, setAdjust(state.app, { [action.key]: action.value }));

    case 'patchAdjust':
      return withApp(state, setAdjust(state.app, action.patch));

    case 'setSubjectValue':
      return withApp(state, setSubjectNumbers(state.app, { [action.key]: action.value }));

    case 'patchSubject':
      return withApp(state, setSubjectNumbers(state.app, action.patch));

    case 'setShape': {
      if (action.shape === state.app.subject.shape) return state;
      const app = { ...state.app, subject: { ...state.app.subject, shape: action.shape } };
      return { ...state, app, undo: null, dragMode: sanitizeDragMode(state.dragMode, app) };
    }

    case 'setShowOutline':
      if (action.value === state.app.subject.showOutline) return state;
      return withApp(state, {
        ...state.app,
        subject: { ...state.app.subject, showOutline: action.value },
      });

    case 'setFormat':
      if (action.format === state.app.output.format) return state;
      return {
        ...state,
        app: { ...state.app, output: { ...state.app.output, format: action.format } },
      };

    case 'setScale':
      if (action.scale === state.app.output.scale || !EXPORT_SCALES.includes(action.scale)) {
        return state;
      }
      return {
        ...state,
        app: { ...state.app, output: { ...state.app.output, scale: action.scale } },
      };

    case 'setDragMode': {
      const mode = sanitizeDragMode(action.mode, state.app);
      if (mode === state.dragMode) return state;
      return { ...state, dragMode: mode, undo: null };
    }

    case 'resetAll': {
      if (isDefaultTunables(state)) return state;
      const snapshot: ResetSnapshot = {
        adjust: state.app.adjust,
        subject: state.app.subject,
        dragMode: state.dragMode,
      };
      return {
        app: { ...state.app, adjust: DEFAULT_ADJUST, subject: DEFAULT_SUBJECT },
        dragMode: 'auto',
        undo: snapshot,
      };
    }

    case 'undoReset': {
      if (!state.undo) return state;
      const app = { ...state.app, adjust: state.undo.adjust, subject: state.undo.subject };
      return { app, dragMode: sanitizeDragMode(state.undo.dragMode, app), undo: null };
    }

    default:
      return state;
  }
}
