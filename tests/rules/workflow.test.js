// Runs only against demo-venility in the local Firestore emulator.
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, afterAll, expect, it, vi } from 'vitest';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import {
  doc,
  setDoc,
  updateDoc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  writeBatch,
  Timestamp,
  serverTimestamp,
  deleteDoc,
} from 'firebase/firestore';
import {
  approveBooking,
  changeEventStatus,
  publishExistingEventHistory,
  saveEventRecord,
} from '../../src/features/events/eventTransactions.js';
import { recordAttendance } from '../../src/features/attendance/attendanceService.js';

vi.mock('../../src/firebase/firebase.js', () => ({ db: null }));

let environment;
const time = (hour) =>
  Timestamp.fromDate(new Date(`2030-01-01T${String(hour).padStart(2, '0')}:00:00Z`));
const profile = (id, role, organizationId = null) => ({
  id,
  fullName: id,
  email: `${id}@example.com`,
  role,
  organizationId,
  createdAt: Timestamp.now(),
});
const event = (id, startsAt = time(1), endsAt = time(2), organizationId = 'org') => ({
  title: id,
  description: 'Workshop',
  organizationId,
  roomId: 'room',
  startsAt,
  endsAt,
  expectedParticipants: 10,
  status: 'pending',
  everPublished: false,
  createdBy: 'officer',
  reviewedBy: null,
  reviewNote: '',
  createdAt: Timestamp.now(),
  updatedAt: Timestamp.now(),
});
const reservation = (id, data) => ({
  eventId: id,
  organizationId: data.organizationId,
  roomId: data.roomId,
  startsAt: data.startsAt,
  endsAt: data.endsAt,
  status: 'pending',
  requestedBy: 'officer',
  reviewedBy: null,
  reviewNote: '',
  createdAt: Timestamp.now(),
});
const dbFor = (uid) =>
  environment.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore();

beforeAll(async () => {
  environment = await initializeTestEnvironment({
    projectId: 'demo-venility',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
}, 30000);
beforeEach(async () => {
  await environment.clearFirestore();
  await environment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const seed = [
      ['users/admin', profile('admin', 'admin')],
      ['users/officer', profile('officer', 'officer', 'org')],
      ['users/outsider', profile('outsider', 'officer', 'other')],
      ['users/student', profile('student', 'student')],
      ['users/student2', profile('student2', 'student')],
      ['users/newOfficer', profile('newOfficer', 'officer')],
      [
        'organizations/org',
        {
          name: 'Computing',
          acronym: 'CSS',
          category: 'Academic',
          description: '',
          adviserName: '',
          presidentName: '',
          status: 'active',
          used: true,
          createdBy: 'admin',
          createdAt: Timestamp.now(),
        },
      ],
      [
        'rooms/room',
        {
          name: 'Lab',
          building: 'A',
          capacity: 40,
          roomType: 'Lab',
          equipment: [],
          status: 'available',
          used: true,
          createdAt: Timestamp.now(),
        },
      ],
    ];
    for (const [path, value] of seed) {
      const { id, ...stored } = value;
      await setDoc(doc(db, path), stored);
    }
    for (const [id, start, end] of [
      ['eventA', 1, 2],
      ['eventB', 1, 3],
      ['eventC', 2, 3],
    ]) {
      const data = event(id, time(start), time(end));
      await setDoc(doc(db, 'events', id), data);
      await setDoc(doc(db, 'reservations', id), reservation(id, data));
    }
  });
});
afterAll(async () => environment?.cleanup());

it('rejects self-promotion, profile reassignment, password fields, and cross-student reads', async () => {
  const db = dbFor('student');
  await assertFails(updateDoc(doc(db, 'users/student'), { role: 'admin' }));
  await assertFails(updateDoc(doc(db, 'users/student'), { organizationId: 'org' }));
  await assertFails(getDoc(doc(db, 'users/student2')));
  await assertFails(updateDoc(doc(db, 'users/student'), { password: 'not-a-profile-field' }));
  await assertFails(
    updateDoc(doc(dbFor('admin'), 'users/student'), { password: 'not-a-profile-field' }),
  );
  await assertSucceeds(updateDoc(doc(db, 'users/student'), { fullName: 'New Name' }));
});

