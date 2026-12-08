import { collection, doc, getDocs, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase/firebase';

export const recordRef = (name, id) => doc(db, name, id);
export function recordsFrom(snapshot) {
  return snapshot.docs.map((record) => ({ ...record.data(), id: record.id }));
}
export function watchRecords(source, receive, fail) {
  if (!source) {
    receive([]);
    return () => {};
  }
  return onSnapshot(
    source,
    { includeMetadataChanges: true },
    (snapshot) => {
      if (!snapshot.metadata.hasPendingWrites) receive(recordsFrom(snapshot));
    },
    fail,
  );
}
export async function listRecords(name, ...filters) {
  return recordsFrom(await getDocs(query(collection(db, name), ...filters)));
}
export function managedRecordsQuery(name, profile) {
  if (profile.role === 'admin') return collection(db, name);
  if (profile.role === 'officer' && profile.organizationId)
    return query(collection(db, name), where('organizationId', '==', profile.organizationId));
  return null;
}
export async function listManagedRecords(name, profile) {
  const source = managedRecordsQuery(name, profile);
  return source ? recordsFrom(await getDocs(source)) : [];
}
