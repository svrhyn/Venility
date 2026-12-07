import { useAuth } from '../../auth/AuthProvider';
import RecordManager from '../../components/RecordManager';
import ErrorMessage from '../../components/ErrorMessage';
import LoadingMessage from '../../components/LoadingMessage';
import useRecords from '../../shared/useRecords';
import { asDate, formatDate } from '../../shared/dateTime';
import { listPublicOrganizationEvents } from '../events/eventService';
import OrganizationForm from './OrganizationForm';
import useOrganizations from './useOrganizations';
import {
  createOrganization,
  saveOrganization,
  archiveOrganization,
  deleteOrganization,
} from './organizationService';
import { canCreateOrganization } from '../../shared/validation';

function OrganizationDetails({ record, onClose }) {
  const events = useRecords(
    () => listPublicOrganizationEvents(record.id),
    [record.id],
    'public organization events',
  );
  const ordered = [...events.data].sort((a, b) => asDate(a.startsAt) - asDate(b.startsAt));
  return (
    <section className="panel form-panel" aria-label="Organization details">
      <div className="section-heading">
        <h3>{record.name}</h3>
        <button type="button" className="secondary" onClick={onClose}>
          Close details
        </button>
      </div>
      {record.category && (
        <p>
          <strong>Category:</strong> {record.category}
        </p>
      )}
      {record.adviserName && (
        <p>
          <strong>Adviser:</strong> {record.adviserName}
        </p>
      )}
      {record.presidentName && (
        <p>
          <strong>President:</strong> {record.presidentName}
        </p>
      )}
      <p>{record.description || 'No description provided.'}</p>
      <h4>Public events</h4>
      <ErrorMessage>{events.error && `Could not load public events. ${events.error}`}</ErrorMessage>
      {events.loading && <LoadingMessage />}
      {!events.loading &&
        !events.error &&
        (ordered.length ? (
          <ul>
            {ordered.map((event) => (
              <li key={event.id}>
                {event.title} · {formatDate(event.startsAt)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No public events yet.</p>
        ))}
    </section>
  );
}

export default function OrganizationSection() {
  const { profile } = useAuth();
  const records = useOrganizations(profile);
  const admin = profile.role === 'admin';
  const officer = profile.role === 'officer';
  return (
    <RecordManager
      title="Organizations"
      subtitle={
        admin
          ? 'Manage campus organizations'
          : officer
            ? 'Browse campus organizations and manage your assigned organization'
            : 'Browse active campus organizations'
      }
      recordLabel="organization"
      records={records}
      create={(values) => createOrganization(values, profile)}
      save={saveOrganization}
      archive={admin ? archiveOrganization : null}
      remove={admin ? deleteOrganization : null}
      editable={admin || officer}
      canEdit={(record) => admin || (officer && record.id === profile.organizationId)}
      assignedId={officer ? profile.organizationId : null}
      canCreate={canCreateOrganization(profile)}
      Form={OrganizationForm}
      Details={OrganizationDetails}
      columns={[
        { label: 'Category', render: (record) => record.category || '—' },
        { label: 'Adviser', render: (record) => record.adviserName || '—' },
        { label: 'President', render: (record) => record.presidentName || '—' },
      ]}
    />
  );
}