it('keeps inactive organizations private and exposes the same ID after reactivation', async () => {
  const admin = dbFor('admin');
  const student = dbFor('student');
  const officer = dbFor('officer');
  const outsider = dbFor('outsider');
  const org = doc(admin, 'organizations/org');
  const stored = (await getDoc(org)).data();
  await assertSucceeds(
    setDoc(doc(admin, 'organizations/new'), {
      ...stored,
      status: 'inactive',
      used: false,
      createdAt: serverTimestamp(),
    }),
  );
  const activeDirectory = (db) =>
    query(collection(db, 'organizations'), where('status', '==', 'active'));
  const directoryIds = async (db) =>
    (await assertSucceeds(getDocs(activeDirectory(db)))).docs.map((item) => item.id);
  expect(await directoryIds(student)).toEqual(['org']);
  await assertFails(getDoc(doc(student, 'organizations/new')));
  await assertFails(getDocs(collection(student, 'organizations')));
  await assertFails(getDocs(activeDirectory(environment.unauthenticatedContext().firestore())));
  await assertFails(updateDoc(doc(officer, 'organizations/new'), { status: 'active' }));
  await assertSucceeds(updateDoc(doc(admin, 'organizations/new'), { status: 'active' }));
  expect(await directoryIds(student)).toEqual(['new', 'org']);
  expect(await directoryIds(officer)).toEqual(['new', 'org']);
  await assertSucceeds(updateDoc(org, { status: 'inactive' }));
  await assertSucceeds(getDoc(doc(officer, 'organizations/org')));
  await assertFails(getDoc(doc(outsider, 'organizations/org')));
  expect(await directoryIds(student)).toEqual(['new']);
  await assertFails(updateDoc(doc(student, 'organizations/new'), { status: 'inactive' }));
  await assertFails(updateDoc(doc(officer, 'users/officer'), { organizationId: 'new' }));
  await assertSucceeds(updateDoc(doc(officer, 'organizations/org'), { status: 'active' }));
  expect(await directoryIds(student)).toEqual(['new', 'org']);
});

