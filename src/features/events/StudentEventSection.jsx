import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import ErrorMessage from '../../components/ErrorMessage';
import LoadingMessage from '../../components/LoadingMessage';
import Section from '../../components/Section';
import { asDate } from '../../shared/dateTime';
import { readableError, reportFirebaseError } from '../../shared/errors';
import useRecords from '../../shared/useRecords';
import useOrganizations from '../organizations/useOrganizations';
import { listRegistrations, registerForEvent } from '../registrations/registrationService';
import { listRooms } from '../rooms/roomService';
import EventList from './EventList';
import { watchApprovedEvents, watchEventHistory } from './eventService';

const initialFeed = { data: [], loading: true, error: '' };

function useEventFeed(watch, version) {
  const [feed, setFeed] = useState(initialFeed);
  useEffect(() => {
    setFeed(initialFeed);
    return watch(
      (data) => setFeed({ data, loading: false, error: '' }),
      (reason) => setFeed({ data: [], loading: false, error: readableError(reason) }),
    );
  }, [watch, version]);
  return feed;
}

function StudentEventGroup({ title, feed, events, rooms, organizations, renderActions }) {
  return (
    <section className="student-event-group" aria-label={title}>
      <h2>{title}</h2>
      {feed.loading ? (
        <LoadingMessage />
      ) : feed.error ? (
        <ErrorMessage>{`Could not load ${title.toLowerCase()}. ${feed.error}`}</ErrorMessage>
      ) : events.length ? (
        <EventList {...{ events, rooms, organizations, renderActions }} student />
      ) : (
        <p className="empty panel">No {title.toLowerCase()} found.</p>
      )}
    </section>
  );
}

export default function StudentEventSection() {
  const { profile } = useAuth();
  const [version, setVersion] = useState(0);
  const approved = useEventFeed(watchApprovedEvents, version);
  const history = useEventFeed(watchEventHistory, version);
  const rooms = useRecords(listRooms, [], 'rooms');
  const organizations = useOrganizations(profile);
  const registrations = useRecords(() => listRegistrations(profile), [profile.id], 'registrations');
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [clockTick, updateClock] = useState(0);

  useEffect(() => {
    // Timestamp comparisons are absolute; date formatting uses Asia/Manila.
    const now = Date.now();
    const nextBoundary = approved.data
      .flatMap((event) => [asDate(event.startsAt), asDate(event.endsAt)])
      .reduce((next, date) => (date > now ? Math.min(next, date) : next), Infinity);
    if (!Number.isFinite(nextBoundary)) return;
    const timer = setTimeout(
      () => updateClock((tick) => tick + 1),
      Math.max(0, Math.min(nextBoundary - Date.now(), 2_147_483_647)),
    );
    return () => clearTimeout(timer);
  }, [approved.data, clockTick]);

  const now = Date.now();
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
            setVersion((currentVersion) => currentVersion + 1);
            registrations.reload();
            rooms.reload();
          }}
        >
          Refresh
        </button>
      </div>
      <StudentEventGroup
        title="Current Events"
        feed={approved}
        events={current}
        rooms={rooms.data}
        organizations={organizations.data}
        renderActions={registrationAction}
      />
      <StudentEventGroup
        title="Past Events"
        feed={history}
        events={past}
        rooms={rooms.data}
        organizations={organizations.data}
      />
    </Section>
  );
}
