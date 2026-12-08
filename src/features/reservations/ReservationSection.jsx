import { useCallback, useRef, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import useLiveRecords from '../../shared/useLiveRecords';
import useScheduleClock from '../../shared/useScheduleClock';
import { watchManagedReservations, watchSchedules, reviewReservation } from './reservationService';
import { watchManagedEvents } from '../events/eventService';
import { watchRooms } from '../rooms/roomService';
import { asDate, formatDate } from '../../shared/dateTime';
import { readableError } from '../../shared/errors';
import Section from '../../components/Section';
import StatusBadge from '../../components/StatusBadge';
import ErrorMessage from '../../components/ErrorMessage';
import LoadingMessage from '../../components/LoadingMessage';
import { BookingConflict } from './BookingSlots';
import { BookingConflictError } from './bookingPolicy';

export default function ReservationSection() {
  const { profile } = useAuth();
  const { role, organizationId } = profile;
  const watchBookings = useCallback(
    (receive, fail) => watchManagedReservations({ role, organizationId }, receive, fail),
    [role, organizationId],
  );
  const watchEvents = useCallback(
    (receive, fail) => watchManagedEvents({ role, organizationId }, receive, fail),
    [role, organizationId],
  );
  const records = useLiveRecords(watchBookings);
  const events = useLiveRecords(watchEvents);
  const rooms = useLiveRecords(watchRooms);
  const schedules = useLiveRecords(watchSchedules);
  const entries = schedules.data.flatMap((schedule) =>
    schedule.entries.map((entry) => ({ ...entry, roomId: schedule.id })),
  );
  const now = useScheduleClock(entries);
  const activeEntries = entries.filter((entry) => asDate(entry.endsAt) > now);
  const [status, setStatus] = useState('all');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [conflict, setConflict] = useState(null);
  const pending = useRef(false);
  async function review(reservation, decision) {
    if (pending.current) return;
    const note = window.prompt(
      decision === 'approved'
        ? 'Approve the event and confirm its room. Review note (optional):'
        : 'Why are you rejecting this event and room request?',
      '',
    );
    if (note === null) return;
    pending.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    setConflict(null);
    try {
      await reviewReservation(reservation.id, decision, note, profile);
      setMessage(
        decision === 'approved'
          ? 'Event approved and room confirmed.'
          : 'Event and room request rejected.',
      );
    } catch (reason) {
      if (reason instanceof BookingConflictError) setConflict(reason);
      else setError(readableError(reason));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const eventFor = (id) => events.data.find((event) => event.id === id);
  const roomName = (id) => rooms.data.find((room) => room.id === id)?.name || id;
  return (
    <Section
      title="Room reservations"
      subtitle="Event approval confirms the room for its scheduled time"
    >
      <ErrorMessage>
        {error || records.error || events.error || rooms.error || schedules.error}
      </ErrorMessage>
      {conflict && <BookingConflict room={conflict.room} conflicts={conflict.conflicts} />}
      {message && (
        <p className="message success" role="status">
          {message}
        </p>
      )}
      <div className="toolbar">
        <label className="filter">
          Status{' '}
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All requests</option>
            {['pending', 'approved', 'rejected', 'cancelled'].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <button
          className="secondary"
          onClick={() => {
            records.reload();
            schedules.reload();
            events.reload();
          }}
        >
          Refresh
        </button>
      </div>
      {records.loading ? (
        <LoadingMessage />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Event / room</th>
                <th>Schedule · Philippine time</th>
                <th>Status</th>
                <th>Review</th>
              </tr>
            </thead>
            <tbody>
              {records.data
                .filter((record) => status === 'all' || record.status === status)
                .map((record) => (
                  <tr key={record.id}>
                    <td>
                      <strong>{eventFor(record.eventId)?.title || record.eventId}</strong>
                      <small>{roomName(record.roomId)}</small>
                    </td>
                    <td>
                      {formatDate(record.startsAt)}
                      <small>Until {formatDate(record.endsAt)}</small>
                    </td>
                    <td>
                      <StatusBadge status={record.status} />
                    </td>
                    <td>
                      {profile.role === 'admin' &&
                      ['pending', 'approved'].includes(record.status) &&
                      eventFor(record.eventId)?.status === 'pending' ? (
                        <div className="row-actions">
                          <button disabled={busy} onClick={() => review(record, 'approved')}>
                            Approve event
                          </button>
                          <button
                            className="secondary danger"
                            disabled={busy}
                            onClick={() => review(record, 'rejected')}
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        record.reviewNote ||
                        (eventFor(record.eventId)?.status === 'draft'
                          ? 'Event is still a draft'
                          : '—')
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          {!records.data.length && (
            <p className="empty">No reservations yet. Saving an event creates its room request.</p>
          )}
        </div>
      )}
      <div className="panel availability">
        <h3>Approved room schedules</h3>
        <p className="muted">
          Check a specific room and time range in Rooms &amp; Facilities. Approval rechecks the
          latest schedule.
        </p>
        {activeEntries.map((entry) => (
          <p key={entry.eventId}>
            <strong>{roomName(entry.roomId)}</strong> · {formatDate(entry.startsAt)} —{' '}
            {formatDate(entry.endsAt)}
          </p>
        ))}
        {!schedules.loading && !schedules.error && !activeEntries.length && (
          <p className="muted">No approved bookings.</p>
        )}
        <p className="muted">Each room supports up to eight ongoing or future approved bookings.</p>
      </div>
    </Section>
  );
}
