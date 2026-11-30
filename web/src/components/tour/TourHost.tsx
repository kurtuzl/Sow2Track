import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { TourContext } from '../../context/tour-context'
import { getMyProfile, markTourSeen } from '../../lib/api/users'
import { GuidedTour } from './GuidedTour'
import { LazyDemoOverlay } from '../demo/LazyDemoOverlay'

// Asked once per account per page load (not on every page change).
const checked = new Set<string>()

/** Shows the guided tour by itself once — a new account (Owner) that hasn't
 *  finished or skipped it on Web yet. Settings / Help → Take the tour open the
 *  step-by-step demo on a practice farm instead, over the page they are on. */
export function TourHost({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const uid = user?.uid ?? null
  const [open, setOpen] = useState(false)
  const [demoOpen, setDemoOpen] = useState(false)
  const navigate = useNavigate()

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

  const openTour = useCallback(() => setDemoOpen(true), [])
  const closeDemo = useCallback(() => setDemoOpen(false), [])
  const demoToDashboard = useCallback(() => {
    setDemoOpen(false)
    navigate('/dashboard')
  }, [navigate])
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
      {demoOpen && <LazyDemoOverlay guest={false} onExit={closeDemo} onCreate={demoToDashboard} />}
    </TourContext.Provider>
  )
}
