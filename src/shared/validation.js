import { asDate } from './dateTime';

const text = (value) => String(value ?? '').trim();
export const isDashboardRole = (role) => ['student', 'officer', 'admin'].includes(role);
export function required(value, label) {
  if (!text(value)) throw new Error(`${label} is required.`);
  if (text(value).length > 2000) throw new Error(`${label} must be at most 2,000 characters.`);
  return text(value);
}

export function validateEvent(values) {
  required(values.title, 'Event title');
  required(values.description, 'Description');
  required(values.organizationId, 'Organization');
  required(values.roomId, 'Room');
  const dateError = eventDateError(values.startsAt, values.endsAt);
  if (dateError) throw new Error(dateError);
  if (
    !Number.isInteger(Number(values.expectedParticipants)) ||
    Number(values.expectedParticipants) <= 0
  )
    throw new Error('Expected participants must be a positive whole number.');
}

export function eventDateError(startsAt, endsAt) {
  if (!startsAt || !endsAt) return 'Enter both a start and an end date and time.';
  const start = asDate(startsAt).getTime();
  const end = asDate(endsAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end))
    return 'Enter valid start and end dates and times.';
  if (end <= start) return 'The end date and time must be after the start.';
  return '';
}

export function validateRoom(values) {
  required(values.name, 'Room name');
  required(values.building, 'Building');
  if (!Number.isInteger(Number(values.capacity)) || Number(values.capacity) <= 0)
    throw new Error('Room capacity must be a positive whole number.');
}

export function organizationValues(values) {
  return {
    name: required(values.name, 'Organization name'),
    acronym: text(values.acronym).toUpperCase(),
    category: text(values.category),
    description: text(values.description),
    adviserName: text(values.adviserName),
    presidentName: text(values.presidentName),
    status: values.status === 'inactive' ? 'inactive' : 'active',
  };
}

export function roomValues(values) {
  validateRoom(values);
  const equipment = Array.isArray(values.equipment)
    ? values.equipment
    : text(values.equipment).split(',').map(text).filter(Boolean);
  return {
    name: text(values.name),
    building: text(values.building),
    capacity: Number(values.capacity),
    roomType: text(values.roomType),
    equipment,
    status: values.status === 'unavailable' ? 'unavailable' : 'available',
  };
}

export function canCreateOrganization(profile) {
  return profile.role === 'admin' || (profile.role === 'officer' && !profile.organizationId);
}
