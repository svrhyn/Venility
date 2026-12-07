import { where } from 'firebase/firestore';
import { db } from '../../firebase/firebase';
import { listManagedRecords, listRecords } from '../../shared/firestore';
import { saveEventRecord, changeEventStatus } from './eventTransactions';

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
