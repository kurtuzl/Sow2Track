import { useContext } from 'react'
import { AuthContext } from '../context/auth-context'

/** The signed-in user's uid, or null (also outside an AuthProvider). */
export function useViewerUid(): string | null {
  return useContext(AuthContext)?.user?.uid ?? null
}
