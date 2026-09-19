import type { AppNotification } from '../types'
import { apiRequest } from './client'

/**
 * Notifications data access (Phase 4).
 *
 * Talks to the real backend `/api/notifications` endpoints (Owner-protected,
 * farm-scoped — mirrors `lib/api/tasks.ts`). `list()` both triggers the
 * backend's lazy/on-demand generation and returns the current list in one
 * request; there is no separate "generate" call and no background polling
 * here (Phase 4 does not add a scheduler — see the Phase 4 checkpoint
 * report). Callers decide when to re-fetch (e.g. opening the bell, or after
 * marking something read).
 */

export interface NotificationApi {
  list(): Promise<{ notifications: AppNotification[]; unreadCount: number }>
  markRead(id: string): Promise<AppNotification>
  markAllRead(): Promise<number>
}

export const notificationApi: NotificationApi = {
  async list() {
    const res = await apiRequest<{ notifications: AppNotification[]; unreadCount: number }>(
      '/api/notifications',
    )
    return { notifications: res.notifications, unreadCount: res.unreadCount }
  },
  async markRead(id) {
    const res = await apiRequest<{ notification: AppNotification }>(
      `/api/notifications/${id}/read`,
      { method: 'POST' },
    )
    return res.notification
  },
  async markAllRead() {
    const res = await apiRequest<{ updated: number }>('/api/notifications/read-all', {
      method: 'POST',
    })
    return res.updated
  },
}
