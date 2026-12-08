import { expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import AttendanceSection from '../src/features/attendance/AttendanceSection';

const mocks = vi.hoisted(() => ({ recordAttendance: vi.fn(), watchEvents: vi.fn() }));
vi.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({ profile: { id: 'officer', role: 'officer', organizationId: 'org' } }),
}));
vi.mock('../src/features/attendance/attendanceService', () => ({
  recordAttendance: mocks.recordAttendance,
  listAttendance: async () => [],
}));
vi.mock('../src/features/events/eventService', () => ({
  watchManagedEvents: mocks.watchEvents,
}));
vi.mock('../src/features/registrations/registrationService', () => ({
  listRegistrations: async () => [
    { id: 'event_one', eventId: 'event', studentName: 'First Student', status: 'registered' },
    { id: 'event_two', eventId: 'event', studentName: 'Second Student', status: 'registered' },
  ],
}));

it('locks pending actions, saves one status per row, and retains it on failure', async () => {
  mocks.watchEvents.mockImplementation((_scope, receive) => {
    receive([{ id: 'event', title: 'Workshop', status: 'approved' }]);
    return () => {};
  });
  let finish;
  mocks.recordAttendance
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockRejectedValueOnce({ code: 'unavailable' })
    .mockResolvedValueOnce();
  render(<AttendanceSection />);
  const first = within(await screen.findByRole('row', { name: /First Student/ }));
  const second = within(screen.getByRole('row', { name: /Second Student/ }));
  const present = first.getByRole('button', { name: 'Present' });
  const absent = first.getByRole('button', { name: 'Absent' });
  expect(present).toBeEnabled();
  expect(absent).toBeEnabled();
  fireEvent.click(present);
  expect(present).toBeDisabled();
  expect(absent).toBeDisabled();
  fireEvent.click(absent);
  expect(mocks.recordAttendance).toHaveBeenCalledTimes(1);
  finish();
  expect(await screen.findByRole('status')).toHaveTextContent('recorded as present');
  expect(present).toBeDisabled();
  expect(absent).toBeEnabled();
  fireEvent.click(present);
  expect(mocks.recordAttendance).toHaveBeenCalledTimes(1);
  fireEvent.click(absent);
  expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable');
  expect(first.getByText('present', { exact: true })).toBeInTheDocument();
  expect(present).toBeDisabled();
  expect(absent).toBeEnabled();
  fireEvent.click(absent);
  expect(await screen.findByRole('status')).toHaveTextContent('recorded as absent');
  expect(present).toBeEnabled();
  expect(absent).toBeDisabled();
  expect(second.getByText('not recorded')).toBeInTheDocument();
});

it('sorts eligible event options and keeps a selected event when it completes', async () => {
  let receive;
  mocks.watchEvents.mockImplementation((_scope, callback) => {
    receive = callback;
    return () => {};
  });
  render(<AttendanceSection />);
  const date = (minutes) => new Date(Date.now() + minutes * 60_000);
  const event = (id, status, start, end, updated) => ({
    id,
    title: id,
    status,
    startsAt: date(start),
    endsAt: date(end),
    updatedAt: date(updated),
  });
  const events = [
    event('far', 'approved', 45, 75, -1),
    event('running', 'approved', -10, 10, -1),
    event('near', 'approved', 20, 35, -1),
    event('past', 'completed', -60, -35, -25),
    event('cancelled', 'cancelled', -35, -25, -21),
    event('pending', 'pending', 5, 6, -21),
  ];
  await act(async () => receive(events));
  const dropdown = screen.getByRole('combobox', { name: 'Event' });
  const groups = () =>
    [...dropdown.querySelectorAll('optgroup')].map((group) => [
      group.label,
      [...group.children].map((option) => option.value),
    ]);
  expect(groups()).toEqual([
    ['Approved Events', ['running', 'near', 'far']],
    ['Completed Events', ['past']],
  ]);
  fireEvent.change(dropdown, { target: { value: 'running' } });
  await act(async () =>
    receive(
      events.map((item) =>
        item.id === 'running' ? { ...item, status: 'completed', updatedAt: date(0) } : item,
      ),
    ),
  );
  expect(dropdown).toHaveValue('running');
  expect(groups()).toEqual([
    ['Approved Events', ['near', 'far']],
    ['Completed Events', ['running', 'past']],
  ]);
});
