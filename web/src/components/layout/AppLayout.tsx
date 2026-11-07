import { Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { VerifyEmailBanner } from './VerifyEmailBanner'
import { FullPageSpinner } from '../FullPageSpinner'
import { Button } from '../ui/Button'
import { TourHost } from '../tour/TourHost'
import { useFarm } from '../../hooks/useFarm'
import { useLanguage } from '../../hooks/useLanguage'

export function AppLayout() {
  const { t } = useLanguage()
  const { status, currentFarmId, error, refresh } = useFarm()
  const { pathname } = useLocation()

  return (
    <TourHost>
      <div className="flex h-screen overflow-hidden bg-neutral-100">
        <Sidebar />
        <div className="ml-60 flex h-screen flex-1 flex-col overflow-hidden">
          <Topbar />
          <VerifyEmailBanner />
          <main
            className="flex-1 overflow-y-auto [&::-webkit-scrollbar]:hidden"
            style={{ scrollbarWidth: 'none' }}
          >
            {status === 'loading' ? (
              <FullPageSpinner label={t('loadingYourFarm')} />
            ) : status === 'error' ? (
              <div className="flex min-h-full flex-col items-center justify-center gap-4 p-8 text-center">
                <p className="text-sm text-neutral-600">
                  {error ?? t('couldNotLoadFarms')}
                </p>
                <Button variant="outline" size="sm" onClick={() => void refresh()}>
                  {t('tryAgain')}
                </Button>
              </div>
            ) : (
              // Remount every page when the active farm changes so each page
              // re-fetches its farm-specific data. The route stays the same.
              <div key={currentFarmId ?? 'no-farm'} className="min-h-full">
                {/* A new page fades in and rises a little (keyed by page). */}
                <div key={pathname} className="anim-page min-h-full">
                  <Outlet />
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </TourHost>
  )
}
