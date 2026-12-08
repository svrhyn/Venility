import ErrorMessage from '../../components/ErrorMessage';
import LoadingMessage from '../../components/LoadingMessage';
import EventList from './EventList';

export default function EventGroup({ title, loading, error, events, ...listProps }) {
  return (
    <section className="event-group" aria-label={title}>
      <h2>{title}</h2>
      {loading ? (
        <LoadingMessage />
      ) : error ? (
        <ErrorMessage>{`Could not load ${title.toLowerCase()}. ${error}`}</ErrorMessage>
      ) : events.length ? (
        <EventList events={events} {...listProps} />
      ) : (
        <p className="empty panel">No {title.toLowerCase()} found.</p>
      )}
    </section>
  );
}
