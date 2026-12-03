import { MAX_DATA_BYTES } from '../../content/data';
import type { FieldSpec, SmallFile } from '../../types';
import { CheckboxField, FileField, PasswordField, SelectField, TextAreaField, TextField } from '../ui/fields';

interface Props {
  id: string;
  spec: FieldSpec;
  value: string;
  file: SmallFile | null;
  error?: string;
  onChange: (value: string) => void;
  onFile: (file: SmallFile | null) => void;
  /** El valor es definitivo: no hace falta esperar a que deje de escribir. */
  onCommit: () => void;
  onBlur: () => void;
}

/** De `FieldSpec.kind` a su control. Los tipos nativos se usan solo por el teclado: valida `src/content`. */
export function FieldControl({ id, spec, value, file, error, onChange, onFile, onCommit, onBlur }: Props) {
  const { kind, label, help, required, placeholder, options } = spec;
  const choice = kind === 'select' || kind === 'checkbox';
  const common = { id, label, help, error, required, optional: !required && !choice, onBlur };
  const pick = (next: string) => {
    onChange(next);
    onCommit();
  };

  switch (kind) {
    case 'select':
      return <SelectField {...common} options={options} value={value} onChange={pick} />;
    case 'checkbox':
      return <CheckboxField {...common} checked={value === 'true'} onChange={(on) => pick(on ? 'true' : '')} />;
    case 'textarea':
      return <TextAreaField {...common} placeholder={placeholder} value={value} onChange={onChange} />;
    case 'password':
      return <PasswordField {...common} value={value} onChange={onChange} />;
    case 'file':
      return (
        <FileField
          {...common}
          maxBytes={MAX_DATA_BYTES}
          file={file}
          onFile={(next) => {
            onFile(next);
            onCommit();
          }}
        />
      );
    case 'date':
    case 'datetime-local':
      return <TextField {...common} type={kind} value={value} onChange={onChange} />;
    case 'number':
      return <TextField {...common} inputMode="decimal" value={value} onChange={onChange} />;
    case 'email':
      // `type=email` recorta espacios y no admite varias direcciones.
      return <TextField {...common} inputMode="email" placeholder={placeholder} value={value} onChange={onChange} />;
    case 'url':
    case 'tel':
    case 'text':
      return (
        <TextField
          {...common}
          type={kind === 'tel' ? 'tel' : 'text'}
          inputMode={kind === 'text' ? undefined : kind}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
        />
      );
  }
}
