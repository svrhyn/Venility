import { useState } from 'react';
import DashboardLayout from '../components/DashboardLayout';
import OverviewSection from '../components/OverviewSection';
import EventSection from '../features/events/EventSection';
import StudentEventSection from '../features/events/StudentEventSection';
import OrganizationSection from '../features/organizations/OrganizationSection';
import RoomSection from '../features/rooms/RoomSection';
import ReservationSection from '../features/reservations/ReservationSection';
import RegistrationSection from '../features/registrations/RegistrationSection';
import AttendanceSection from '../features/attendance/AttendanceSection';
import UserManagementSection from '../features/users/UserManagementSection';
import ProfileSection from '../features/users/ProfileSection';

export default function RoleDashboard({ role }) {
  const [selected, setSelected] = useState('Overview');
  const sections =
    role === 'student'
      ? ['Overview', 'Events', 'Organizations', 'My registrations', 'My profile']
      : [
          'Overview',
          'Rooms & facilities',
          'Reservations',
          'Events',
          'Organizations',
          'Participants & attendance',
          ...(role === 'admin' ? ['Users & permissions'] : []),
          'My profile',
        ];
  const content = {
    Overview: <OverviewSection onSelect={setSelected} />,
    Events: role === 'student' ? <StudentEventSection /> : <EventSection />,
    Organizations: <OrganizationSection />,
    'Rooms & facilities': <RoomSection />,
    Reservations: <ReservationSection />,
    'My registrations': <RegistrationSection />,
    'Participants & attendance': <AttendanceSection />,
    'Users & permissions': <UserManagementSection />,
    'My profile': <ProfileSection />,
  };
  return (
    <DashboardLayout sections={sections} selected={selected} onSelect={setSelected}>
      {content[selected]}
    </DashboardLayout>
  );
}
