import { Navigate } from 'react-router-dom';
import { Fragment, useState } from 'react';
import { useAuth } from './AuthProvider';
import { createStudentProfile, signOutUser } from './authService';
import LoadingMessage from '../components/LoadingMessage';
import ErrorMessage from '../components/ErrorMessage';
import { readableError } from '../shared/errors';
import { isDashboardRole } from '../shared/validation';

export default function ProtectedRoute({ role, children }) {
  const { user, profile, loading, error } = useAuth();
  const [recoveryError, setRecoveryError] = useState('');
  const [busy, setBusy] = useState(false);
  async function recover() {
    setBusy(true);
    setRecoveryError('');
    try {
      await createStudentProfile(user, user.email.split('@')[0]);
    } catch (reason) {
      setRecoveryError(readableError(reason));
    } finally {
      setBusy(false);
    }
  }
  if (loading) return <LoadingMessage />;
  if (!user) return <Navigate to="/login" replace />;
  if (!isDashboardRole(profile?.role))
    return (
      <main className="recovery panel">
        <h1>Account profile unavailable</h1>
        <p>
          Your login exists, but your profile could not be loaded. Check Firebase rules or finish
          creating a student profile.
        </p>
        <ErrorMessage>{error || recoveryError}</ErrorMessage>
        <button disabled={busy} onClick={recover}>
          Recover student profile
        </button>
        <button
          className="secondary"
          onClick={() => signOutUser().catch((reason) => setRecoveryError(readableError(reason)))}
        >
          Sign out
        </button>
      </main>
    );
  if (profile.role !== role) return <Navigate to={`/${profile.role}`} replace />;
  return <Fragment key={user.uid}>{children}</Fragment>;
}
