import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Activity,
  ArrowLeft,
  ClipboardCheck,
  Eye,
  History,
  RefreshCw,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button'
import { HealthAssessmentModal } from '../../components/sowCondition/HealthAssessmentModal'
import { AssessmentHistoryModal } from '../../components/sowCondition/AssessmentHistoryModal'
import { AssessmentViewModal } from '../../components/sowCondition/AssessmentViewModal'
import { RISK_STYLES } from '../../components/sowCondition/riskStyles'
import { VaccinationTab } from '../../components/sowCondition/vaccination/VaccinationTab'
import { breedingApi } from '../../lib/api/breedings'
import { sowApi } from '../../lib/api/sows'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import { formatDate, getTodayString } from '../../lib/dates'
import {
  cappedGestationDay,
  gestationDay as gestationDayOf,
  gestationProgress,
  gestationWeek,
  totalGestationWeeks,
} from '../../lib/gestation'
import { useLanguage } from '../../hooks/useLanguage'
import type { TranslationKey } from '../../lib/i18n/translations'
import type { Breeding, HealthAssessment, RiskLevel, Sow } from '../../lib/types'

type RiskFilter = 'all' | RiskLevel | 'none'
type HealthTab = 'assessment' | 'vaccination'

const FILTER_CHIPS: { value: RiskFilter; labelKey: TranslationKey }[] = [
  { value: 'all', labelKey: 'allSowsFilter' },
  { value: 'high', labelKey: 'needsAttentionFilter' },
  { value: 'medium', labelKey: 'needsMonitoringFilter' },
  { value: 'low', labelKey: 'normalFilter' },
  { value: 'none', labelKey: 'notAssessedFilter' },
]

const HEALTH_TABS: { id: HealthTab; labelKey: TranslationKey }[] = [
  { id: 'assessment', labelKey: 'healthRiskAssessmentTitle' },
  { id: 'vaccination', labelKey: 'vaccinationMedicationTabLabel' },
]

