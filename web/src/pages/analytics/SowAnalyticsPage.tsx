import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Star } from 'lucide-react'
import { sowApi } from '../../lib/api/sows'
import { boarApi } from '../../lib/api/boars'
import { breedingApi } from '../../lib/api/breedings'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import { vaccinationRecordApi } from '../../lib/api/vaccinationRecords'
import { getTodayString } from '../../lib/dates'
import {
  boarPerformance,
  bornAliveByMonth,
  farmPerformance,
  healthAndCare,
  noLitterReasons,
  sowRanking,
  type Period,
} from '../../lib/sowAnalytics'
import type { TranslationKey } from '../../lib/i18n/translations'
import type { Boar, Breeding, HealthAssessment, Sow, VaccinationRecord } from '../../lib/types'
import { useFarm } from '../../hooks/useFarm'
import { useLanguage } from '../../hooks/useLanguage'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'

const PERIODS: { key: Period; labelKey: TranslationKey }[] = [
  { key: 'month', labelKey: 'anaThisMonth' },
  { key: 'quarter', labelKey: 'anaThreeMonths' },
  { key: 'year', labelKey: 'anaThisYear' },
]

const WATCH_KEYS = {
  'failed-in-a-row': 'anaWhyFailedInARow',
  losses: 'anaWhyLosses',
  'low-litters': 'anaWhyLowLitters',
} as const satisfies Record<string, TranslationKey>

/**
 * Sow Analytics — how the farm, each sow and each boar perform over time.
 * Worked out from the records the app already keeps. The app only flags;
 * the Owner decides (keep, vet check, cull). Today's work is on the
 * Dashboard.
 */
