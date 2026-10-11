import { useCallback, useEffect, useState } from 'react'
import { breedingApi } from '../lib/api/breedings'
import { getTodayString } from '../lib/dates'
import { sowStageOf, type SowStage } from '../lib/vaccinationTimeline'
import type { Breeding } from '../lib/types'

/** Each sow's stage (In Gestation / Lactating / Awaiting Check / Open) from
 *  her breeding records — for forms that only have the sow list. Loads the
 *  farm's breedings once; until then (or if that fails) the stage is null.
 *  Pass `breedings` when the caller already has them. */
export function useSowStages(breedings?: Breeding[]): (sowId: string) => SowStage | null {
  const [loaded, setLoaded] = useState<Breeding[] | null>(null)
  const source = breedings ?? loaded

  useEffect(() => {
    if (breedings) return
    let alive = true
    breedingApi
      .list()
      .then((list) => alive && setLoaded(list))
      .catch(() => alive && setLoaded([]))
    return () => {
      alive = false
    }
  }, [breedings])

  return useCallback(
    (sowId: string) =>
      source
        ? sowStageOf(
            source.filter((b) => b.sowId === sowId),
            getTodayString(),
          )
        : null,
    [source],
  )
}