it('allows directory event queries without exposing another organization’s drafts', async () => {
  const admin = dbFor('admin');
  await approveBooking(admin, 'eventA', 'admin', '');
  for (const uid of ['student', 'outsider']) {
    const db = dbFor(uid);
    const events = collection(db, 'events');
    await assertFails(getDocs(query(events, where('organizationId', '==', 'org'))));
    const published = await assertSucceeds(
      getDocs(
        query(events, where('status', '==', 'approved'), where('organizationId', '==', 'org')),
      ),
    );
    expect(published.docs.map((item) => item.id)).toEqual(['eventA']);
  }
});
it('allows one-time organization creation only with the matching profile update', async () => {
  const db = dbFor('newOfficer');
  const organization = {
    name: 'New Org',
    acronym: 'NEW',
    category: '',
    description: '',
    adviserName: '',
    presidentName: '',
    status: 'active',
    used: true,
    createdBy: 'newOfficer',
    createdAt: serverTimestamp(),
  };
  await assertFails(setDoc(doc(db, 'organizations/new'), organization));
  const batch = writeBatch(db);
  batch.set(doc(db, 'organizations/new'), organization);
  batch.update(doc(db, 'users/newOfficer'), { organizationId: 'new' });
  await assertSucceeds(batch.commit());
  await assertFails(updateDoc(doc(db, 'users/newOfficer'), { organizationId: 'org' }));
});
it('serializes competing approvals and permits adjacent bookings', async () => {
  const db = dbFor('admin');
  const results = await Promise.allSettled([
    approveBooking(db, 'eventA', 'admin', ''),
    approveBooking(db, 'eventB', 'admin', ''),
  ]);
  expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
  const rejected = results.find((result) => result.status === 'rejected');
  expect(rejected.reason).toMatchObject({
    room: 'Lab',
    conflicts: [expect.objectContaining({ title: expect.stringMatching(/^event[AB]$/) })],
  });
  const loser = results[0].status === 'rejected' ? 'eventA' : 'eventB';
  const winner = loser === 'eventA' ? 'eventB' : 'eventA';
  expect((await getDoc(doc(db, 'events', loser))).data().status).toBe('pending');
  expect((await getDoc(doc(db, 'reservations', winner))).data().status).toBe('approved');
  expect((await getDoc(doc(db, 'events', winner))).data().status).toBe('approved');
  expect((await getDoc(doc(db, 'roomSchedules/room'))).data().entries).toHaveLength(1);
});
it('permits adjacent bookings and rejects forged approvals or missing guards', async () => {
  const db = dbFor('admin');
  await assertSucceeds(approveBooking(db, 'eventA', 'admin', ''));
  await assertSucceeds(approveBooking(db, 'eventC', 'admin', ''));
  await assertFails(
    updateDoc(doc(db, 'reservations/eventB'), { status: 'approved', reviewedBy: 'admin' }),
  );
  await assertFails(
    updateDoc(doc(dbFor('officer'), 'reservations/eventB'), {
      status: 'approved',
      reviewedBy: 'officer',
    }),
  );
  await assertFails(updateDoc(doc(db, 'roomSchedules/room'), { entries: [] }));
});
it('requires atomic publishing and room confirmation, and releases the slot on cancellation', async () => {
  const db = dbFor('admin');
  await assertFails(
    updateDoc(doc(db, 'events/eventA'), {
      status: 'approved',
      updatedAt: serverTimestamp(),
      everPublished: true,
      reviewedBy: 'admin',
    }),
  );
  await assertSucceeds(changeEventStatus(db, 'eventA', 'approved', 'admin', ''));
  expect((await getDoc(doc(db, 'reservations/eventA'))).data().status).toBe('approved');
  await assertSucceeds(changeEventStatus(dbFor('officer'), 'eventA', 'cancelled', 'officer', ''));
  expect((await getDoc(doc(db, 'reservations/eventA'))).data().status).toBe('cancelled');
  expect((await getDoc(doc(db, 'roomSchedules/room'))).data().entries).toHaveLength(0);
  await assertSucceeds(approveBooking(db, 'eventB', 'admin', ''));
});
it('resets approved schedules and releases their locks on edit', async () => {
  const db = dbFor('admin');
  await approveBooking(db, 'eventA', 'admin', '');
  await saveEventRecord(
    dbFor('officer'),
    'eventA',
    { ...event('Edited', time(4), time(5)), status: 'draft' },
    profile('officer', 'officer', 'org'),
  );
  expect((await getDoc(doc(db, 'events/eventA'))).data().status).toBe('draft');
  expect((await getDoc(doc(db, 'reservations/eventA'))).data().status).toBe('pending');
  expect((await getDoc(doc(db, 'roomSchedules/room'))).data().entries).toHaveLength(0);
});
it('supports the full role workflow and rejects duplicate/forged participant records', async () => {
  const adminDb = dbFor('admin');
  await approveBooking(adminDb, 'eventA', 'admin', '');
  const db = dbFor('student');
  const registration = {
    eventId: 'eventA',
    organizationId: 'org',
    studentId: 'student',
    studentName: 'student',
    status: 'registered',
    registeredAt: serverTimestamp(),
    cancelledAt: null,
  };
  await assertFails(setDoc(doc(db, 'registrations/forged'), registration));
  await assertSucceeds(setDoc(doc(db, 'registrations/eventA_student'), registration));
  await assertFails(setDoc(doc(db, 'registrations/eventA_student'), registration));
  await assertSucceeds(
    updateDoc(doc(db, 'registrations/eventA_student'), {
      status: 'cancelled',
      cancelledAt: serverTimestamp(),
    }),
  );
  await assertSucceeds(
    updateDoc(doc(db, 'registrations/eventA_student'), {
      status: 'registered',
      registeredAt: serverTimestamp(),
      cancelledAt: null,
    }),
  );
  const attendance = {
    eventId: 'eventA',
    organizationId: 'org',
    studentId: 'student',
    status: 'present',
    recordedBy: 'officer',
    recordedAt: serverTimestamp(),
  };
  await assertFails(setDoc(doc(dbFor('outsider'), 'attendance/eventA_student'), attendance));
  await assertFails(
    setDoc(doc(db, 'attendance/eventA_student'), { ...attendance, recordedBy: 'student' }),
  );
  const officer = dbFor('officer');
  const attendanceRef = doc(officer, 'attendance/eventA_student');
  const mark = (status) =>
    recordAttendance({ ...registration, id: attendanceRef.id }, status, { id: 'officer' }, officer);
  await assertSucceeds(Promise.all([mark('present'), mark('present')]));
  const saved = (await getDoc(attendanceRef)).data();
  expect(saved.status).toBe('present');
  await assertFails(setDoc(attendanceRef, attendance));
  await assertSucceeds(mark('present'));
  expect((await getDoc(attendanceRef)).data().recordedAt).toEqual(saved.recordedAt);
  await assertSucceeds(mark('absent'));
  expect((await getDoc(doc(dbFor('student'), 'attendance/eventA_student'))).data().status).toBe(
    'absent',
  );
  await assertSucceeds(mark('present'));
  const records = await getDocs(
    query(collection(officer, 'attendance'), where('organizationId', '==', 'org')),
  );
  expect(records.docs.map((entry) => [entry.id, entry.data().status])).toEqual([
    [attendanceRef.id, 'present'],
  ]);
  await assertSucceeds(
    getDocs(query(collection(db, 'registrations'), where('studentId', '==', 'student'))),
  );
  await assertSucceeds(
    getDocs(
      query(collection(dbFor('officer'), 'registrations'), where('organizationId', '==', 'org')),
    ),
  );
  await assertFails(getDocs(collection(db, 'registrations')));
});

