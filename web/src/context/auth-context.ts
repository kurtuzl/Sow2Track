import { createContext } from 'react'
import type { User } from 'firebase/auth'

export interface SignUpParams {
  displayName: string
  email: string
  password: string
}

export interface AuthContextValue {
  /** The signed-in Firebase user, or null when signed out. */
  user: User | null
  /** True until the initial auth state has been resolved. */
  initializing: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (params: SignUpParams) => Promise<void>
  sendReset: (email: string) => Promise<void>
  signOutUser: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
