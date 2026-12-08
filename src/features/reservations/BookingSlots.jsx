import { formatDate } from '../../shared/dateTime';
import StatusBadge from '../../components/StatusBadge';

export function BookingSlots({ entries, events = [] }) {
  const titles = new Map(events.map((event) => [event.id, event.title]));
  return (
    <ul className="booking-slots">
      {entries.map((entry) => (
        <li key={entry.eventId}>
          <strong>{entry.title || titles.get(entry.eventId) || 'Reserved event'}</strong>
          {' · '}
          <StatusBadge status="approved" />
          <div>
            {formatDate(entry.startsAt)} — {formatDate(entry.endsAt)}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function BookingConflict({ room, conflicts, events, warning = false }) {
  return (
    <div
      className={`message ${warning ? 'setup' : 'error'} booking-conflict`}
      role={warning ? 'status' : 'alert'}
    >
      <strong>{room} is unavailable during the selected schedule.</strong>
      <BookingSlots entries={conflicts} events={events} />
      <p>
        {warning
          ? 'You can save or submit the proposal, but it cannot be approved while these reservations conflict.'
          : 'Select another room or adjust the event schedule before approval.'}
      </p>
    </div>
  );
}
