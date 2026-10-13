import { Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { FullPageSpinner } from '../FullPageSpinner'
import { Button } from '../ui/Button'
import { useFarm } from '../../hooks/useFarm'
import { useLanguage } from '../../hooks/useLanguage'
import type { TranslationKey } from '../../lib/i18n/translations'

const SECTION_TITLE_KEYS: Record<string, TranslationKey> = {
  '/dashboard': 'navDashboard',
  '/gestation': 'navHome',
  '/farrowing': 'navFarrowing',
  '/sows': 'navSowBoarManagement',
  '/settings': 'navSettings',
}

function resolveTitleKey(pathname: string): TranslationKey | null {
  if (/^\/sows\/.+/.test(pathname)) return 'sowDetailsTitle'
  if (/^\/boars\/.+/.test(pathname)) return 'boarDetailsTitle'
  return (
    Object.entries(SECTION_TITLE_KEYS).find(([path]) => pathname.startsWith(path))?.[1] ??
    null
  )
}

export function AppLayout() {
  const { pathname } = useLocation()
  const { t } = useLanguage()
  const titleKey = resolveTitleKey(pathname)
  const title = titleKey ? t(titleKey) : t('appName')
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
              <Outlet />
            </div>
          )}
        </main>
      </div>
    </div>
  )
}
