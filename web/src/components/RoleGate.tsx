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

const ROLE_TRIES = 3
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** The signed-in account's role (from the server), or null while unknown —
 *  e.g. right after sign-up, before the profile exists. A server that
 *  couldn't answer (`failed`) is not "no role": it's tried 3 times, then
 *  the page offers Try again — never the wrong screens. */
function useMyRole(): { role: UserRole | null; loading: boolean; failed: boolean; retry: () => void } {
  const { user } = useAuth()
  const uid = user?.uid ?? null
  const [loaded, setLoaded] = useState<{ uid: string; role: UserRole | null; failed: boolean } | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!uid || roleCache.has(uid)) return
    let alive = true
    void (async () => {
      for (let i = 0; i < ROLE_TRIES; i++) {
        try {
          const { user: me } = await getMyProfile()
          roleCache.set(uid, me.role)
          if (alive) setLoaded({ uid, role: me.role, failed: false })
          return
        } catch {
          if (i < ROLE_TRIES - 1) await wait(800 * (i + 1))
        }
      }
      if (alive) setLoaded({ uid, role: null, failed: true })
    })()
    return () => {
      alive = false
    }
  }, [uid, attempt])

  const retry = () => {
    setLoaded(null)
    setAttempt((n) => n + 1)
  }
  if (!uid) return { role: null, loading: false, failed: false, retry }
  if (roleCache.has(uid)) return { role: roleCache.get(uid) ?? null, loading: false, failed: false, retry }
  const mine = loaded?.uid === uid ? loaded : null
  return { role: mine?.role ?? null, loading: !mine, failed: mine?.failed ?? false, retry }
}

/** The server couldn't say who this is (a connection hiccup): Try again. */
function RoleLoadFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useLanguage()
  return (
    <div className="flex min-h-screen items-center justify-center bg-neutral-50 p-6">
      <div data-testid="role-load-failed" className="max-w-sm rounded-2xl border border-neutral-200 bg-white p-6 text-center">
        <p className="font-semibold text-neutral-900">{t('roleLoadFailedTitle')}</p>
        <p className="mt-1 text-sm text-neutral-600">{t('roleLoadFailedBody')}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          {t('tryAgain')}
        </button>
      </div>
    </div>
  )
}

/** The farm app: the Sow2Track team account goes to its own Admin page; a
 *  caretaker account (e.g. a saved sign-in) is signed out — caretakers use
 *  the Android app. */
export function OwnerArea({ children }: { children: ReactNode }) {
  const { role, loading, failed, retry } = useMyRole()
  if (loading) return <FullPageSpinner />
  if (failed) return <RoleLoadFailed onRetry={retry} />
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
  const { role, loading, failed, retry } = useMyRole()
  if (loading) return <FullPageSpinner />
  if (failed) return <RoleLoadFailed onRetry={retry} />
  if (role !== 'Admin') return <Navigate to="/dashboard" replace />
  return <>{children}</>
}
