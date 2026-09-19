import { createContext } from 'react'
import type { AppNotification } from '../lib/types'

export interface NotificationContextValue {
  notifications: AppNotification[]
  unreadCount: number
  status: 'loading' | 'ready' | 'error'
  error: string | null
  /** Re-fetch from the backend (also triggers its lazy generation pass). */
  refresh: () => Promise<void>
  markRead: (id: string) => Promise<void>
  markAllRead: () => Promise<void>
}

export const NotificationContext = createContext<NotificationContextValue | null>(null)
