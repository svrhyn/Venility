import { useState } from 'react';
import Field from '../../components/Field';

export default function RoomForm({ initial, onSubmit, onCancel, busy }) {
  const [values, setValues] = useState({
    name: '',
    building: '',
    capacity: '',
    roomType: '',
    status: 'available',
    ...initial,
    equipment: initial.equipment?.join(', ') || '',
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
        <Field label="Room name" required maxLength={120} {...input('name')} />
        <Field label="Building / location" required maxLength={120} {...input('building')} />
        <Field label="Capacity" type="number" min="1" step="1" required {...input('capacity')} />
        <Field label="Room type" maxLength={100} {...input('roomType')} />
        <Field label="Equipment (separated by commas)" maxLength={500} {...input('equipment')} />
        <Field label="Operational status">
          <select {...input('status')}>
            <option value="available">Available</option>
            <option value="unavailable">Unavailable (operational restriction)</option>
          </select>
        </Field>
      </div>
      <div className="form-actions">
        <button disabled={busy}>
          {busy ? 'Saving…' : initial.id ? 'Save changes' : 'Add room'}
        </button>
        <button type="button" className="secondary" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
