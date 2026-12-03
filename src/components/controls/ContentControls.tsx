/** Apartado 01: qué lleva el código. El formulario sale entero de `ContentType.fields`. */
import { CONTENT_TYPES, getContentType } from '../../content';
import type { CodeState, ContentTypeId, FieldErrors, FieldSpec } from '../../types';
import type { StudioDispatch } from '../../state/useStudioState';
import type { CodeView } from '../../state/useCodeView';
import type { StateChange } from '../../state/studioReducer';
import { useUi } from '../../state/useControlsUi';
import { SelectField } from '../ui/fields';
import { Disclosure } from '../ui/Disclosure';
import { CapacityMeter } from './CapacityMeter';
import { FieldControl } from './FieldControl';
import { FitNotice } from './FitNotice';
import { CONTENT_SELECT_ID, FIT_NOTICE_ID, fieldId, moreId } from './ids';
import './controls.css';

/** Agrupación del selector; lo que falte aquí sale al final de «Más». */
const GROUPS: readonly { label: string; ids: readonly ContentTypeId[] }[] = [
  { label: 'Habituales', ids: ['url', 'text', 'contact', 'wifi', 'whatsapp'] },
  { label: 'Llamar y escribir', ids: ['phone', 'sms', 'email'] },
];
const GROUPED = GROUPS.flatMap((g) => g.ids);
const ALL_GROUPS = [...GROUPS, { label: 'Más', ids: CONTENT_TYPES.map((t) => t.id).filter((id) => !GROUPED.includes(id)) }];

interface Props {
  app: CodeState;
  code: CodeView;
  dispatch: StudioDispatch;
  onApply: (change: StateChange, message: string) => void;
}

export function ContentControls({ app, code, dispatch, onApply }: Props) {
  const { content } = app;
  const type = getContentType(content.type);
  const { contents } = code.symbology.capabilities;

  const groups = ALL_GROUPS.map(({ label, ids }) => ({
    label,
    options: ids.map((id) => ({
      value: id,
      label: `${getContentType(id).label}${contents.includes(id) ? '' : ' · con otro tipo de código'}`,
    })),
  }));

  return (
    <form className="stack" noValidate onSubmit={(e) => e.preventDefault()}>
      <SelectField
        id={CONTENT_SELECT_ID}
        label="Qué lleva el código"
        groups={groups}
        value={content.type}
        onChange={(value) => {
          dispatch({ type: 'setContentType', content: value as ContentTypeId });
          code.commit();
        }}
      />
      {type.note ? <p className="help">{type.note}</p> : null}
      <ContentFields key={type.id} app={app} errors={code.errors} dispatch={dispatch} commit={code.commit} />
      <CapacityMeter code={code} />
      {code.noFit && !code.pending ? <FitNotice id={FIT_NOTICE_ID} app={app} code={code} onApply={onApply} /> : null}
    </form>
  );
}

interface FieldsProps {
  app: CodeState;
  errors: FieldErrors;
  dispatch: StudioDispatch;
  commit: () => void;
}

/** Con `key` por contenido: la contraseña vuelve a ocultarse al cambiar. */
function ContentFields({ app: { content }, errors, dispatch, commit }: FieldsProps) {
  const ui = useUi();
  const type = getContentType(content.type);
  const values = { ...type.defaults, ...content.values[type.id] };
  const fields = type.fields.filter((f) => f.visible?.(values) ?? true);
  const basic = fields.filter((f) => !f.advanced);
  const advanced = fields.filter((f) => f.advanced);
  // Nunca se marca un error antes de que el usuario haya pasado por el campo.
  const errorOf = (f: FieldSpec) => (ui.touched[`${type.id}.${f.name}`] ? errors[f.name] : undefined);
  const advancedError = advanced.some((f) => errorOf(f));

  const render = (f: FieldSpec) => (
    <FieldControl
      key={f.name}
      id={fieldId(type.id, f.name)}
      spec={f}
      value={values[f.name] ?? ''}
      file={content.file}
      error={errorOf(f)}
      onChange={(value) => dispatch({ type: 'setField', name: f.name, value })}
      onFile={(file) => {
        ui.touch(type.id, [f.name]);
        dispatch({ type: 'setFile', file });
      }}
      onCommit={commit}
      onBlur={() => {
        ui.touch(type.id, [f.name]);
        commit();
      }}
    />
  );

  return (
    <>
      {basic.map(render)}
      {advanced.length ? (
        <Disclosure id={moreId(type.id)} title="Más datos" alert={advancedError} defaultOpen={advancedError}>
          {advanced.map(render)}
        </Disclosure>
      ) : null}
    </>
  );
}
