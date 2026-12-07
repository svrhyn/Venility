import { useState } from 'react';
import Field from '../../components/Field';

export default function OrganizationForm({ initial, onSubmit, onCancel, busy }) {
  const [values, setValues] = useState({
    name: '',
    acronym: '',
    category: '',
    description: '',
    adviserName: '',
    presidentName: '',
    status: 'active',
    ...initial,
  });
  const input = (name) => ({
    value: values[name],
    onChange: (event) => setValues({ ...values, [name]: event.target.value }),
  });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(values);
      }}
    >
      <div className="form-grid">
        <Field label="Organization name" required maxLength={120} {...input('name')} />
        <Field label="Acronym" maxLength={20} {...input('acronym')} />
        <Field label="Category" maxLength={100} {...input('category')} />
        <Field label="Adviser name" maxLength={120} {...input('adviserName')} />
        <Field label="President name" maxLength={120} {...input('presidentName')} />
        <Field label="Status">
          <select {...input('status')}>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </Field>
        <Field label="Description">
          <textarea maxLength={2000} {...input('description')} />
        </Field>
      </div>
      <div className="form-actions">
        <button disabled={busy}>
          {busy ? 'Saving…' : initial.id ? 'Save changes' : 'Add organization'}
        </button>
        <button type="button" className="secondary" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
