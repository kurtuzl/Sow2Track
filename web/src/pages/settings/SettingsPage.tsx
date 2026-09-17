import { useEffect, useRef, useState, type ComponentType } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  Archive,
  Bell,
  Building2,
  Check,
  ChevronRight,
  HelpCircle,
  Info,
  Languages,
  Lock,
  LogOut,
  MapPin,
  MoreVertical,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  User,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../../hooks/useAuth'
import { useFarm } from '../../hooks/useFarm'
import { friendlyAuthError } from '../../lib/authErrors'
import { AddFarmModal } from '../../components/farms/AddFarmModal'
import { EditFarmModal } from '../../components/farms/EditFarmModal'
import { AccountSettingsModal } from '../../components/settings/AccountSettingsModal'
import { ChangePasswordModal } from '../../components/settings/ChangePasswordModal'
import { LanguageSettingsModal } from '../../components/settings/LanguageSettingsModal'
import { NotificationSettingsModal } from '../../components/settings/NotificationSettingsModal'
import { HelpSupportModal } from '../../components/settings/HelpSupportModal'
import { AboutModal } from '../../components/settings/AboutModal'
import type { Farm } from '../../lib/types'

interface SettingsRow {
  icon: ComponentType<{ className?: string }>
  label: string
  description: string
  onClick: () => void
}

// One tappable row, matching the Figma Make Settings screen's row style
// (icon badge + label/description + chevron).
function SettingsRows({ items }: { items: SettingsRow[] }) {
  return (
    <div className="rounded-2xl border border-neutral-100 bg-white shadow-sm">
      {items.map((item, index) => {
        const Icon = item.icon
        return (
          <button
            key={item.label}
            type="button"
            onClick={item.onClick}
            className={`flex w-full items-center gap-4 p-4 text-left transition-colors hover:bg-neutral-50 ${
              index !== items.length - 1 ? 'border-b border-neutral-100' : ''
            }`}
          >
            <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-emerald-50">
              <Icon className="size-5 text-emerald-600" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-medium text-neutral-900">{item.label}</div>
              <div className="text-sm text-neutral-500">{item.description}</div>
            </div>
            <ChevronRight className="size-5 flex-shrink-0 text-neutral-400" />
          </button>
        )
      })}
    </div>
  )
}

// Excludes visually-ambiguous characters (0/O, 1/I) so the code is easy to
// read back and retype correctly.
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const CODE_DIGITS = '23456789'

// A fresh, random mixed-alphanumeric code for each Delete Farm attempt — the
// Owner must type it back exactly to enable the Delete button. Guaranteed to
// contain at least one letter and one digit.
function generateConfirmationCode(length = 6): string {
  const pick = (set: string) => set[Math.floor(Math.random() * set.length)]
  const all = CODE_LETTERS + CODE_DIGITS
  const chars = [pick(CODE_LETTERS), pick(CODE_DIGITS)]
  while (chars.length < length) chars.push(pick(all))
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}

