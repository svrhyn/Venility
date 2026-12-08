import { useRef, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import ErrorMessage from '../../components/ErrorMessage';
import Section from '../../components/Section';
import { asDate } from '../../shared/dateTime';
import { readableError, reportFirebaseError } from '../../shared/errors';
import useRecords from '../../shared/useRecords';
import useOrganizations from '../organizations/useOrganizations';
import { listRegistrations, registerForEvent } from '../registrations/registrationService';
import { listRooms } from '../rooms/roomService';
import EventGroup from './EventGroup';
import { watchApprovedEvents, watchEventHistory } from './eventService';
import useLiveRecords from '../../shared/useLiveRecords';
import useScheduleClock from '../../shared/useScheduleClock';

export default function StudentEventSection() {
  const { profile } = useAuth();
  const approved = useLiveRecords(watchApprovedEvents);
  const history = useLiveRecords(watchEventHistory);
  const rooms = useRecords(listRooms, [], 'rooms');
  const organizations = useOrganizations(profile);
  const registrations = useRecords(() => listRegistrations(profile), [profile.id], 'registrations');
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const now = useScheduleClock(approved.data);
  const term = search.trim().toLowerCase();
  const matches = (event) =>
    `${event.title} ${event.description || ''}`.toLowerCase().includes(term);
  const completedIds = new Set(history.data.map((event) => event.id));
  const current = approved.data
    .filter((event) => !completedIds.has(event.id) && asDate(event.endsAt) > now && matches(event))
    .sort((a, b) => asDate(a.startsAt) - asDate(b.startsAt))
    .map((event) => ({
      ...event,
      displayStatus: asDate(event.startsAt) <= now ? 'ongoing' : 'approved',
    }));
  const past = history.data
    .filter(matches)
    .sort((a, b) => asDate(b.completedAt) - asDate(a.completedAt))
    .map((event) => ({ ...event, status: 'completed' }));

  async function register(event) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await registerForEvent(event.id, profile);
      registrations.reload();
      setMessage('You’re registered. Find this event in My registrations.');
    } catch (reason) {
      reportFirebaseError('Register for event', reason);
      setError(readableError(reason));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function registrationAction(event) {
    const registered = registrations.data.some(
      (record) => record.eventId === event.id && record.status === 'registered',
    );
    const closed = asDate(event.startsAt) <= now;
    return (
      <button
        disabled={
          busy || registrations.loading || Boolean(registrations.error) || registered || closed
        }
        onClick={() => register(event)}
      >
        {registered ? 'Registered' : closed ? 'Registration closed' : 'Register for event'}
      </button>
    );
  }

  return (
    <Section title="Campus events" subtitle="All times are Philippine time">
      <ErrorMessage>
        {error || rooms.error || organizations.error || registrations.error}
      </ErrorMessage>
      {message && (
        <p className="message success" role="status">
          {message}
        </p>
      )}
      <div className="toolbar">
        <label className="search">
          <span className="sr-only">Search events</span>
          <input
            type="search"
            placeholder="Search events"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <button
          className="secondary"
          disabled={busy}
          onClick={() => {
            approved.reload();
            history.reload();
            registrations.reload();
            rooms.reload();
          }}
        >
          Refresh
        </button>
      </div>
      <EventGroup
        title="Current Events"
        loading={approved.loading}
        error={approved.error}
        events={current}
        rooms={rooms.data}
        organizations={organizations.data}
        renderActions={registrationAction}
        student
      />
      <EventGroup
        title="Completed Events"
        loading={history.loading}
        error={history.error}
        events={past}
        rooms={rooms.data}
        organizations={organizations.data}
        student
      />
    </Section>
  );
}
