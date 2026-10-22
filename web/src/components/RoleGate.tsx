import { useEffect, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '../hooks/useAuth'
import { useLanguage } from '../hooks/useLanguage'
import { getMyProfile } from '../lib/api/users'
import type { UserRole } from '../lib/types'
import { FullPageSpinner } from './FullPageSpinner'

// Roles only change in the database, so a found role is kept per account.
const roleCache = new Map<string, UserRole | null>()

/** The signed-in account's role (from the server), or null while unknown —
 *  e.g. right after sign-up, before the profile exists. */
function useMyRole(): { role: UserRole | null; loading: boolean } {
  const { user } = useAuth()
  const uid = user?.uid ?? null
  const [loaded, setLoaded] = useState<{ uid: string; role: UserRole | null } | null>(null)

  useEffect(() => {
    if (!uid || roleCache.has(uid)) return
    let alive = true
    getMyProfile()
      .then(({ user: me }) => {
        roleCache.set(uid, me.role)
        return me.role
      })
      .catch(() => null)
      .then((role) => {
        if (alive) setLoaded({ uid, role })
      })
    return () => {
      alive = false
    }
  }, [uid])

  if (!uid) return { role: null, loading: false }
  if (roleCache.has(uid)) return { role: roleCache.get(uid) ?? null, loading: false }
  return { role: loaded?.uid === uid ? loaded.role : null, loading: loaded?.uid !== uid }
}

/** The farm app: the Sow2Track team account goes to its own Admin page; a
 *  caretaker account (e.g. a saved sign-in) is signed out — caretakers use
 *  the Android app. */
export function OwnerArea({ children }: { children: ReactNode }) {
  const { role, loading } = useMyRole()
  if (loading) return <FullPageSpinner />
  if (role === 'Admin') return <Navigate to="/admin" replace />
  if (role === 'Caretaker') return <CaretakerSignOut />
  return <>{children}</>
}

/** Signs a caretaker account out of the website, once, with why. */
function CaretakerSignOut() {
  const { signOutUser } = useAuth()
  const { t } = useLanguage()
  useEffect(() => {
    void signOutUser().finally(() => toast.error(t('webCaretakerBlocked'), { id: 'web-caretaker-blocked' }))
    // Once per mount: signing out unmounts this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return <FullPageSpinner />
}

/** The Admin page: the Sow2Track team account only. */
export function AdminOnly({ children }: { children: ReactNode }) {
  const { role, loading } = useMyRole()
  if (loading) return <FullPageSpinner />
  if (role !== 'Admin') return <Navigate to="/dashboard" replace />
  return <>{children}</>
}
