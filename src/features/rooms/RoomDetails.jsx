import { useCallback, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import ErrorMessage from '../../components/ErrorMessage';
import Field from '../../components/Field';
import StatusBadge from '../../components/StatusBadge';
import { asDate, fromManilaInput } from '../../shared/dateTime';
import useLiveRecords from '../../shared/useLiveRecords';
import useScheduleClock from '../../shared/useScheduleClock';
import { eventDateError } from '../../shared/validation';
import { watchApprovedEvents, watchManagedEvents } from '../events/eventService';
import { BookingSlots } from '../reservations/BookingSlots';
import { bookingConflicts } from '../reservations/bookingPolicy';
import { watchSchedules } from '../reservations/reservationService';

function availability(room, occupied) {
  if (room.status !== 'available') return 'Unavailable — operational restriction';
  return occupied ? 'Unavailable — conflicting reservation' : 'Available';
}

export default function RoomDetails({ record: room, onClose }) {
  const {
    profile: { role, organizationId },
  } = useAuth();
  const watchEvents = useCallback(
    (receive, fail) => watchManagedEvents({ role, organizationId }, receive, fail),
    [role, organizationId],
  );
  const managed = useLiveRecords(watchEvents);
  const approved = useLiveRecords(watchApprovedEvents);
  const schedules = useLiveRecords(watchSchedules);
  const [startInput, setStart] = useState('');
  const [endInput, setEnd] = useState('');
  const entries = schedules.data.find((schedule) => schedule.id === room.id)?.entries || [];
  const now = useScheduleClock(entries);
  const current = entries.some(
    (entry) => asDate(entry.startsAt) <= now && now < asDate(entry.endsAt),
  );
  const future = entries.filter((entry) => now < asDate(entry.endsAt));
  const range = { startsAt: fromManilaInput(startInput), endsAt: fromManilaInput(endInput) };
  const rangeError =
    eventDateError(range.startsAt, range.endsAt) ||
    (range.startsAt <= now
      ? 'Choose a future start time. Use Current availability for right now.'
      : '');
  const conflicts = bookingConflicts(entries, range);
  const events = [...managed.data, ...approved.data];
  const scheduleReady = !schedules.loading && !schedules.error;
  const result = (occupied) =>
    room.status !== 'available' || scheduleReady
      ? availability(room, occupied)
      : schedules.error
        ? 'Availability could not be checked'
        : 'Checking availability…';

  return (
    <section className="panel form-panel" aria-label="Room details">
      <div className="section-heading">
        <h3>{room.name}</h3>
        <button type="button" className="secondary" onClick={onClose}>
          Close details
        </button>
      </div>
      <dl className="event-meta">
        <div>
          <dt>Location</dt>
          <dd>{room.building}</dd>
        </div>
        <div>
          <dt>Room type</dt>
          <dd>{room.roomType || 'Not specified'}</dd>
        </div>
        <div>
          <dt>Capacity</dt>
          <dd>{room.capacity} people</dd>
        </div>
        <div>
          <dt>Equipment</dt>
          <dd>{room.equipment?.join(', ') || 'None listed'}</dd>
        </div>
        <div>
          <dt>Operational status</dt>
          <dd>
            <StatusBadge status={room.status} />
          </dd>
        </div>
      </dl>
      <p>
        <strong>Current availability:</strong> {result(current)}
      </p>
      <h4>Check a proposed schedule</h4>
      <div className="form-grid">
        <Field
          label="Proposed start (Philippine time)"
          type="datetime-local"
          value={startInput}
          onChange={(event) => setStart(event.target.value)}
        />
        <Field
          label="Proposed end (Philippine time)"
          type="datetime-local"
          value={endInput}
          onChange={(event) => setEnd(event.target.value)}
        />
      </div>
      <p role="status">
        {startInput || endInput
          ? rangeError || result(conflicts.length > 0)
          : 'Choose both dates and times to check a future or multi-day booking.'}
      </p>
      <ErrorMessage>
        {schedules.error && `Could not load approved schedules. ${schedules.error}`}
      </ErrorMessage>
      {scheduleReady && conflicts.length > 0 && !rangeError && (
        <BookingSlots entries={conflicts} events={events} />
      )}
      <h4>Approved schedules · Philippine time</h4>
      {schedules.loading && <p>Loading schedules…</p>}
      {scheduleReady &&
        (future.length ? (
          <BookingSlots entries={future} events={events} />
        ) : (
          <p>No ongoing or upcoming reservations.</p>
        ))}
    </section>
  );
}
