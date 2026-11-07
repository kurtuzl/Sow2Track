import { useState } from 'react'
import {
  setShortListOn,
  setShortListTipSeen,
  shortListOn,
  shortListTipSeen,
  type ShortListPage,
} from '../lib/shortList'

/** A page's Short list: on/off (remembered), which sow's card is open (one
 *  at a time), and the one-time tip. */
export function useShortList(page: ShortListPage) {
  const [on, setOn] = useState(() => shortListOn(page))
  const [openId, setOpenId] = useState<string | null>(null)
  const [tipSeen, setTipSeen] = useState(shortListTipSeen)
  return {
    on,
    setOn: (next: boolean) => {
      setOn(next)
      setOpenId(null)
      setShortListOn(page, next)
    },
    openId,
    /** Tap a row: open her card (closing any other); tap Hide: close it. */
    toggle: (id: string) => setOpenId((cur) => (cur === id ? null : id)),
    close: () => setOpenId(null),
    showTip: on && !tipSeen,
    dismissTip: () => {
      setTipSeen(true)
      setShortListTipSeen()
    },
  }
}