// Figma Make `SowCondition.tsx` — daily health-risk monitoring for every active
// (confirmed, not completed) gestation. Events come from the real
// `/api/health-assessments`, `/api/breedings` and `/api/sows` endpoints.
export function SowConditionPage() {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const location = useLocation()
  const navState = location.state as { sowId?: string; assessmentId?: string | null } | null
  const focusedSowId = navState?.sowId
  // Set by a health notification (Health Assessment Created/Updated, Sow
  // Attention): the assessment it's about opens once the data has loaded.
  const focusedAssessmentId = navState?.assessmentId ?? null
  const openedForKey = useRef<string | null>(null)

  const [sows, setSows] = useState<Sow[]>([])
  const [breedings, setBreedings] = useState<Breeding[]>([])
  const [assessments, setAssessments] = useState<HealthAssessment[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')

  const [activeTab, setActiveTab] = useState<HealthTab>('assessment')
  const [filter, setFilter] = useState<RiskFilter>('all')
  const [assessingBreedingId, setAssessingBreedingId] = useState<string | null>(
    null,
  )
  const [historyFor, setHistoryFor] = useState<{
    breedingId: string
    sowNumber: string
  } | null>(null)
  const [viewing, setViewing] = useState<HealthAssessment | null>(null)

  const loadData = useCallback(async () => {
    try {
      const [sowList, breedingList, assessmentList] = await Promise.all([
        sowApi.list(),
        breedingApi.list(),
        healthAssessmentApi.list(),
      ])
      setSows(sowList)
      setBreedings(breedingList)
      setAssessments(assessmentList)
      setStatus('ready')
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : t('couldNotLoadHealthAssessmentData'),
      )
      setStatus('error')
    }
  }, [t])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

  // Once per navigation: open the notification's assessment in the existing
  // view dialog. Undone/deleted assessments aren't in the current list, so
  // those get a message instead while the page stays focused on the sow.
  useEffect(() => {
    if (!focusedAssessmentId || status !== 'ready') return
    if (openedForKey.current === location.key) return
    openedForKey.current = location.key
    const target = assessments.find((a) => a.id === focusedAssessmentId)
    if (target) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setViewing(target)
    } else {
      toast.error(t('assessmentNoLongerAvailable'))
    }
  }, [focusedAssessmentId, status, assessments, location.key, t])

  const visibleBreedings = useMemo(
    () =>
      breedings.filter((b) => {
        if (b.completed) return false
        if (b.pregnancyStatus !== 'confirmed') return false
        if (focusedSowId) return b.sowId === focusedSowId
        return true
      }),
    [breedings, focusedSowId],
  )

  const sowData = useMemo(() => {
    const rank: Record<RiskLevel, number> = { high: 0, medium: 1, low: 2 }
    return visibleBreedings
      .map((breeding) => {
        const sow = sows.find((s) => s.id === breeding.sowId)
        const forBreeding = assessments
          .filter((a) => a.breedingId === breeding.id)
          .sort((a, b) => b.assessmentDate.localeCompare(a.assessmentDate))
        const latestAssessment = forBreeding[0] ?? null
        return {
          breeding,
          sow,
          latestAssessment,
          hasAssessmentToday: forBreeding.some(
            (a) => a.assessmentDate === getTodayString(),
          ),
          assessmentCount: forBreeding.length,
        }
      })
      .sort((a, b) => {
        const ra = a.latestAssessment ? rank[a.latestAssessment.riskLevel] : 3
        const rb = b.latestAssessment ? rank[b.latestAssessment.riskLevel] : 3
        return ra - rb
      })
  }, [visibleBreedings, sows, assessments])

  const counts = useMemo(() => {
    const c = { low: 0, medium: 0, high: 0, none: 0 }
    for (const { latestAssessment } of sowData) {
      if (!latestAssessment) c.none++
      else c[latestAssessment.riskLevel]++
    }
    return c
  }, [sowData])

  const filteredData = useMemo(() => {
    if (filter === 'all') return sowData
    if (filter === 'none') return sowData.filter((d) => !d.latestAssessment)
    return sowData.filter((d) => d.latestAssessment?.riskLevel === filter)
  }, [sowData, filter])

  const assessingBreeding = assessingBreedingId
    ? (breedings.find((b) => b.id === assessingBreedingId) ?? null)
    : null

  function handleSaved(assessment: HealthAssessment) {
    setAssessments((prev) => [
      assessment,
      ...prev.filter((a) => a.id !== assessment.id),
    ])
  }

  function handleChanged(assessment: HealthAssessment) {
    setAssessments((prev) =>
      prev.map((a) => (a.id === assessment.id ? assessment : a)),
    )
  }

  function handleDeleted(id: string) {
    setAssessments((prev) => prev.filter((a) => a.id !== id))
  }

  function retry() {
    setStatus('loading')
    void loadData()
  }

  // Scoped to the current gestation cycle only — a past/completed cycle's
  // assessments are its own history, reachable instead from Sow Details →
  // Reproductive History → "View Health Assessments" (GestationAssessmentsModal).
  const historyAssessments = historyFor
    ? assessments.filter((a) => a.breedingId === historyFor.breedingId)
    : []

  return (
    <div className="min-h-full bg-neutral-50">
      {/* Page header */}
      <div className="border-b border-neutral-200 bg-white px-8 pb-5 pt-6">
        {focusedSowId && (
          <button
            type="button"
            onClick={() => navigate('/sow-condition', { replace: true, state: {} })}
            className="mb-4 flex items-center gap-2 text-sm font-medium text-emerald-700 hover:text-emerald-900"
          >
            <ArrowLeft className="size-4" />
            {t('viewAllSows')}
          </button>
        )}

        <h1 className="mb-1 text-2xl font-bold text-neutral-900">
          {focusedSowId
            ? t('healthForSowTitle', { sow: sowData[0]?.breeding.sowNumber ?? t('sow') })
            : t('healthPageTitle')}
        </h1>
        <p className="text-sm text-neutral-500">
          {activeTab === 'assessment' ? t('dailyConditionMonitoring') : t('vaccinationMedicationSubtitle')}
        </p>

        {/* Tab bar — hidden on a sow-focused deep link, which always lands
            on (and stays locked to) the Assessment view, same as before this
            tab bar existed. */}
        {!focusedSowId && (
          <div className="-mb-px mt-4 flex gap-0">
            {HEALTH_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`border-b-2 px-5 py-2.5 text-sm font-semibold transition-colors ${
                  activeTab === tab.id
                    ? 'border-emerald-600 text-emerald-700'
                    : 'border-transparent text-neutral-500 hover:text-neutral-700'
                }`}
              >
                {t(tab.labelKey)}
              </button>
            ))}
          </div>
        )}

        {!focusedSowId && activeTab === 'assessment' && (
          <>
            {/* Today's condition stats */}
            <div className="mt-5 grid grid-cols-3 gap-3">
              {(['low', 'medium', 'high'] as const).map((level) => {
                const cfg = RISK_STYLES[level]
                const isActive = filter === level
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setFilter(isActive ? 'all' : level)}
                    className={`rounded-xl border-2 p-3 text-left transition-all ${cfg.bg} ${
                      isActive
                        ? `${cfg.activeBorder} ring-2 ${cfg.ring}`
                        : cfg.border
                    }`}
                  >
                    <div className={`text-2xl font-bold ${cfg.text}`}>
                      {counts[level]}
                    </div>
                    <div
                      className={`mt-1 text-xs font-medium ${cfg.text} opacity-80`}
                    >
                      {t(cfg.shortLabelKey)}
                    </div>
                  </button>
                )
              })}
            </div>

            {/* Filter chips */}
            <div
              className="mt-4 flex gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden"
              style={{ scrollbarWidth: 'none' }}
            >
              {FILTER_CHIPS.map((chip) => (
                <button
                  key={chip.value}
                  type="button"
                  onClick={() => setFilter(chip.value)}
                  className={`min-w-[9rem] flex-shrink-0 whitespace-nowrap rounded-xl border px-4 py-2 text-center text-sm font-medium transition-colors ${
                    filter === chip.value
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                  }`}
                >
                  {t(chip.labelKey)}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* sows/breedings loading/error — shared by both tabs (same fetch);
          shown regardless of activeTab so switching to Vaccination while
          this is still in flight never flashes an empty "no sows" state. */}
      {status === 'loading' && (
        <div className="flex items-center justify-center gap-3 px-8 py-12 text-sm text-neutral-500">
          <span
            aria-hidden="true"
            className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent"
          />
          {t('loadingHealthAssessments')}
        </div>
      )}

      {status === 'error' && (
        <div className="px-8 py-12 text-center">
          <p className="text-sm text-neutral-600">{errorMessage}</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={retry}>
            {t('tryAgain')}
          </Button>
        </div>
      )}

      {/* Assessment tab body — unchanged from before the tab bar existed,
          just now gated on activeTab + status === 'ready'. */}
      {activeTab === 'assessment' && (
      <div className="px-8 py-6">
        {status === 'ready' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
            {filteredData.length === 0 ? (
              <div className="rounded-2xl border border-neutral-100 bg-white py-12 text-center">
                <Activity className="mx-auto mb-4 size-16 text-neutral-300" />
                <p className="mb-2 font-semibold text-neutral-900">
                  {t('noSowsFoundTitle')}
                </p>
                <p className="text-sm text-neutral-500">
                  {t('noSowsMatchFilter')}
                </p>
              </div>
            ) : (
              filteredData.map(
                ({ breeding, sow, latestAssessment, hasAssessmentToday }) => {
                  const cfg = latestAssessment
                    ? RISK_STYLES[latestAssessment.riskLevel]
                    : null
                  const day = gestationDayOf(breeding.breedingDate)
                  const progress = gestationProgress(day, breeding.gestationDays)

                  return (
                    <div
                      key={breeding.id}
                      className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-sm ${
                        cfg ? cfg.border : 'border-neutral-100'
                      }`}
                    >
                      {/* Sow info */}
                      <div className="px-4 py-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-base font-semibold text-neutral-900">
                              {breeding.sowNumber}
                            </div>
                            <div className="text-sm text-neutral-500">
                              {sow?.breed || '—'} · {t('gestationDayInline', { day })}
                            </div>
                            <div className="mt-0.5 text-xs text-neutral-400">
                              {t('expectedFarrowingInline', {
                                date: formatDate(breeding.expectedFarrowingDate),
                              })}
                            </div>
                          </div>

                          {cfg && latestAssessment ? (
                            <div
                              className={`flex flex-shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 ${cfg.bg} ${cfg.border}`}
                            >
                              <span
                                className={`size-2 rounded-full ${cfg.dot}`}
                              />
                              <span
                                className={`text-xs font-semibold ${cfg.text}`}
                              >
                                {t(cfg.shortLabelKey)}
                              </span>
                            </div>
                          ) : (
                            <div className="flex flex-shrink-0 items-center gap-1.5 rounded-full border border-neutral-200 bg-neutral-100 px-3 py-1.5">
                              <span className="size-2 rounded-full bg-neutral-400" />
                              <span className="text-xs font-semibold text-neutral-500">
                                {t('notAssessed')}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Gestation progress */}
                        <div className="mt-3">
                          <div className="mb-1 flex justify-between text-xs text-neutral-500">
                            <span>{t('gestationProgress')}</span>
                            <span className="font-semibold text-emerald-600">
                              {progress}%
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-400">
                            <span>{t('dayOfTotalDays', { day: cappedGestationDay(day, breeding.gestationDays), total: breeding.gestationDays })}</span>
                            <span className="flex-shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 font-medium leading-normal text-emerald-700">
                              {t('weekOfTotalWeeks', {
                                week: gestationWeek(cappedGestationDay(day, breeding.gestationDays)),
                                total: totalGestationWeeks(breeding.gestationDays),
                              })}
                            </span>
                          </div>
                        </div>

                        {latestAssessment && (
                          <div className="mt-2 text-xs text-neutral-500">
                            {t('lastAssessed', { date: formatDate(latestAssessment.assessmentDate) })}
                            {hasAssessmentToday && (
                              <span className="ml-2 font-medium text-emerald-600">
                                ✓ {t('doneToday')}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Risk indicators strip */}
                      {latestAssessment &&
                        latestAssessment.riskIndicators.length > 0 &&
                        cfg && (
                          <div
                            className={`border-t px-4 py-2.5 ${cfg.bg} ${cfg.border}`}
                          >
                            <div className="flex items-start gap-1.5">
                              <cfg.Icon
                                className={`mt-0.5 size-4 flex-shrink-0 ${cfg.text}`}
                              />
                              <p
                                className={`text-xs leading-relaxed ${cfg.text}`}
                              >
                                {latestAssessment.riskIndicators.join(' · ')}
                              </p>
                            </div>
                          </div>
                        )}

                      {/* Actions — mt-auto pins this to the bottom of the
                          card regardless of how much content sits above it
                          (e.g. a missing risk strip or "Last assessed" line
                          on a Not Assessed card), so every card in a row
                          lines its buttons up at the same height. */}
                      <div className="mt-auto space-y-2 border-t border-neutral-100 px-4 py-3">
                        {/* View Assessment / History always render (so every
                            card has the same layout/height) — both are
                            disabled until there's something to view, since a
                            Not Assessed sow has no history for this cycle. */}
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              latestAssessment && setViewing(latestAssessment)
                            }
                            disabled={!latestAssessment}
                            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-colors ${
                              latestAssessment
                                ? 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                                : 'cursor-not-allowed bg-neutral-50 text-neutral-300'
                            }`}
                          >
                            <Eye className="size-3.5" />
                            {t('viewAssessment')}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              latestAssessment &&
                              setHistoryFor({
                                breedingId: breeding.id,
                                sowNumber: breeding.sowNumber,
                              })
                            }
                            disabled={!latestAssessment}
                            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-colors ${
                              latestAssessment
                                ? 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                                : 'cursor-not-allowed bg-neutral-50 text-neutral-300'
                            }`}
                          >
                            <History className="size-3.5" />
                            {t('history')}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAssessingBreedingId(breeding.id)}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
                        >
                          {latestAssessment ? (
                            <>
                              <RefreshCw className="size-4" />
                              {t('reassess')}
                            </>
                          ) : (
                            <>
                              <ClipboardCheck className="size-4" />
                              {t('startAssessment')}
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )
                },
              )
            )}
          </div>
        )}
      </div>
      )}

      {/* Vaccination & Medication tab — reuses the page's own sows/breedings
          once loaded above; its own vaccination-records fetch/loading is
          entirely VaccinationTab's own concern. */}
      {activeTab === 'vaccination' && !focusedSowId && status === 'ready' && (
        <div className="px-8 py-6">
          <VaccinationTab sows={sows} breedings={breedings} />
        </div>
      )}

      {assessingBreeding && (
        <HealthAssessmentModal
          breeding={assessingBreeding}
          sow={sows.find((s) => s.id === assessingBreeding.sowId)}
          previousAssessment={
            sowData.find((d) => d.breeding.id === assessingBreeding.id)
              ?.latestAssessment ?? undefined
          }
          onClose={() => setAssessingBreedingId(null)}
          onSaved={handleSaved}
          onViewHistory={() => {
            setHistoryFor({
              breedingId: assessingBreeding.id,
              sowNumber: assessingBreeding.sowNumber,
            })
            setAssessingBreedingId(null)
          }}
        />
      )}

      {historyFor && (
        <AssessmentHistoryModal
          breedingId={historyFor.breedingId}
          sowNumber={historyFor.sowNumber}
          assessments={historyAssessments}
          onClose={() => setHistoryFor(null)}
          onChanged={handleChanged}
          onDeleted={handleDeleted}
        />
      )}

      {viewing && (
        <AssessmentViewModal
          assessment={viewing}
          onClose={() => setViewing(null)}
          onChanged={(assessment) => {
            handleChanged(assessment)
            setViewing(assessment)
          }}
        />
      )}
    </div>
  )
}
