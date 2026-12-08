import { useCallback, useEffect, useState } from 'react';
import { readableError } from '../../shared/errors';

const loading = { data: [], loading: true, error: '' };

export default function useEventFeed(watch) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);
  const reload = useCallback(() => setVersion((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    const stop = watch(
      (data) => {
        if (active) setResult({ watch, version, data, loading: false, error: '' });
      },
      (reason) => {
        if (active)
          setResult({ watch, version, data: [], loading: false, error: readableError(reason) });
      },
    );
    return () => {
      active = false;
      stop();
    };
  }, [watch, version]);

  // Never show a previous organization's records while the new query loads.
  const feed = result?.watch === watch && result.version === version ? result : loading;
  return { ...feed, reload };
}
