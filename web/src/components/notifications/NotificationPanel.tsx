import { useState } from 'react'
import { Bell, X } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { useNotifications } from '../../hooks/useNotifications'
import { getTodayString, toISODate } from '../../lib/dates'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import type { AppNotification } from '../../lib/types'
import type { TranslationKey } from '../../lib/i18n/translations'
import { NotificationItem } from './NotificationItem'
import {
  groupNews,
  isDueTodayTab,
  isFromCaretaker,
  isOld,
  isOverdueTab,
  isToDo,
  matchesName,
  type NameFilter,
  type NotificationGroup,
} from '../../lib/notificationStyle'

// Simple: everything, what's due today (or waiting for a decision), what's
// late, and what caretakers did.
type Tab = 'all' | 'dueToday' | 'overdue' | 'caretaker'
const TABS: { key: Tab; labelKey: TranslationKey }[] = [
  { key: 'all', labelKey: 'notifTabAll' },
  { key: 'dueToday', labelKey: 'notifTabDueToday' },
  { key: 'overdue', labelKey: 'notifTabOverdue' },
  { key: 'caretaker', labelKey: 'notifTabCaretaker' },
]
const inTab = (tab: Tab, n: AppNotification, today: string): boolean =>
  tab === 'dueToday'
    ? isDueTodayTab(n, today)
    : tab === 'overdue'
      ? isOverdueTab(n, today)
      : tab === 'caretaker'
        ? isFromCaretaker(n)
        : true

/** Today / Yesterday / Earlier, by the notification's own day. */
function groupOf(notification: AppNotification, today: string): 'today' | 'yesterday' | 'earlier' {
  const date = notification.createdAt ? new Date(notification.createdAt) : null
  if (!date || Number.isNaN(date.getTime())) return 'earlier'
  const day = toISODate(date)
  return day === today ? 'today' : day === addDaysToDate(today, -1) ? 'yesterday' : 'earlier'
}
const GROUP_KEY: Record<'today' | 'yesterday' | 'earlier', TranslationKey> = {
  today: 'notifGroupToday',
  yesterday: 'notifGroupYesterday',
  earlier: 'notifGroupEarlier',
}

