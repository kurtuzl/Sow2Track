import { Bell } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { useNotifications } from '../../hooks/useNotifications'
import type { AppNotification } from '../../lib/types'
import { NotificationItem } from './NotificationItem'

export function NotificationPanel({
  onSelect,
}: {
  onSelect: (notification: AppNotification) => void
}) {
  const { t } = useLanguage()
  const { notifications, unreadCount, status, error, markAllRead } = useNotifications()

  return (
    <div className="flex max-h-[28rem] w-80 flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-xl sm:w-96">
      <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3">
        <span className="text-sm font-semibold text-neutral-900">{t('notificationsTitle')}</span>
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

      <div className="flex-1 overflow-y-auto">
        {status === 'loading' && notifications.length === 0 ? (
          <div className="flex items-center justify-center py-10 text-sm text-neutral-400">
            …
          </div>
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
        ) : (
          <div className="divide-y divide-neutral-100">
            {notifications.map((notification) => (
              <NotificationItem
                key={notification.id}
                notification={notification}
                onSelect={onSelect}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
