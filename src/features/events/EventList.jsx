import StatusBadge from '../../components/StatusBadge';
import { formatDate } from '../../shared/dateTime';

export default function EventList({ events, rooms, organizations, renderActions, student }) {
  const name = (records, id) =>
    records.find((record) => record.id === id)?.name || 'Unavailable record';
  return (
    <div className="event-grid">
      {events.map((event) => (
        <article key={event.id} className="event-card">
          <div className="event-card-top">
            <span className="event-organization">
              {event.organizer || name(organizations, event.organizationId)}
            </span>
            <StatusBadge status={event.displayStatus || event.status} />
          </div>
          <h3>{event.title}</h3>
          {event.description && <p className="event-description">{event.description}</p>}
          <dl className="event-meta">
            <div>
              <dt>When</dt>
              <dd>
                {formatDate(event.startsAt)}
                <small>Until {formatDate(event.endsAt)}</small>
              </dd>
            </div>
            <div>
              <dt>Where</dt>
              <dd>{event.venue || name(rooms, event.roomId)}</dd>
            </div>
            {event.expectedParticipants != null && (
              <div>
                <dt>Expected</dt>
                <dd>{event.expectedParticipants} participants</dd>
              </div>
            )}
          </dl>
          {!student && event.rejections?.length > 0 && (
            <div className="review-note">
              <p>
                <strong>Last rejection:</strong>{' '}
                {event.rejections.at(-1).reason || 'No reason recorded'}
              </p>
              {event.rejections.length > 1 && (
                <details>
                  <summary>Earlier rejection reasons</summary>
                  <ol>
                    {event.rejections.slice(0, -1).map((review, index) => (
                      <li key={index}>{review.reason || 'No reason recorded'}</li>
                    ))}
                  </ol>
                </details>
              )}
            </div>
          )}
          {!student && !event.rejections?.length && event.reviewNote && (
            <p className="review-note">Review: {event.reviewNote}</p>
          )}
          {renderActions && <div className="event-actions">{renderActions(event)}</div>}
        </article>
      ))}
    </div>
  );
}
