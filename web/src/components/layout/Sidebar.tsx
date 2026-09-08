import { useEffect, useRef, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import {
  Activity,
  Archive,
  Calendar,
  CheckSquare,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  PiggyBank,
  Settings,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { BrandMark } from '../BrandMark'
import { useAuth } from '../../hooks/useAuth'
import { friendlyAuthError } from '../../lib/authErrors'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Modules not yet built render but are not navigable. */
  enabled: boolean
}

// Mirrors the Figma Make sidebar (`src/app/components/Layout.tsx`). Every module is
// shown for visual parity; built modules (Sow Management, Sow in Gestation) are
// interactive, the rest are disabled until their slice lands.
const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, enabled: false },
  { to: '/gestation', label: 'Sow in Gestation', icon: PiggyBank, enabled: true },
  { to: '/sows', label: 'Sow & Boar Management', icon: Archive, enabled: true },
  { to: '/calendar', label: 'Calendar', icon: Calendar, enabled: true },
  { to: '/tasks', label: 'Tasks', icon: CheckSquare, enabled: true },
  { to: '/sow-condition', label: 'Sow Condition', icon: Activity, enabled: true },
  { to: '/caretaker', label: 'Caretaker', icon: Users, enabled: false },
  { to: '/settings', label: 'Settings', icon: Settings, enabled: false },
]

export function Sidebar() {
  const { user, signOutUser } = useAuth()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    function handleClick(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [menuOpen])

  async function handleSignOut() {
    setMenuOpen(false)
    try {
      await signOutUser()
      toast.success('Signed out.')
      navigate('/login', { replace: true })
    } catch (error) {
      toast.error(friendlyAuthError(error))
    }
  }

  const displayName = user?.displayName || user?.email || 'Owner'
  const initial = displayName.charAt(0).toUpperCase()

  return (
    <aside className="fixed inset-y-0 left-0 z-30 flex w-60 flex-col border-r border-neutral-200 bg-white">
      {/* Logo */}
      <div className="flex items-center gap-3 border-b border-neutral-100 px-5 py-4">
        <BrandMark size={36} rounded="xl" subtitle="Owner Portal" />
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
        {NAV_ITEMS.map(({ to, label, icon: Icon, enabled }) => {
          if (!enabled) {
            return (
              <div
                key={to}
                aria-disabled="true"
                title="Coming in a later slice"
                className="flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-neutral-600 opacity-40"
              >
                <Icon className="size-5 flex-shrink-0 text-neutral-400" />
                <span className="truncate">{label}</span>
              </div>
            )
          }

          return (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150 ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={`size-5 flex-shrink-0 transition-colors ${
                      isActive
                        ? 'text-emerald-600'
                        : 'text-neutral-400 group-hover:text-neutral-600'
                    }`}
                  />
                  <span className="truncate">{label}</span>
                  {isActive && (
                    <span className="ml-auto size-1.5 flex-shrink-0 rounded-full bg-emerald-500" />
                  )}
                </>
              )}
            </NavLink>
          )
        })}
      </nav>

      {/* User info + logout */}
      <div className="border-t border-neutral-200 p-2.5">
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-neutral-100"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
          >
            <span className="flex size-8 flex-shrink-0 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold text-white">
              {initial}
            </span>
            <span className="min-w-0 flex-1 text-left">
              <span className="block truncate text-sm font-semibold text-neutral-900">
                {user?.displayName || 'Owner'}
              </span>
              <span className="block text-xs text-neutral-500">Farm Owner</span>
            </span>
            <ChevronDown
              className={`size-4 flex-shrink-0 text-neutral-400 transition-transform ${
                menuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute bottom-full left-0 right-0 mb-1 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-lg"
            >
              <button
                type="button"
                role="menuitem"
                onClick={handleSignOut}
                className="flex w-full items-center gap-3 px-4 py-3 text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
              >
                <LogOut className="size-4" />
                <span>Log Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  )
}