// Full Owner Settings screen (Phase 1) — Figma Make Settings screen's Account,
// Farms, Support, and Session sections. Language/Notification Settings,
// Notification Timing, and the Caretaker-only Farm Membership section are
// explicitly out of scope for this phase.
export function SettingsPage() {
  const navigate = useNavigate()
  const { signOutUser } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const { farms, currentFarmId, switchFarm, archiveFarm, restoreFarm, deleteFarm } =
    useFarm()

  const [showAdd, setShowAdd] = useState(() => searchParams.get('tab') === 'farms')
  const [editing, setEditing] = useState<Farm | null>(null)
  const [archivingId, setArchivingId] = useState<string | null>(null)
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deleteCode, setDeleteCode] = useState('')
  const [codeInput, setCodeInput] = useState('')
  const [busy, setBusy] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  const [showAccount, setShowAccount] = useState(false)
  const [showChangePassword, setShowChangePassword] = useState(false)
  const [showLanguage, setShowLanguage] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const [showAbout, setShowAbout] = useState(false)

  // Identical to the sidebar's own sign-out — not a second implementation.
  async function handleLogout() {
    try {
      await signOutUser()
      toast.success('Signed out.')
      navigate('/login', { replace: true })
    } catch (error) {
      toast.error(friendlyAuthError(error))
    }
  }

  useEffect(() => {
    if (!menuOpenId) return
    function onClick(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpenId(null)
      }
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [menuOpenId])

  useEffect(() => {
    // The sidebar's "Add New Farm" / "Manage Farms" links deep-link here via
    // `?tab=farms` to auto-open the Add Farm modal (read once above, into
    // `showAdd`'s initial state). Strip it from the URL immediately after —
    // this page remounts on every farm switch (AppLayout keys the route by
    // farm id so it re-fetches), and if the query string still said
    // `tab=farms` the next remount's initial state would read it again and
    // pop the Add Farm modal back open on its own.
    if (searchParams.get('tab') === 'farms') {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          next.delete('tab')
          return next
        },
        { replace: true },
      )
    }
    // Deliberately run once per mount only — see comment above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleSwitch(id: string) {
    try {
      await switchFarm(id)
      toast.success('Farm switched.')
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not switch farms.',
      )
    }
  }

  async function handleArchive() {
    if (!archivingId) return
    setBusy(true)
    try {
      await archiveFarm(archivingId)
      toast.success('Farm archived')
      setArchivingId(null)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not archive the farm.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function handleRestore(id: string) {
    try {
      await restoreFarm(id)
      toast.success('Farm restored')
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not restore the farm.',
      )
    }
  }

  function openDeleteDialog(id: string) {
    setDeletingId(id)
    setDeleteCode(generateConfirmationCode())
    setCodeInput('')
  }

  function closeDeleteDialog() {
    setDeletingId(null)
    setCodeInput('')
  }

  const codeMatches =
    deletingId != null && codeInput.trim().toUpperCase() === deleteCode

  async function handleDelete() {
    if (!deletingId || !codeMatches) return
    setBusy(true)
    try {
      await deleteFarm(deletingId)
      toast.success('Farm deleted')
      closeDeleteDialog()
    } catch (error) {
      // The backend rejects unless the farm is archived and empty — surface
      // that message rather than a generic one. Nothing is removed; the
      // dialog stays open (with the same code) so the Owner can retry.
      toast.error(
        error instanceof Error ? error.message : 'Could not delete the farm.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-full bg-neutral-50">
      <div className="px-8 py-6">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-neutral-900">Settings</h1>
          <p className="mt-1 text-sm text-neutral-500">
            Manage your account and app preferences
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Left column: Account + Farm Management */}
          <div className="space-y-6">
            <div>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                Account
              </h2>
              <SettingsRows
                items={[
                  {
                    icon: User,
                    label: 'Account Settings',
                    description: 'Manage your name and email',
                    onClick: () => setShowAccount(true),
                  },
                  {
                    icon: Lock,
                    label: 'Change Password',
                    description: 'Update your account password',
                    onClick: () => setShowChangePassword(true),
                  },
                ]}
              />
            </div>

            <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
              Farm Management
            </h2>
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 transition-colors hover:text-emerald-700"
            >
              <Plus className="size-3.5" />
              Add Farm
            </button>
          </div>

          {/* No overflow-hidden here — the per-row kebab dropdown is
              absolutely positioned and would get clipped by this container,
              especially for the last row in the list. */}
          <div className="rounded-2xl border border-neutral-100 bg-white shadow-sm">
            {farms.length === 0 ? (
              <div className="p-6 text-center text-sm text-neutral-400">
                No farms yet.
              </div>
            ) : (
              farms.map((farm, idx) => {
                const isArchived = farm.status === 'archived'
                // A last active farm can't be archived (backend-enforced); grey
                // the menu item out rather than let the Owner hit an error.
                const activeCount = farms.filter((f) => f.status === 'active').length
                const canArchive = isArchived || activeCount > 1

                return (
                  <div
                    key={farm.id}
                    className={`flex items-center gap-3 p-4 ${
                      idx !== farms.length - 1 ? 'border-b border-neutral-100' : ''
                    } ${isArchived ? 'opacity-50' : ''}`}
                  >
                    <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-emerald-50">
                      <Building2 className="size-5 text-emerald-600" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium text-neutral-900">
                          {farm.name}
                        </span>
                        {farm.id === currentFarmId && (
                          <span className="flex flex-shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                            <Check className="size-2.5" /> Active
                          </span>
                        )}
                        {isArchived && (
                          <span className="flex-shrink-0 rounded-full border border-neutral-200 bg-neutral-100 px-1.5 py-0.5 text-[10px] font-bold text-neutral-400">
                            Archived
                          </span>
                        )}
                      </div>
                      {farm.location && (
                        <div className="mt-0.5 flex items-center gap-1">
                          <MapPin className="size-3 text-neutral-400" />
                          <span className="truncate text-xs text-neutral-500">
                            {farm.location}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-shrink-0 items-center gap-1">
                      {!isArchived && farm.id !== currentFarmId && (
                        <button
                          type="button"
                          onClick={() => void handleSwitch(farm.id)}
                          className="rounded-lg border border-emerald-300 px-2.5 py-1.5 text-xs font-medium text-emerald-600 transition-colors hover:bg-emerald-50"
                        >
                          Switch
                        </button>
                      )}

                      {/* Farm actions — exactly Edit / Archive-Restore / Delete. */}
                      <div
                        className="relative"
                        ref={menuOpenId === farm.id ? menuRef : undefined}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setMenuOpenId((v) => (v === farm.id ? null : farm.id))
                          }
                          aria-label="More actions"
                          aria-haspopup="menu"
                          aria-expanded={menuOpenId === farm.id}
                          title="More actions"
                          className="rounded-lg p-1.5 text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-600"
                        >
                          <MoreVertical className="size-4" />
                        </button>
                        {menuOpenId === farm.id && (
                          <div
                            role="menu"
                            className="absolute right-0 top-full z-10 mt-1 w-44 overflow-hidden rounded-2xl border border-neutral-200 bg-white py-1 shadow-lg"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setMenuOpenId(null)
                                setEditing(farm)
                              }}
                              className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-neutral-700 transition-colors hover:bg-neutral-50"
                            >
                              <Pencil className="size-4" />
                              Edit
                            </button>

                            {isArchived ? (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setMenuOpenId(null)
                                  void handleRestore(farm.id)
                                }}
                                className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-blue-600 transition-colors hover:bg-blue-50"
                              >
                                <RotateCcw className="size-4" />
                                Restore
                              </button>
                            ) : (
                              <button
                                type="button"
                                role="menuitem"
                                disabled={!canArchive}
                                title={
                                  canArchive
                                    ? undefined
                                    : 'You must keep at least one active farm.'
                                }
                                onClick={() => {
                                  if (!canArchive) return
                                  setMenuOpenId(null)
                                  setArchivingId(farm.id)
                                }}
                                className={`flex w-full items-center gap-3 px-4 py-2.5 text-sm transition-colors ${
                                  canArchive
                                    ? 'text-amber-600 hover:bg-amber-50'
                                    : 'cursor-not-allowed text-amber-200'
                                }`}
                              >
                                <Archive className="size-4" />
                                Archive
                              </button>
                            )}

                            {/* Delete does not require archiving first — it is
                                always available; the backend still refuses
                                unless the farm has zero remaining records. */}
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setMenuOpenId(null)
                                openDeleteDialog(farm.id)
                              }}
                              className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-red-600 transition-colors hover:bg-red-50"
                            >
                              <Trash2 className="size-4" />
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
            </div>
          </div>

          {/* Right column: Preferences + Support + Session */}
          <div className="space-y-6">
            <div>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                Preferences
              </h2>
              <SettingsRows
                items={[
                  {
                    icon: Languages,
                    label: 'Language Settings',
                    description: 'Change app language',
                    onClick: () => setShowLanguage(true),
                  },
                  {
                    icon: Bell,
                    label: 'Notification Settings',
                    description: 'Configure alerts and reminders',
                    onClick: () => setShowNotifications(true),
                  },
                ]}
              />
            </div>

            <div>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                Support
              </h2>
              <SettingsRows
                items={[
                  {
                    icon: HelpCircle,
                    label: 'Help & Support',
                    description: 'Get help and contact support',
                    onClick: () => setShowHelp(true),
                  },
                  {
                    icon: Info,
                    label: 'About',
                    description: 'App version and information',
                    onClick: () => setShowAbout(true),
                  },
                ]}
              />
            </div>

            <div>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                Session
              </h2>
              <div className="rounded-2xl border border-neutral-100 bg-white shadow-sm">
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="flex w-full items-center gap-4 p-4 text-left transition-colors hover:bg-red-50"
                >
                  <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-red-50">
                    <LogOut className="size-5 text-red-600" />
                  </div>
                  <div className="flex-1">
                    <div className="font-medium text-red-600">Log Out</div>
                    <div className="text-sm text-red-500">Sign out of your account</div>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showAccount && <AccountSettingsModal onClose={() => setShowAccount(false)} />}
      {showChangePassword && (
        <ChangePasswordModal onClose={() => setShowChangePassword(false)} />
      )}
      {showLanguage && <LanguageSettingsModal onClose={() => setShowLanguage(false)} />}
      {showNotifications && (
        <NotificationSettingsModal onClose={() => setShowNotifications(false)} />
      )}
      {showHelp && <HelpSupportModal onClose={() => setShowHelp(false)} />}
      {showAbout && <AboutModal onClose={() => setShowAbout(false)} />}

      {showAdd && <AddFarmModal onClose={() => setShowAdd(false)} />}
      {editing && (
        <EditFarmModal farm={editing} onClose={() => setEditing(null)} />
      )}

      {archivingId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-6">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start gap-3">
              <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-amber-100">
                <AlertCircle className="size-5 text-amber-600" />
              </div>
              <div>
                <h3 className="mb-1 font-semibold text-neutral-900">
                  Archive this farm?
                </h3>
                <p className="text-sm leading-relaxed text-neutral-500">
                  The farm will be archived and hidden from the farm switcher. Its
                  data is preserved and can be restored later.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setArchivingId(null)}
                className="flex-1 rounded-xl border border-neutral-300 py-3 font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleArchive}
                disabled={busy}
                className="flex-1 rounded-xl bg-amber-600 py-3 font-semibold text-white transition-colors hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Archive
              </button>
            </div>
          </div>
        </div>
      )}

      {deletingId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-6">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start gap-3">
              <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-red-100">
                <Trash2 className="size-5 text-red-600" />
              </div>
              <div>
                <h3 className="mb-1 font-semibold text-neutral-900">
                  Delete this farm?
                </h3>
                <p className="text-sm leading-relaxed text-neutral-500">
                  This permanently removes the farm. Only possible when it has
                  no sows, boars, breedings, tasks, or health assessments left.
                  This cannot be undone.
                </p>
              </div>
            </div>

            <div className="mb-4 rounded-xl bg-neutral-50 p-4">
              <p className="mb-2 text-sm font-medium text-neutral-700">
                To permanently delete this farm, type the code below:
              </p>
              <div
                aria-hidden="true"
                className="mb-3 select-none rounded-lg border border-dashed border-neutral-300 bg-white py-2 text-center font-mono text-xl font-bold tracking-[0.3em] text-neutral-900"
              >
                {deleteCode}
              </div>
              <label htmlFor="farm-delete-code" className="sr-only">
                Confirmation code
              </label>
              <input
                id="farm-delete-code"
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="Enter code"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-center font-mono uppercase tracking-widest text-neutral-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={closeDeleteDialog}
                className="flex-1 rounded-xl border border-neutral-300 py-3 font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={busy || !codeMatches}
                className="flex-1 rounded-xl bg-red-600 py-3 font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Delete Farm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
