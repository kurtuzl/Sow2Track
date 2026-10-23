import { createContext } from 'react'
import type { User } from 'firebase/auth'

export interface SignUpParams {
  displayName: string
  /** The Owner's farm; its first farm is created with this name. */
  farmName?: string
  email: string
  password: string
  /** Optional: so the Sow2Track team can confirm it's them if locked out. */
  phone?: string
}

export interface AuthContextValue {
  /** The signed-in Firebase user, or null when signed out. */
  user: User | null
  /** True until the initial auth state has been resolved. */
  initializing: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (params: SignUpParams) => Promise<void>
  sendReset: (email: string) => Promise<void>
  /** Sends (again) the "verify your email" link to the signed-in user. */
  sendVerification: () => Promise<void>
  /** Re-reads the signed-in user (after they clicked the link); true when
   *  their email is now verified. */
  checkVerified: () => Promise<boolean>
  signOutUser: () => Promise<void>
  /** Updates the display name in both Firebase Auth and the Firestore profile. */
  updateDisplayName: (displayName: string) => Promise<void>
  /** Reauthenticates with the current password, then sets the new one. */
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>
  /**
   * Reauthenticates with the current password, then sends a verification
   * link to the new email. The Auth email (and `user.email`) does NOT change
   * until the user clicks that link — this only starts the process.
   */
  updateEmail: (currentPassword: string, newEmail: string) => Promise<void>
  /** Deletes this account and everything it owns: the password is entered
   *  again first (the server only accepts a fresh sign-in). Signs out after. */
  deleteAccount: (password: string) => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
