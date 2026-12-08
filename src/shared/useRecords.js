import { useCallback, useEffect, useState } from 'react';
import { readableError, reportFirebaseError } from './errors';

// Dependencies describe the selected scope; loaders must not depend on mutable UI input.
export default function useRecords(loader, dependencies = [], resource = 'records') {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    Promise.resolve()
      .then(loader)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((reason) => {
        if (active) {
          reportFirebaseError(`Load ${resource}`, reason);
          setError(readableError(reason));
          setData([]);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [...dependencies, version]);
  return { data, setData, loading, error, reload };
}
