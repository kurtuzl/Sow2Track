import { useCallback, useEffect, useState } from 'react'
import { sowApi } from '../lib/api/sows'
import { boarApi } from '../lib/api/boars'
import type { Sow } from '../lib/types'

/** One ID already used on this farm: still here, or archived (left). */
export interface TakenAnimal {
  id: string
  archived: boolean
  /** The sow herself (archived: how she left). Boars: null. */
  sow: Sow | null
}

/**
 * Every Sow ID (or Boar ID) already used on this farm, by lower-cased ID —
 * with whether it's an archived one, so "Numbers in a row" can say why a
 * number is skipped. Empty until loaded / on an error (the server still
 * refuses a duplicate). `reload` after registering.
 */
export function useTakenAnimals(kind: 'sow' | 'boar'): { taken: Map<string, TakenAnimal>; reload: () => void } {
  const [taken, setTaken] = useState<Map<string, TakenAnimal>>(() => new Map())
  const [round, setRound] = useState(0)
  useEffect(() => {
    let alive = true
    const load: Promise<TakenAnimal[]> =
      kind === 'sow'
        ? sowApi.list().then((list) => list.map((s) => ({ id: s.tagId, archived: Boolean(s.archived), sow: s })))
        : boarApi.list().then((list) => list.map((b) => ({ id: b.boarNumber, archived: Boolean(b.archived), sow: null })))
    load
      .then((list) => {
        if (alive) setTaken(new Map(list.map((a) => [a.id.trim().toLowerCase(), a])))
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [kind, round])
  const reload = useCallback(() => setRound((r) => r + 1), [])
  return { taken, reload }
}
