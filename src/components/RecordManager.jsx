import { useRef, useState } from 'react';
import { readableError, reportFirebaseError } from '../shared/errors';
import ErrorMessage from './ErrorMessage';
import EditDialog from './EditDialog';
import LoadingMessage from './LoadingMessage';
import Section from './Section';
import StatusBadge from './StatusBadge';

// A small shared shell; organization and room forms remain feature-specific.
export default function RecordManager({
  title,
  subtitle,
  recordLabel,
  records,
  create,
  save,
  archive,
  remove,
  editable,
  canCreate = editable,
  canEdit = () => editable,
  assignedId,
  Details,
  Form,
  columns,
  statusLabel = 'Status',
}) {
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [detailsId, setDetailsId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const pending = useRef(false);
  const editOpener = useRef(null);
  const activeForm = editing && (editing.id ? canEdit(editing) : canCreate) ? editing : null;
  const selected = records.data.find((record) => record.id === detailsId);
  async function mutate(operation, success, action) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await operation();
      setEditing(null);
      setMessage(success);
    } catch (reason) {
      reportFirebaseError(`${action} ${recordLabel}`, reason);
      setError(readableError(reason));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  function openForm(record, opener) {
    if (busy || activeForm) return;
    setError('');
    setMessage('');
    setDetailsId(null);
    editOpener.current = opener;
    setEditing(record);
  }
  function submit(values) {
    if (!activeForm) return;
    return mutate(
      () => (activeForm.id ? save(activeForm.id, values) : create(values)),
      activeForm.id ? 'Changes saved.' : 'Record added.',
      activeForm.id ? 'Update' : 'Create',
    );
  }
  function closeForm() {
    setEditing(null);
    setError('');
  }
  function renderForm(onCancel) {
    return (
      <Form
        key={activeForm.id || 'new'}
        initial={activeForm}
        busy={busy}
        onSubmit={submit}
        onCancel={onCancel}
      />
    );
  }
  function archiveRecord(record) {
    if (!window.confirm(`Archive ${record.name}? Its history will be preserved.`)) return;
    return mutate(() => archive(record.id), 'Record archived.', 'Archive');
  }
  function deleteRecord(record) {
    if (!window.confirm(`Permanently delete unused record “${record.name}”?`)) return;
    return mutate(() => remove(record.id), 'Record deleted.', 'Delete');
  }
  const visible = records.data.filter((record) =>
    `${record.name} ${record.acronym || ''} ${record.building || ''}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <Section
      title={title}
      subtitle={subtitle}
      action={
        canCreate &&
        !activeForm && (
          <button disabled={busy} onClick={() => openForm({})}>
            Add {recordLabel}
          </button>
        )
      }
    >
      <ErrorMessage>{!activeForm?.id && error}</ErrorMessage>
      <ErrorMessage>
        {records.error && `Could not load ${title.toLowerCase()}. ${records.error}`}
      </ErrorMessage>
      {message && (
        <p className="message success" role="status">
          {message}
        </p>
      )}
      {activeForm?.id ? (
        <EditDialog
          title={`Edit ${activeForm.name}`}
          busy={busy}
          error={error}
          onClose={closeForm}
          returnFocus={editOpener.current}
        >
          {renderForm}
        </EditDialog>
      ) : (
        activeForm && (
          <div className="panel form-panel">
            <h3>Add {recordLabel}</h3>
            {renderForm(closeForm)}
          </div>
        )
      )}
      {!activeForm && Details && selected && (
        <Details key={selected.id} record={selected} onClose={() => setDetailsId(null)} />
      )}
      <label className="search">
        <span className="sr-only">Search {title}</span>
        <input
          type="search"
          placeholder="Search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      {records.loading ? (
        <LoadingMessage />
      ) : (
        !records.error && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  {columns.map((column) => (
                    <th key={column.label}>{column.label}</th>
                  ))}
                  <th>{statusLabel}</th>
                  {(editable || Details) && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {visible.map((record) => (
                  <tr key={record.id}>
                    <td>
                      <strong>{record.name}</strong>
                      {record.acronym && <small>{record.acronym}</small>}
                      {record.id === assignedId && <small>Your organization</small>}
                    </td>
                    {columns.map((column) => (
                      <td key={column.label}>{column.render(record)}</td>
                    ))}
                    <td>
                      <StatusBadge status={record.status} />
                    </td>
                    {(editable || Details) && (
                      <td>
                        <div className="row-actions">
                          {Details && (
                            <button
                              type="button"
                              className="text-button"
                              disabled={busy || Boolean(activeForm)}
                              aria-label={`View details for ${record.name}`}
                              onClick={() => setDetailsId(record.id)}
                            >
                              View details
                            </button>
                          )}
                          {canEdit(record) && (
                            <button
                              className="text-button"
                              disabled={busy || Boolean(activeForm)}
                              onClick={(event) => openForm(record, event.currentTarget)}
                            >
                              Edit
                            </button>
                          )}
                          {canEdit(record) && archive && (
                            <button
                              className="text-button danger"
                              disabled={busy || Boolean(activeForm)}
                              onClick={() => archiveRecord(record)}
                            >
                              Archive
                            </button>
                          )}
                          {canEdit(record) && remove && record.used === false && (
                            <button
                              className="text-button danger"
                              disabled={busy || Boolean(activeForm)}
                              onClick={() => deleteRecord(record)}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {!visible.length && <p className="empty">No records found</p>}
          </div>
        )
      )}
    </Section>
  );
}
