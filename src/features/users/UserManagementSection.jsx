import { useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import useRecords from '../../shared/useRecords';
import { listUsers, assignUserRole } from './userService';
import useOrganizations from '../organizations/useOrganizations';
import Section from '../../components/Section';
import Field from '../../components/Field';
import ErrorMessage from '../../components/ErrorMessage';
import LoadingMessage from '../../components/LoadingMessage';
import { readableError } from '../../shared/errors';

function UserRow({ user, organizations, self, onSave, busy }) {
  const [role, setRole] = useState(user.role);
  const [organizationId, setOrganizationId] = useState(user.organizationId || '');
  return (
    <tr>
      <td>
        <strong>{user.fullName}</strong>
        <small>{user.email}</small>
      </td>
      <td>
        <Field label={`Role for ${user.fullName}`}>
          <select
            disabled={self || busy}
            value={role}
            onChange={(event) => setRole(event.target.value)}
          >
            <option value="student">Student</option>
            <option value="officer">Organization officer</option>
            <option value="admin">Administrator</option>
          </select>
        </Field>
      </td>
      <td>
        {role === 'officer' ? (
          <Field label={`Organization for ${user.fullName}`}>
            <select
              disabled={busy}
              value={organizationId}
              onChange={(event) => setOrganizationId(event.target.value)}
            >
              <option value="">Unassigned — can create one</option>
              {organizations.map((organization) => (
                <option key={organization.id} value={organization.id}>
                  {organization.name}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          '—'
        )}
      </td>
      <td>
        <button
          className="secondary"
          disabled={self || busy}
          onClick={() => onSave(user.id, role, organizationId)}
        >
          Save
        </button>
        {self && <small>Your account</small>}
      </td>
    </tr>
  );
}

export default function UserManagementSection() {
  const { profile } = useAuth();
  const users = useRecords(listUsers);
  const organizations = useOrganizations(profile);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function save(id, role, organizationId) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await assignUserRole(id, role, organizationId);
      users.reload();
      setMessage('Account permissions updated.');
    } catch (reason) {
      setError(readableError(reason));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Section title="Users & permissions" subtitle="Assign roles and organizations">
      <ErrorMessage>{error || users.error || organizations.error}</ErrorMessage>
      {message && (
        <p role="status" className="message success">
          {message}
        </p>
      )}
      <label className="search">
        <span className="sr-only">Search users</span>
        <input
          placeholder="Search name or email"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      {users.loading ? (
        <LoadingMessage />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Account</th>
                <th>Role</th>
                <th>Organization</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {users.data
                .filter((user) =>
                  `${user.fullName} ${user.email}`.toLowerCase().includes(search.toLowerCase()),
                )
                .map((user) => (
                  <UserRow
                    key={`${user.id}-${user.role}-${user.organizationId}`}
                    user={user}
                    self={user.id === profile.id}
                    organizations={organizations.data.filter(
                      (organization) => organization.status === 'active',
                    )}
                    busy={busy}
                    onSave={save}
                  />
                ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted">
        For authentication account removal, use Firebase Console. Existing participation history is
        preserved.
      </p>
    </Section>
  );
}