export function NotificationPanel({
  onSelect,
}: {
  onSelect: (notification: AppNotification) => void
}) {
  const { t } = useLanguage()
  const { notifications, unreadCount, status, error, markAllRead } = useNotifications()
  const today = getTodayString()
  const [tab, setTab] = useState<Tab>('all')
  const [byName, setByName] = useState<NameFilter | null>(null)
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const [showOlder, setShowOlder] = useState(false)
  const counts: Partial<Record<Tab, number>> = {
    dueToday: notifications.filter((n) => isDueTodayTab(n, today)).length,
    overdue: notifications.filter((n) => isOverdueTab(n, today)).length,
  }

  const matching = notifications.filter((n) => inTab(tab, n, today) && (!byName || matchesName(n, byName)))
  // Older than 30 days: behind "Show older" (anything still to do always shows).
  const older = matching.filter((n) => isOld(n, today) && !isToDo(n, today))
  const shown = showOlder ? matching : matching.filter((n) => !older.includes(n))
  const groups = (['today', 'yesterday', 'earlier'] as const)
    .map((g) => ({ g, items: groupNews(shown.filter((n) => groupOf(n, today) === g)) }))
    .filter((x) => x.items.length > 0)
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const row = (notification: AppNotification, g: string) => (
    <NotificationItem
      key={notification.id}
      notification={notification}
      onSelect={onSelect}
      withDate={g === 'earlier'}
      onPickName={setByName}
    />
  )
  const groupRows = ({ lead, rest }: NotificationGroup, g: string) => (
    <div key={lead.id} data-testid="notification-group">
      {row(lead, g)}
      {rest.length > 0 && (
        <>
          {open.has(lead.id) && (
            <div className="ml-12 border-l-2 border-neutral-100">{rest.map((n) => row(n, g))}</div>
          )}
          <button
            type="button"
            data-testid="notification-group-toggle"
            onClick={() => toggle(lead.id)}
            className="-mt-1 mb-2 ml-16 text-xs font-medium text-emerald-700 hover:text-emerald-800"
          >
            {open.has(lead.id) ? t('notifShowLess') : t('notifShowMore', { n: rest.length })}
          </button>
        </>
      )}
    </div>
  )

  return (
    // One fixed height on every tab, so it doesn't jump.
    <div className="flex h-[min(32rem,80vh)] w-80 flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-xl sm:w-[26rem]">
      <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3">
        <span className="text-sm font-semibold text-neutral-900">
          {t('notificationsTitle')}
          {unreadCount > 0 && (
            <span data-testid="notifications-new-count" className="ml-1.5 text-xs font-normal text-neutral-500">
              · {t('notifNewCount', { n: unreadCount })}
            </span>
          )}
        </span>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void markAllRead()}
            className="text-xs font-medium text-emerald-600 transition-colors hover:text-emerald-700"
          >
            {t('markAllRead')}
          </button>
        )}
      </div>

      {notifications.length > 0 && (
        <div role="tablist" className="flex gap-1.5 border-b border-neutral-100 px-4 py-2">
          {TABS.map(({ key, labelKey }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              data-testid={`notifications-tab-${key}`}
              onClick={() => setTab(key)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                tab === key
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : 'border-neutral-200 text-neutral-600 hover:bg-neutral-50'
              }`}
            >
              {t(labelKey)}
              {/* How many, at a glance (red for late, amber for today). */}
              {(counts[key] ?? 0) > 0 && (
                <span
                  data-testid={`notifications-count-${key}`}
                  className={`ml-1.5 inline-flex min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-semibold ${
                    tab === key
                      ? 'bg-white text-emerald-800'
                      : key === 'overdue'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {counts[key]}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
      {/* Tapped a sow / caretaker name: only theirs. */}
      {byName && (
        <div
          data-testid="notifications-showing"
          className="flex items-center gap-2 border-b border-neutral-100 bg-neutral-50 px-4 py-1.5 text-xs text-neutral-600"
        >
          <span>
            {t('notifShowing')} <strong className="font-semibold text-neutral-900">{byName.name}</strong>
          </span>
          <button
            type="button"
            data-testid="notifications-showing-clear"
            onClick={() => setByName(null)}
            aria-label={t('notifClearFilter')}
            className="ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium text-emerald-700 hover:bg-emerald-50"
          >
            <X className="size-3" />
            {t('notifClearFilter')}
          </button>
        </div>
      )}

      <div key={`${tab}-${byName?.name ?? ''}`} className="anim-page flex-1 overflow-y-auto">
        {status === 'loading' && notifications.length === 0 ? (
          <div className="flex items-center justify-center py-10 text-sm text-neutral-400">…</div>
        ) : status === 'error' ? (
          <div className="px-4 py-8 text-center text-sm text-red-600">
            {error || t('couldNotLoadNotifications')}
          </div>
        ) : notifications.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <Bell className="size-8 text-neutral-300" />
            <p className="text-sm font-medium text-neutral-700">{t('noNotificationsTitle')}</p>
            <p className="text-xs text-neutral-400">{t('noNotificationsMessage')}</p>
          </div>
        ) : groups.length === 0 ? (
          <p className="flex h-full items-center justify-center px-4 text-center text-sm text-neutral-500">{t('notifTabEmpty')}</p>
        ) : (
          groups.map(({ g, items }) => (
            <section key={g} data-testid={`notifications-group-${g}`}>
              <h3 className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                {t(GROUP_KEY[g])}
              </h3>
              <div className="anim-list divide-y divide-neutral-100">{items.map((group) => groupRows(group, g))}</div>
            </section>
          ))
        )}
        {status !== 'error' && !showOlder && older.length > 0 && (
          <button
            type="button"
            data-testid="notifications-show-older"
            onClick={() => setShowOlder(true)}
            className="block w-full border-t border-neutral-100 py-3 text-center text-xs font-medium text-emerald-700 hover:bg-neutral-50"
          >
            {t('notifShowOlder', { n: older.length })}
          </button>
        )}
      </div>
    </div>
  )
}
