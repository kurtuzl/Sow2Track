import { Bell } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLanguage } from '../../hooks/useLanguage'
import { useNotifications } from '../../hooks/useNotifications'
import { notificationDestination } from '../../lib/notifications'
import { isToDo } from '../../lib/notificationStyle'
import type { AppNotification } from '../../lib/types'
import { NotificationPanel } from './NotificationPanel'

export function NotificationBell() {
  const { t } = useLanguage()
  const { notifications, refresh, markRead } = useNotifications()
  // The red badge: how many things need you (not how much news is unread).
  const toDoCount = notifications.filter((n) => isToDo(n)).length
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onClick(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [open])

  function toggle() {
    setOpen((v) => {
      const next = !v
      if (next) void refresh()
      return next
    })
  }

  // Mark read (optimistic, existing mechanism), close the panel, then go to
  // the notification's own record — see lib/notifications.ts for where each
  // type lands and which id it carries.
  function handleSelect(notification: AppNotification) {
    void markRead(notification.id)
    setOpen(false)
    const { path, state } = notificationDestination(notification)
    navigate(path, state ? { state } : undefined)
  }

  return (
    <div className="relative" ref={wrapperRef}>
      <button
        type="button"
        aria-label={t('notificationsTitle')}
        onClick={toggle}
        className="relative rounded-xl p-2 text-neutral-600 transition-colors hover:bg-neutral-100"
      >
        <Bell className="size-5" />
        {toDoCount > 0 && (
          <span
            data-testid="notifications-badge"
            className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white"
          >
            {toDoCount > 9 ? '9+' : toDoCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-20 mt-2">
          <NotificationPanel onSelect={handleSelect} />
        </div>
      )}
    </div>
  )
}
