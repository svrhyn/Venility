import { useState } from 'react';
import Field from './Field';
import Icon from './Icon';

function PasswordInput({ disabled, ...props }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="password-input">
      <input {...props} disabled={disabled} type={visible ? 'text' : 'password'} />
      <button
        type="button"
        className="text-button"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-controls={props.id}
        disabled={disabled}
        onClick={() => setVisible((current) => !current)}
      >
        <Icon name={visible ? 'eye-off' : 'eye'} />
      </button>
    </div>
  );
}

export default function PasswordField({ label, ...props }) {
  return (
    <Field label={label}>
      <PasswordInput name="password" {...props} />
    </Field>
  );
}
