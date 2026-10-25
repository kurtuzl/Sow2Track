import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { isSigningIn } from '../lib/sessionMoments'
import { FullPageSpinner } from './FullPageSpinner'

/** Keeps signed-in users out of the auth screens (the login page moves on
 *  by itself while it plays its sign-in moment). */
export function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { user, initializing } = useAuth()

  if (initializing) {
    return <FullPageSpinner />
  }

  if (user && !isSigningIn()) {
    return <Navigate to="/sows" replace />
  }

  return <>{children}</>
}
