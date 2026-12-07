import { useEffect, useState } from 'react';
import { readableError, reportFirebaseError } from '../../shared/errors';
import { watchOrganizations } from './organizationService';

const loading = { data: [], loading: true, error: '' };

export default function useOrganizations({ id, role, organizationId }) {
  const scope = JSON.stringify([id, role, organizationId]);
  const [result, setResult] = useState(null);
  useEffect(() => {
    let active = true;
    let failed = false;
    const stop = watchOrganizations(
      role,
      organizationId,
      (data) => {
        if (active && !failed) setResult({ scope, data, loading: false, error: '' });
      },
      (reason) => {
        if (!active) return;
        failed = true;
        reportFirebaseError('Load organizations', reason);
        setResult({ scope, data: [], loading: false, error: readableError(reason) });
      },
    );
    return () => {
      active = false;
      stop();
    };
  }, [scope, role, organizationId]);
  return result?.scope === scope ? result : loading;
}
