export function readableError(error) {
  const messages = {
    'auth/invalid-credential': 'The email or password is incorrect.',
    'auth/email-already-in-use': 'An account already uses this email. Sign in instead.',
    'auth/weak-password': 'Use a password with at least six characters.',
    'auth/too-many-requests': 'Too many attempts. Please try again later.',
    'auth/requires-recent-login':
      'Please sign out and sign in again before changing account credentials.',
    'auth/network-request-failed': 'Unable to connect. Check your internet connection.',
    'auth/invalid-email': 'Enter a valid email address.',
    'auth/operation-not-allowed':
      'This sign-in method is not enabled. Contact your campus administrator.',
    'permission-denied':
      'Your account does not have permission for this action. If you expected access, contact your administrator.',
    unavailable: 'Firebase is temporarily unavailable. Check your connection and try again.',
  };
  return messages[error?.code] || error?.message || 'Something went wrong. Please try again.';
}
export function reportFirebaseError(operation, error) {
  if (import.meta.env.DEV && error?.code) console.warn('[Venility]', operation, error.code);
}
