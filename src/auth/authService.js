import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  verifyBeforeUpdateEmail,
  updatePassword,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebase/firebase';
import { reportFirebaseError } from '../shared/errors';

export async function signIn(email, password) {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  // Profile email is a mirror, not part of the Firebase Auth sign-in operation.
  syncProfileEmail(result.user).catch((reason) =>
    reportFirebaseError('Sync profile email', reason),
  );
  return result;
}

async function syncProfileEmail(user) {
  const reference = doc(db, 'users', user.uid);
  const profile = await getDoc(reference);
  if (
    auth.currentUser?.uid === user.uid &&
    profile.exists() &&
    profile.data().email !== user.email
  ) {
    await updateDoc(reference, { email: user.email });
  }
}

export async function requestPasswordReset(email) {
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (reason) {
    // Older Firebase projects can still report whether this address exists.
    if (reason.code !== 'auth/user-not-found') throw reason;
  }
}
export const signOutUser = () => signOut(auth);
export async function createStudentProfile(user, fullName) {
  const reference = doc(db, 'users', user.uid);
  const existing = await getDoc(reference);
  if (!existing.exists())
    await setDoc(reference, {
      fullName: fullName.trim(),
      email: user.email,
      role: 'student',
      organizationId: null,
      createdAt: serverTimestamp(),
    });
}
export async function registerStudent({ fullName, email, password }) {
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await createStudentProfile(result.user, fullName);
  return result.user;
}
export async function changeCredentials({ email, password }) {
  if (password) await updatePassword(auth.currentUser, password);
  if (email && email.trim() !== auth.currentUser.email) {
    await verifyBeforeUpdateEmail(auth.currentUser, email.trim());
    return { verificationSent: true };
  }
  return { verificationSent: false };
}
