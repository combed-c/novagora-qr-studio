/** Campos de formulario: etiqueta arriba, ayuda y error debajo, enlazados con aria-describedby. */
import { useRef, useState, type HTMLInputTypeAttribute, type InputHTMLAttributes, type ReactNode } from 'react';
import type { SmallFile } from '../../types';
import { formatBytes } from '../../state/format';
import { ChevronIcon, CloseIcon, ErrorIcon } from '../Icons';
import './ui.css';

export interface FieldProps {
  id: string;
  label: string;
  help?: string;
  error?: string;
  required?: boolean;
  /** Añade «(opcional)» a la etiqueta. */
  optional?: boolean;
  onBlur?: () => void;
}

interface ValueProps extends FieldProps {
  value: string;
  onChange: (value: string) => void;
}

interface TextProps extends ValueProps {
  placeholder?: string;
  type?: HTMLInputTypeAttribute;
  inputMode?: InputHTMLAttributes<HTMLInputElement>['inputMode'];
}

/** Atributos comunes del control. */
function controlProps({ id, help, error, required, onBlur }: FieldProps) {
  const described = [error && `${id}-err`, help && `${id}-help`].filter(Boolean).join(' ');
  return {
    id,
    onBlur,
    'aria-describedby': described || undefined,
    'aria-invalid': error ? true : undefined,
    'aria-required': required || undefined,
  } as const;
}

const PLAIN_TEXT = { autoComplete: 'off', autoCorrect: 'off', autoCapitalize: 'off', spellCheck: false } as const;

/** El valor es de otra red: que los gestores de contraseñas no ofrezcan guardarlo. */
const NO_PASSWORD_MANAGER = { 'data-1p-ignore': true, 'data-lpignore': 'true', 'data-bwignore': true } as const;

/** Error con icono. */
export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className="field__msg" data-tone="error">
      <ErrorIcon />
      <span>{children}</span>
    </p>
  );
}

function Messages({ id, help, error }: FieldProps) {
  return (
    <>
      {error ? <FieldError id={`${id}-err`}>{error}</FieldError> : null}
      {help ? (
        <p id={`${id}-help`} className="field__msg">
          {help}
        </p>
      ) : null}
    </>
  );
}

function Field({ children, ...props }: FieldProps & { children: ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={props.id} className="field__label">
        {props.label}
        {props.optional ? <span className="field__optional"> (opcional)</span> : null}
      </label>
      {children}
      <Messages {...props} />
    </div>
  );
}

export function TextField({ value, onChange, placeholder, type = 'text', inputMode, ...field }: TextProps) {
  return (
    <Field {...field}>
      <input
        {...controlProps(field)}
        {...PLAIN_TEXT}
        className="field__input"
        type={type}
        inputMode={inputMode}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
      />
    </Field>
  );
}

export function PasswordField({ value, onChange, ...field }: ValueProps) {
  const [visible, setVisible] = useState(false);
  return (
    <Field {...field}>
      <span className="field__wrap">
        <input
          {...controlProps(field)}
          {...PLAIN_TEXT}
          {...NO_PASSWORD_MANAGER}
          className="field__input field__input--password"
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.currentTarget.value)}
        />
        <button
          type="button"
          className="field__reveal"
          aria-label="Mostrar contraseña"
          aria-pressed={visible}
          aria-controls={field.id}
          onClick={() => setVisible((v) => !v)}
        >
          {visible ? 'Ocultar' : 'Mostrar'}
        </button>
      </span>
    </Field>
  );
}

export function TextAreaField({ value, onChange, placeholder, ...field }: TextProps) {
  return (
    <Field {...field}>
      <textarea
        {...controlProps(field)}
        className="field__input field__input--area"
        rows={3}
        autoComplete="off"
        spellCheck={false} // el corrector «mejorado» de algunos navegadores envía el texto a sus servidores
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
      />
    </Field>
  );
}

export interface SelectOption {
  value: string;
  label: string;
}

export function SelectField({
  value,
  onChange,
  options = [],
  groups = [],
  ...field
}: ValueProps & {
  options?: readonly SelectOption[];
  groups?: readonly { label: string; options: readonly SelectOption[] }[];
}) {
  const list = (items: readonly SelectOption[]) =>
    items.map((o) => (
      <option key={o.value} value={o.value}>
        {o.label}
      </option>
    ));
  return (
    <Field {...field}>
      <span className="field__wrap">
        <select
          {...controlProps(field)}
          className="field__input field__input--select"
          value={value}
          onChange={(e) => onChange(e.currentTarget.value)}
        >
          {list(options)}
          {groups.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {list(g.options)}
            </optgroup>
          ))}
        </select>
        <ChevronIcon className="field__chevron" />
      </span>
    </Field>
  );
}

export function CheckboxField({
  checked,
  onChange,
  ...field
}: FieldProps & { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <div className="field">
      <label className="check" htmlFor={field.id}>
        <input
          {...controlProps(field)}
          type="checkbox"
          className="check__box"
          checked={checked}
          onChange={(e) => onChange(e.currentTarget.checked)}
        />
        {field.label}
      </label>
      <Messages {...field} />
    </div>
  );
}

/** Archivo pequeño leído en local. Sin arrastre, para no confundirlo con la imagen. */
export function FileField({
  file,
  maxBytes,
  onFile,
  ...field
}: FieldProps & {
  file: SmallFile | null;
  /** Por encima no se lee: se rechaza sin cargarlo en memoria. */
  maxBytes: number;
  onFile: (file: SmallFile | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const token = useRef(0);
  const [rejected, setRejected] = useState<string | null>(null);

  const read = async (picked: File | undefined) => {
    if (!picked) return;
    const t = ++token.current;
    setRejected(null);
    if (picked.size > maxBytes) {
      onFile(null);
      setRejected(
        `«${picked.name}» pesa ${formatBytes(picked.size)} y en un código caben ${formatBytes(maxBytes)} como mucho. Elige uno más pequeño o comparte su enlace con «Documento».`,
      );
      return;
    }
    try {
      const bytes = new Uint8Array(await picked.arrayBuffer());
      if (t === token.current) onFile({ name: picked.name, bytes });
    } catch {
      if (t === token.current) setRejected('No se ha podido leer el archivo. Prueba con otro.');
    }
  };

  const remove = () => {
    token.current++;
    onFile(null);
    inputRef.current?.focus();
  };

  const props = { ...field, error: rejected ?? field.error };
  return (
    <Field {...props}>
      <span className="file">
        <span className="file__pick">
          <input
            {...controlProps(props)}
            ref={inputRef}
            type="file"
            className="file__input"
            onChange={(e) => {
              void read(e.currentTarget.files?.[0]);
              e.currentTarget.value = ''; // permite volver a elegir el mismo
            }}
          />
          <span className="btn btn--secondary" aria-hidden="true">
            {file ? 'Cambiar archivo' : 'Elegir archivo'}
          </span>
        </span>
        {file ? (
          <>
            <span className="file__name">
              {file.name}
              <span className="file__size">{formatBytes(file.bytes.length)}</span>
            </span>
            <button type="button" className="icon-btn" aria-label="Quitar archivo" onClick={remove}>
              <CloseIcon />
            </button>
          </>
        ) : null}
      </span>
    </Field>
  );
}
