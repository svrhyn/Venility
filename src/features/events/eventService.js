import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../firebase/firebase';
import { listManagedRecords, listRecords, recordsFrom } from '../../shared/firestore';
import {
  saveEventRecord,
  changeEventStatus,
  publishExistingEventHistory,
} from './eventTransactions';

export const listPublicOrganizationEvents = (organizationId) =>
  listRecords(
    'events',
    where('status', '==', 'approved'),
    where('organizationId', '==', organizationId),
  );

export const listEvents = (profile) =>
  profile.role === 'student'
    ? listRecords('events', where('status', '==', 'approved'))
    : listManagedRecords('events', profile);
export const saveEvent = (id, values, profile) => saveEventRecord(db, id, values, profile);
export const setEventStatus = (id, status, profile, note = '') =>
  changeEventStatus(db, id, status, profile.id, note);

export const listEventHistory = () => listRecords('eventHistory');
export const publishEventHistory = (id) => publishExistingEventHistory(db, id);

export const watchApprovedEvents = (receive, fail) =>
  onSnapshot(
    query(collection(db, 'events'), where('status', '==', 'approved')),
    (snapshot) => receive(recordsFrom(snapshot)),
    fail,
  );

export const watchEventHistory = (receive, fail) =>
  onSnapshot(collection(db, 'eventHistory'), (snapshot) => receive(recordsFrom(snapshot)), fail);
