import { useEffect, useState } from 'react'
import { sowApi } from '../lib/api/sows'
import { boarApi } from '../lib/api/boars'
import { farmPens } from '../lib/pens'

/** The farm's pens (its sows' and boars'), for the pen suggestions in Add /
 *  Edit sow and boar. Empty until read, or when it can't be read. */
export function useFarmPens(): string[] {
  const [pens, setPens] = useState<string[]>([])
  useEffect(() => {
    let alive = true
    Promise.all([sowApi.list().catch(() => []), boarApi.list().catch(() => [])])
      .then(([sows, boars]) => {
        if (alive) setPens(farmPens([...sows.filter((s) => !s.archived).map((s) => s.pen), ...boars.filter((b) => !b.archived).map((b) => b.pen)]))
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])
  return pens
}
