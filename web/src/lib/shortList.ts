/**
 * "Short list" — a page shows one short row per sow instead of her full
 * card; tapping a row opens her real card (one at a time). Remembered on
 * this device, per page; off unless switched on. Works without storage.
 */
export type ShortListPage = 'sows' | 'boars' | 'gestation' | 'health'

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Not saved: it just starts as before next time.
  }
}

export const shortListOn = (page: ShortListPage): boolean => read(`sow2track.shortList.${page}`) === 'on'
export const setShortListOn = (page: ShortListPage, on: boolean) => write(`sow2track.shortList.${page}`, on ? 'on' : 'off')

const TIP_KEY = 'sow2track.shortListTip'
/** The one-time "Tap a row to see her full card." tip. */
export const shortListTipSeen = (): boolean => read(TIP_KEY) === 'seen'
export const setShortListTipSeen = () => write(TIP_KEY, 'seen')
