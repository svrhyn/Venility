import { useRef, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { changeCredentials } from '../../auth/authService';
import { saveProfile } from './userService';
import Section from '../../components/Section';
import Field from '../../components/Field';
import PasswordField from '../../components/PasswordField';
import ErrorMessage from '../../components/ErrorMessage';
import { readableError, reportFirebaseError } from '../../shared/errors';

export default function ProfileSection() {
  const { user, profile } = useAuth();
  const [fullName, setFullName] = useState(profile.fullName);
  const [password, setPassword] = useState('');
  const [passwordVersion, setPasswordVersion] = useState(0);
  const [email, setEmail] = useState(user.email);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const pending = useRef(false);
  async function submit(event) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    const completed = [];
    let operation = 'Save profile name';
    try {
      if (fullName.trim() !== profile.fullName) {
        await saveProfile(profile.id, fullName);
        completed.push('Name saved.');
      }
      if (password) {
        operation = 'Change password';
        await changeCredentials({ password });
        setPassword('');
        setPasswordVersion((version) => version + 1);
        completed.push('Password changed.');
      }
      if (email.trim() !== user.email) {
        operation = 'Request email verification';
        const result = await changeCredentials({ email, password: '' });
        if (result.verificationSent)
          completed.push(
            'Check your new email for a verification link, then sign in with the new email.',
          );
      }
      if (!completed.length) completed.push('No changes to save.');
    } catch (reason) {
      reportFirebaseError(operation, reason);
      setError(`${operation} failed. ${readableError(reason, 'Please try again.')}`);
    } finally {
      setMessage(completed.join(' '));
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <Section title="My profile" subtitle="Account and personal information">
      <form className="panel narrow" onSubmit={submit}>
        <ErrorMessage>{error}</ErrorMessage>
        {message && (
          <p className="message success" role="status">
            {message}
          </p>
        )}
        <Field
          label="Full name"
          value={fullName}
          required
          maxLength={120}
          onChange={(event) => setFullName(event.target.value)}
        />
        <Field
          label="Email address"
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <p className="muted">
          Email changes require verification. Role: <strong>{profile.role}</strong>. Role and
          organization assignments are managed by an administrator.
        </p>
        <PasswordField
          key={passwordVersion}
          label="New password (optional)"
          autoComplete="new-password"
          disabled={busy}
          minLength={6}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <button disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </form>
    </Section>
  );
}
