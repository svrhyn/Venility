import { useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { signIn, registerStudent, requestPasswordReset } from '../auth/authService';
import { firebaseConfigured } from '../firebase/firebase';
import { readableError } from '../shared/errors';
import { isDashboardRole } from '../shared/validation';
import ErrorMessage from '../components/ErrorMessage';
import Field from '../components/Field';
import PasswordField from '../components/PasswordField';
import LoadingMessage from '../components/LoadingMessage';
import Brand from '../components/Brand';

export default function LoginPage() {
  const { user, profile, loading } = useAuth();
  const [mode, setMode] = useState('login');
  const registering = mode === 'register';
  const resetting = mode === 'reset';
  const [resetSent, setResetSent] = useState(false);
  const [values, setValues] = useState({ fullName: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  function switchMode(next) {
    setMode(next);
    setError('');
    setResetSent(false);
    setValues((current) => ({ ...current, password: '' }));
  }
  const input = (name) => ({
    value: values[name],
    onChange: (event) => setValues({ ...values, [name]: event.target.value }),
  });
  async function submit(event) {
    event.preventDefault();
    if (pending.current || resetSent) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      if (resetting) {
        await requestPasswordReset(values.email);
        setResetSent(true);
      } else if (registering) await registerStudent(values);
      else await signIn(values.email, values.password);
    } catch (reason) {
      setError(readableError(reason, 'Unable to continue. Please try again.'));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  if (loading || (busy && user)) return <LoadingMessage />;
  if (user)
    return (
      <Navigate to={`/${isDashboardRole(profile?.role) ? profile.role : 'student'}`} replace />
    );
  return (
    <main className="login-page">
      <section className="login-story">
        <a className="brand-link" href="/login">
          <Brand />
        </a>
        <div className="story-content">
          <h1>Campus events, in one place</h1>
          <p>Plan events, book rooms, and track attendance</p>
          <div className="campus-illustration" aria-hidden="true">
            <div className="sun" />
            <div className="building building-left" />
            <div className="building building-center">
              <span />
              <span />
              <span />
            </div>
            <div className="building building-right" />
            <div className="ground" />
          </div>
        </div>
        <footer>Campus Event & Facilities Management</footer>
      </section>
      <section className="login-form-area">
        <div className="login-card">
          <h2>
            {resetting ? 'Reset your password' : registering ? 'Create an account' : 'Sign in'}
          </h2>
          <p className="muted">
            {resetting
              ? 'Enter your registered email address'
              : registering
                ? 'Register as a student'
                : 'Use your campus account'}
          </p>
          {!firebaseConfigured ? (
            <div className="message setup">
              <h3>Connect your Firebase project</h3>
              <p>
                Copy <code>.env.example</code> to <code>.env.local</code>, add your web app
                configuration, then restart the development server.
              </p>
              <p>
                See <code>docs/firebase-setup.md</code> for the steps.
              </p>
            </div>
          ) : (
            <form onSubmit={submit}>
              <ErrorMessage>{error}</ErrorMessage>
              {registering && (
                <Field
                  label="Full name"
                  autoComplete="name"
                  required
                  maxLength={120}
                  {...input('fullName')}
                />
              )}
              {!resetSent && (
                <Field
                  label="Email address"
                  type="email"
                  name="email"
                  autoComplete={resetting ? 'email' : 'username'}
                  placeholder="you@example.com"
                  required
                  disabled={busy}
                  {...input('email')}
                />
              )}
              {!resetting && (
                <PasswordField
                  key={mode}
                  label="Password"
                  autoComplete={registering ? 'new-password' : 'current-password'}
                  placeholder="Enter your password"
                  required
                  minLength={registering ? 6 : undefined}
                  disabled={busy}
                  {...input('password')}
                />
              )}
              {mode === 'login' && (
                <p className="auth-switch">
                  <button
                    type="button"
                    className="text-button"
                    disabled={busy}
                    onClick={() => switchMode('reset')}
                  >
                    Forgot password?
                  </button>
                </p>
              )}
              {resetSent ? (
                <p className="message success" role="status">
                  If an account exists for that email address, you’ll receive a password reset link.
                </p>
              ) : (
                <button className="full-width" disabled={busy}>
                  {busy
                    ? 'Please wait…'
                    : resetting
                      ? 'Send reset link'
                      : registering
                        ? 'Create student account'
                        : 'Sign in'}
                </button>
              )}
              <p className="auth-switch">
                {!resetting && (registering ? 'Have an account?' : 'New to Venility?')}{' '}
                <button
                  type="button"
                  className="text-button"
                  disabled={busy}
                  onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
                >
                  {resetting ? 'Back to sign in' : registering ? 'Sign in' : 'Create an account'}
                </button>
              </p>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
