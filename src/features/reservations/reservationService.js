import { collection } from 'firebase/firestore';
import { db } from '../../firebase/firebase';
import { listManagedRecords, managedRecordsQuery, watchRecords } from '../../shared/firestore';
import { changeEventStatus } from '../events/eventTransactions';

export const listReservations = (profile) => listManagedRecords('reservations', profile);
export const reviewReservation = (id, decision, note, profile) =>
  changeEventStatus(db, id, decision, profile.id, note);
export const watchSchedules = (receive, fail) =>
  watchRecords(collection(db, 'roomSchedules'), receive, fail);
export const watchManagedReservations = (profile, receive, fail) =>
  watchRecords(managedRecordsQuery('reservations', profile), receive, fail);
