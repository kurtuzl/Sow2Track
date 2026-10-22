import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../hooks/useAuth'
import { useFarm } from '../hooks/useFarm'
import { ApiError } from '../lib/api/client'
import { notificationApi } from '../lib/api/notifications'
import { emitLiveRefresh } from '../lib/liveRefresh'
import { normalizeNotifications } from '../lib/notifications'
import type { AppNotification } from '../lib/types'
import { NotificationContext, type NotificationContextValue } from './notification-context'

/** How often the open bell checks for new notifications. Something new
 *  usually means someone changed the farm, so pages refresh too. */
const BELL_REFRESH_MS = 30 * 1000

/**
 * Phase 4 — in-app notifications only (no push, no background scheduler; see
 * the Phase 4 checkpoint report). The backend generates any notifications
 * that are now due the moment `list()` is called, so simply fetching here —
 * on mount, and whenever the caller asks via `refresh()` — is what makes
 * generation happen. There is no polling: the badge/list only update when
 * this provider (re)fetches.
 */
export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { currentFarmId } = useFarm()
  const uid = user?.uid ?? null

  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)
  const loadedForKey = useRef<string | null>(null)
  // Ids already seen for this account + farm; a new one tells the open page
  // to re-read its data (lib/liveRefresh).
  const seenIds = useRef<{ key: string; ids: Set<string> } | null>(null)

  const refresh = useCallback(async () => {
    if (!uid || !currentFarmId) return
    setStatus((s) => (s === 'ready' ? s : 'loading'))
    try {
      const { notifications: raw } = await notificationApi.list()
      // Legacy/unknown types are mapped or dropped before they reach the
      // panel, and the badge counts exactly what the panel can show.
      const list = normalizeNotifications(raw)
      const key = `${uid}:${currentFarmId}`
      const seen = seenIds.current
      if (seen && seen.key === key && list.some((n) => !seen.ids.has(n.id))) emitLiveRefresh()
      seenIds.current = { key, ids: new Set(list.map((n) => n.id)) }
      setNotifications(list)
      setUnreadCount(list.filter((n) => !n.read).length)
      setError(null)
      setStatus('ready')
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not load your notifications.',
      )
      setStatus('error')
    }
  }, [uid, currentFarmId])

  // Fetch once per signed-in account + active farm (re-fetches on a farm
  // switch, since notifications are farm-scoped exactly like every other
  // record type).
  useEffect(() => {
    if (!uid || !currentFarmId) return
    const key = `${uid}:${currentFarmId}`
    if (loadedForKey.current === key) return
    loadedForKey.current = key
    void refresh()
  }, [uid, currentFarmId, refresh])

  // The bell keeps itself up to date while the page is open: every couple of
  // minutes (only while the tab is visible) and whenever you come back to it.
  useEffect(() => {
    if (!uid || !currentFarmId) return
    const visible = () => document.visibilityState === 'visible'
    const timer = window.setInterval(() => {
      if (visible()) void refresh()
    }, BELL_REFRESH_MS)
    const onBack = () => {
      if (visible()) void refresh()
    }
    document.addEventListener('visibilitychange', onBack)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onBack)
    }
  }, [uid, currentFarmId, refresh])

  const markRead = useCallback(async (id: string) => {
    const target = notifications.find((n) => n.id === id)
    if (!target || target.read) return
    // Optimistic — the panel should feel instant; a failure below reverts it.
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
    setUnreadCount((c) => Math.max(0, c - 1))
    try {
      await notificationApi.markRead(id)
    } catch {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: false } : n)))
      setUnreadCount((c) => c + 1)
    }
  }, [notifications])

  const markAllRead = useCallback(async () => {
    const unread = notifications.filter((n) => !n.read)
    if (unread.length === 0) return
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
    setUnreadCount(0)
    try {
      await notificationApi.markAllRead()
    } catch {
      // Best-effort revert — a follow-up refresh() will reconcile either way.
      setNotifications((prev) =>
        prev.map((n) => (unread.some((u) => u.id === n.id) ? { ...n, read: false } : n)),
      )
      setUnreadCount(unread.length)
    }
  }, [notifications])

  const value: NotificationContextValue = {
    notifications,
    unreadCount,
    status,
    error,
    refresh,
    markRead,
    markAllRead,
  }

  return (
    <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>
  )
}
