import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LoginPage from '../src/pages/LoginPage';

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  registerStudent: vi.fn(),
  requestPasswordReset: vi.fn(),
}));
vi.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({ user: null, profile: null, loading: false }),
}));
vi.mock('../src/firebase/firebase', () => ({ firebaseConfigured: true }));
vi.mock('../src/auth/authService', () => mocks);
beforeEach(() => vi.clearAllMocks());
const view = () =>
  render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  );

it('shows invalid credential errors without leaving the login form', async () => {
  mocks.signIn.mockRejectedValue({ code: 'auth/invalid-credential' });
  view();
  fireEvent.change(screen.getByLabelText('Email address'), {
    target: { value: 'student@example.com' },
  });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('email or password is incorrect');
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
});
it('registers with a name and credentials without a public role selector', async () => {
  mocks.registerStudent.mockResolvedValue({ uid: 'new' });
  view();
  const loginPassword = screen.getByLabelText('Password');
  expect(loginPassword).toHaveAttribute('type', 'password');
  expect(loginPassword).toHaveAttribute('autocomplete', 'current-password');
  fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
  expect(loginPassword).toHaveAttribute('type', 'text');
  fireEvent.click(screen.getByRole('button', { name: 'Create an account' }));
  const registrationPassword = screen.getByLabelText('Password');
  expect(registrationPassword).toHaveValue('');
  expect(registrationPassword).toHaveAttribute('type', 'password');
  expect(registrationPassword).toHaveAttribute('autocomplete', 'new-password');
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Juan Cruz' } });
  fireEvent.change(screen.getByLabelText('Email address'), {
    target: { value: 'juan@example.com' },
  });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
  expect(registrationPassword).toHaveAttribute('type', 'text');
  expect(registrationPassword).toHaveValue('secret123');
  fireEvent.click(screen.getByRole('button', { name: 'Hide password' }));
  expect(registrationPassword).toHaveAttribute('type', 'password');
  expect(registrationPassword).toHaveValue('secret123');
  expect(mocks.registerStudent).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Create student account' }));
  await waitFor(() =>
    expect(mocks.registerStudent).toHaveBeenCalledWith({
      fullName: 'Juan Cruz',
      email: 'juan@example.com',
      password: 'secret123',
    }),
  );
});

it('does not display raw errors from an authentication operation', async () => {
  mocks.signIn.mockRejectedValue(new Error('Unexpected provider diagnostics'));
  view();
  fireEvent.change(screen.getByLabelText('Email address'), {
    target: { value: 'student@example.com' },
  });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to continue');
  expect(screen.queryByText(/provider diagnostics/)).not.toBeInTheDocument();
});

it('sends a reset request once, gives a generic confirmation, and returns to login', async () => {
  let finish;
  mocks.requestPasswordReset.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  view();
  fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));
  const email = screen.getByLabelText('Email address');
  fireEvent.change(email, { target: { value: 'invalid' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
  expect(mocks.requestPasswordReset).not.toHaveBeenCalled();
  fireEvent.change(email, { target: { value: 'student@example.com' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
  const sending = screen.getByRole('button', { name: 'Please wait…' });
  expect(sending).toBeDisabled();
  fireEvent.submit(sending.form);
  expect(mocks.requestPasswordReset).toHaveBeenCalledExactlyOnceWith('student@example.com');
  finish();
  expect(await screen.findByRole('status')).toHaveTextContent('If an account exists');
  fireEvent.click(screen.getByRole('button', { name: 'Back to sign in' }));
  expect(screen.getByLabelText('Password')).toHaveValue('');
});

it('reports password reset network and rate-limit errors without showing confirmation', async () => {
  mocks.requestPasswordReset
    .mockRejectedValueOnce({ code: 'auth/network-request-failed' })
    .mockRejectedValueOnce({ code: 'auth/too-many-requests' });
  view();
  fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));
  fireEvent.change(screen.getByLabelText('Email address'), {
    target: { value: 'student@example.com' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to connect');
  fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts');
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});
