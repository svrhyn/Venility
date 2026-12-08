import { useEffect, useState } from 'react';
import { asDate } from '../../shared/dateTime';

export default function useEventClock(events) {
  const [clockTick, updateClock] = useState(0);
  const now = Date.now();
  const nextBoundary = events
    .filter((event) => event.status === 'approved' || event.status === 'pending')
    .flatMap((event) => [asDate(event.startsAt), asDate(event.endsAt)])
    .reduce((next, date) => (date > now ? Math.min(next, date) : next), Infinity);

  useEffect(() => {
    if (!Number.isFinite(nextBoundary)) return;
    const timer = setTimeout(
      () => updateClock((tick) => tick + 1),
      Math.max(0, Math.min(nextBoundary - Date.now(), 2_147_483_647)),
    );
    return () => clearTimeout(timer);
  }, [nextBoundary, clockTick]);

  return now;
}
