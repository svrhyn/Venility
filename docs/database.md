# Firestore database design

Seven business collections, a student-facing event history projection, and one internal booking guard collection. IDs connect documents; Firestore does not provide SQL foreign keys. Services and Security Rules enforce the relevant links.

## Business collections

| Collection / ID | Fields |
| --- | --- |
| users / Authentication UID | fullName, email, role, organizationId, createdAt |
| organizations / generated ID | name, acronym, category, description, adviserName, presidentName, status, used, createdBy, createdAt |
| rooms / generated ID | name, building, capacity, roomType, equipment (array), status, used, createdAt |
| events / generated ID | title, description, organizationId, roomId, startsAt, endsAt, expectedParticipants, status, everPublished, createdBy, reviewedBy, reviewNote, createdAt, updatedAt |
| eventHistory / event ID | title, description, startsAt, endsAt, venue, organizer, completedAt |
| reservations / event ID | eventId, organizationId, roomId, startsAt, endsAt, status, requestedBy, reviewedBy, reviewNote, createdAt, optional rejections (ordered `{reason, reviewedBy}` entries) |
| registrations / event ID + `_` + student UID | eventId, organizationId, studentId, studentName, status, registeredAt, cancelledAt |
| attendance / registration ID | eventId, organizationId, studentId, status, recordedBy, recordedAt |

`organizationId` in participation records enables secure organization-scoped queries without joining every student account. `studentName` is a snapshot for displaying participants; officers cannot read unrelated user profiles. Rules check the organization against the referenced event/registration. Production event IDs are generated Firebase IDs, so the `_` separator does not collide with them.

### Example relationships

```text
users/officerUid.organizationId = "orgA"
events/eventA.organizationId = "orgA"
events/eventA.roomId = "roomA"
reservations/eventA.eventId = "eventA"
reservations/eventA.roomId = "roomA"
registrations/eventA_studentUid.eventId = "eventA"
registrations/eventA_studentUid.studentId = "studentUid"
attendance/eventA_studentUid.studentId = "studentUid"
```

Use timestamps for schedules and audit fields, numbers for capacities, and actual null values for unassigned fields. For example, a start input `2030-06-01T09:00` in Manila is stored as `2030-06-01T01:00:00Z`. Server timestamps record creation and updates.

## State transitions

- Event: draft → pending → approved or rejected. A rejected event must be revised and saved as a draft before resubmission. Edits keep the event ID, creator and creation time. Approved events can complete after their end time; nonterminal events can cancel.
- Reservation: saving a draft creates or resets a pending request without acquiring a room lock. Review in either Events or Reservations atomically approves the event and its room slot, or rejects both. Cancelling or editing an approved event releases its slot. The new review notes and ordered rejection history are private to administrators and the managing organization. Legacy rejection notes are copied into that history on the first revision (or next rejection), without rewriting past records in bulk. Drafts with rejection history are retained rather than offered for deletion.
- Registration: registered → cancelled → registered, before the approved event starts. The same ID is reused, so duplicates are prevented.
- Attendance: present/absent; missing means not recorded. Only admins and officers of the event's organization can record attendance for an active registration. The service compares the stored status inside a transaction, and the rules reject same-status updates. The transaction uses the existing registration ID and can read a missing attendance document only within the manager's authorized scope.

`everPublished` is false initially and becomes permanently true on first approval. A previously published event cannot be physically deleted even if edited back to draft. This preserves participant history. Only never-published drafts and their paired reservations can be deleted atomically.

Marking an approved event completed writes its `eventHistory` summary in the same transaction. `completedAt` is the event's terminal `updatedAt`, not its scheduled end. The rules require a matching explicitly completed event and permit only its student-facing fields. Venue and organizer are name snapshots, so history remains usable if a room or organization is later archived. No review notes, reviewer IDs, reservations, or participant data are copied. There is no separate success status: if an event does not take place successfully, do not mark it completed.

