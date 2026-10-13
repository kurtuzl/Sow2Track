import { useEffect, useState } from 'react'
import { sowApi } from '../lib/api/sows'
import { boarApi } from '../lib/api/boars'

/**
 * The Sow IDs (or Boar IDs) already used on this farm, lower-cased — so a
 * form can say "already used" while you type, not after Save. `exceptId` is
 * the record being edited (its own ID is fine). Empty until loaded / on an
 * error (the server still refuses a duplicate).
 */
export function useTakenIds(kind: 'sow' | 'boar', exceptId?: string): Set<string> {
  const [ids, setIds] = useState<Set<string>>(() => new Set())
  useEffect(() => {
    let alive = true
    const load =
      kind === 'sow'
        ? sowApi.list().then((list) => list.filter((s) => s.id !== exceptId).map((s) => s.tagId))
        : boarApi.list().then((list) => list.filter((b) => b.id !== exceptId).map((b) => b.boarNumber))
    load
      .then((list) => {
        if (alive) setIds(new Set(list.map((x) => x.trim().toLowerCase())))
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [kind, exceptId])
  return ids
}
