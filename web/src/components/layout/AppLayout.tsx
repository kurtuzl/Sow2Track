import { Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { FullPageSpinner } from '../FullPageSpinner'
import { Button } from '../ui/Button'
import { useFarm } from '../../hooks/useFarm'

const SECTION_TITLES: Record<string, string> = {
  '/gestation': 'Sow in Gestation',
  '/sows': 'Sow & Boar Management',
  '/boars': 'Boar Details',
  '/settings': 'Settings',
}

function resolveTitle(pathname: string): string {
  // A specific sow (`/sows/:id`) shows "Sow Details", matching the Figma prototype.
  if (/^\/sows\/.+/.test(pathname)) return 'Sow Details'
  if (/^\/boars\/.+/.test(pathname)) return 'Boar Details'
  return (
    Object.entries(SECTION_TITLES).find(([path]) => pathname.startsWith(path))?.[1] ??
    'Sow2Track'
  )
}

export function AppLayout() {
  const { pathname } = useLocation()
  const title = resolveTitle(pathname)
  const { status, currentFarmId, error, refresh } = useFarm()

  return (
    <div className="flex h-screen overflow-hidden bg-neutral-100">
      <Sidebar />
      <div className="ml-60 flex h-screen flex-1 flex-col overflow-hidden">
        <Topbar title={title} />
        <main
          className="flex-1 overflow-y-auto [&::-webkit-scrollbar]:hidden"
          style={{ scrollbarWidth: 'none' }}
        >
          {status === 'loading' ? (
            <FullPageSpinner label="Loading your farm…" />
          ) : status === 'error' ? (
            <div className="flex min-h-full flex-col items-center justify-center gap-4 p-8 text-center">
              <p className="text-sm text-neutral-600">
                {error ?? 'Could not load your farms.'}
              </p>
              <Button variant="outline" size="sm" onClick={() => void refresh()}>
                Try again
              </Button>
            </div>
          ) : (
            // Remount every page when the active farm changes so each page
            // re-fetches its farm-specific data. The route stays the same.
            <div key={currentFarmId ?? 'no-farm'} className="min-h-full">
              <Outlet />
            </div>
          )}
        </main>
      </div>
    </div>
  )
}
