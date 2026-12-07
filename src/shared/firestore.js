import { collection, doc, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase/firebase';

export const recordRef = (name, id) => doc(db, name, id);
export function recordsFrom(snapshot) {
  return snapshot.docs.map((record) => ({ ...record.data(), id: record.id }));
}
export async function listRecords(name, ...filters) {
  return recordsFrom(await getDocs(query(collection(db, name), ...filters)));
}
export function listManagedRecords(name, profile) {
  if (profile.role === 'admin') return listRecords(name);
  if (profile.role === 'officer' && profile.organizationId)
    return listRecords(name, where('organizationId', '==', profile.organizationId));
  return Promise.resolve([]);
}