it('publishes only safe summaries for approved events explicitly completed after their end', async () => {
  const ended = Timestamp.fromMillis(Date.now() - 60_000);
  const started = Timestamp.fromMillis(Date.now() - 120_000);
  await environment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const [id, status] of [
      ['ended', 'approved'],
      ['legacy', 'completed'],
      ['cancelled', 'cancelled'],
    ]) {
      const data = {
        ...event(id, started, ended),
        status,
        everPublished: true,
        reviewNote: 'Internal decision',
      };
      await setDoc(doc(db, 'events', id), data);
      await setDoc(doc(db, 'reservations', id), { ...reservation(id, data), status: 'approved' });
    }
  });
  const officer = dbFor('officer');
  const student = dbFor('student');
  await assertFails(
    updateDoc(doc(officer, 'events/ended'), { status: 'completed', updatedAt: serverTimestamp() }),
  );
  await assertFails(changeEventStatus(dbFor('outsider'), 'ended', 'completed', 'outsider'));
  await assertSucceeds(changeEventStatus(officer, 'ended', 'completed', 'officer'));
  const completed = await assertSucceeds(getDoc(doc(student, 'eventHistory/ended')));
  expect(completed.data()).toEqual({
    title: 'ended',
    description: 'Workshop',
    startsAt: started,
    endsAt: ended,
    venue: 'Lab',
    organizer: 'Computing',
    completedAt: expect.any(Timestamp),
  });
  await assertFails(getDoc(doc(student, 'events/ended')));
  await assertFails(getDoc(doc(student, 'reservations/ended')));
  await assertFails(
    getDoc(doc(environment.unauthenticatedContext().firestore(), 'eventHistory/ended')),
  );
  await assertFails(setDoc(doc(student, 'eventHistory/legacy'), completed.data()));
  await assertFails(setDoc(doc(dbFor('admin'), 'eventHistory/cancelled'), completed.data()));
  await assertFails(publishExistingEventHistory(officer, 'legacy'));
  await assertSucceeds(publishExistingEventHistory(dbFor('admin'), 'legacy'));
  await assertSucceeds(publishExistingEventHistory(dbFor('admin'), 'legacy'));
  const history = await assertSucceeds(getDocs(collection(student, 'eventHistory')));
  expect(history.docs.map((item) => item.id)).toEqual(['ended', 'legacy']);
});

