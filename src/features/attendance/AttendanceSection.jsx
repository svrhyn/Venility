import { useRef, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import useRecords from '../../shared/useRecords';
import { listRegistrations, cancelRegistration } from '../registrations/registrationService';
import { listEvents } from '../events/eventService';
import { listAttendance, recordAttendance } from './attendanceService';
import { readableError } from '../../shared/errors';
import Section from '../../components/Section';
import ErrorMessage from '../../components/ErrorMessage';
import LoadingMessage from '../../components/LoadingMessage';
import StatusBadge from '../../components/StatusBadge';

export default function AttendanceSection() {
  const { profile } = useAuth();
  const scope = [profile.id, profile.role, profile.organizationId];
  const registrations = useRecords(() => listRegistrations(profile), scope, 'registrations');
  const events = useRecords(() => listEvents(profile), scope, 'events');
  const attendance = useRecords(() => listAttendance(profile), scope, 'attendance');
  const [selected, setSelected] = useState('all');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const pending = useRef(false);
  async function act(operation, success) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await operation();
      setMessage(success);
    } catch (reason) {
      setError(readableError(reason));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const attendanceById = new Map(attendance.data.map((entry) => [entry.id, entry.status]));
  const attendanceLocked = busy || attendance.loading || Boolean(attendance.error);
  function mark(record, status) {
    if (attendanceLocked || attendanceById.get(record.id) === status) return;
    act(async () => {
      await recordAttendance(record, status, profile);
      attendance.setData((entries) => [
        ...entries.filter((entry) => entry.id !== record.id),
        { id: record.id, status },
      ]);
    }, `Attendance recorded as ${status}.`);
  }
  return (
    <Section title="Participants & attendance" subtitle="View participants and record attendance">
      <ErrorMessage>
        {error || registrations.error || events.error || attendance.error}
      </ErrorMessage>
      {message && (
        <p className="message success" role="status">
          {message}
        </p>
      )}
      <div className="toolbar">
        <label className="filter">
          Event{' '}
          <select value={selected} onChange={(event) => setSelected(event.target.value)}>
            <option value="all">All events</option>
            {events.data.map((event) => (
              <option key={event.id} value={event.id}>
                {event.title}
              </option>
            ))}
          </select>
        </label>
        <label className="search">
          <span className="sr-only">Search participants</span>
          <input
            placeholder="Search participants"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <button
          className="secondary"
          disabled={busy || registrations.loading || attendance.loading}
          onClick={() => {
            registrations.reload();
            attendance.reload();
          }}
        >
          Refresh
        </button>
      </div>
      {registrations.loading || attendance.loading ? (
        <LoadingMessage />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Event</th>
                <th>Registration</th>
                <th>Attendance</th>
                <th scope="col" className="attendance-actions">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {registrations.data
                .filter(
                  (record) =>
                    (selected === 'all' || record.eventId === selected) &&
                    record.studentName.toLowerCase().includes(search.toLowerCase()),
                )
                .map((record) => (
                  <tr key={record.id}>
                    <td>
                      <strong>{record.studentName}</strong>
                    </td>
                    <td>
                      {events.data.find((event) => event.id === record.eventId)?.title ||
                        record.eventId}
                    </td>
                    <td>
                      <StatusBadge status={record.status} />
                    </td>
                    <td>
                      <StatusBadge status={attendanceById.get(record.id)} />
                    </td>
                    <td className="attendance-actions">
                      {record.status === 'registered' && (
                        <div className="row-actions">
                          <button
                            className="secondary"
                            disabled={
                              attendanceLocked || attendanceById.get(record.id) === 'present'
                            }
                            onClick={() => mark(record, 'present')}
                          >
                            Present
                          </button>
                          <button
                            className="secondary"
                            disabled={
                              attendanceLocked || attendanceById.get(record.id) === 'absent'
                            }
                            onClick={() => mark(record, 'absent')}
                          >
                            Absent
                          </button>
                          {profile.role === 'admin' && (
                            <button
                              className="text-button danger"
                              disabled={busy}
                              onClick={() => {
                                if (window.confirm('Cancel this registration?'))
                                  act(async () => {
                                    await cancelRegistration(record.id);
                                    registrations.reload();
                                  }, 'Registration cancelled.');
                              }}
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          {!registrations.data.length && (
            <p className="empty">Registered participants will appear here.</p>
          )}
        </div>
      )}
    </Section>
  );
}
