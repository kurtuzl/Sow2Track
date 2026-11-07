import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { sowApi } from '../../lib/api/sows'
import { breedingApi } from '../../lib/api/breedings'
import { taskApi } from '../../lib/api/tasks'
import { caretakerApi } from '../../lib/api/caretakers'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import { vaccinationRecordApi } from '../../lib/api/vaccinationRecords'
import { pregnancyCheckApi } from '../../lib/api/pregnancyChecks'
import { formatReadableDate, getTodayString } from '../../lib/dates'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import {
  attentionItems,
  caretakersToday,
  nextSevenDays,
  sowsByStage,
  type Area,
  type DashboardInput,
  type Stage,
  type Target,
} from '../../lib/dashboard'
import { farmPerformance, sowRanking } from '../../lib/sowAnalytics'
import { ownerHeatWork, ownerPlanWork } from '../../lib/ownerWork'
import { isHeatCheckTask } from '../../lib/heatCheckTasks'
import type { TranslationKey } from '../../lib/i18n/translations'
import { useFarm } from '../../hooks/useFarm'
import { RecoveryReminder } from '../../components/dashboard/RecoveryReminder'
import { useLanguage } from '../../hooks/useLanguage'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'

const AREA: Record<Area, { labelKey: TranslationKey; chip: string }> = {
  breeding: { labelKey: 'navHome', chip: 'bg-pink-50 text-pink-800' },
  tasks: { labelKey: 'navTasks', chip: 'bg-blue-50 text-blue-700' },
  health: { labelKey: 'navSowCondition', chip: 'bg-red-50 text-red-700' },
  care: { labelKey: 'navCare', chip: 'bg-green-50 text-green-700' },
}

const AREA_SHORT: Record<Area, TranslationKey> = {
  breeding: 'dashAreaBreeding',
  tasks: 'dashAreaTasks',
  health: 'dashAreaHealth',
  care: 'dashAreaCare',
}

const STAGES: { key: Stage; labelKey: TranslationKey; bar: string; view?: string }[] = [
  { key: 'gestation', labelKey: 'inGestation', bar: 'bg-emerald-600', view: 'gestation' },
  { key: 'awaiting', labelKey: 'awaitingCheckGroup', bar: 'bg-amber-500', view: 'awaiting' },
  { key: 'rebreed', labelKey: 'needsRebreedingGroup', bar: 'bg-red-500', view: 'rebreed' },
  { key: 'after', labelKey: 'afterFarrowingPhase', bar: 'bg-pink-500', view: 'after' },
  { key: 'open', labelKey: 'dashStageOpen', bar: 'bg-neutral-400' },
]

const WEEK_KEYS: Record<'farrowing' | 'heat' | 'weaning' | 'care' | 'tasks', TranslationKey> = {
  farrowing: 'dashWeekFarrowing',
  heat: 'dashWeekHeat',
  weaning: 'dashWeekWeaning',
  care: 'dashWeekCare',
  tasks: 'dashWeekTasks',
}

/** How many rows "Needs attention" shows before "Show all". */
const FIRST_ROWS = 8

/**
 * Owner Dashboard — what's waiting today and in the next 7 days, across
 * Breeding & Farrowing, Tasks, Health Assessment and Vaccination & Care.
 * View only: every tile, row and day opens the page where the work is done.
 * Performance over time is on Sow Analytics.
 */
