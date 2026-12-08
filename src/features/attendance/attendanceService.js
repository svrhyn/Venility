import { doc, runTransaction, serverTimestamp, where } from 'firebase/firestore';
import { db } from '../../firebase/firebase';
import { listManagedRecords, listRecords } from '../../shared/firestore';

export const listAttendance = (profile) =>
  profile.role === 'student'
    ? listRecords('attendance', where('studentId', '==', profile.id))
    : listManagedRecords('attendance', profile);
export function recordAttendance(registration, status, profile, database = db) {
  const reference = doc(database, 'attendance', registration.id);
  return runTransaction(database, async (transaction) => {
    const saved = await transaction.get(reference);
    if (saved.data()?.status === status) return;
    transaction.set(reference, {
      eventId: registration.eventId,
      organizationId: registration.organizationId,
      studentId: registration.studentId,
      status,
      recordedBy: profile.id,
      recordedAt: serverTimestamp(),
    });
  });
}
