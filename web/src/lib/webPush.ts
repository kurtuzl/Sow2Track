import { deleteToken, getMessaging, getToken, isSupported } from 'firebase/messaging'
import { firebaseApp } from './firebase'
import { apiRequest } from './api/client'

/**
 * Web pop-ups (push notifications) — the same Firebase Cloud Messaging as
 * the Android app. Turned on by the Owner in Notification Settings (the
 * browser asks once, then); this browser's token is saved for them and
 * forgotten on log out. public/sw-push.js shows each pop-up.
 */
export type WebPushState =
  /** This browser can't (no service workers / push). */
  | 'unsupported'
  /** The site isn't set up for it yet (no VAPID key). */
  | 'notReady'
  | 'off'
  | 'on'
  /** Notifications blocked for this site (the browser's own setting). */
  | 'blocked'
  /** Brave with push messaging off (its setting). */
  | 'pushServiceOff'

const KEY = 'sow2track.webPush'
const TOKEN = 'sow2track.webPushToken'
const vapidKey = (): string => import.meta.env.VITE_FIREBASE_VAPID_KEY ?? ''

const read = (k: string): string | null => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
const write = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k)
    else localStorage.setItem(k, v)
  } catch {
    // Not remembered: it is asked again next time.
  }
}

const hasApis = (): boolean =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

/** Brave (it needs "Use Google services for push messaging" on). */
export async function isBrave(): Promise<boolean> {
  const brave = (navigator as Navigator & { brave?: { isBrave?: () => Promise<boolean> } }).brave
  try {
    return Boolean(await brave?.isBrave?.())
  } catch {
    return false
  }
}

/** Where this browser stands now (no question asked). */
export async function webPushState(): Promise<WebPushState> {
  if (!hasApis() || !(await isSupported().catch(() => false))) return 'unsupported'
  if (!vapidKey()) return 'notReady'
  if (Notification.permission === 'denied') return 'blocked'
  return Notification.permission === 'granted' && read(KEY) === 'on' ? 'on' : 'off'
}

const register = () => navigator.serviceWorker.register('/sw-push.js')

/** This browser's token, saved for the person signed in. */
async function saveToken(): Promise<'on' | 'pushServiceOff'> {
  const registration = await register()
  await navigator.serviceWorker.ready
  let token: string
  try {
    token = await getToken(getMessaging(firebaseApp), { vapidKey: vapidKey(), serviceWorkerRegistration: registration })
  } catch {
    // Allowed, but the browser has no push service (Brave's setting off).
    return 'pushServiceOff'
  }
  if (!token) return 'pushServiceOff'
  await apiRequest('/api/users/push-token', { method: 'POST', body: { token, platform: 'web' } })
  write(TOKEN, token)
  write(KEY, 'on')
  return 'on'
}

/** "Turn on pop-ups": the browser asks once; then this browser is saved. */
export async function turnOnWebPush(): Promise<WebPushState> {
  const state = await webPushState()
  if (state === 'unsupported' || state === 'notReady') return state
  const permission = await Notification.requestPermission()
  if (permission === 'denied') return 'blocked'
  if (permission !== 'granted') return 'off'
  return saveToken()
}

/** "Turn off here" (and log out): no more pop-ups in this browser. */
export async function turnOffWebPush({ keepChoice = false } = {}): Promise<void> {
  const token = read(TOKEN)
  if (token) {
    await apiRequest('/api/users/push-token', { method: 'DELETE', body: { token } }).catch(() => {})
    await deleteToken(getMessaging(firebaseApp)).catch(() => {})
  }
  write(TOKEN, null)
  if (!keepChoice) write(KEY, null)
}

/** Signed in, pop-ups on here: save the (maybe new) token again — the
 *  same as the phone does after sign-in. Quiet; never asks. */
export async function refreshWebPush(): Promise<void> {
  if ((await webPushState()) !== 'on') return
  await saveToken().catch(() => {})
}

/** "Send a test": a pop-up right here, with the 🔔's farrowing icon. */
export async function showTestPopUp(title: string, body: string): Promise<void> {
  const registration = await register()
  await registration.showNotification(title, { body, icon: '/push-icons/SowHeadIcon-sow.png', tag: 'sow2track-test' })
}
