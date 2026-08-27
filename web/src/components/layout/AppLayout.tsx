import { Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

const SECTION_TITLES: Record<string, string> = {
  '/sows': 'Sow Management',
}

export function AppLayout() {
  const { pathname } = useLocation()
  const title =
    Object.entries(SECTION_TITLES).find(([path]) => pathname.startsWith(path))?.[1] ??
    'Sow2Track'

  return (
    <div className="flex h-screen overflow-hidden bg-neutral-100">
      <Sidebar />
      <div className="ml-60 flex h-screen flex-1 flex-col overflow-hidden">
        <Topbar title={title} />
        <main
          className="flex-1 overflow-y-auto [&::-webkit-scrollbar]:hidden"
          style={{ scrollbarWidth: 'none' }}
        >
          <Outlet />
        </main>
      </div>
    </div>
  )
}
