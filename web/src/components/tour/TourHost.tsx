import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { TourContext } from '../../context/tour-context'
import { getMyProfile, markTourSeen } from '../../lib/api/users'
import { GuidedTour } from './GuidedTour'

// Asked once per account per page load (not on every page change).
const checked = new Set<string>()

/** Shows the guided tour by itself once — a new account (Owner) that hasn't
 *  finished or skipped it on Web yet — and lets Settings / Help open it again. */
export function TourHost({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const uid = user?.uid ?? null
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!uid || checked.has(uid)) return
    checked.add(uid)
    let alive = true
    getMyProfile()
      .then(({ user: me }) => {
        if (alive && me.role === 'Owner' && me.tourSeen && me.tourSeen.web === null) setOpen(true)
      })
      .catch(() => {
        // No tour this time; it's still in Settings.
      })
    return () => {
      alive = false
    }
  }, [uid])

  const openTour = useCallback(() => setOpen(true), [])
  const value = useMemo(() => ({ openTour }), [openTour])
  const onSeen = useCallback(() => {
    void markTourSeen('web').catch(() => {
      // Shown again next time; nothing else breaks.
    })
  }, [])

  return (
    <TourContext.Provider value={value}>
      {children}
      {open && <GuidedTour onClose={() => setOpen(false)} onSeen={onSeen} />}
    </TourContext.Provider>
  )
}
