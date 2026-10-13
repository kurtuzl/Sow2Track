import { useCallback, useEffect, useState } from 'react'
import { breedingApi } from '../lib/api/breedings'
import { getTodayString } from '../lib/dates'
import { gestationDay } from '../lib/gestation'
import { lactationOf, sowLifecycleOf, sowStageOf, type SowStage } from '../lib/vaccinationTimeline'
import type { Breeding } from '../lib/types'

export interface SowStageDetails {
  stage: SowStage | null
  /** Day of gestation (In Gestation) or of lactation (After Farrowing). */
  day: number | null
}

/** Each sow's stage plus the day she's on — for pickers that help decide
 *  who needs checking ("In Gestation · Day 72"). Loads the farm's breedings
 *  once; until then (or if that fails) nothing is known. */
export function useSowStageDetails(): (sowId: string) => SowStageDetails {
  const [breedings, setBreedings] = useState<Breeding[] | null>(null)

  useEffect(() => {
    let alive = true
    breedingApi
      .list()
      .then((list) => alive && setBreedings(list))
      .catch(() => alive && setBreedings([]))
    return () => {
      alive = false
    }
  }, [])

  return useCallback(
    (sowId: string): SowStageDetails => {
      if (!breedings) return { stage: null, day: null }
      const today = getTodayString()
      const own = breedings.filter((b) => b.sowId === sowId)
      const stage = sowStageOf(own, today)
      if (stage === 'gestation') {
        const life = sowLifecycleOf(own, today)
        return { stage, day: life.breeding ? gestationDay(life.breeding.breedingDate) : null }
      }
      if (stage === 'lactating') return { stage, day: lactationOf(own, today)?.day ?? null }
      return { stage, day: null }
    },
    [breedings],
  )
}
