/** Apartado 02: tipo de código. Los grupos salen de `capabilities`. */
import { getContentType } from '../../content';
import { SYMBOLOGIES } from '../../engine/symbologies/index';
import { joinList } from '../../state/designInfo';
import type { StateChange } from '../../state/studioReducer';
import type { CodeView } from '../../state/useCodeView';
import type { CodeState, Symbology, SymbologyId } from '../../types';
import { ReaderIcon } from '../Icons';
import { Disclosure } from '../ui/Disclosure';
import { Notice } from '../ui/Notice';
import { FitNotice } from './FitNotice';
import { SymbologyGlyph } from './SymbologyGlyph';
import './symbology.css';

const MAX_LISTED = 4;

function admits({ capabilities }: Symbology): string {
  const labels = capabilities.contents.map((id) => getContentType(id).label);
  return labels.length <= MAX_LISTED ? joinList(labels, 'y') : `${labels.slice(0, 3).join(', ')} y ${labels.length - 3} más`;
}

interface OptionProps {
  symbology: Symbology;
  checked: boolean;
  onChange: (id: SymbologyId) => void;
}

function SymbologyOption({ symbology, checked, onChange }: OptionProps) {
  const { id, name, description, capabilities } = symbology;
  return (
    <>
      <label className="symb">
        <input
          type="radio"
          className="sr-only"
          name="symbology"
          value={id}
          checked={checked}
          onChange={() => onChange(id)}
        />
        <SymbologyGlyph id={id} square={capabilities.square} />
        <span className="symb__text">
          <span className="symb__name">{name}</span>
          <span className="symb__desc">{description}</span>
          {capabilities.phoneReadable ? null : (
            <span className="symb__tag">
              <ReaderIcon /> Necesita un lector específico
            </span>
          )}
        </span>
      </label>
      {checked && !capabilities.phoneReadable ? (
        <Notice tone="info" title="Necesita un lector específico">
          No cuentes con la cámara del móvil: usa una app o un lector compatible con {name}.
        </Notice>
      ) : null}
    </>
  );
}

interface Props {
  app: CodeState;
  code: CodeView;
  onChange: (id: SymbologyId) => void;
  onApply: (change: StateChange, message: string) => void;
}

export function SymbologyControls({ app, code, onChange, onApply }: Props) {
  const content = app.content.type;
  const offered = SYMBOLOGIES.filter((s) => s.capabilities.contents.includes(content));
  const phone = offered.filter((s) => s.capabilities.phoneReadable);
  const others = offered.filter((s) => !s.capabilities.phoneReadable);
  const rest = SYMBOLOGIES.filter((s) => !offered.includes(s));
  const misplaced = rest.find((s) => s.id === app.symbology);

  const options = (list: readonly Symbology[]) =>
    list.map((s) => (
      <SymbologyOption key={s.id} symbology={s} checked={s.id === app.symbology} onChange={onChange} />
    ));

  return (
    <fieldset className="symbs">
      <legend className="field__label">Tipo de código</legend>
      {misplaced ? (
        <>
          {options([misplaced])}
          {code.noFit && !code.pending ? <FitNotice app={app} code={code} onApply={onApply} /> : null}
        </>
      ) : null}
      {options(phone)}
      {others.length ? (
        <Disclosure
          id="more-types"
          title={`Otros tipos de código (${others.length})`}
          defaultOpen={others.some((s) => s.id === app.symbology)}
        >
          {options(others)}
        </Disclosure>
      ) : null}
      {rest.length ? (
        <Disclosure id="rest-types" title={`No se ofrecen para ${getContentType(content).label} (${rest.length})`}>
          <ul className="symbs__rest">
            {rest.map((s) => (
              <li key={s.id}>
                <strong>{s.name}</strong> — Admite: {admits(s)}
              </li>
            ))}
          </ul>
        </Disclosure>
      ) : null}
    </fieldset>
  );
}
