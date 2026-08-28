import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth'
import { auth } from '../lib/firebase'
import { registerUser } from '../lib/api/auth'
import { createUserProfile } from '../lib/api/users'
import { AuthContext, type AuthContextValue, type SignUpParams } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [initializing, setInitializing] = useState(true)

  useEffect(() => {
    return onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser)
      setInitializing(false)
    })
  }, [])

  const value = useMemo<AuthContextValue>(() => {
    return {
      user,
      initializing,

      async signIn(email, password) {
        await signInWithEmailAndPassword(auth, email, password)
      },

      async signUp({ displayName, email, password }: SignUpParams) {
        // 1. Create the auth user via the backend (Admin SDK).
        const { user: created } = await registerUser({ email, password, displayName })

        // 2. Sign in on the client to get a session + ID token.
        const credential = await signInWithEmailAndPassword(auth, email, password)

        if (!credential.user.displayName && displayName) {
          await updateProfile(credential.user, { displayName })
        }

        // 3. Create the Firestore profile. This first Web slice is Owner-only.
        await createUserProfile({
          uid: created.uid,
          email,
          displayName,
          role: 'Owner',
        })
      },

      async sendReset(email) {
        await sendPasswordResetEmail(auth, email)
      },

      async signOutUser() {
        await signOut(auth)
      },
    }
  }, [user, initializing])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
