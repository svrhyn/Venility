import { doc, runTransaction, serverTimestamp, where } from 'firebase/firestore';
import { db } from '../../firebase/firebase';
import { listManagedRecords, listRecords } from '../../shared/firestore';

export const participationId = (eventId, studentId) => `${eventId}_${studentId}`;
export const listRegistrations = (profile) =>
  profile.role === 'student'
    ? listRecords('registrations', where('studentId', '==', profile.id))
    : listManagedRecords('registrations', profile);

export async function registerForEvent(eventId, profile) {
  const reference = doc(db, 'registrations', participationId(eventId, profile.id));
  await runTransaction(db, async (transaction) => {
    const eventSnapshot = await transaction.get(doc(db, 'events', eventId));
    const current = await transaction.get(reference);
    const event = eventSnapshot.data();
    if (!event || event.status !== 'approved' || event.startsAt.toDate() <= new Date())
      throw new Error('Registration is only open for approved upcoming events.');
    if (current.data()?.status === 'registered')
      throw new Error('You are already registered for this event.');
    transaction.set(reference, {
      eventId,
      organizationId: event.organizationId,
      studentId: profile.id,
      studentName: profile.fullName,
      status: 'registered',
      registeredAt: serverTimestamp(),
      cancelledAt: null,
    });
  });
}
export async function cancelRegistration(id) {
  await runTransaction(db, async (transaction) => {
    const reference = doc(db, 'registrations', id);
    const registration = (await transaction.get(reference)).data();
    if (!registration) throw new Error('Registration not found.');
    const event = (await transaction.get(doc(db, 'events', registration.eventId))).data();
    if (!event || event.startsAt.toDate() <= new Date())
      throw new Error('Registration can only be cancelled before the event starts.');
    transaction.update(reference, { status: 'cancelled', cancelledAt: serverTimestamp() });
  });
}
