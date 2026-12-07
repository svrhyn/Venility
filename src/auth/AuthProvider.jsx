import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../firebase/firebase';
import { readableError } from '../shared/errors';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export default function AuthProvider({ children }) {
  const [session, setSession] = useState({
    user: null,
    profile: null,
    loading: Boolean(auth),
    error: '',
  });
  useEffect(() => {
    if (!auth) return;
    let stopProfile = () => {};
    let generation = 0;
    const stopAuth = onAuthStateChanged(auth, (account) => {
      const current = ++generation;
      stopProfile();
      setSession({ user: account, profile: null, loading: Boolean(account), error: '' });
      if (!account) return;
      stopProfile = onSnapshot(
        doc(db, 'users', account.uid),
        (snapshot) => {
          if (current !== generation) return;
          setSession({
            user: account,
            profile: snapshot.exists() ? { ...snapshot.data(), id: snapshot.id } : null,
            loading: false,
            error: '',
          });
        },
        (reason) => {
          if (current !== generation) return;
          setSession({
            user: account,
            profile: null,
            loading: false,
            error: readableError(reason),
          });
        },
      );
    });
    return () => {
      generation++;
      stopAuth();
      stopProfile();
    };
  }, []);
  return <AuthContext.Provider value={session}>{children}</AuthContext.Provider>;
}
