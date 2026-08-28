import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { FullPageSpinner } from './FullPageSpinner'

/** Keeps signed-in users out of the auth screens. */
export function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { user, initializing } = useAuth()

  if (initializing) {
    return <FullPageSpinner />
  }

  if (user) {
    return <Navigate to="/sows" replace />
  }

  return <>{children}</>
}
