/**
 * Estado de la herramienta: reducer puro (sin React) para poder testearlo en Node.
 * CodeState es el contrato con el motor; aquí se añaden el modo de arrastre, el archivo de
 * salida y la copia para «Deshacer». Nada de esto sale de la memoria.
 */
import { DEFAULT_CONTENT } from '../content';
import {
  ADJUST_SLIDERS,
  DEFAULT_ADJUST,
  DEFAULT_DESIGN,
  DEFAULT_OUTPUT,
  DEFAULT_SUBJECT,
  EXPORT_SCALES,
  SUBJECT_SLIDERS,
  type CodeState,
  type ContentTypeId,
  type DesignSettings,
  type ExportFormat,
  type ExportScale,
  type ImageAdjust,
  type LoadedImage,
  type OutputFormat,
  type SliderSpec,
  type SmallFile,
  type SubjectSettings,
  type SubjectShape,
  type SymbologyId,
} from '../types';
import { isDefaultDesign, sameValue } from './designInfo';

export type DragMode = 'auto' | 'image' | 'subject';
export type DragTarget = 'image' | 'subject';
export type AdjustKey = keyof ImageAdjust;
export type SubjectNumericKey = (typeof SUBJECT_SLIDERS)[number]['key'];

/** Cambio compuesto que se aplica (y se deshace) de una vez. */
export interface StateChange {
  symbology?: SymbologyId;
  design?: Partial<DesignSettings>;
  adjust?: Partial<ImageAdjust>;
  subject?: Partial<SubjectSettings>;
  /** Solo para quitarla. */
  image?: null;
}

type UndoSnapshot = Pick<CodeState, 'symbology' | 'design' | 'adjust' | 'subject' | 'image'> & {
  dragMode: DragMode;
};

export interface StudioState {
  app: CodeState;
  dragMode: DragMode;
  exportFormat: ExportFormat;
  /** Valores previos al último cambio que ofrece «Deshacer». */
  undo: UndoSnapshot | null;
}

export type StudioAction =
  | { type: 'setContentType'; content: ContentTypeId }
  | { type: 'setField'; name: string; value: string }
  | { type: 'setFile'; file: SmallFile | null }
  | { type: 'setSymbology'; symbology: SymbologyId }
  | { type: 'patchDesign'; patch: Partial<DesignSettings> }
  | { type: 'setImage'; image: LoadedImage | null }
  | { type: 'setAdjust'; key: AdjustKey; value: number }
  | { type: 'setSubjectValue'; key: SubjectNumericKey; value: number }
  | { type: 'patchAdjust'; patch: Partial<Pick<ImageAdjust, 'posX' | 'posY'>> }
  | { type: 'patchSubject'; patch: Partial<Pick<SubjectSettings, 'x' | 'y'>> }
  | { type: 'setShape'; shape: SubjectShape }
  | { type: 'setShowOutline'; value: boolean }
  | { type: 'setFormat'; format: OutputFormat }
  | { type: 'setExportFormat'; format: ExportFormat }
  | { type: 'setScale'; scale: ExportScale }
  | { type: 'setDragMode'; mode: DragMode }
  /** Mejoras, «Cambiar a…», presets: un solo cambio con «Deshacer». */
  | { type: 'apply'; change: StateChange }
  | { type: 'resetDesign' }
  | { type: 'resetAll' }
  | { type: 'undo' };

export const DEFAULT_CODE_STATE: CodeState = {
  content: DEFAULT_CONTENT,
  symbology: 'qr',
  design: DEFAULT_DESIGN,
  image: null,
  adjust: DEFAULT_ADJUST,
  subject: DEFAULT_SUBJECT,
  output: DEFAULT_OUTPUT,
};

export const INITIAL_STUDIO_STATE: StudioState = {
  app: DEFAULT_CODE_STATE,
  dragMode: 'auto',
  exportFormat: 'png',
  undo: null,
};

type Specs = ReadonlyMap<string, SliderSpec<string>>;

const specsOf = (sliders: readonly SliderSpec<string>[]): Specs => new Map(sliders.map((s) => [s.key, s]));
const ADJUST_SPECS = specsOf(ADJUST_SLIDERS);
const SUBJECT_SPECS = specsOf(SUBJECT_SLIDERS);

function clampToSpec(spec: SliderSpec<string>, value: number): number {
  if (!Number.isFinite(value)) return spec.min;
  const clamped = Math.min(spec.max, Math.max(spec.min, value));
  const stepped = Math.round((clamped - spec.min) / spec.step) * spec.step + spec.min;
  const decimals = (String(spec.step).split('.')[1] ?? '').length;
  return Number(Math.min(spec.max, stepped).toFixed(decimals));
}

/** Aplica un parche, con los números ajustados a su slider. El mismo objeto si nada cambia. */
function patched<T extends object>(current: T, patch: Partial<T> | undefined, specs?: Specs): T {
  const next = { ...current };
  let changed = false;
  for (const [key, raw] of Object.entries(patch ?? {})) {
    if (raw === undefined) continue;
    const spec = specs?.get(key);
    const value: unknown = spec ? clampToSpec(spec, raw as number) : raw;
    if (sameValue(current[key as keyof T], value)) continue;
    next[key as keyof T] = value as T[keyof T];
    changed = true;
  }
  return changed ? next : current;
}

