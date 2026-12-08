import { asDate } from '../../shared/dateTime';
import { eventDateError } from '../../shared/validation';

export function intervalsOverlap(start, end, otherStart, otherEnd) {
  return Number(start) < Number(otherEnd) && Number(otherStart) < Number(end);
}

export function bookingConflicts(entries, { eventId, startsAt, endsAt }) {
  if (eventDateError(startsAt, endsAt)) return [];
  return entries.filter(
    (entry) =>
      entry.eventId !== eventId &&
      intervalsOverlap(
        asDate(startsAt),
        asDate(endsAt),
        asDate(entry.startsAt),
        asDate(entry.endsAt),
      ),
  );
}

export class BookingConflictError extends Error {
  constructor(room, conflicts) {
    super(
      `${room} is already reserved during that time. Choose another room or adjust the schedule.`,
    );
    this.room = room;
    this.conflicts = conflicts;
  }
}

// Expired locks are removed separately: a rules-validated insertion must preserve every other entry.
export function updateSchedule(entries, booking, room = 'This room') {
  const dateError = eventDateError(booking.startsAt, booking.endsAt);
  if (dateError) throw new Error(dateError);
  const conflicts = bookingConflicts(entries, booking);
  if (conflicts.length) throw new BookingConflictError(room, conflicts);
  const remaining = entries.filter((entry) => entry.eventId !== booking.eventId);
  if (remaining.length >= 8)
    throw new Error(
      'This room already has eight future bookings. Choose another room or wait for a booking to finish.',
    );
  return [...remaining, booking].sort((a, b) => asDate(a.startsAt) - asDate(b.startsAt));
}
