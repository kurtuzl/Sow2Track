import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Baby, User } from 'lucide-react'
import { breedingApi } from '../../lib/api/breedings'
import { sowApi } from '../../lib/api/sows'
import { caretakerApi } from '../../lib/api/caretakers'
import { daysUntilFarrowing, farrowingCountdownLabel } from '../../lib/gestation'
import { formatReadableDate } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import { FarrowingSwitch } from '../../components/gestation/FarrowingHandlerLine'
import { FarrowingResultModal } from '../../components/gestation/FarrowingResultModal'
import type { Breeding, Caretaker, Sow } from '../../lib/types'

/** Farrowing (Owner): every confirmed pregnancy, soonest first, in two groups —
 *  the ones a caretaker records and the ones you record. One switch per sow
 *  (the same one as on her gestation card), plus Farrowed. */
export function FarrowingPage() {
  const { t, language } = useLanguage()
  const [breedings, setBreedings] = useState<Breeding[]>([])
  const [sows, setSows] = useState<Sow[]>([])
  const [caretakers, setCaretakers] = useState<Caretaker[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [farrowingFor, setFarrowingFor] = useState<Breeding | null>(null)
  const [bulkBusy, setBulkBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const [b, s, c] = await Promise.all([breedingApi.list(), sowApi.list(), caretakerApi.list().catch(() => [])])
      setBreedings(b)
      setSows(s)
      setCaretakers(c)
      setStatus('ready')
    } catch {
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const pregnant = useMemo(
    () =>
      breedings
        .filter((b) => !b.completed && b.pregnancyStatus === 'confirmed')
        .sort((a, b) => a.expectedFarrowingDate.localeCompare(b.expectedFarrowingDate)),
    [breedings],
  )
  const assignedOf = (b: Breeding) => sows.find((s) => s.id === b.sowId)?.assignedTo ?? null
  const caretakerRecords = pregnant.filter((b) => b.farrowingCaretakerId)
  const youRecord = pregnant.filter((b) => !b.farrowingCaretakerId)
  const activeAssigned = (b: Breeding) => caretakers.some((c) => c.id === assignedOf(b) && c.status === 'active')

  async function setAll(on: boolean) {
    setBulkBusy(true)
    try {
      const targets = on ? youRecord.filter(activeAssigned) : caretakerRecords
      for (const b of targets) await breedingApi.setFarrowingHandler(b.id, on ? assignedOf(b) : null)
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateSow'))
    } finally {
      setBulkBusy(false)
    }
  }

  const row = (b: Breeding) => {
    const assigned = caretakers.find((c) => c.id === assignedOf(b)) ?? null
    const days = farrowingCountdownLabel(daysUntilFarrowing(b.expectedFarrowingDate), t)
    return (
      <div
        key={b.id}
        data-testid={`farrowing-row-${b.id}`}
        className="flex flex-col gap-3 rounded-xl border border-neutral-100 bg-white p-4 shadow-sm md:flex-row md:items-center"
      >
        <div className="min-w-0 md:w-56">
          <Link to={`/sows/${b.sowId}`} className="font-semibold text-neutral-900 hover:text-emerald-700">
            {b.sowNumber}
          </Link>
          <p className="text-xs text-neutral-500">
            {t('farrowingDueLine', { date: formatReadableDate(b.expectedFarrowingDate, language), days })}
          </p>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-neutral-100 px-2.5 py-1 text-xs font-medium text-neutral-600">
          <User className="size-3.5" />
          {assigned ? assigned.name : t('notAssignedChip')}
        </span>
        <div className="flex-1">
          <FarrowingSwitch breeding={b} assignedTo={assignedOf(b)} caretakers={caretakers} onChanged={() => void load()} />
        </div>
        <button
          type="button"
          onClick={() => setFarrowingFor(b)}
          className="rounded-xl bg-blue-50 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100"
        >
          {t('farrowed')}
        </button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-8">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-neutral-900">
            <Baby className="size-6 text-emerald-600" /> {t('farrowingPageTitle')}
          </h1>
          <p className="text-sm text-neutral-500">{t('farrowingPageSubtitle')}</p>
        </div>
        {pregnant.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void setAll(true)}
              className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-60"
            >
              {t('allowAllButton')}
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void setAll(false)}
              className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-60"
            >
              {t('turnAllOffButton')}
            </button>
          </div>
        )}
      </div>

      {status === 'loading' && <p className="text-sm text-neutral-500">…</p>}
      {status === 'error' && <p className="text-sm text-red-600">{t('couldNotLoadCalendarData')}</p>}
      {status === 'ready' && pregnant.length === 0 && (
        <p className="rounded-2xl border border-dashed border-neutral-200 py-10 text-center text-sm text-neutral-500">
          {t('farrowingNoPregnant')}
        </p>
      )}
      {status === 'ready' && pregnant.length > 0 && (
        <>
          <section className="space-y-3" data-testid="farrowing-caretaker-group">
            <h2 className="text-sm font-semibold text-emerald-800">{t('caretakerRecordsGroup', { n: caretakerRecords.length })}</h2>
            {caretakerRecords.map(row)}
          </section>
          <section className="space-y-3" data-testid="farrowing-owner-group">
            <h2 className="text-sm font-semibold text-neutral-700">{t('youRecordGroup', { n: youRecord.length })}</h2>
            {youRecord.map(row)}
          </section>
        </>
      )}

      {farrowingFor && (
        <FarrowingResultModal
          breeding={farrowingFor}
          onClose={() => setFarrowingFor(null)}
          onSaved={() => {
            setFarrowingFor(null)
            void load()
          }}
        />
      )}
    </div>
  )
}
