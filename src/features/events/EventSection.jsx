import { useCallback, useRef, useState } from 'react';
import { doc, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase/firebase';
import { useAuth } from '../../auth/AuthProvider';
import useLiveRecords from '../../shared/useLiveRecords';
import useScheduleClock from '../../shared/useScheduleClock';
import { readableError, reportFirebaseError } from '../../shared/errors';
import { asDate } from '../../shared/dateTime';
import {
  publishEventHistory,
  saveEvent,
  setEventStatus,
  watchApprovedEvents,
  watchEventHistory,
  watchManagedEvents,
} from './eventService';
import { watchRooms } from '../rooms/roomService';
import { watchManagedReservations, watchSchedules } from '../reservations/reservationService';
import { BookingConflict } from '../reservations/BookingSlots';
import { BookingConflictError } from '../reservations/bookingPolicy';
import useOrganizations from '../organizations/useOrganizations';
import EventForm from './EventForm';
import EventGroup from './EventGroup';
import Section from '../../components/Section';
import LoadingMessage from '../../components/LoadingMessage';
import ErrorMessage from '../../components/ErrorMessage';
import EditDialog from '../../components/EditDialog';

function noEventHistory(receive) {
  receive([]);
  return () => {};
}

function groupEvents(events, now) {
  const ongoing = [];
  const upcoming = [];
  const needsAttention = [];
  const completed = [];
  const cancelled = [];
  for (const event of events) {
    const startsAt = asDate(event.startsAt);
    if (event.status === 'completed') completed.push(event);
    else if (event.status === 'cancelled') cancelled.push(event);
    else if (event.status === 'approved' && startsAt <= now && asDate(event.endsAt) > now)
      ongoing.push(event);
    else if (['approved', 'pending'].includes(event.status) && startsAt > now) upcoming.push(event);
    else needsAttention.push(event);
  }
  const byStart = (a, b) => asDate(a.startsAt) - asDate(b.startsAt);
  // Terminal events cannot be edited, so their last update is the status transition.
  const byLatestChange = (a, b) => asDate(b.updatedAt) - asDate(a.updatedAt);
  return {
    current: [...ongoing.sort(byStart), ...upcoming.sort(byStart)],
    needsAttention: needsAttention.sort(byStart),
    completed: completed.sort(byLatestChange),
    cancelled: cancelled.sort(byLatestChange),
  };
}

export default function EventSection() {
  const { profile } = useAuth();
  const { role, organizationId } = profile;
  const admin = role === 'admin';
  const watchEvents = useCallback(
    (receive, fail) => watchManagedEvents({ role, organizationId }, receive, fail),
    [role, organizationId],
  );
  const watchReservations = useCallback(
    (receive, fail) => watchManagedReservations({ role, organizationId }, receive, fail),
    [role, organizationId],
  );
  const events = useLiveRecords(watchEvents);
  const reservations = useLiveRecords(watchReservations);
  const approved = useLiveRecords(admin ? noEventHistory : watchApprovedEvents);
  const schedules = useLiveRecords(watchSchedules);
  const visibleBookingEvents = [...events.data, ...approved.data];
  const now = useScheduleClock(events.data);
  const rooms = useLiveRecords(watchRooms);
  const organizations = useOrganizations(profile);
  const history = useLiveRecords(admin ? watchEventHistory : noEventHistory);
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [bookingFeedback, setBookingFeedback] = useState(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const editOpener = useRef(null);
  const publishedIds = new Set(history.data.map((event) => event.id));
  const unpublishedHistory =
    admin && !history.loading && !history.error
      ? events.data.filter(
          (event) =>
            event.status === 'completed' && event.everPublished && !publishedIds.has(event.id),
        )
      : [];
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
    setBookingFeedback(null);
    try {
      const warning = await action();
      if (warning) setBookingFeedback({ ...warning, warning: true });
      setMessage(success);
    } catch (reason) {
      if (reason instanceof BookingConflictError) setBookingFeedback(reason);
      else {
        reportFirebaseError(operation, reason);
        setError(readableError(reason));
      }
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  function openForm(record, opener) {
    if (locked) return;
    setError('');
    setMessage('');
    setBookingFeedback(null);
    editOpener.current = opener;
    setEditing(record);
  }
  function transition(event, next) {
    let note = '';
    if (next === 'rejected') {
      note = window.prompt(`Why are you rejecting ${event.title}?`, '');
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
  const term = search.trim().toLowerCase();
  const bookings = new Map(reservations.data.map((record) => [record.id, record]));
  const visible = events.data
    .filter(
      (event) =>
        `${event.title} ${event.description || ''}`.toLowerCase().includes(term) &&
        (status === 'all' || event.status === status),
    )
    .map((event) => {
      const booking = bookings.get(event.id);
      const legacyReason = event.status === 'rejected' ? event.reviewNote : booking?.reviewNote;
      const rejections =
        booking?.rejections ||
        (booking?.status === 'rejected' && legacyReason ? [{ reason: legacyReason }] : []);
      return { ...event, rejections };
    });
  const { current, needsAttention, completed, cancelled } = groupEvents(visible, now);
  const groups = [
    { title: 'Current Events', events: current },
    ...(needsAttention.length ? [{ title: 'Needs Attention', events: needsAttention }] : []),
    { title: 'Completed Events', events: completed },
    { title: 'Cancelled Events', events: cancelled },
  ];
  function actions(event) {
    if (profile.role === 'officer' && event.organizationId !== profile.organizationId) return null;
    const terminal = ['cancelled', 'completed'].includes(event.status);
    return (
      <>
        {!terminal && (
          <button
            className="secondary"
            disabled={locked || organizations.loading || rooms.loading}
            onClick={(click) => openForm(event, click.currentTarget)}
          >
            Edit
          </button>
        )}
        {event.status === 'draft' && (
          <button disabled={locked} onClick={() => transition(event, 'pending')}>
            {event.rejections.length ? 'Resubmit for approval' : 'Submit for approval'}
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
        {event.status === 'approved' && asDate(event.endsAt) <= now && (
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
        {event.status === 'draft' && !event.everPublished && !event.rejections.length && (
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
  function closeForm() {
    setEditing(null);
    setError('');
  }
  function renderForm(onCancel) {
    return (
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
        schedules={schedules}
        events={visibleBookingEvents}
        busy={busy}
        onCancel={onCancel}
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
    );
  }
  return (
    <Section
      title="Events"
      subtitle="One room per event · All times are Philippine time"
      action={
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
      <ErrorMessage>{!editing?.id && error}</ErrorMessage>
      {bookingFeedback && <BookingConflict {...bookingFeedback} events={visibleBookingEvents} />}
      <ErrorMessage>
        {reservations.error && `Could not load private reviews. ${reservations.error}`}
      </ErrorMessage>
      <ErrorMessage>{events.error && `Could not load events. ${events.error}`}</ErrorMessage>
      <ErrorMessage>{rooms.error && `Could not load rooms. ${rooms.error}`}</ErrorMessage>
      <ErrorMessage>
        {organizations.error && `Could not load organizations. ${organizations.error}`}
      </ErrorMessage>
      <ErrorMessage>
        {history.error && `Could not load event history. ${history.error}`}
      </ErrorMessage>
      {message && (
        <p className="message success" role="status">
          {message}
        </p>
      )}
      {editing?.id ? (
        <EditDialog
          title={`Edit ${editing.title}`}
          busy={busy}
          error={error}
          onClose={closeForm}
          returnFocus={editOpener.current}
        >
          {renderForm}
        </EditDialog>
      ) : (
        editing && (
          <div className="panel form-panel">
            <h3>Create event</h3>
            {renderForm(closeForm)}
          </div>
        )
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
        <label className="filter">
          <span className="sr-only">Filter by event status</span>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All statuses</option>
            {['draft', 'pending', 'approved', 'rejected', 'cancelled', 'completed'].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        {unpublishedHistory.length > 0 && (
          <button
            className="secondary"
            disabled={locked || events.loading}
            onClick={() =>
              act(
                async () => {
                  for (const event of unpublishedHistory) await publishEventHistory(event.id);
                },
                'Past event history published.',
                'Publish past event history',
              )
            }
          >
            Publish past event history
          </button>
        )}
        <button
          className="secondary"
          disabled={busy}
          onClick={() => {
            events.reload();
            if (admin) history.reload();
          }}
        >
          Refresh
        </button>
      </div>
      {events.loading ? (
        <LoadingMessage />
      ) : events.error ? null : (
        groups.map((group) => (
          <EventGroup
            key={group.title}
            title={group.title}
            events={group.events}
            rooms={rooms.data}
            organizations={organizations.data}
            renderActions={actions}
          />
        ))
      )}
    </Section>
  );
}
