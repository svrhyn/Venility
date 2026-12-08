import { useId, useState } from 'react';
import Field from '../../components/Field';
import { toManilaInput, fromManilaInput } from '../../shared/dateTime';
import { eventDateError } from '../../shared/validation';
import { BookingConflict } from '../reservations/BookingSlots';
import { bookingConflicts } from '../reservations/bookingPolicy';

export default function EventForm({
  initial,
  organizations,
  rooms,
  schedules,
  events,
  onSubmit,
  onCancel,
  busy,
}) {
  const [values, setValues] = useState({
    title: '',
    description: '',
    organizationId: organizations[0]?.id || '',
    roomId: '',
    expectedParticipants: '',
    ...initial,
    startsAt: toManilaInput(initial.startsAt),
    endsAt: toManilaInput(initial.endsAt),
  });
  const input = (name) => ({
    value: values[name],
    onChange: (event) => setValues({ ...values, [name]: event.target.value }),
  });
  const dateErrorId = useId();
  const startsAt = fromManilaInput(values.startsAt);
  const endsAt = fromManilaInput(values.endsAt);
  const dateError = eventDateError(startsAt, endsAt);
  const showDateError = Boolean(dateError && (values.startsAt || values.endsAt));
  const room = rooms.find((record) => record.id === values.roomId);
  const conflicts = bookingConflicts(
    schedules.data.find((schedule) => schedule.id === values.roomId)?.entries || [],
    { eventId: initial.id, startsAt, endsAt },
  );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (busy || dateError) return;
        onSubmit({ ...values, startsAt, endsAt });
      }}
    >
      <div className="form-grid">
        <Field label="Event title" required maxLength={160} {...input('title')} />
        <Field label="Organizing organization">
          <select required disabled={Boolean(initial.id)} {...input('organizationId')}>
            <option value="">Select organization</option>
            {organizations.map((organization) => (
              <option key={organization.id} value={organization.id}>
                {organization.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Room / venue">
          <select required {...input('roomId')}>
            <option value="">Select room</option>
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name} · {room.capacity} people
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="Expected participants"
          type="number"
          min="1"
          step="1"
          required
          {...input('expectedParticipants')}
        />
        <Field
          label="Start (Philippine time)"
          type="datetime-local"
          required
          {...input('startsAt')}
        />
        <Field
          label="End (Philippine time)"
          type="datetime-local"
          required
          min={startsAt ? toManilaInput(new Date(startsAt.getTime() + 60_000)) : undefined}
          aria-invalid={showDateError && Boolean(values.endsAt)}
          aria-describedby={showDateError ? dateErrorId : undefined}
          {...input('endsAt')}
        />
        {showDateError && (
          <p id={dateErrorId} className="message error" role="status">
            {dateError}
          </p>
        )}
        <Field label="Description">
          <textarea required maxLength={2000} {...input('description')} />
        </Field>
      </div>
      {room && !dateError && schedules.loading && <p role="status">Checking the room schedule…</p>}
      {room && !dateError && schedules.error && (
        <p className="message setup" role="status">
          The room schedule could not be checked. Approval will recheck availability.
        </p>
      )}
      {room && conflicts.length > 0 && (
        <BookingConflict room={room.name} conflicts={conflicts} events={events} warning />
      )}
      <p className="muted">
        Saving returns this event to draft and resets room approval. Submit it again when ready.
      </p>
      <div className="form-actions">
        <button disabled={busy || Boolean(dateError)}>
          {busy ? 'Saving…' : initial.id ? 'Save changes' : 'Save draft'}
        </button>
        <button className="secondary" type="button" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}
