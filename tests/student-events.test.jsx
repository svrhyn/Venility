import { expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import StudentEventSection from '../src/features/events/StudentEventSection';

const feeds = vi.hoisted(() => ({}));
vi.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({ profile: { id: 'student', role: 'student' } }),
}));
vi.mock('../src/features/events/eventService', () => ({
  watchApprovedEvents: (receive, fail) => {
    feeds.approved = receive;
    feeds.approvedError = fail;
    return () => {};
  },
  watchEventHistory: (receive) => {
    feeds.history = receive;
    return () => {};
  },
}));
vi.mock('../src/features/rooms/roomService', () => ({
  listRooms: async () => [{ id: 'room', name: 'Lab' }],
}));
vi.mock('../src/features/organizations/useOrganizations', () => ({
  default: () => ({ data: [{ id: 'org', name: 'Computing' }] }),
}));
vi.mock('../src/features/registrations/registrationService', () => ({
  listRegistrations: async () => [],
  registerForEvent: vi.fn(),
}));

it('orders current and completed events separately and handles live changes and errors', async () => {
  const at = (minutes) => new Date(Date.now() + minutes * 60_000);
  const approved = (title, start, end) => ({
    id: title,
    title,
    startsAt: at(start),
    endsAt: at(end),
    roomId: 'room',
    organizationId: 'org',
    status: 'approved',
    reviewNote: 'Internal notes',
  });
  const completed = (title, when) => ({
    id: title,
    title,
    startsAt: at(-240),
    endsAt: at(-180),
    venue: 'Lab',
    organizer: 'Computing',
    completedAt: at(when),
  });
  render(<StudentEventSection />);
  const current = within(screen.getByRole('region', { name: 'Current Events' }));
  const past = within(screen.getByRole('region', { name: 'Completed Events' }));
  expect(screen.queryByRole('region', { name: 'Cancelled Events' })).not.toBeInTheDocument();
  expect(current.getByText(/loading/i)).toBeInTheDocument();

  const newHistory = completed('Latest completed', -15);
  await act(async () => {
    feeds.approved([
      approved('Later', 60, 90),
      approved('Ongoing', -10, 20),
      approved('Ended without completion', -60, -30),
    ]);
    feeds.history([completed('Older completed', -60), newHistory]);
  });
  const titles = (section) =>
    section.getAllByRole('heading', { level: 3 }).map((item) => item.textContent);
  expect(titles(current)).toEqual(['Ongoing', 'Later']);
  expect(titles(past)).toEqual(['Latest completed', 'Older completed']);
  expect(past.getAllByText('Lab')).toHaveLength(2);
  expect(screen.queryByText(/internal notes/i)).not.toBeInTheDocument();
  expect(screen.queryByText('Ended without completion')).not.toBeInTheDocument();

  await act(async () => feeds.history([newHistory, completed('Ongoing', 0)]));
  expect(titles(current)).toEqual(['Later']);
  expect(titles(past)).toEqual(['Ongoing', 'Latest completed']);
  await act(async () => feeds.approved([]));
  expect(current.getByText('No current events found.')).toBeInTheDocument();
  await act(async () => feeds.approvedError({ code: 'unavailable' }));
  expect(current.getByRole('alert')).toHaveTextContent('Could not load current events');
  expect(titles(past)).toEqual(['Ongoing', 'Latest completed']);
});
