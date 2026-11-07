import { Bell } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLanguage } from '../../hooks/useLanguage'
import { useNotifications } from '../../hooks/useNotifications'
import { notificationDestination } from '../../lib/notifications'
import { toDoCount as countToDo } from '../../lib/notificationStyle'
import type { AppNotification } from '../../lib/types'
import { NotificationPanel } from './NotificationPanel'
import { refreshWebPush } from '../../lib/webPush'

export function NotificationBell() {
  const { t } = useLanguage()
  const { notifications, refresh, markRead } = useNotifications()
  // The red badge: how many things need you (not how much news is unread).
  const toDoCount = countToDo(notifications)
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

  // A web pop-up was clicked (Sow2Track opened with ?openNotification=…, or
  // it was already open and the pop-up said so): open that notification as
  // the list does. Not in this farm's list: the list opens instead.
  const pending = useRef<string | null>(new URLSearchParams(window.location.search).get('openNotification'))
  const [pendingTick, setPendingTick] = useState(0)
  const refreshed = useRef(false)
  useEffect(() => {
    // Pop-ups on here: save this browser's (maybe new) token again.
    void refreshWebPush()
    if (!('serviceWorker' in navigator)) return
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; id?: string } | null
      if (data?.type === 'openNotification' && data.id) {
        pending.current = String(data.id)
        refreshed.current = false
        setPendingTick((n) => n + 1)
      }
    }
    navigator.serviceWorker.addEventListener('message', onMessage)
    return () => navigator.serviceWorker.removeEventListener('message', onMessage)
  }, [])
  const showList = () => setOpen(true)
  useEffect(() => {
    const id = pending.current
    if (!id) return
    const found = notifications.find((n) => n.id === id)
    if (found) {
      pending.current = null
      handleSelect(found)
    } else if (!refreshed.current) {
      // Maybe it is new: get the list once more.
      refreshed.current = true
      void refresh()
    } else {
      pending.current = null
      showList()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleSelect / showList only navigate or open
  }, [pendingTick, notifications])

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