it('creates a real draft with its reservation and supports role-safe event queries', async () => {
  const officerDb = dbFor('officer');
  const id = await saveEventRecord(
    officerDb,
    null,
    event('New draft', time(5), time(6)),
    profile('officer', 'officer', 'org'),
  );
  expect((await getDoc(doc(officerDb, 'reservations', id))).data().status).toBe('pending');
  await changeEventStatus(officerDb, id, 'pending', 'officer');
  await assertSucceeds(
    getDocs(query(collection(officerDb, 'events'), where('organizationId', '==', 'org'))),
  );
  await assertSucceeds(
    getDocs(query(collection(dbFor('student'), 'events'), where('status', '==', 'approved'))),
  );
  await assertFails(getDoc(doc(dbFor('outsider'), 'events', id)));
});

it('supports all eight future locks without exceeding rule evaluation limits', async () => {
  await environment.withSecurityRulesDisabled(async (context) => {
    for (let i = 0; i < 8; i++) {
      const id = `capacity${i}`;
      const data = event(id, time(i * 2), time(i * 2 + 1));
      await setDoc(doc(context.firestore(), 'events', id), data);
      await setDoc(doc(context.firestore(), 'reservations', id), reservation(id, data));
    }
  });
  for (let i = 0; i < 8; i++)
    await assertSucceeds(approveBooking(dbFor('admin'), `capacity${i}`, 'admin', ''));
  expect((await getDoc(doc(dbFor('admin'), 'roomSchedules/room'))).data().entries).toHaveLength(8);
  await assertSucceeds(
    changeEventStatus(dbFor('officer'), 'capacity3', 'cancelled', 'officer', ''),
  );
  expect((await getDoc(doc(dbFor('admin'), 'roomSchedules/room'))).data().entries).toHaveLength(7);
});

it('lets an admin assign roles but rejects student registration on a pending event', async () => {
  await assertSucceeds(
    updateDoc(doc(dbFor('admin'), 'users/student2'), { role: 'officer', organizationId: 'org' }),
  );
  await assertFails(
    setDoc(doc(dbFor('student'), 'registrations/eventA_student'), {
      eventId: 'eventA',
      organizationId: 'org',
      studentId: 'student',
      studentName: 'Student',
      status: 'registered',
      registeredAt: serverTimestamp(),
      cancelledAt: null,
    }),
  );
});

it('preserves publication history when a published event is edited back to draft', async () => {
  const db = dbFor('admin');
  await approveBooking(db, 'eventA', 'admin', '');
  await saveEventRecord(
    dbFor('officer'),
    'eventA',
    event('Edited', time(4), time(5)),
    profile('officer', 'officer', 'org'),
  );
  expect((await getDoc(doc(db, 'events/eventA'))).data().everPublished).toBe(true);
  const batch = writeBatch(db);
  batch.delete(doc(db, 'events/eventA'));
  batch.delete(doc(db, 'reservations/eventA'));
  await assertFails(batch.commit());
  await assertFails(
    updateDoc(doc(db, 'events/eventA'), { everPublished: false, updatedAt: serverTimestamp() }),
  );
});

it('blocks proposals and approvals for an inactive organization', async () => {
  const db = dbFor('admin');
  await updateDoc(doc(db, 'organizations/org'), { status: 'inactive' });
  await expect(approveBooking(db, 'eventA', 'admin', '')).rejects.toThrow(/reactivate/i);
  await expect(changeEventStatus(db, 'eventC', 'approved', 'admin', '')).rejects.toThrow(
    /reactivate/i,
  );
  await assertFails(
    updateDoc(doc(db, 'events/eventC'), {
      status: 'approved',
      updatedAt: serverTimestamp(),
      everPublished: true,
      reviewedBy: 'admin',
    }),
  );
  expect((await getDoc(doc(db, 'events/eventC'))).data().status).toBe('pending');
});