function sanitizeDragMode(mode: DragMode, { image, subject }: CodeState): DragMode {
  if (!image) return 'auto';
  return mode === 'subject' && subject.shape === 'off' ? 'auto' : mode;
}

/** Sustituye solo lo que cambia; el mismo estado si no cambia nada. */
function withApp(state: StudioState, patch: Partial<CodeState>, keepUndo = false): StudioState {
  const changed = (Object.keys(patch) as (keyof CodeState)[]).some((k) => patch[k] !== state.app[k]);
  if (!changed) return state;
  const app = { ...state.app, ...patch };
  return {
    ...state,
    app,
    dragMode: sanitizeDragMode(state.dragMode, app),
    // Tocar un ajuste caduca el «Deshacer» pendiente.
    undo: keepUndo ? state.undo : null,
  };
}

/** Como withApp, con copia para deshacerlo. */
function undoable(state: StudioState, patch: Partial<CodeState>, dragMode = state.dragMode): StudioState {
  const next = withApp(state, patch);
  if (next === state && dragMode === state.dragMode) return state;
  const { symbology, design, adjust, subject, image } = state.app;
  return {
    ...next,
    dragMode: sanitizeDragMode(dragMode, next.app),
    undo: { symbology, design, adjust, subject, image, dragMode: state.dragMode },
  };
}

/** ¿Hay algo que «Restablecer valores» pueda cambiar? */
export function isDefaultTunables({ app, dragMode }: StudioState): boolean {
  return (
    dragMode === 'auto' &&
    isDefaultDesign(app.design) &&
    patched(app.adjust, DEFAULT_ADJUST) === app.adjust &&
    patched(app.subject, DEFAULT_SUBJECT) === app.subject
  );
}

export function studioReducer(state: StudioState, action: StudioAction): StudioState {
  const { app } = state;
  switch (action.type) {
    case 'setContentType':
      return withApp(state, { content: patched(app.content, { type: action.content }) }, true);

    case 'setField': {
      const { type, values } = app.content;
      if (values[type][action.name] === action.value) return state;
      const own = { ...values[type], [action.name]: action.value };
      return withApp(state, { content: { ...app.content, values: { ...values, [type]: own } } }, true);
    }

    case 'setFile':
      return withApp(state, { content: patched(app.content, { file: action.file }) }, true);

    case 'setSymbology':
      return withApp(state, { symbology: action.symbology });

    case 'patchDesign':
      return withApp(state, { design: patched(app.design, action.patch) });

    case 'setImage':
      return withApp(state, { image: action.image });

    case 'setAdjust':
      return withApp(state, { adjust: patched(app.adjust, { [action.key]: action.value }, ADJUST_SPECS) });

    case 'patchAdjust':
      return withApp(state, { adjust: patched<ImageAdjust>(app.adjust, action.patch, ADJUST_SPECS) });

    case 'setSubjectValue':
      return withApp(state, { subject: patched(app.subject, { [action.key]: action.value }, SUBJECT_SPECS) });

    case 'patchSubject':
      return withApp(state, { subject: patched<SubjectSettings>(app.subject, action.patch, SUBJECT_SPECS) });

    case 'setShape':
      return withApp(state, { subject: patched(app.subject, { shape: action.shape }) });

    case 'setShowOutline':
      return withApp(state, { subject: patched(app.subject, { showOutline: action.value }) });

    case 'setFormat':
      return withApp(state, { output: patched(app.output, { format: action.format }) }, true);

    case 'setScale':
      if (!EXPORT_SCALES.includes(action.scale)) return state;
      return withApp(state, { output: patched(app.output, { scale: action.scale }) }, true);

    case 'setExportFormat':
      return action.format === state.exportFormat ? state : { ...state, exportFormat: action.format };

    case 'setDragMode': {
      const dragMode = sanitizeDragMode(action.mode, app);
      return dragMode === state.dragMode ? state : { ...state, dragMode, undo: null };
    }

    case 'apply': {
      const { symbology, design, adjust, subject, image } = action.change;
      return undoable(state, {
        symbology: symbology ?? app.symbology,
        design: patched(app.design, design),
        adjust: patched(app.adjust, adjust, ADJUST_SPECS),
        subject: patched(app.subject, subject, SUBJECT_SPECS),
        image: image === null ? null : app.image,
      });
    }

    case 'resetDesign':
      return undoable(state, { design: patched(app.design, { ...DEFAULT_DESIGN, logo: app.design.logo }) });

    case 'resetAll':
      return undoable(
        state,
        {
          design: patched(app.design, { ...DEFAULT_DESIGN, logo: app.design.logo }),
          adjust: patched(app.adjust, DEFAULT_ADJUST),
          subject: patched(app.subject, DEFAULT_SUBJECT),
        },
        'auto',
      );

    case 'undo': {
      if (!state.undo) return state;
      const { dragMode, ...patch } = state.undo;
      const next = { ...app, ...patch };
      return { ...state, app: next, dragMode: sanitizeDragMode(dragMode, next), undo: null };
    }
  }
}
