import { db } from '../../firebase/firebase';
import { listManagedRecords, listRecords } from '../../shared/firestore';
import { approveBooking, rejectBooking } from '../events/eventTransactions';

export const listReservations = (profile) => listManagedRecords('reservations', profile);
export const reviewReservation = (id, decision, note, profile) =>
  decision === 'approved'
    ? approveBooking(db, id, profile.id, note)
    : rejectBooking(db, id, profile.id, note);
export const listSchedules = () => listRecords('roomSchedules');
