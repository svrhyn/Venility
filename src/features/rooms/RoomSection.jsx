import { useAuth } from '../../auth/AuthProvider';
import RecordManager from '../../components/RecordManager';
import RoomForm from './RoomForm';
import RoomDetails from './RoomDetails';
import useLiveRecords from '../../shared/useLiveRecords';
import { watchRooms, createRoom, saveRoom, deleteRoom } from './roomService';

export default function RoomSection() {
  const { profile } = useAuth();
  const records = useLiveRecords(watchRooms);
  return (
    <RecordManager
      title="Rooms & facilities"
      subtitle="View room details and check availability for a specific schedule"
      recordLabel="room"
      records={records}
      create={createRoom}
      save={saveRoom}
      remove={profile.role === 'admin' ? deleteRoom : null}
      editable={profile.role === 'admin'}
      Form={RoomForm}
      Details={RoomDetails}
      statusLabel="Operational status"
      columns={[
        { label: 'Location', render: (room) => room.building },
        { label: 'Capacity', render: (room) => `${room.capacity} people` },
        { label: 'Equipment', render: (room) => room.equipment?.join(', ') || '—' },
      ]}
    />
  );
}
