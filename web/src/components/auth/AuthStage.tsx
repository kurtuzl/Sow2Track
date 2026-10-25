import { useEffect, useState } from 'react'
import { useLocation, useRoutes, type Location, type RouteObject } from 'react-router-dom'
import { AUTH_DEPTH } from '../../lib/authNav'
import { AuthViewContext } from '../../lib/authView'

type View = { location: Location; role: 'still' | 'in' | 'out'; back: boolean }

const SLIDE_MS = 450

function AuthView({ routes, location }: { routes: RouteObject[]; location: Location }) {
  return useRoutes(routes, location)
}

/**
 * The login screens, moving like the mockup: when you go to another one,
 * both cards move at once — forward, the new card slides in from the right
 * edge while the old one drifts 30% left and fades; back, the other way.
 * The old screen stays (same as it was, under the new one, as in the
 * mockup) until it has slid away.
 */
export function AuthStage({ routes }: { routes: RouteObject[] }) {
  const location = useLocation()
  const [views, setViews] = useState<View[]>([{ location, role: 'still', back: false }])
  const current = views[views.length - 1]

  // A new screen: the shown one leaves, the new one comes in.
  if (current.location.key !== location.key) {
    const back = (AUTH_DEPTH[location.pathname] ?? 1) < (AUTH_DEPTH[current.location.pathname] ?? 1)
    setViews([
      { location: current.location, role: 'out', back },
      { location, role: 'in', back },
    ])
  }

  const moving = views.length > 1
  useEffect(() => {
    if (!moving) return
    const timer = setTimeout(() => setViews((v) => [{ ...v[v.length - 1], role: 'still' }]), SLIDE_MS)
    return () => clearTimeout(timer)
  }, [moving, location.key])

  return (
    <>
      {views.map((view) => {
        const slide =
          view.role === 'in' ? (view.back ? 'view-in-l' : 'view-in-r') : view.role === 'out' ? (view.back ? 'view-out-r' : 'view-out-l') : ''
        return (
          <AuthViewContext.Provider key={view.location.key} value={{ slide, leaving: view.role === 'out' }}>
            <div className={view.role === 'out' ? 'pointer-events-none fixed inset-0 z-0 overflow-hidden' : 'relative'}>
              <AuthView routes={routes} location={view.location} />
            </div>
          </AuthViewContext.Provider>
        )
      })}
    </>
  )
}
