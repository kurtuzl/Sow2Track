import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
  type User,
} from 'firebase/auth'
import { auth } from '../lib/firebase'
import { registerUser } from '../lib/api/auth'
import { createUserProfile, deleteMyAccount, updateMyProfile } from '../lib/api/users'
import { clearLoginFromLoginPage, markLoginFromLoginPage, readStoredLanguage } from '../lib/loginLanguage'
import { AuthContext, type AuthContextValue, type SignUpParams } from './auth-context'
import { turnOffWebPush } from '../lib/webPush'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [initializing, setInitializing] = useState(true)
  // `updateProfile`/`reload` mutate the SDK's `User` object in place rather
  // than producing a new one, so `user` above never changes reference and no
  // consumer (e.g. the Sidebar's name) re-renders on its own. Bumping this
  // forces the memo below to recompute — a fresh `value` object — so every
  // `useAuth()` consumer re-renders and reads the (already-updated) fields
  // straight off the same, now-current, `auth.currentUser`.
  const [refreshTick, setRefreshTick] = useState(0)

  useEffect(() => {
    return onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser)
      setInitializing(false)

      // Best-effort: verifyBeforeUpdateEmail (see updateEmail below) doesn't
      // change the Auth email until the user clicks the link in their inbox,
      // and this project has no server-side webhook to catch that moment —
      // resync Firestore's denormalised copy here, on every load/login.
      if (nextUser?.email) {
        void updateMyProfile({ email: nextUser.email }).catch(() => {})
      }
    })
  }, [])

  const value = useMemo<AuthContextValue>(() => {
    return {
      user,
      initializing,

      async signIn(email, password) {
        // From the login page: the EN/TL picked there stays after login.
        markLoginFromLoginPage()
        try {
          await signInWithEmailAndPassword(auth, email, password)
        } catch (error) {
          clearLoginFromLoginPage()
          throw error
        }
      },

      async signUp({ displayName, farmName, email, password, phone }: SignUpParams) {
        // 1. Create the auth user via the backend (Admin SDK).
        const { user: created } = await registerUser({ email, password, displayName })

        // 2. Sign in on the client to get a session + ID token (the EN/TL
        // picked on the sign-up page stays).
        markLoginFromLoginPage()
        const credential = await signInWithEmailAndPassword(auth, email, password).catch((error) => {
          clearLoginFromLoginPage()
          throw error
        })

        if (!credential.user.displayName && displayName) {
          await updateProfile(credential.user, { displayName })
        }

        // 3. Create the Firestore profile. This first Web slice is Owner-only.
        await createUserProfile({
          uid: created.uid,
          email,
          displayName,
          role: 'Owner',
          farmName: farmName?.trim() || undefined,
        })

        // The language picked on the sign-up page is the account's language.
        await updateMyProfile({ language: readStoredLanguage() }).catch(() => {})

        // Optional contact phone (best-effort: never blocks sign-up; it can
        // be added later in Account Settings).
        if (phone?.trim()) {
          await updateMyProfile({ phone: phone.trim() }).catch(() => {})
        }

        // 4. "Verify your email" — a typo is caught now, not when they're
        // locked out. Never blocks sign-up (a reminder shows until done).
        await sendEmailVerification(credential.user).catch(() => {})
      },

      async sendReset(email) {
        await sendPasswordResetEmail(auth, email)
      },

      async sendVerification() {
        if (!auth.currentUser) throw new Error('You must be signed in to do that.')
        await sendEmailVerification(auth.currentUser)
      },

      async checkVerified() {
        if (!auth.currentUser) return false
        await auth.currentUser.reload()
        setRefreshTick((tick) => tick + 1)
        return auth.currentUser.emailVerified
      },

      async signOutUser() {
        // This browser's pop-ups: forgotten for this person (back on at the next sign-in).
        await turnOffWebPush({ keepChoice: true }).catch(() => {})
        await signOut(auth)
      },

      async updateDisplayName(displayName) {
        if (!auth.currentUser) {
          throw new Error('You must be signed in to do that.')
        }
        // Firebase Auth is the identity source; the Firestore profile is what
        // the backend serves back via GET /api/users/me — keep both in sync.
        await updateProfile(auth.currentUser, { displayName })
        await updateMyProfile({ displayName })
        setRefreshTick((tick) => tick + 1)
      },

      async changePassword(currentPassword, newPassword) {
        const current = auth.currentUser
        if (!current || !current.email) {
          throw new Error('You must be signed in to do that.')
        }
        // Firebase requires a recent sign-in for sensitive changes like a
        // password update — reauthenticate with the current password first.
        const credential = EmailAuthProvider.credential(current.email, currentPassword)
        await reauthenticateWithCredential(current, credential)
        await updatePassword(current, newPassword)
      },

      async updateEmail(currentPassword, newEmail) {
        const current = auth.currentUser
        if (!current || !current.email) {
          throw new Error('You must be signed in to do that.')
        }
        const trimmedNewEmail = newEmail.trim()
        if (trimmedNewEmail.toLowerCase() === current.email.toLowerCase()) {
          throw new Error('That is already your current email address.')
        }
        // Same reauthentication requirement as a password change.
        const credential = EmailAuthProvider.credential(current.email, currentPassword)
        await reauthenticateWithCredential(current, credential)
        // Does NOT change `current.email` — Firebase only applies the new
        // address once the user clicks the verification link it just sent.
        await verifyBeforeUpdateEmail(current, trimmedNewEmail)
      },

      async deleteAccount(password) {
        const current = auth.currentUser
        if (!current || !current.email) {
          throw new Error('You must be signed in to do that.')
        }
        // The password again (proves it's them), then a fresh token so the
        // server sees this sign-in — it refuses an old one.
        const credential = EmailAuthProvider.credential(current.email, password)
        await reauthenticateWithCredential(current, credential)
        await current.getIdToken(true)
        await deleteMyAccount()
        // The server removed the sign-in too; clear this browser's session.
        await signOut(auth).catch(() => {})
      },
    }
    // `refreshTick` is a deliberate "force recompute" dependency — see its
    // declaration above — not something the callback body reads directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, initializing, refreshTick])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
