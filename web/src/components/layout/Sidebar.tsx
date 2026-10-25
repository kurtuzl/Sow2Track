import { useEffect, useRef, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import {
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  BarChart3,
  LayoutDashboard,
  LogOut,
  MapPin,
  PiggyBank,
  Plus,
  Settings,
  Users,
  type LucideIcon,
  Syringe } from 'lucide-react'
import { BrandMark } from '../BrandMark'
import { useAuth } from '../../hooks/useAuth'
import { useFarm } from '../../hooks/useFarm'
import { useLanguage } from '../../hooks/useLanguage'
import { friendlyAuthError } from '../../lib/authErrors'
import type { TranslationKey } from '../../lib/i18n/translations'
import { FarmIcon } from '../icons/FarmIcon'
import { logOutWithGoodbye } from '../../lib/goodbye'
import { HealthIcon } from '../icons/HealthIcon'

interface NavItem {
  to: string
  labelKey: TranslationKey
  /** One short line under the name — what the page is for. */
  descKey: TranslationKey
  icon: LucideIcon | typeof HealthIcon
  /** Modules not yet built render but are not navigable. */
  enabled: boolean
}

// Mirrors the Figma Make sidebar (`src/app/components/Layout.tsx`).
const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', labelKey: 'navDashboard', descKey: 'navDescDashboard', icon: LayoutDashboard, enabled: true },
  { to: '/gestation', labelKey: 'navHome', descKey: 'navDescBreeding', icon: FarmIcon, enabled: true },
  { to: '/sows', labelKey: 'navSowBoarManagement', descKey: 'navDescSowsBoars', icon: PiggyBank, enabled: true },
  { to: '/calendar', labelKey: 'navCalendar', descKey: 'navDescCalendar', icon: Calendar, enabled: true },
  { to: '/tasks', labelKey: 'navTasks', descKey: 'navDescTasks', icon: CheckSquare, enabled: true },
  { to: '/sow-condition', labelKey: 'navSowCondition', descKey: 'navDescHealth', icon: HealthIcon, enabled: true },
  { to: '/care', labelKey: 'navCare', descKey: 'navDescCare', icon: Syringe, enabled: true },
  { to: '/caretaker', labelKey: 'navCaretaker', descKey: 'navDescCaretaker', icon: Users, enabled: true },
  { to: '/analytics', labelKey: 'navAnalytics', descKey: 'navDescAnalytics', icon: BarChart3, enabled: true },
  { to: '/settings', labelKey: 'navSettings', descKey: 'navDescSettings', icon: Settings, enabled: true },
]

// Farm switcher — Figma Make `Layout.tsx` (owner-only). Lists active farms, the
// current one marked; links to Settings → Farm Management for add / manage.
function FarmSwitcher() {
  const navigate = useNavigate()
  const { activeFarms, currentFarm, currentFarmId, switchFarm } = useFarm()
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [open])

  async function choose(id: string) {
    setOpen(false)
    if (id === currentFarmId) return
    try {
      await switchFarm(id)
      toast.success(t('farmSwitched'))
    } catch {
      toast.error(t('couldNotSwitchFarms'))
    }
  }

  return (
    <div className="relative border-b border-neutral-100 px-2.5 py-2" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 rounded-xl border border-neutral-200 px-3 py-2 transition-colors hover:bg-neutral-50"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <MapPin className="size-3.5 flex-shrink-0 text-emerald-600" />
        <span className="flex-1 truncate text-left text-xs font-semibold text-neutral-700">
          {currentFarm?.name ?? t('selectFarmPlaceholder')}
        </span>
        <ChevronDown
          className={`size-3.5 flex-shrink-0 text-neutral-400 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute left-2.5 right-2.5 top-full z-20 mt-1 overflow-hidden rounded-xl border border-neutral-200 bg-white py-1 shadow-lg"
        >
          <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
            {t('switchFarm')}
          </div>
          {activeFarms.map((farm) => (
            <button
              key={farm.id}
              type="button"
              role="menuitem"
              onClick={() => void choose(farm.id)}
              className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors ${
                farm.id === currentFarmId
                  ? 'bg-emerald-50/60 font-semibold text-emerald-700'
                  : 'text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              {farm.id === currentFarmId ? (
                <Check className="size-3.5 flex-shrink-0 text-emerald-600" />
              ) : (
                <span className="size-3.5 flex-shrink-0" />
              )}
              <span className="truncate">{farm.name}</span>
            </button>
          ))}
          <div className="mt-1 border-t border-neutral-100 pt-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                navigate('/settings?tab=farms')
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-emerald-600 transition-colors hover:bg-emerald-50"
            >
              <Plus className="size-3.5 flex-shrink-0" />
              <span>{t('addNewFarm')}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                navigate('/settings?tab=farms')
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-neutral-600 transition-colors hover:bg-neutral-50"
            >
              <FarmIcon className="size-3.5 flex-shrink-0 text-neutral-400" />
              <span>{t('manageFarms')}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export function Sidebar() {
  const { user, signOutUser } = useAuth()
  const { t } = useLanguage()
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
      // The goodbye card says it's done — no extra "Signed out" message.
      await logOutWithGoodbye(user?.displayName, async () => {
        await signOutUser()
        navigate('/login', { replace: true })
      })
    } catch (error) {
      toast.error(friendlyAuthError(error, t))
    }
  }

  const displayName = user?.displayName || user?.email || 'Owner'
  const initial = displayName.charAt(0).toUpperCase()

  return (
    <aside className="fixed inset-y-0 left-0 z-30 flex w-60 flex-col border-r border-neutral-200 bg-white">
      {/* Logo */}
      <div className="flex items-center gap-3 border-b border-neutral-100 px-5 py-4">
        <BrandMark size={36} rounded="xl" subtitle={t('ownerPortal')} headerLogo />
      </div>

      {/* Farm switcher */}
      <FarmSwitcher />

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-2">
        {NAV_ITEMS.map(({ to, labelKey, descKey, icon: Icon, enabled }) => {
          const text = t(labelKey)
          if (!enabled) {
            return (
              <div
                key={to}
                aria-disabled="true"
                title="Coming in a later slice"
                className="flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-neutral-600 opacity-40"
              >
                <Icon className="size-5 flex-shrink-0 text-neutral-400" />
                <span className="truncate">{text}</span>
              </div>
            )
          }

          return (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `group relative flex items-center gap-3 rounded-xl px-3 py-1.5 text-sm font-medium transition-all duration-150 ${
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
                  {/* Long names (Breeding & Farrowing, Filipino) wrap — never cut off. */}
                  <span className="min-w-0 leading-snug">
                    <span className="block">{text}</span>
                    <span
                      className={`mt-0.5 block text-[11px] font-normal leading-snug ${
                        isActive ? 'text-emerald-700/75' : 'text-neutral-500'
                      }`}
                    >
                      {t(descKey)}
                    </span>
                  </span>
                  {isActive && (
                    // In the right padding — takes no width, so the name never re-wraps.
                    <span className="absolute right-1.5 top-1/2 size-1.5 -translate-y-1/2 rounded-full bg-emerald-500" />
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
              <span className="block text-xs text-neutral-500">{t('farmOwner')}</span>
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
                <span>{t('logOut')}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  )
}
