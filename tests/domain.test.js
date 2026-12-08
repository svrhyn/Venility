import { describe, expect, it } from 'vitest';
import { eventDateError, validateEvent, validateRoom } from '../src/shared/validation.js';
import {
  bookingConflicts,
  intervalsOverlap,
  updateSchedule,
} from '../src/features/reservations/bookingPolicy.js';
import { fromManilaInput, toManilaInput } from '../src/shared/dateTime.js';

describe('event and room validation', () => {
  const event = {
    title: 'Workshop',
    description: 'React basics',
    organizationId: 'org',
    roomId: 'room',
    startsAt: new Date('2030-01-01T01:00Z'),
    endsAt: new Date('2030-01-01T02:00Z'),
    expectedParticipants: 20,
  };
  it('rejects invalid schedules and required fields', () => {
    expect(() => validateEvent({ ...event, endsAt: event.startsAt })).toThrow(/end/i);
    expect(() => validateEvent({ ...event, title: ' ' })).toThrow(/title/i);
    expect(() => validateEvent({ ...event, expectedParticipants: 0 })).toThrow(/participants/i);
    expect(() => validateEvent(event)).not.toThrow();
  });
  it('rejects nonpositive and fractional room capacities', () => {
    expect(() => validateRoom({ name: 'Room', building: 'A', capacity: 0 })).toThrow(/capacity/i);
    expect(() => validateRoom({ name: 'Room', building: 'A', capacity: 1.5 })).toThrow(/capacity/i);
  });
});

describe('booking policy', () => {
  const booking = (eventId, start, end) => ({
    eventId,
    startsAt: new Date(start),
    endsAt: new Date(end),
  });
  const first = booking('a', '2030-01-01T01:00Z', '2030-01-01T02:00Z');
  it('allows touching endpoints but rejects overlapping intervals', () => {
    expect(intervalsOverlap(1, 2, 2, 3)).toBe(false);
    expect(intervalsOverlap(1, 3, 2, 4)).toBe(true);
    expect(() =>
      updateSchedule([first], booking('b', '2030-01-01T01:30Z', '2030-01-01T03:00Z')),
    ).toThrow(/already reserved/i);
    expect(
      updateSchedule([first], booking('b', '2030-01-01T02:00Z', '2030-01-01T03:00Z')),
    ).toHaveLength(2);
  });
  it('replaces an existing event lock and enforces the explicit schedule limit', () => {
    expect(updateSchedule([first], first)).toHaveLength(1);
    const full = Array.from({ length: 8 }, (_, i) =>
      booking(
        String(i),
        `2030-01-${String(i + 1).padStart(2, '0')}T01:00Z`,
        `2030-01-${String(i + 1).padStart(2, '0')}T02:00Z`,
      ),
    );
    expect(() =>
      updateSchedule(full, booking('new', '2030-02-01T01:00Z', '2030-02-01T02:00Z')),
    ).toThrow(/eight/i);
  });
  it('returns every conflict across midnight, excluding the edited event and touching intervals', () => {
    const entries = [
      booking('a', '2030-01-01T12:00Z', '2030-01-01T14:00Z'),
      booking('b', '2030-01-01T14:00Z', '2030-01-01T17:00Z'),
      booking('c', '2030-01-02T02:00Z', '2030-01-02T04:00Z'),
    ];
    const proposed = {
      eventId: 'b',
      startsAt: fromManilaInput('2030-01-01T21:00'),
      endsAt: fromManilaInput('2030-01-02T10:00'),
    };
    expect(bookingConflicts(entries, proposed).map((entry) => entry.eventId)).toEqual(['a']);
    expect(
      bookingConflicts(entries, { ...proposed, endsAt: fromManilaInput('2030-01-02T11:00') }).map(
        (entry) => entry.eventId,
      ),
    ).toEqual(['a', 'c']);
    expect(() => updateSchedule(entries, { ...proposed, endsAt: proposed.startsAt })).toThrow(
      /end/i,
    );
  });
});

it('round-trips Manila date inputs independent of the host timezone', () => {
  const date = fromManilaInput('2030-01-01T09:30');
  expect(date.toISOString()).toBe('2030-01-01T01:30:00.000Z');
  expect(toManilaInput(date)).toBe('2030-01-01T09:30');
});

it.each([
  ['2026-12-08T13:30', '2026-12-08T11:51', false],
  ['2026-12-08T13:30', '2026-12-08T13:30', false],
  ['2026-12-08T13:30', '2026-12-08T15:30', true],
  ['2026-12-08T22:00', '2026-12-09T01:00', true],
  ['', '2026-12-09T01:00', false],
  ['2026-12-08T13:30', '', false],
  ['2026-11-31T13:30', '2026-12-08T15:30', false],
])('validates Manila event range %s to %s', (start, end, valid) => {
  expect(!eventDateError(fromManilaInput(start), fromManilaInput(end))).toBe(valid);
});