export function DashboardPage() {
  const { t, language } = useLanguage()
  const { currentFarm } = useFarm()
  const navigate = useNavigate()
  const today = getTodayString()

  const [data, setData] = useState<DashboardInput | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')
  const [area, setArea] = useState<Area | 'all'>('all')
  const [tone, setTone] = useState<'late' | 'today' | 'all'>('all')
  const [showAll, setShowAll] = useState(false)
  const attentionRef = useRef<HTMLElement>(null)

  const loadData = useCallback(async (quiet = false) => {
    try {
      const soft = <T,>(p: Promise<T>, empty: T) => p.catch(() => empty)
      const [sows, breedings, ownerTasks, caretakerTasks, caretakers, assessments, records, overview] = await Promise.all([
        sowApi.list(),
        breedingApi.list(),
        taskApi.list(),
        soft(taskApi.listCaretakerManagement(), []),
        soft(caretakerApi.list(), []),
        soft(healthAssessmentApi.list(), []),
        soft(vaccinationRecordApi.list(), []),
        soft(pregnancyCheckApi.overview(), { checks: [], openTasks: [] }),
      ])
      setData({
        today: getTodayString(),
        sows,
        breedings,
        checks: overview.checks,
        ownerTasks,
        caretakerTasks,
        caretakers,
        assessments,
        records,
      })
      setStatus('ready')
    } catch (error) {
      // A background re-read keeps what's on screen.
      if (quiet) return
      setErrorMessage(error instanceof Error ? error.message : t('genericError'))
      setStatus('error')
    }
  }, [t])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

  // Someone else may change the farm meanwhile (a caretaker on the phone).
  useLiveRefresh(() => loadData(true))

  const items = useMemo(() => (data ? attentionItems(data) : []), [data])
  const week = useMemo(() => (data ? nextSevenDays(data) : []), [data])
  const stages = useMemo(() => (data ? sowsByStage(data.sows, data.breedings, today) : null), [data, today])
  const crew = useMemo(() => (data ? caretakersToday(data.caretakers, data.caretakerTasks, today) : []), [data, today])
  const month = useMemo(() => (data ? farmPerformance(data.breedings, 'month', today) : null), [data, today])
  const toWatch = useMemo(
    () => (data ? sowRanking(data.sows, data.breedings).filter((r) => r.flag === 'watch').length : 0),
    [data],
  )

  // Tiles: the week's numbers that matter most.
  const tiles = useMemo(() => {
    if (!data) return null
    const in7 = addDaysToDate(today, 6)
    const confirmed = data.breedings.filter((b) => !b.completed && b.pregnancyStatus === 'confirmed')
    const farrowSoon = confirmed.filter((b) => b.expectedFarrowingDate >= today && b.expectedFarrowingDate <= in7)
    const allTasks = [...data.ownerTasks, ...data.caretakerTasks].filter((x) => !x.completed)
    const heat = ownerHeatWork(
      data.breedings.filter((b) => !b.completed),
      data.checks,
      allTasks,
      today,
    ).filter((w) => w.state !== 'completed' && w.date <= in7)
    const heatTasks = allTasks.filter((x) => isHeatCheckTask(x) && x.dueDate <= in7)
    const plans = ownerPlanWork(data.records, data.sows, data.breedings, today).filter(
      (w) => w.writable && w.state !== 'completed' && w.date <= in7,
    )
    const careTasks = allTasks.filter((x) => x.category === 'vaccination' && x.dueDate <= in7)
    const highRisk = items.filter((i) => i.area === 'health' && i.tone === 'late')
    return {
      late: items.filter((i) => i.tone === 'late').length,
      today: items.filter((i) => i.tone === 'today').length,
      farrowSoon,
      heat: heat.length + heatTasks.length,
      heatLate: heat.filter((w) => w.state === 'overdue').length + heatTasks.filter((x) => x.dueDate < today).length,
      highRisk,
      care: plans.length + careTasks.length,
      careLate: plans.filter((w) => w.state === 'overdue').length + careTasks.filter((x) => x.dueDate < today).length,
    }
  }, [data, items, today])

  const go = (target: Target) => navigate(target.path, target.state ? { state: target.state } : undefined)
  const short = (d: string) => formatReadableDate(d, language).replace(/,? \d{4}$/, '')

  const filtered = items.filter((i) => (area === 'all' || i.area === area) && (tone === 'all' || i.tone === tone))
  const shown = showAll ? filtered : filtered.slice(0, FIRST_ROWS)
  const countOf = (a: Area) => items.filter((i) => i.area === a && (tone === 'all' || i.tone === tone)).length

  function focusAttention(nextTone: 'late' | 'today') {
    setTone(nextTone)
    setArea('all')
    attentionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const tileBase = 'rounded-2xl border px-4 py-3.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600'

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-bold text-neutral-900 sm:text-[28px]">{t('navDashboard')}</h1>
        <p className="mt-1 text-sm text-neutral-600">
          {currentFarm?.name ? `${currentFarm.name} — ` : ''}
          {t('dashSubtitle')}
        </p>
      </header>

      <RecoveryReminder />

      {status === 'loading' && <p className="text-sm text-neutral-500">{t('loading')}</p>}
      {status === 'error' && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {errorMessage}{' '}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => {
              setStatus('loading')
              void loadData()
            }}
          >
            {t('tryAgain')}
          </button>
        </div>
      )}

      {status === 'ready' && data && tiles && stages && (
        <>
          {/* ① Today */}
          <section aria-labelledby="dash-today" className="space-y-2.5">
            <h2 id="dash-today" className="text-base font-bold text-neutral-900">{t('today')}</h2>
            {/* Each label keeps room for 2 lines, so the numbers line up in English and Tagalog. */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              <button type="button" data-testid="dash-tile-late" onClick={() => focusAttention('late')} className={`${tileBase} border-red-200 bg-red-50 hover:bg-red-100/60`}>
                <span className="block min-h-8 text-xs font-semibold leading-4 text-red-700">{t('dashTileLate')}</span>
                <span className="mt-1 block text-[28px] font-bold tabular-nums text-red-800">{tiles.late}</span>
                <span className="block text-xs text-neutral-500">{t('dashTileAcrossAreas')}</span>
              </button>
              <button type="button" data-testid="dash-tile-today" onClick={() => focusAttention('today')} className={`${tileBase} border-amber-200 bg-amber-50 hover:bg-amber-100/60`}>
                <span className="block min-h-8 text-xs font-semibold leading-4 text-amber-800">{t('dashTileToday')}</span>
                <span className="mt-1 block text-[28px] font-bold tabular-nums text-neutral-900">{tiles.today}</span>
                <span className="block text-xs text-neutral-500">{t('dashTileAcrossAreas')}</span>
              </button>
              <button type="button" onClick={() => go({ path: '/gestation', state: { view: 'gestation' } })} className={`${tileBase} border-neutral-200 bg-white hover:bg-neutral-50`}>
                <span className="block min-h-8 text-xs font-semibold leading-4 text-neutral-600">{t('dashTileFarrow7')}</span>
                <span className="mt-1 block text-[28px] font-bold tabular-nums text-neutral-900">{tiles.farrowSoon.length}</span>
                <span className="block truncate text-xs text-neutral-500">
                  {tiles.farrowSoon.length > 0 ? tiles.farrowSoon.map((b) => b.sowNumber).join(' · ') : '—'}
                </span>
              </button>
              <button type="button" onClick={() => go({ path: '/gestation', state: { view: 'awaiting' } })} className={`${tileBase} border-neutral-200 bg-white hover:bg-neutral-50`}>
                <span className="block min-h-8 text-xs font-semibold leading-4 text-neutral-600">{t('dashTileHeat')}</span>
                <span className="mt-1 block text-[28px] font-bold tabular-nums text-neutral-900">{tiles.heat}</span>
                <span className={`block text-xs ${tiles.heatLate > 0 ? 'font-medium text-red-700' : 'text-neutral-500'}`}>
                  {tiles.heatLate > 0 ? t('dashNLate', { n: tiles.heatLate }) : t('dashNoneLate')}
                </span>
              </button>
              <button type="button" onClick={() => go({ path: '/sow-condition' })} className={`${tileBase} border-neutral-200 bg-white hover:bg-neutral-50`}>
                <span className="block min-h-8 text-xs font-semibold leading-4 text-neutral-600">{t('dashTileHighRisk')}</span>
                <span className="mt-1 block text-[28px] font-bold tabular-nums text-neutral-900">{tiles.highRisk.length}</span>
                <span className="block truncate text-xs text-neutral-500">
                  {tiles.highRisk.length > 0 ? tiles.highRisk.map((i) => i.name).join(' · ') : '—'}
                </span>
              </button>
              <button type="button" onClick={() => go({ path: '/care' })} className={`${tileBase} border-neutral-200 bg-white hover:bg-neutral-50`}>
                <span className="block min-h-8 text-xs font-semibold leading-4 text-neutral-600">{t('dashTileCare')}</span>
                <span className="mt-1 block text-[28px] font-bold tabular-nums text-neutral-900">{tiles.care}</span>
                <span className={`block text-xs ${tiles.careLate > 0 ? 'font-medium text-red-700' : 'text-neutral-500'}`}>
                  {tiles.careLate > 0 ? t('dashNLate', { n: tiles.careLate }) : t('dashNoneLate')}
                </span>
              </button>
            </div>
          </section>

          {/* ② Needs attention */}
          <section
            ref={attentionRef}
            aria-labelledby="dash-attention"
            data-testid="dash-attention"
            className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="dash-attention" className="text-base font-bold text-neutral-900">
                  {t('dashNeedsAttention')}
                  {tone !== 'all' && (
                    <span className="ml-2 align-middle text-xs font-semibold text-neutral-500">
                      · {t(tone === 'late' ? 'dashTileLate' : 'dashTileToday')}{' '}
                      <button type="button" onClick={() => setTone('all')} className="text-emerald-700 underline">
                        {t('dashShowBoth')}
                      </button>
                    </span>
                  )}
                </h2>
                <p className="mt-0.5 text-sm text-neutral-600">{t('dashNeedsAttentionHint')}</p>
              </div>
              <div role="group" aria-label={t('dashArea')} className="flex flex-wrap gap-1 rounded-xl bg-neutral-100 p-1">
                {(['all', 'breeding', 'tasks', 'health', 'care'] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={area === key}
                    onClick={() => {
                      setArea(key)
                      setShowAll(false)
                    }}
                    className={`min-h-9 rounded-lg px-3 text-sm font-semibold ${
                      area === key ? 'bg-white text-emerald-800 shadow-sm' : 'text-neutral-600 hover:text-neutral-900'
                    }`}
                  >
                    {key === 'all'
                      ? `${t('filterAll')} ${items.filter((i) => tone === 'all' || i.tone === tone).length}`
                      : `${t(AREA_SHORT[key])} ${countOf(key)}`}
                  </button>
                ))}
              </div>
            </div>

            {filtered.length === 0 ? (
              <p className="rounded-xl bg-emerald-50 px-4 py-4 text-center text-sm font-medium text-emerald-700">
                {t('dashAllClear')}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] table-fixed border-collapse text-left text-sm">
                  <colgroup>
                    <col className="w-[22%]" />
                    <col className="w-[34%]" />
                    <col className="w-[18%]" />
                    <col className="w-[12%]" />
                    <col className="w-[14%]" />
                  </colgroup>
                  <thead>
                    <tr className="text-xs text-neutral-600">
                      <th className="px-2.5 py-2 font-semibold">{t('dashColSowTask')}</th>
                      <th className="px-2.5 py-2 font-semibold">{t('dashColWhat')}</th>
                      <th className="px-2.5 py-2 font-semibold">{t('dashArea')}</th>
                      <th className="px-2.5 py-2 font-semibold">{t('dashColWhen')}</th>
                      <th className="px-2.5 py-2 font-semibold">{t('dashColWho')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((item) => (
                      <tr
                        key={item.id}
                        data-testid="dash-attention-row"
                        onClick={() => go(item.target)}
                        className="cursor-pointer border-t border-neutral-100 hover:bg-neutral-50"
                      >
                        <td className="px-2.5 py-2.5 align-top">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              go(item.target)
                            }}
                            className="truncate text-left font-bold text-emerald-700 underline hover:text-emerald-800"
                          >
                            {item.name}
                          </button>
                          {item.sub && <span className="block truncate text-xs text-neutral-500">{t(item.sub.key, item.sub.values)}</span>}
                        </td>
                        <td className="px-2.5 py-2.5 align-top text-neutral-800">
                          {t(item.what.key, {
                            ...item.what.values,
                            ...(typeof item.what.values?.date === 'string' ? { date: short(item.what.values.date) } : {}),
                          })}
                        </td>
                        <td className="px-2.5 py-2.5 align-top">
                          <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${AREA[item.area].chip}`}>
                            {t(AREA_SHORT[item.area])}
                          </span>
                        </td>
                        <td className="px-2.5 py-2.5 align-top">
                          <span
                            className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              item.tone === 'late' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {item.tone === 'late'
                              ? item.date < today && item.area !== 'health'
                                ? t('dashLateSince', { date: short(item.date) })
                                : t('dashLate')
                              : t('today')}
                          </span>
                        </td>
                        <td className="truncate px-2.5 py-2.5 align-top text-neutral-700">{item.who ?? t('heatTaskYou')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {filtered.length > FIRST_ROWS && (
              <button type="button" onClick={() => setShowAll((v) => !v)} className="text-sm font-semibold text-emerald-700 hover:underline">
                {showAll ? t('dashShowFewer') : t('dashShowAll', { n: filtered.length })}
              </button>
            )}
          </section>

          {/* ③ Next 7 days */}
          <section aria-labelledby="dash-week" className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
            <div>
              <h2 id="dash-week" className="text-base font-bold text-neutral-900">{t('dashNext7')}</h2>
              <p className="mt-0.5 text-sm text-neutral-600">{t('dashNext7Hint')}</p>
            </div>
            <div className="overflow-x-auto">
              <div className="grid min-w-[760px] grid-cols-7 gap-2">
                {week.map((day, i) => (
                  <button
                    key={day.date}
                    type="button"
                    data-testid="dash-week-day"
                    onClick={() => go({ path: '/calendar', state: { openDate: day.date } })}
                    className={`min-h-[120px] rounded-xl border p-2.5 text-left align-top ${
                      i === 0 ? 'border-emerald-200 bg-emerald-50' : 'border-neutral-200 bg-white hover:bg-neutral-50'
                    }`}
                  >
                    <span className={`block text-xs font-semibold ${i === 0 ? 'text-emerald-700' : 'text-neutral-800'}`}>
                      {i === 0 ? t('today') : new Date(`${day.date}T00:00:00`).toLocaleDateString(language === 'tl' ? 'fil-PH' : 'en-US', { weekday: 'short' })}
                    </span>
                    <span className="mb-1.5 block text-sm text-neutral-600">{short(day.date)}</span>
                    {day.counts.length === 0 ? (
                      <span className="block text-xs text-neutral-400">{t('dashNothingPlanned')}</span>
                    ) : (
                      day.counts.map((c) => (
                        <span key={c.key} className="flex justify-between gap-1.5 border-t border-neutral-100 py-0.5 text-xs">
                          <span className="text-neutral-700">{t(WEEK_KEYS[c.key])}</span>
                          <span className="font-bold tabular-nums">{c.n}</span>
                        </span>
                      ))
                    )}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* ④ Sows by stage + ⑤ Caretakers today */}
          <div className="grid gap-5 lg:grid-cols-2">
            <section aria-labelledby="dash-stages" className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
              <h2 id="dash-stages" className="mb-3 text-base font-bold text-neutral-900">
                {t('dashSowsByStage')}{' '}
                <span className="text-sm font-medium text-neutral-500">
                  · {t('dashNSows', { n: Object.values(stages).reduce((a, b) => a + b, 0) })}
                </span>
              </h2>
              <div className="space-y-2.5">
                {STAGES.map((s) => {
                  const max = Math.max(1, ...Object.values(stages))
                  return (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => go(s.view ? { path: '/gestation', state: { view: s.view } } : { path: '/sows' })}
                      className="grid w-full grid-cols-[150px_minmax(0,1fr)_32px] items-center gap-2.5 text-left text-sm hover:opacity-80"
                    >
                      <span className="text-neutral-800">{t(s.labelKey)}</span>
                      <span className="h-2.5 rounded bg-neutral-100">
                        <span className={`block h-2.5 rounded ${s.bar}`} style={{ width: `${(stages[s.key] / max) * 100}%` }} />
                      </span>
                      <span className="text-right font-bold tabular-nums">{stages[s.key]}</span>
                    </button>
                  )
                })}
              </div>
            </section>

            <section aria-labelledby="dash-crew" className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
              <h2 id="dash-crew" className="mb-2 text-base font-bold text-neutral-900">{t('dashCaretakersToday')}</h2>
              {crew.length === 0 ? (
                <p className="text-sm text-neutral-500">
                  {t('dashNoCaretakers')}{' '}
                  <Link to="/caretaker" className="font-semibold text-emerald-700 hover:underline">{t('navCaretaker')}</Link>
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-sm tabular-nums">
                    <thead>
                      <tr className="text-left text-xs text-neutral-600">
                        <th className="px-1.5 py-2 font-semibold">{t('dashColCaretaker')}</th>
                        <th className="px-1.5 py-2 text-right font-semibold">{t('dashColDueToday')}</th>
                        <th className="px-1.5 py-2 text-right font-semibold">{t('dashColDone')}</th>
                        <th className="px-1.5 py-2 text-right font-semibold">{t('dashLate')}</th>
                        <th className="px-1.5 py-2 font-semibold">{t('dashColLastActivity')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {crew.map((c) => (
                        <tr key={c.caretaker.id} className="border-t border-neutral-100">
                          <td className="px-1.5 py-2.5">
                            <Link
                              to={`/caretaker?caretakerId=${encodeURIComponent(c.caretaker.id)}`}
                              className="font-bold text-emerald-700 underline hover:text-emerald-800"
                            >
                              {c.caretaker.name}
                            </Link>
                          </td>
                          <td className="px-1.5 py-2.5 text-right">{c.dueToday}</td>
                          <td className="px-1.5 py-2.5 text-right">{c.doneToday}</td>
                          <td className="px-1.5 py-2.5 text-right">
                            {c.late > 0 ? (
                              <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">{c.late}</span>
                            ) : (
                              <span className="text-neutral-400">0</span>
                            )}
                          </td>
                          <td className="truncate px-1.5 py-2.5 text-xs text-neutral-600">
                            {c.last ? t('dashLastDone', { title: c.last.title, date: short(c.last.at.slice(0, 10)) }) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* This month → Sow Analytics */}
          {month && (
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-neutral-200 bg-white px-4 py-4 sm:px-5">
              <h2 className="text-[15px] font-bold text-neutral-900">{t('dashThisMonth')}</h2>
              <div className="flex flex-wrap gap-7 text-sm text-neutral-600">
                <span><b className="text-lg text-neutral-900">{month.farrowings}</b> {t('dashFarrowings')}</span>
                <span><b className="text-lg text-neutral-900">{month.avgBornAlive ?? '—'}</b> {t('dashAvgBornAlive')}</span>
                <span><b className="text-lg text-neutral-900">{toWatch}</b> {t('dashSowsToWatch')}</span>
              </div>
              <Link
                to="/analytics"
                className="inline-flex min-h-10 items-center rounded-xl border-2 border-emerald-600 px-4 text-sm font-semibold text-emerald-700 hover:bg-emerald-50"
              >
                {t('dashSeeAnalytics')}
              </Link>
            </section>
          )}
        </>
      )}
    </div>
  )
}
