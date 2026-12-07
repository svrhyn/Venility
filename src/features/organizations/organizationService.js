import {
  collection,
  doc,
  deleteDoc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../../firebase/firebase';
import { recordsFrom } from '../../shared/firestore';
import { canCreateOrganization, organizationValues } from '../../shared/validation';

export function watchOrganizations(role, organizationId, onData, onError) {
  const organizations = collection(db, 'organizations');
  const directory =
    role === 'admin' ? organizations : query(organizations, where('status', '==', 'active'));
  // The assigned organization remains manageable even if it is not in the directory.
  const assigned = role === 'officer' && organizationId ? doc(organizations, organizationId) : null;
  let publicRecords;
  let ownRecord = assigned ? undefined : null;
  function publish() {
    if (!publicRecords || ownRecord === undefined) return;
    const records = ownRecord
      ? [ownRecord, ...publicRecords.filter((record) => record.id !== ownRecord.id)]
      : publicRecords;
    onData([...records].sort((a, b) => a.name.localeCompare(b.name)));
  }
  const listenerOptions = { includeMetadataChanges: true };
  const stopDirectory = onSnapshot(
    directory,
    listenerOptions,
    (snapshot) => {
      if (snapshot.metadata.hasPendingWrites) return;
      publicRecords = recordsFrom(snapshot);
      publish();
    },
    onError,
  );
  const stopAssigned =
    assigned &&
    onSnapshot(
      assigned,
      listenerOptions,
      (snapshot) => {
        if (snapshot.metadata.hasPendingWrites) return;
        ownRecord = snapshot.exists() ? { ...snapshot.data(), id: snapshot.id } : null;
        publish();
      },
      onError,
    );
  return () => {
    stopDirectory();
    stopAssigned?.();
  };
}
export async function createOrganization(values, profile) {
  if (!canCreateOrganization(profile)) throw new Error('You already belong to an organization.');
  const reference = doc(collection(db, 'organizations'));
  await runTransaction(db, async (transaction) => {
    const userRef = doc(db, 'users', profile.id);
    const user = await transaction.get(userRef);
    const actor = user.data();
    if (!actor || actor.role !== profile.role || !canCreateOrganization(actor))
      throw new Error('Your organization assignment has changed. Reload this page.');
    transaction.set(reference, {
      ...organizationValues(values),
      used: actor.role === 'officer',
      createdBy: profile.id,
      createdAt: serverTimestamp(),
    });
    if (actor.role === 'officer') transaction.update(userRef, { organizationId: reference.id });
  });
}
export const saveOrganization = (id, values) =>
  updateDoc(doc(db, 'organizations', id), organizationValues(values));

// Linked business records are archived. This avoids orphaning IDs and history.
export const archiveOrganization = (id) =>
  updateDoc(doc(db, 'organizations', id), { status: 'inactive' });
export const deleteOrganization = (id) => deleteDoc(doc(db, 'organizations', id));