it('only allows a profile email to match the authenticated email', async () => {
  await assertFails(
    updateDoc(doc(dbFor('student'), 'users/student'), { email: 'forged@example.com' }),
  );
  await environment.withSecurityRulesDisabled((context) =>
    updateDoc(doc(context.firestore(), 'users/student'), { email: 'old@example.com' }),
  );
  await assertSucceeds(
    updateDoc(doc(dbFor('student'), 'users/student'), { email: 'student@example.com' }),
  );
});

it('deletes unused rooms but preserves rooms already referenced by events', async () => {
  const db = dbFor('admin');
  const room = {
    name: 'Unused',
    building: 'B',
    capacity: 20,
    roomType: '',
    equipment: [],
    status: 'available',
    used: false,
    createdAt: serverTimestamp(),
  };
  await assertSucceeds(setDoc(doc(db, 'rooms/unused'), room));
  await assertSucceeds(deleteDoc(doc(db, 'rooms/unused')));
  await assertFails(deleteDoc(doc(db, 'rooms/room')));
  await assertFails(updateDoc(doc(db, 'rooms/room'), { used: false }));
});

it('can cancel a booking even if room capacity was reduced after approval', async () => {
  const db = dbFor('admin');
  await approveBooking(db, 'eventA', 'admin', '');
  await updateDoc(doc(db, 'rooms/room'), { capacity: 5 });
  await assertSucceeds(changeEventStatus(dbFor('officer'), 'eventA', 'cancelled', 'officer', ''));
});

it('approves a third event inserted between two existing bookings', async () => {
  const db = dbFor('admin');
  await environment.withSecurityRulesDisabled(async (context) => {
    for (const [id, start, end] of [
      ['first', 1, 2],
      ['second', 5, 6],
      ['third', 3, 4],
    ]) {
      const data = event(id, time(start), time(end));
      await setDoc(doc(context.firestore(), 'events', id), data);
      await setDoc(doc(context.firestore(), 'reservations', id), reservation(id, data));
    }
  });
  for (const id of ['first', 'second', 'third']) {
    await approveBooking(db, id, 'admin', '');
  }
  expect((await getDoc(doc(db, 'roomSchedules/room'))).data().eventIds).toEqual([
    'first',
    'third',
    'second',
  ]);
});

it('approves a third reservation after two earlier bookings have expired', async () => {
  const db = dbFor('admin');
  await environment.withSecurityRulesDisabled(async (context) => {
    const entries = [];
    for (const [id, hoursAgo] of [
      ['expiredFirst', 4],
      ['expiredSecond', 2],
    ]) {
      const startsAt = Timestamp.fromMillis(Date.now() - hoursAgo * 3600000);
      const endsAt = Timestamp.fromMillis(startsAt.toMillis() + 3600000);
      const data = { ...event(id, startsAt, endsAt), status: 'completed', everPublished: true };
      await setDoc(doc(context.firestore(), 'events', id), data);
      await setDoc(doc(context.firestore(), 'reservations', id), {
        ...reservation(id, data),
        status: 'approved',
        reviewedBy: 'admin',
      });
      entries.push({ eventId: id, startsAt, endsAt });
    }
    await setDoc(doc(context.firestore(), 'roomSchedules/room'), {
      entries,
      eventIds: entries.map((entry) => entry.eventId),
      action: 'add',
      eventId: 'expiredSecond',
      index: 1,
    });
  });
  await approveBooking(db, 'eventA', 'admin', '');
  expect((await getDoc(doc(db, 'roomSchedules/room'))).data().eventIds).toEqual(['eventA']);
});

