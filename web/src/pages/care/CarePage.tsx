import { ArrowLeft } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { VaccinationTab } from '../../components/sowCondition/vaccination/VaccinationTab'
import { breedingApi } from '../../lib/api/breedings'
import { sowApi } from '../../lib/api/sows'
import { useLanguage } from '../../hooks/useLanguage'
import type { Breeding, Sow } from '../../lib/types'
import { flashElement } from '../../lib/flash'
import { ViewAllSowsButton } from '../../components/ui/ViewAllSowsButton'
import { caretakerReturnPath, type BackToCaretaker } from '../../lib/backToCaretaker'
import { calendarReturnState, type BackToCalendar } from '../../lib/backToCalendar'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'

/** Vaccination & Care — its own sidebar page (it used to be a tab on
 *  Health): each sow's vaccination, medication & practice schedule, other
 *  care, Recommended, and caretaker tasks. `state.vaxSowId` (from Sow
 *  Details or a notification) opens on that sow. */
export function CarePage() {
  const { t } = useLanguage()
  const location = useLocation()
  const navigate = useNavigate()
  const navState = location.state as {
    vaxSowId?: string
    highlightRecordId?: string
    backToWorkId?: string
    /** Opened from a Sows in Gestation card: just her, with the way back. */
    focusSow?: boolean
    backView?: string
    /** Opened from a caretaker's details: back reopens them on that task. */
    backToCaretaker?: BackToCaretaker
    /** Opened from a Calendar card: back returns to that day. */
    backToCalendar?: BackToCalendar
  } | null
  // Just her — from a Sows in Gestation card, or Tasks → Open in
  // Vaccination & Care (back goes to the task).
  const focused = Boolean(
    (navState?.focusSow || navState?.backToWorkId || navState?.backToCaretaker || navState?.backToCalendar) &&
      navState?.vaxSowId,
  )

  const [sows, setSows] = useState<Sow[]>([])
  const [breedings, setBreedings] = useState<Breeding[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')

  // Opened for one plan (Tasks → Open in Vaccination & Care): it, outlined.
  const highlightRecordId = navState?.highlightRecordId
  useEffect(() => {
    if (!highlightRecordId || status !== 'ready') return
    return flashElement(`[data-record-id="${highlightRecordId}"]`)
  }, [highlightRecordId, status])

  const loadData = useCallback(async (quiet = false) => {
    try {
      const [sowList, breedingList] = await Promise.all([sowApi.list(), breedingApi.list()])
      setSows(sowList)
      setBreedings(breedingList)
      setStatus('ready')
    } catch (error) {
      // A background re-read keeps what's on screen.
      if (quiet) return
      setErrorMessage(error instanceof Error ? error.message : t('couldNotLoadVaxRecords'))
      setStatus('error')
    }
  }, [t])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

  // Someone else may change the farm meanwhile (a caretaker on the phone).
  useLiveRefresh(() => loadData(true))

  return (
    <div className="min-h-full bg-neutral-50">
      <div className="border-b border-neutral-200 bg-white px-8 pb-5 pt-6">
        <h1 className="mb-1 text-2xl font-bold text-neutral-900">{t('navCare')}</h1>
        <p className="text-sm text-neutral-500">{t('navCareSubtitle')}</p>
      </div>

      {status === 'loading' && (
        <div className="flex items-center justify-center gap-3 px-8 py-12 text-sm text-neutral-500">
          <span
            aria-hidden="true"
            className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent"
          />
          {t('loading')}
        </div>
      )}

      {status === 'error' && (
        <div className="px-8 py-12 text-center">
          <p className="text-sm text-neutral-600">{errorMessage}</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => {
              setStatus('loading')
              void loadData()
            }}
          >
            {t('tryAgain')}
          </Button>
        </div>
      )}

      {status === 'ready' && (
        <div className="px-8 py-6">
          {focused && (
            <div data-testid="care-focus-bar" className="mb-4 flex flex-wrap items-center justify-between gap-3">
              {navState?.backToCalendar ? (
                <button
                  type="button"
                  data-testid="care-back-to-calendar"
                  onClick={() => navigate('/calendar', { state: calendarReturnState(navState.backToCalendar!) })}
                  className="flex items-center gap-2 text-sm font-medium text-emerald-700 hover:text-emerald-900"
                >
                  <ArrowLeft className="size-4" />
                  {t('backToCalendar')}
                </button>
              ) : navState?.backToCaretaker ? (
                <button
                  type="button"
                  data-testid="care-back-to-caretaker"
                  onClick={() => navigate(caretakerReturnPath(navState.backToCaretaker!))}
                  className="flex items-center gap-2 text-sm font-medium text-emerald-700 hover:text-emerald-900"
                >
                  <ArrowLeft className="size-4" />
                  {t('ctBackToName', { name: navState.backToCaretaker.name })}
                </button>
              ) : navState?.backToWorkId ? (
                <button
                  type="button"
                  data-testid="care-back-to-tasks"
                  onClick={() => navigate('/tasks', { state: { highlightId: navState.backToWorkId } })}
                  className="flex items-center gap-2 text-sm font-medium text-emerald-700 hover:text-emerald-900"
                >
                  <ArrowLeft className="size-4" />
                  {t('backToTasks')}
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="care-back-to-gestation"
                  onClick={() => navigate('/gestation', { state: { view: navState?.backView, flashSowId: navState?.vaxSowId } })}
                  className="flex items-center gap-2 text-sm font-medium text-emerald-700 hover:text-emerald-900"
                >
                  <ArrowLeft className="size-4" />
                  {t('careBackToGestation')}
                </button>
              )}
              <ViewAllSowsButton
                testId="care-view-all"
                onClick={() => navigate('/care', { replace: true, state: { vaxSowId: navState?.vaxSowId } })}
              />
            </div>
          )}
          <VaccinationTab
            sows={sows}
            breedings={breedings}
            initialSowId={navState?.vaxSowId}
            focused={focused}
            initialRecordId={highlightRecordId}
            onBreedingChange={(b) => setBreedings((prev) => prev.map((x) => (x.id === b.id ? b : x)))}
          />
        </div>
      )}
    </div>
  )
}
