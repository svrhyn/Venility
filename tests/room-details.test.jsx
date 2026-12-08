import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import RoomDetails from '../src/features/rooms/RoomDetails';
import { toManilaInput } from '../src/shared/dateTime';

const mocks = vi.hoisted(() => ({ watch: vi.fn() }));
vi.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({ profile: { role: 'officer', organizationId: 'org' } }),
}));
vi.mock('../src/features/events/eventService', () => ({
  watchApprovedEvents: (receive) => {
    receive([]);
    return () => {};
  },
  watchManagedEvents: (_scope, receive) => {
    receive([]);
    return () => {};
  },
}));
vi.mock('../src/features/reservations/reservationService', () => ({ watchSchedules: mocks.watch }));

it('separates operational status from live schedule conflicts and does not expose private titles', async () => {
  let receive;
  mocks.watch.mockImplementation((callback) => {
    receive = callback;
    return () => {};
  });
  const at = (minutes) => new Date(Date.now() + minutes * 60_000);
  const room = {
    id: 'room',
    name: 'Room 12',
    building: 'South Hall',
    capacity: 25,
    status: 'available',
  };
  const close = vi.fn();
  const { rerender } = render(<RoomDetails record={room} onClose={close} />);
  await act(async () =>
    receive([
      { id: room.id, entries: [{ eventId: 'private', startsAt: at(90), endsAt: at(180) }] },
    ]),
  );
  expect(screen.getByText('Current availability:').parentElement).toHaveTextContent('Available');
  fireEvent.change(screen.getByLabelText('Proposed start (Philippine time)'), {
    target: { value: toManilaInput(at(120)) },
  });
  fireEvent.change(screen.getByLabelText('Proposed end (Philippine time)'), {
    target: { value: toManilaInput(at(210)) },
  });
  expect(screen.getByRole('status')).toHaveTextContent('Unavailable — conflicting reservation');
  expect(screen.getAllByText('Reserved event')).toHaveLength(2);

  await act(async () => receive([]));
  expect(screen.getByRole('status')).toHaveTextContent('Available');
  expect(screen.queryByText('Reserved event')).not.toBeInTheDocument();
  rerender(<RoomDetails record={{ ...room, status: 'unavailable' }} onClose={close} />);
  expect(screen.getByRole('status')).toHaveTextContent('Unavailable — operational restriction');
});