After releasing the updated app and rules, an administrator can open **Events → Publish past event history** if completed records predate the new collection. This fills only missing summaries using the original completion timestamps. It is safe to retry after a partial run. Existing events are not modified. Legacy name snapshots use the names available when the backfill runs. No index changes are required.

Rooms and organizations start with `used: false`. Event creation marks its room and organization used in the same transaction; assigning an officer also marks their organization used. Officer-created organizations start used because they immediately have an assigned officer. Rules prohibit changing true back to false. Admins may permanently delete unused records. The Rooms & Facilities archive shortcut has been removed; operational availability remains editable and existing unavailable rooms and historical references remain in place. Organization archiving is unchanged. A record remains used even if all its past drafts are deleted.

## Preventing overlapping reservations

`roomSchedules/{roomId}` is internal infrastructure, not an additional user module:

```text
entries: [{ eventId, startsAt, endsAt }, ...]  // sorted by startsAt
eventIds: [eventId, ...]                      // same order
action: "add" or "remove"
eventId: ID changed by this write
index: position of inserted/removed entry
```

Approval reads the latest reservation, event, room, organization and schedule inside a Firestore transaction. It writes the event, approved reservation and matching lock together. If another admin changed the schedule, Firestore retries with the new version. The conflict condition is `proposedStart < existingEnd && existingStart < proposedEnd`; touching endpoints are allowed, even across dates. Competing proposals stay pending and may be revised or rejected independently. There are no separate standalone reservations in the current model: reservation IDs link to events.

Rules permit only one insertion or removal per schedule write. For an insertion they verify:

1. Existing entries remain byte-for-byte identical and in the same order (`removeAll` comparison).
2. The new interval exactly matches the post-transaction approved reservation for that room.
3. It ends before the next booking starts and starts after the previous booking ends.
4. IDs are unique and match the inserted position.

A removal must preserve all other entries and is allowed only when the booking has expired or its reservation is no longer approved. Reservation cancellation/edit also requires its lock to be removed in the same atomic write.

The bound is eight ongoing or future bookings per room. This existing small-project limit keeps document size and rules evaluation bounded. Expired locks are removed separately before approval; an insertion preserves every other entry, even if another booking expires mid-transaction. Availability uses the live intervals in Philippine time, separate from operational status. Students can read room metadata for event venues, but only admins and officers can read the schedule locks. Where event details are restricted to another organization, the schedule shows a generic reservation label instead of private event details.

Release the updated app and rules together because the older two-step approval client no longer satisfies the rules. Existing pending events with an already approved room reservation can still be published using their existing lock, or revised/rejected to release it. No bulk migration, index change, or additional backend service is required.

## Queries and permissions

| Viewer | Query |
| --- | --- |
| Student or officer | Organization directory where status == active; officers can also get their own assigned organization by ID even when inactive |
| Student | events where status == approved; campus-safe eventHistory summaries |
| Student | registrations / attendance where studentId == own UID |
| Officer | events / reservations / registrations / attendance where organizationId == assigned organization |
| Admin | All records |

Students can directly retrieve their registered event details even if its status later changes, but cannot list arbitrary drafts. Directory details show approved events filtered by organization. Its two equality filters use Firestore's single-field index merging. Events and other management records remain scoped to the officer's assigned organization; an unassigned officer sees no management records until assigned. Officers/admins can view room schedules to inspect availability. Only admins can approve bookings or events.

The organization schema is a campus directory record: names, descriptions, and the existing adviser and president name fields are intended for authenticated campus readers. Firestore returns the entire readable record, including its existing reference metadata. Do not add confidential fields, adviser contact details, or private notes to this collection. User profiles, registrations, attendance and unpublished event records keep their separate access rules. Archiving an organization uses the existing inactive status and preserves the record ID; reactivation is a status update, not a new record or a separate eligibility flag.

The eight-booking concurrency, direct-write forgery, role isolation, publication history, and full participation workflow are covered by emulator tests. Firebase Console administrators bypass client rules and should preserve these invariants when editing data manually.
