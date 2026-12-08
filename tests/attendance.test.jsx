import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import AttendanceSection from '../src/features/attendance/AttendanceSection';

const mocks = vi.hoisted(() => ({ recordAttendance: vi.fn() }));
vi.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({ profile: { id: 'officer', role: 'officer', organizationId: 'org' } }),
}));
vi.mock('../src/features/attendance/attendanceService', () => ({
  recordAttendance: mocks.recordAttendance,
  listAttendance: async () => [],
}));
vi.mock('../src/features/events/eventService', () => ({
  listEvents: async () => [{ id: 'event', title: 'Workshop' }],
}));
vi.mock('../src/features/registrations/registrationService', () => ({
  listRegistrations: async () => [
    { id: 'event_one', eventId: 'event', studentName: 'First Student', status: 'registered' },
    { id: 'event_two', eventId: 'event', studentName: 'Second Student', status: 'registered' },
  ],
}));

it('locks pending actions, saves one status per row, and retains it on failure', async () => {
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
