import { useRef, useState } from 'react';
import { doc, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase/firebase';
import { useAuth } from '../../auth/AuthProvider';
import useRecords from '../../shared/useRecords';
import { readableError, reportFirebaseError } from '../../shared/errors';
import { asDate } from '../../shared/dateTime';
import { listEvents, saveEvent, setEventStatus } from './eventService';
import { listRooms } from '../rooms/roomService';
import useOrganizations from '../organizations/useOrganizations';
import { listRegistrations, registerForEvent } from '../registrations/registrationService';
import EventForm from './EventForm';
import EventList from './EventList';
import Section from '../../components/Section';
import LoadingMessage from '../../components/LoadingMessage';
import ErrorMessage from '../../components/ErrorMessage';

export default function EventSection() {
  const { profile } = useAuth();
  const events = useRecords(
    () => listEvents(profile),
    [profile.role, profile.organizationId],
    'events',
  );
  const rooms = useRecords(listRooms, [], 'rooms');
  const organizations = useOrganizations(profile);
  const registrations = useRecords(
    () => (profile.role === 'student' ? listRegistrations(profile) : []),
    [profile.id],
    'registrations',
  );
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const student = profile.role === 'student';
  const locked = busy || Boolean(editing);
  const manageableOrganizations = organizations.data.filter(
    (organization) => profile.role === 'admin' || organization.id === profile.organizationId,
  );
  async function act(action, success, operation) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await action();
      setMessage(success);
      events.reload();
      registrations.reload();
    } catch (reason) {
      reportFirebaseError(operation, reason);
      setError(readableError(reason));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  function openForm(record) {
    if (locked) return;
    setError('');
    setMessage('');
    setEditing(record);
  }
  function transition(event, next) {
    let note = '';
    if (['approved', 'rejected'].includes(next)) {
      note = window.prompt(`Review note for ${event.title} (optional):`, '');
      if (note === null) return;
    } else if (
      next === 'cancelled' &&
      !window.confirm(`Cancel ${event.title} and release its room?`)
    )
      return;
    act(
      () => setEventStatus(event.id, next, profile, note),
      `Event marked ${next}.`,
      'Change event status',
    );
  }
  async function removeDraft(event) {
    if (!window.confirm(`Permanently delete draft “${event.title}”?`)) return;
    await act(
      async () => {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'events', event.id));
        batch.delete(doc(db, 'reservations', event.id));
        await batch.commit();
      },
      'Draft deleted.',
      'Delete event draft',
    );
  }
  const visible = events.data
    .filter(
      (event) =>
        `${event.title} ${event.description}`.toLowerCase().includes(search.toLowerCase()) &&
        (status === 'all' || event.status === status),
    )
    .sort((a, b) => asDate(a.startsAt) - asDate(b.startsAt));
  function actions(event) {
    if (student) {
      const registered = registrations.data.some(
        (record) => record.eventId === event.id && record.status === 'registered',
      );
      const closed = asDate(event.startsAt) <= new Date();
      return (
        <button
          disabled={
            busy || registrations.loading || Boolean(registrations.error) || registered || closed
          }
          onClick={() =>
            act(
              () => registerForEvent(event.id, profile),
              'You’re registered. Find this event in My registrations.',
              'Register for event',
            )
          }
        >
          {registered ? 'Registered' : closed ? 'Registration closed' : 'Register for event'}
        </button>
      );
    }
    if (profile.role === 'officer' && event.organizationId !== profile.organizationId) return null;
    const terminal = ['cancelled', 'completed'].includes(event.status);
    return (
      <>
        {!terminal && (
          <button
            className="secondary"
            disabled={locked || organizations.loading || rooms.loading}
            onClick={() => openForm(event)}
          >
            Edit
          </button>
        )}
        {['draft', 'rejected'].includes(event.status) && (
          <button disabled={locked} onClick={() => transition(event, 'pending')}>
            Submit for approval
          </button>
        )}
        {profile.role === 'admin' && event.status === 'pending' && (
          <>
            <button disabled={locked} onClick={() => transition(event, 'approved')}>
              Approve event
            </button>
            <button
              className="secondary danger"
              disabled={locked}
              onClick={() => transition(event, 'rejected')}
            >
              Reject
            </button>
          </>
        )}
        {event.status === 'approved' && asDate(event.endsAt) <= new Date() && (
          <button disabled={locked} onClick={() => transition(event, 'completed')}>
            Mark completed
          </button>
        )}
        {!terminal && (
          <button
            className="text-button danger"
            disabled={locked}
            onClick={() => transition(event, 'cancelled')}
          >
            Cancel event
          </button>
        )}
        {event.status === 'draft' && !event.everPublished && (
          <button
            className="text-button danger"
            disabled={locked}
            onClick={() => removeDraft(event)}
          >
            Delete draft
          </button>
        )}
      </>
    );
  }
  return (
    <Section
      title={student ? 'Campus events' : 'Events'}
      subtitle={
        student
          ? 'All times are Philippine time'
          : 'One room per event · All times are Philippine time'
      }
      action={
        !student &&
        !editing && (
          <button
            disabled={
              busy ||
              rooms.loading ||
              !manageableOrganizations.some((organization) => organization.status === 'active')
            }
            onClick={() => openForm({})}
          >
            Create event
          </button>
        )
      }
    >
      <ErrorMessage>{error}</ErrorMessage>
      <ErrorMessage>{events.error && `Could not load events. ${events.error}`}</ErrorMessage>
      <ErrorMessage>{rooms.error && `Could not load rooms. ${rooms.error}`}</ErrorMessage>
      <ErrorMessage>
        {organizations.error && `Could not load organizations. ${organizations.error}`}
      </ErrorMessage>
      <ErrorMessage>
        {registrations.error && `Could not load registrations. ${registrations.error}`}
      </ErrorMessage>
      {message && (
        <p className="message success" role="status">
          {message}
        </p>
      )}
      {editing && (
        <div className="panel form-panel">
          <h3>{editing.id ? 'Edit event' : 'Create event'}</h3>
          <EventForm
            key={editing.id || 'new'}
            initial={editing}
            organizations={manageableOrganizations.filter(
              (organization) =>
                organization.status === 'active' || organization.id === editing.organizationId,
            )}
            rooms={rooms.data.filter(
              (room) => room.status === 'available' || room.id === editing.roomId,
            )}
            busy={busy}
            onCancel={() => {
              setEditing(null);
              setError('');
            }}
            onSubmit={(values) =>
              act(
                async () => {
                  await saveEvent(editing.id, values, profile);
                  setEditing(null);
                },
                'Draft saved. Submit it when ready.',
                'Save event draft',
              )
            }
          />
        </div>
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
        {!student && (
          <label className="filter">
            <span className="sr-only">Filter by event status</span>
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="all">All statuses</option>
              {['draft', 'pending', 'approved', 'rejected', 'cancelled', 'completed'].map(
                (value) => (
                  <option key={value}>{value}</option>
                ),
              )}
            </select>
          </label>
        )}
        <button className="secondary" disabled={busy} onClick={() => events.reload()}>
          Refresh
        </button>
      </div>
      {events.loading ? (
        <LoadingMessage />
      ) : events.error ? null : visible.length ? (
        <EventList
          events={visible}
          rooms={rooms.data}
          organizations={organizations.data}
          renderActions={actions}
        />
      ) : (
        <div className="empty panel">
          <h3>No events found</h3>
          <p>
            {student
              ? 'Try another search or check back later'
              : 'Create an event or adjust your filters'}
          </p>
        </div>
      )}
    </Section>
  );
}