export function SowAnalyticsPage() {
  const { t, language } = useLanguage()
  const { currentFarm } = useFarm()
  const today = getTodayString()
  const [period, setPeriod] = useState<Period>('year')
  const [data, setData] = useState<{
    sows: Sow[]
    boars: Boar[]
    breedings: Breeding[]
    assessments: HealthAssessment[]
    records: VaccinationRecord[]
  } | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')

  const loadData = useCallback(async (quiet = false) => {
    try {
      const soft = <T,>(p: Promise<T>, empty: T) => p.catch(() => empty)
      const [sows, boars, breedings, assessments, records] = await Promise.all([
        sowApi.list(),
        soft(boarApi.list(), []),
        breedingApi.list(),
        soft(healthAssessmentApi.list(), []),
        soft(vaccinationRecordApi.list(), []),
      ])
      setData({ sows, boars, breedings, assessments, records })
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

  const perf = useMemo(() => (data ? farmPerformance(data.breedings, period, today) : null), [data, period, today])
  const ranking = useMemo(() => (data ? sowRanking(data.sows, data.breedings) : []), [data])
  const boars = useMemo(() => (data ? boarPerformance(data.boars, data.breedings) : []), [data])
  const trend = useMemo(() => (data ? bornAliveByMonth(data.breedings, today) : []), [data, today])
  const reasons = useMemo(() => (data ? noLitterReasons(data.breedings, period, today) : null), [data, period, today])
  const care = useMemo(
    () => (data ? healthAndCare(data.assessments, data.records, period, today) : null),
    [data, period, today],
  )

  const fmt = (n: number | null, suffix = '') => (n == null ? '—' : `${n}${suffix}`)
  const monthName = (key: string) =>
    new Date(`${key}-01T00:00:00`).toLocaleDateString(language === 'tl' ? 'fil-PH' : 'en-US', { month: 'short' })
  const periodName = t(PERIODS.find((p) => p.key === period)!.labelKey)

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900 sm:text-[28px]">{t('navAnalytics')}</h1>
          <p className="mt-1 text-sm text-neutral-600">
            {currentFarm?.name ? `${currentFarm.name} — ` : ''}
            {t('anaSubtitle')}
          </p>
        </div>
        <div role="group" aria-label={t('anaPeriod')} className="flex gap-1 rounded-xl bg-neutral-100 p-1">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              aria-pressed={period === p.key}
              onClick={() => setPeriod(p.key)}
              className={`min-h-9 rounded-lg px-3.5 text-sm font-semibold ${
                period === p.key ? 'bg-white text-emerald-800 shadow-sm' : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {t(p.labelKey)}
            </button>
          ))}
        </div>
      </header>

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

      {status === 'ready' && perf && reasons && care && (
        <>
          {/* ① Farm performance */}
          <section aria-labelledby="ana-perf" className="space-y-2.5">
            <h2 id="ana-perf" className="text-base font-bold text-neutral-900">
              {t('anaFarmPerformance')} · {periodName}
            </h2>
            <div data-testid="ana-tiles" className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {(
                [
                  ['anaFarrowings', fmt(perf.farrowings), t('anaLittersBorn')],
                  ['anaAvgBornAlive', fmt(perf.avgBornAlive), t('anaAvgBornAliveNote')],
                  ['anaStillborn', fmt(perf.stillbornPct, '%'), t('anaOfBorn', { n: perf.stillborn, total: perf.totalBorn })],
                  ['anaMummified', fmt(perf.mummifiedPct, '%'), t('anaOfBorn', { n: perf.mummified, total: perf.totalBorn })],
                  ['anaTookFirstTry', fmt(perf.tookFirstTryPct, '%'), t('anaOfBred', { n: perf.tookFirstTry, total: perf.firstTriesDecided })],
                  ['anaFarrowingRate', fmt(perf.farrowingRatePct, '%'), t('anaOfConfirmed', { n: perf.farrowed, total: perf.confirmedEnded })],
                  ['anaPregnanciesLost', fmt(perf.lost), t('anaLostNote')],
                  [
                    'anaGestation',
                    perf.avgGestation == null ? '—' : t('anaDaysShort', { n: perf.avgGestation }),
                    t('anaGestationSplit', { normal: perf.gestation.normal, early: perf.gestation.early, late: perf.gestation.late }),
                  ],
                ] as [TranslationKey, string, string][]
              ).map(([label, value, note]) => (
                <div key={label} className="rounded-2xl border border-neutral-200 bg-white px-4 py-3.5">
                  <div className="text-xs font-medium text-neutral-600">{t(label)}</div>
                  <div className="mt-1 text-[26px] font-bold tabular-nums text-neutral-900">{value}</div>
                  <div className="text-xs text-neutral-500">{note}</div>
                </div>
              ))}
            </div>
          </section>

          {/* ② Sow ranking */}
          <section aria-labelledby="ana-rank" className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="ana-rank" className="text-base font-bold text-neutral-900">{t('anaSowRanking')}</h2>
                <p className="mt-0.5 text-sm text-neutral-600">{t('anaSowRankingHint')}</p>
              </div>
              <div className="flex flex-wrap gap-3 text-xs text-neutral-700">
                <span className="inline-flex items-center gap-1"><Star className="size-3.5 text-emerald-700" aria-hidden="true" />{t('anaTopRule')}</span>
                <span className="inline-flex items-center gap-1"><AlertTriangle className="size-3.5 text-amber-700" aria-hidden="true" />{t('anaWatchRule')}</span>
              </div>
            </div>
            {ranking.length === 0 ? (
              <p className="text-sm text-neutral-500">{t('anaNoSows')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table data-testid="ana-ranking" className="w-full min-w-[820px] border-collapse text-sm tabular-nums">
                  <thead>
                    <tr className="text-left text-xs text-neutral-600">
                      <th className="px-2.5 py-2 font-semibold">{t('anaColSow')}</th>
                      <th className="px-2.5 py-2 text-right font-semibold">{t('anaColLitters')}</th>
                      <th className="px-2.5 py-2 text-right font-semibold">{t('anaAvgBornAlive')}</th>
                      <th className="px-2.5 py-2 text-right font-semibold">{t('anaColLastLitter')}</th>
                      <th className="px-2.5 py-2 text-right font-semibold">{t('anaStillborn')}</th>
                      <th className="px-2.5 py-2 text-right font-semibold">{t('anaColFailed')}</th>
                      <th className="px-2.5 py-2 text-right font-semibold">{t('anaColLosses')}</th>
                      <th className="px-2.5 py-2 font-semibold">{t('anaGestation')}</th>
                      <th className="px-2.5 py-2 font-semibold">{t('anaColFlag')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ranking.map((r) => {

                      return (
                        <tr key={r.sow.id} className="border-t border-neutral-100">
                          <td className="px-2.5 py-2.5">
                            <Link to={`/sows/${r.sow.id}`} className="font-bold text-emerald-700 underline hover:text-emerald-800">
                              {r.sow.tagId}
                            </Link>
                            <span className="block text-xs text-neutral-500">
                              {[
                                r.sow.breed,
                                r.sow.idType === 'name' ? r.sow.looks?.trim() : '',
                                r.sow.pen?.trim() ? t('idCheckPen', { pen: r.sow.pen.trim() }) : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </td>
                          <td className="px-2.5 py-2.5 text-right">{r.litters}</td>
                          <td className="px-2.5 py-2.5 text-right font-bold">{fmt(r.avgBornAlive)}</td>
                          <td className="px-2.5 py-2.5 text-right">{fmt(r.lastLitter)}</td>
                          <td className="px-2.5 py-2.5 text-right">{r.stillborn}</td>
                          <td className="px-2.5 py-2.5 text-right">{r.failed}</td>
                          <td className="px-2.5 py-2.5 text-right">{r.losses}</td>
                          <td className="px-2.5 py-2.5">
                            {r.gestation ? (
                              <span
                                className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                                  r.gestation === 'normal' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                                }`}
                              >
                                {t(r.gestation === 'early' ? 'gestationTagEarly' : r.gestation === 'late' ? 'gestationTagLate' : 'gestationTagNormal')}
                              </span>
                            ) : (
                              <span className="text-neutral-400">—</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2.5">
                            {r.flag === 'top' && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                                <Star className="size-3" aria-hidden="true" />
                                {t('anaFlagTop')}
                              </span>
                            )}
                            {r.flag === 'watch' && (
                              <span
                                title={r.watchWhy.map((w) => t(WATCH_KEYS[w])).join(' · ')}
                                className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800"
                              >
                                <AlertTriangle className="size-3" aria-hidden="true" />
                                {t('anaFlagWatch')}
                                <span className="sr-only">: {r.watchWhy.map((w) => t(WATCH_KEYS[w])).join(', ')}</span>
                              </span>
                            )}
                            {!r.flag && <span className="text-neutral-400">—</span>}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* ③ Trend + ④ Boars */}
          <div className="grid gap-5 lg:grid-cols-2">
            <section aria-labelledby="ana-trend" className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
              <h2 id="ana-trend" className="text-base font-bold text-neutral-900">{t('anaTrendTitle')}</h2>
              <p className="mb-3 mt-0.5 text-sm text-neutral-600">{t('anaTrendHint')}</p>
              {(() => {
                const max = Math.max(1, ...trend.map((m) => m.bornAlive))
                return (
                  <>
                    <div
                      role="img"
                      aria-label={trend.map((m) => `${monthName(m.month)} ${m.bornAlive}`).join(', ')}
                      className="grid h-[200px] grid-cols-6 items-end gap-2.5 border-b border-neutral-200 px-1"
                    >
                      {trend.map((m) => (
                        <div
                          key={m.month}
                          title={t('anaTrendTip', { month: monthName(m.month), n: m.bornAlive, litters: m.litters })}
                          className="flex h-full flex-col items-center justify-end gap-1"
                        >
                          <span className="text-xs font-semibold text-neutral-700">{m.bornAlive}</span>
                          <div
                            className="w-3/5 max-w-[44px] rounded-t bg-emerald-600"
                            style={{ height: `${Math.max(m.bornAlive > 0 ? 4 : 0, Math.round((m.bornAlive / max) * 160))}px` }}
                          />
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-6 gap-2.5 px-1 pt-1.5 text-center text-xs text-neutral-600">
                      {trend.map((m) => (
                        <span key={m.month}>{monthName(m.month)}</span>
                      ))}
                    </div>
                  </>
                )
              })()}
            </section>

            <section aria-labelledby="ana-boars" className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
              <h2 id="ana-boars" className="text-base font-bold text-neutral-900">{t('anaBoarPerformance')}</h2>
              <p className="mb-3 mt-0.5 text-sm text-neutral-600">{t('anaBoarHint')}</p>
              {boars.length === 0 ? (
                <p className="text-sm text-neutral-500">{t('anaNoBoarData')}</p>
              ) : (
                <table className="w-full border-collapse text-sm tabular-nums">
                  <thead>
                    <tr className="text-left text-xs text-neutral-600">
                      <th className="px-1.5 py-2 font-semibold">{t('anaColBoar')}</th>
                      <th className="px-1.5 py-2 text-right font-semibold">{t('anaColServices')}</th>
                      <th className="px-1.5 py-2 text-right font-semibold">{t('anaColTook')}</th>
                      <th className="px-1.5 py-2 text-right font-semibold">{t('anaAvgBornAlive')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {boars.map((b) => (
                      <tr key={b.boar.id} className="border-t border-neutral-100">
                        <td className="px-1.5 py-2.5">
                          <Link to={`/boars/${b.boar.id}`} className="font-bold text-emerald-700 underline hover:text-emerald-800">
                            {b.boar.boarNumber}
                          </Link>
                        </td>
                        <td className="px-1.5 py-2.5 text-right">{b.services}</td>
                        <td className="px-1.5 py-2.5 text-right">{fmt(b.tookPct, '%')}</td>
                        <td className="px-1.5 py-2.5 text-right">{fmt(b.avgBornAlive)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>

          {/* ⑤ No litter + ⑥ Health & care */}
          <div className="grid gap-5 lg:grid-cols-2">
            <section aria-labelledby="ana-why" className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
              <h2 id="ana-why" className="mb-3 text-base font-bold text-neutral-900">
                {t('anaWhyNoLitter')} <span className="text-sm font-medium text-neutral-500">· {periodName}</span>
              </h2>
              {(() => {
                const list = (
                  [
                    ['anaReasonNotPregnantHeat', reasons.notPregnantHeat],
                    ['anaReasonNotPregnantOther', reasons.notPregnantOther],
                    ['lostReasonReturnedToHeat', reasons.returnedToHeat],
                    ['lostReasonAborted', reasons.aborted],
                    ['lostReasonNotFarrowed', reasons.notFarrowed],
                    ['lostReasonOther', reasons.other],
                  ] as [TranslationKey, number][]
                )
                const max = Math.max(1, ...list.map(([, n]) => n))
                return (
                  <div className="space-y-2.5">
                    {list.map(([key, n]) => (
                      <div key={key} className="grid grid-cols-[minmax(0,190px)_minmax(0,1fr)_32px] items-center gap-2.5 text-sm">
                        <span className="text-neutral-800">{t(key)}</span>
                        <span className="h-2.5 rounded bg-neutral-100">
                          <span className="block h-2.5 rounded bg-emerald-700" style={{ width: `${(n / max) * 100}%` }} />
                        </span>
                        <span className="text-right font-semibold tabular-nums">{n}</span>
                      </div>
                    ))}
                  </div>
                )
              })()}
            </section>

            <section aria-labelledby="ana-care" className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
              <h2 id="ana-care" className="mb-3 text-base font-bold text-neutral-900">
                {t('anaHealthCare')} <span className="text-sm font-medium text-neutral-500">· {periodName}</span>
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-neutral-50 p-3">
                  <div className="text-xs text-neutral-600">{t('anaHighRiskChecks')}</div>
                  <div className="text-[22px] font-bold tabular-nums">{care.highRiskChecks}</div>
                  <div className="truncate text-xs text-neutral-500">{care.highRiskSows.join(', ') || '—'}</div>
                </div>
                <div className="rounded-xl bg-neutral-50 p-3">
                  <div className="text-xs text-neutral-600">{t('anaCareOnTime')}</div>
                  <div className="text-[22px] font-bold tabular-nums">{fmt(care.careOnTimePct, '%')}</div>
                  <div className="text-xs text-neutral-500">{t('anaOfDone', { n: care.careOnTime, total: care.careDone })}</div>
                </div>
                <div className="rounded-xl bg-neutral-50 p-3">
                  <div className="text-xs text-neutral-600">{t('anaCareLate')}</div>
                  <div className="text-[22px] font-bold tabular-nums">{care.careLate}</div>
                  <div className="text-xs text-neutral-500">{t('anaCareLateNote')}</div>
                </div>
              </div>
            </section>
          </div>

          <p className="text-xs text-neutral-500">{t('anaNotRecordedNote')}</p>
        </>
      )}
    </div>
  )
}
