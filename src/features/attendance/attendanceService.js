import { doc, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from '../../firebase/firebase';
import { listManagedRecords, listRecords } from '../../shared/firestore';

export const listAttendance = (profile) =>
  profile.role === 'student'
    ? listRecords('attendance', where('studentId', '==', profile.id))
    : listManagedRecords('attendance', profile);
export const recordAttendance = (registration, status, profile) =>
  setDoc(doc(db, 'attendance', registration.id), {
    eventId: registration.eventId,
    organizationId: registration.organizationId,
    studentId: registration.studentId,
    status,
    recordedBy: profile.id,
    recordedAt: serverTimestamp(),
  });
