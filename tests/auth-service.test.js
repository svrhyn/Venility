import { expect, it, vi } from 'vitest';
import { requestPasswordReset, signIn } from '../src/auth/authService';

const mocks = vi.hoisted(() => ({
  account: { uid: 'student', email: 'student@example.com' },
  signIn: vi.fn(),
  sendReset: vi.fn(),
  getDoc: vi.fn(),
  updateDoc: vi.fn(),
  report: vi.fn(),
}));

vi.mock('../src/firebase/firebase', () => ({ auth: { currentUser: mocks.account }, db: {} }));
vi.mock('firebase/auth', () => ({
  signInWithEmailAndPassword: mocks.signIn,
  sendPasswordResetEmail: mocks.sendReset,
}));
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  getDoc: mocks.getDoc,
  updateDoc: mocks.updateDoc,
}));
vi.mock('../src/shared/errors', () => ({ reportFirebaseError: mocks.report }));

it('does not report a failed sign-in when the secondary Firestore email mirror write is denied', async () => {
  mocks.signIn.mockResolvedValue({ user: mocks.account });
  mocks.getDoc.mockResolvedValue({
    exists: () => true,
    data: () => ({ email: 'old@example.com' }),
  });
  const denied = { code: 'permission-denied' };
  mocks.updateDoc.mockRejectedValue(denied);
  await expect(signIn(mocks.account.email, 'example-password')).resolves.toEqual({
    user: mocks.account,
  });
  await vi.waitFor(() => expect(mocks.report).toHaveBeenCalledWith('Sync profile email', denied));
});

it('does not disclose a missing reset account but still propagates a real delivery request error', async () => {
  mocks.sendReset
    .mockRejectedValueOnce({ code: 'auth/user-not-found' })
    .mockRejectedValueOnce({ code: 'auth/too-many-requests' });
  await expect(requestPasswordReset(' student@example.com ')).resolves.toBeUndefined();
  expect(mocks.sendReset).toHaveBeenCalledWith(expect.anything(), 'student@example.com');
  await expect(requestPasswordReset('student@example.com')).rejects.toEqual({
    code: 'auth/too-many-requests',
  });
});
