import { Bell } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLanguage } from '../../hooks/useLanguage'
import { useNotifications } from '../../hooks/useNotifications'
import type { AppNotification } from '../../lib/types'
import { NotificationPanel } from './NotificationPanel'

// Where tapping a notification takes the Owner — reuses existing routes only
// (no new screens/deep links added for Phase 4; Phase 11 adds cases for the
// five new Owner-notify-on-Caretaker-action types, still reusing only
// existing routes).
function routeFor(notification: AppNotification): string {
  switch (notification.type) {
    case 'farrowingReminder':
    case 'farrowingRecorded':
      return notification.sowId ? `/sows/${notification.sowId}` : '/gestation'
    case 'sowAttention':
    case 'healthAssessmentCreated':
    case 'healthAssessmentUpdated':
      return notification.sowId ? `/sows/${notification.sowId}` : '/sow-condition'
    case 'taskReminder':
    case 'taskOverdue':
    case 'taskCompleted':
    case 'taskReopened':
    case 'taskCreated':
    case 'taskEdited':
    case 'taskDeleted':
      return '/tasks'
    case 'caretakerJoined':
    case 'invitationDeclined':
    case 'caretakerLeaveRequested':
      return '/caretaker'
  }
}

export function NotificationBell() {
  const { t } = useLanguage()
  const { unreadCount, refresh, markRead } = useNotifications()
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

  function handleSelect(notification: AppNotification) {
    void markRead(notification.id)
    setOpen(false)
    const route = routeFor(notification)
    // Task notifications carry a taskId but no reliable status of their own —
    // TasksPage re-resolves the task's CURRENT completed/overdue state from
    // its own already-loaded list and picks the matching filter tab itself,
    // rather than trusting whatever the notification's type implied when it
    // was created (see TasksPage's `openTaskId` navigation-state effect).
    const isTaskNotification =
      notification.type === 'taskReminder' ||
      notification.type === 'taskOverdue' ||
      notification.type === 'taskCompleted' ||
      notification.type === 'taskReopened' ||
      notification.type === 'taskCreated' ||
      notification.type === 'taskEdited' ||
      notification.type === 'taskDeleted'
    // Always pass `openTaskId` for task notifications, even when it's `null`
    // (the two "deleted" types never have one) — TasksPage distinguishes
    // "arrived from a task notification but the task is gone" from "arrived
    // some other way" by the presence of this key in nav state, not just its
    // value, so it can show a clear message instead of silently landing on
    // the generic page.
    if (isTaskNotification) {
      navigate(route, { state: { openTaskId: notification.taskId } })
    } else {
      navigate(route)
    }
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
        {unreadCount > 0 && (
          <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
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