it('keeps proposals nonexclusive and rejection history private across revisions of the same event', async () => {
  const admin = dbFor('admin');
  const officer = dbFor('officer');
  const officerProfile = profile('officer', 'officer', 'org');
  await approveBooking(admin, 'eventA', 'admin', 'Private approval note');
  const first = await saveEventRecord(officer, null, event('Competing draft'), officerProfile);
  const second = await saveEventRecord(officer, null, event('Second draft'), officerProfile);
  await expect(changeEventStatus(officer, first, 'pending', 'officer')).resolves.toMatchObject({
    room: 'Lab',
    conflicts: [expect.objectContaining({ eventId: 'eventA' })],
  });
  await assertSucceeds(changeEventStatus(officer, second, 'pending', 'officer'));
  await expect(approveBooking(admin, first, 'admin')).rejects.toThrow(/already reserved/i);
  await assertFails(approveBooking(officer, 'eventC', 'officer'));
  await assertFails(getDoc(doc(dbFor('student'), 'roomSchedules/room')));
  await assertFails(updateDoc(doc(officer, 'rooms/room'), { name: 'Not allowed' }));
  await assertFails(getDoc(doc(dbFor('student'), 'events', first)));
  expect((await getDoc(doc(dbFor('student'), 'events/eventA'))).data().reviewNote).toBe('');

  const original = (await getDoc(doc(officer, 'events', first))).data();
  await assertSucceeds(changeEventStatus(admin, first, 'rejected', 'admin', 'Revise the schedule'));
  await expect(changeEventStatus(officer, first, 'pending', 'officer')).rejects.toThrow(
    /save your revisions/i,
  );
  await assertFails(
    saveEventRecord(dbFor('outsider'), first, event('Outside edit'), officerProfile),
  );
  await expect(
    saveEventRecord(officer, first, event('First revision', time(2), time(3)), officerProfile),
  ).resolves.toBe(first);
  await assertSucceeds(changeEventStatus(officer, first, 'pending', 'officer'));
  await assertSucceeds(changeEventStatus(admin, first, 'rejected', 'admin', 'Revise the title'));
  await saveEventRecord(officer, first, event('Second revision', time(2), time(3)), officerProfile);
  await assertFails(updateDoc(doc(officer, 'reservations', first), { rejections: [] }));
  await assertSucceeds(changeEventStatus(officer, first, 'pending', 'officer'));
  await assertSucceeds(approveBooking(admin, first, 'admin'));
  const reviewed = (await getDoc(doc(officer, 'reservations', first))).data();
  expect(reviewed.rejections.map((review) => review.reason)).toEqual([
    'Revise the schedule',
    'Revise the title',
  ]);
  expect((await getDoc(doc(officer, 'events', first))).data()).toMatchObject({
    createdAt: original.createdAt,
    createdBy: original.createdBy,
    status: 'approved',
  });
  await assertFails(getDoc(doc(dbFor('student'), 'reservations', first)));
});

it('reuses a legacy approved lock and retains a legacy rejection on revision', async () => {
  const admin = dbFor('admin');
  const officer = dbFor('officer');
  await environment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const entry = { eventId: 'eventA', startsAt: time(1), endsAt: time(2) };
    await updateDoc(doc(db, 'reservations/eventA'), { status: 'approved', reviewedBy: 'admin' });
    await setDoc(doc(db, 'roomSchedules/room'), {
      entries: [entry],
      eventIds: ['eventA'],
      action: 'add',
      eventId: 'eventA',
      index: 0,
    });
    await updateDoc(doc(db, 'events/eventC'), {
      status: 'rejected',
      reviewNote: 'Legacy reason',
      reviewedBy: 'admin',
    });
    await updateDoc(doc(db, 'reservations/eventC'), {
      status: 'rejected',
      reviewNote: 'Legacy reason',
    });
  });
  await assertSucceeds(approveBooking(admin, 'eventA', 'admin'));
  expect((await getDoc(doc(admin, 'roomSchedules/room'))).data().eventIds).toEqual(['eventA']);
  await assertSucceeds(
    saveEventRecord(
      officer,
      'eventC',
      event('Revised legacy event', time(2), time(3)),
      profile('officer', 'officer', 'org'),
    ),
  );
  expect((await getDoc(doc(officer, 'reservations/eventC'))).data().rejections).toEqual([
    { reason: 'Legacy reason', reviewedBy: 'admin' },
  ]);
});
