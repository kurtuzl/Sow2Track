import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Archive, Plus, Search } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { SowCard } from '../../components/sows/SowCard'
import { BoarCard } from '../../components/boars/BoarCard'
import { isUsingMockSowApi, sowApi } from '../../lib/api/sows'
import { boarApi } from '../../lib/api/boars'
import { breedingApi } from '../../lib/api/breedings'
import { vaccinationRecordApi } from '../../lib/api/vaccinationRecords'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import { signWordsOf } from '../../lib/assessmentRules'
import { hasHealthIssue, latestCheckBySow } from '../../lib/healthSearch'
import { HealthBadge, HealthIssuesChip } from '../../components/sowCondition/HealthSearch'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { sowListGroupOf, type SowListGroup } from '../../lib/vaccinationTimeline'
import { useLanguage } from '../../hooks/useLanguage'
import type { Boar, Breeding, HealthAssessment, Sow, VaccinationRecord } from '../../lib/types'
import { archiveLine } from '../../lib/archiveReason'
import { GroupByPenSwitch, PenFilter, PenGroupHeading } from '../../components/pens/PenControls'
import { OpenCard, ShortListCount, ShortListSwitch, ShortListTip } from '../../components/shortList/ShortList'
import { SowShortRow } from '../../components/sows/SowShortRow'
import { BoarShortRow } from '../../components/boars/BoarShortRow'
import { useShortList } from '../../hooks/useShortList'
import { farmPens, groupByPen, groupByPenOn, inPen, savePenFilter, savedPenFilter, setGroupByPenOn } from '../../lib/pens'
import { sowCard, useFlash } from '../../hooks/useFlash'
import { SowRegistrationForm } from './SowRegistrationForm'
import { BoarRegistrationForm } from './BoarRegistrationForm'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'
import { compareBoarTags, compareSowTags } from '../../lib/sowOrder'

type Tab = 'sows' | 'boars'

export function SowManagementPage() {
  const { t, language } = useLanguage()
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab: Tab = searchParams.get('tab') === 'boars' ? 'boars' : 'sows'

  const [sows, setSows] = useState<Sow[]>([])
  const [boars, setBoars] = useState<Boar[]>([])
  const [breedings, setBreedings] = useState<Breeding[]>([])
  // For each card's "Next" care line — extra, so the page loads without it.
  const [careRecords, setCareRecords] = useState<VaccinationRecord[]>([])
  // Each sow's last health check — for "Health issues" and searching a sign.
  const [assessments, setAssessments] = useState<HealthAssessment[]>([])
  const [issuesOnly, setIssuesOnly] = useState(false)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')
  const [sowModalOpen, setSowModalOpen] = useState(false)
  const [boarModalOpen, setBoarModalOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [showArchivedBoars, setShowArchivedBoars] = useState(false)
  const [statusTab, setStatusTab] = useState<'all' | 'inGestation' | 'awaiting' | 'lactating' | 'open'>('all')
  // Registered while the form is open — highlighted once it closes.
  const justSavedSows = useRef<string[]>([])
  const justSavedBoars = useRef<string[]>([])
  const flash = useFlash()

  const setTab = useCallback(
    (tab: Tab) => {
      setSearchQuery('')
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (tab === 'boars') next.set('tab', 'boars')
          else next.delete('tab')
          return next
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const loadData = useCallback(async (quiet = false) => {
    try {
      const [sowList, boarList, breedingList, careList, checkList] = await Promise.all([
        sowApi.list(),
        boarApi.list(),
        breedingApi.list(),
        vaccinationRecordApi.list().catch(() => [] as VaccinationRecord[]),
        healthAssessmentApi.list().catch(() => [] as HealthAssessment[]),
      ])
      setSows(sowList)
      setBoars(boarList)
      setBreedings(breedingList)
      setCareRecords(careList)
      setAssessments(checkList)
      setStatus('ready')
    } catch (error) {
      // A background re-read keeps what's on screen.
      if (quiet) return
      setErrorMessage(
        error instanceof Error ? error.message : t('genericError'),
      )
      setStatus('error')
    }
  }, [t])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

  // Someone else may change the farm meanwhile (a caretaker on the phone).
  useLiveRefresh(() => loadData(true))

  function retry() {
    setStatus('loading')
    void loadData()
  }

  // Called after every successful registration — single mode's one save, or
  // each "Save & Add Another" in multiple mode — to keep the list live while
  // the form may still be open.
  function handleSowSaved(sow: Sow) {
    setSows((prev) => [sow, ...prev.filter((s) => s.id !== sow.id)])
    justSavedSows.current.push(sow.id)
  }

  // Called once the registration flow is finished (single mode's submit, or
  // "Done" in multiple mode) — closes the form and reconciles with the server.
  // Also when the form is closed with X after "Save & Add Another": the
  // ones already saved are shown where they now are — a new sow is Open.
  function handleSowDone() {
    setSowModalOpen(false)
    void loadData()
    const ids = justSavedSows.current
    justSavedSows.current = []
    if (ids.length === 0) return
    setTab('sows')
    setStatusTab('open')
    flash(ids.map(sowCard), t('flashJustAdded'))
  }

  // Called after every successful registration — single mode's one save, or
  // each "Save & Add Another" in multiple mode — to keep the list live while
  // the form may still be open.
  function handleBoarSaved(boar: Boar) {
    setBoars((prev) => [boar, ...prev.filter((b) => b.id !== boar.id)])
    justSavedBoars.current.push(boar.id)
  }

  // Called once the registration flow is finished (single mode's submit, or
  // "Done" in multiple mode) — closes the form and reconciles with the server.
  function handleBoarDone() {
    setBoarModalOpen(false)
    void loadData()
    const ids = justSavedBoars.current
    justSavedBoars.current = []
    if (ids.length === 0) return
    setTab('boars')
    flash(ids.map((id) => `[data-boar-id="${id}"]`), t('flashJustAdded'))
  }

  // ── Sow data ──────────────────────────────────────────────────────────────
  // By tag / name, numbers counted (001, 002 … 010; names A–Z). Same as Mobile.
  const activeSows = useMemo(() => sows.filter((sow) => !sow.archived).sort(compareSowTags), [sows])
  const archivedSows = useMemo(() => sows.filter((sow) => sow.archived).sort(compareSowTags), [sows])

  // In Gestation / Awaiting Check / Lactating / Open — from each sow's
  // breeding records (a farrowed sow nursing her litter is Lactating; a bred
  // sow waiting for her pregnancy check is Awaiting Check, not Open).
  const stageGroupOf = useCallback(
    (sow: Sow): SowListGroup => sowListGroupOf(sow, breedings, getTodayString()),
    [breedings],
  )
  // ── Boar data ─────────────────────────────────────────────────────────────
  const activeBoars = useMemo(() => boars.filter((b) => !b.archived).sort(compareBoarTags), [boars])
  const archivedBoars = useMemo(() => boars.filter((b) => b.archived).sort(compareBoarTags), [boars])

  const q = searchQuery.trim().toLowerCase()

  // Pens: a Pen filter for each tab and "Group by pen" (both remembered on
  // this device) — only when some sow / boar has a pen.
  const sowPens = useMemo(() => farmPens(activeSows.map((s) => s.pen)), [activeSows])
  const boarPens = useMemo(() => farmPens(activeBoars.map((b) => b.pen)), [activeBoars])
  const [sowPenFilter, setSowPenFilter] = useState(() => savedPenFilter('sows'))
  const [boarPenFilter, setBoarPenFilter] = useState(() => savedPenFilter('boars'))
  const [grouped, setGrouped] = useState(groupByPenOn)
  const shortList = useShortList('sows')
  const boarShortList = useShortList('boars')
  const tabShortList = activeTab === 'sows' ? shortList : boarShortList
  // Boars show Pen / Group by pen whenever the farm records pens, even
  // before any boar has one.
  const farmHasPens = sowPens.length > 0 || boarPens.length > 0
  const showPenControls = activeTab === 'sows' ? sowPens.length > 0 : farmHasPens

  const lastCheck = useMemo(() => latestCheckBySow(assessments), [assessments])
  // The search also finds her by a sign of her last check ("appetite").
  const bySign = useCallback(
    (sow: Sow) => {
      const a = lastCheck.get(sow.id)
      return Boolean(q && a && signWordsOf(a, t).includes(q))
    },
    [q, lastCheck, t],
  )
  const matchesSow = useCallback(
    (sow: Sow) =>
      !q ||
      // Her ID (tag / notch number or name), how she looks, her pen.
      [sow.tagId, sow.looks ?? '', sow.pen ?? ''].some((v) => v.toLowerCase().includes(q)) ||
      bySign(sow),
    [q, bySign],
  )
  const inSowPen = useCallback((sow: Sow) => sowPens.length === 0 || inPen(sow.pen, sowPenFilter), [sowPens, sowPenFilter])
  const matchesBoar = useCallback(
    (boar: Boar) =>
      !q ||
      [boar.boarNumber, boar.looks ?? '', boar.pen ?? ''].some((v) => v.toLowerCase().includes(q)),
    [q],
  )

  const issueCount = activeSows.filter((sow) => inSowPen(sow) && hasHealthIssue(lastCheck.get(sow.id))).length
  const filteredSows = useMemo(
    () =>
      activeSows.filter(
        (sow) => matchesSow(sow) && inSowPen(sow) && (!issuesOnly || hasHealthIssue(lastCheck.get(sow.id))),
      ),
    [activeSows, matchesSow, inSowPen, issuesOnly, lastCheck],
  )
  // Her health badge beside her name when it explains why she's listed.
  const healthOf = (sow: Sow) => {
    const a = lastCheck.get(sow.id)
    return a && ((issuesOnly && hasHealthIssue(a)) || bySign(sow)) ? <HealthBadge risk={a.riskLevel} /> : undefined
  }
  const filteredSowsInGestation = useMemo(
    () => filteredSows.filter((sow) => stageGroupOf(sow) === 'gestation'),
    [filteredSows, stageGroupOf],
  )
  const filteredSowsAwaiting = useMemo(
    () => filteredSows.filter((sow) => stageGroupOf(sow) === 'awaiting'),
    [filteredSows, stageGroupOf],
  )
  const filteredSowsLactating = useMemo(
    () => filteredSows.filter((sow) => stageGroupOf(sow) === 'lactating'),
    [filteredSows, stageGroupOf],
  )
  const filteredSowsOpen = useMemo(
    () => filteredSows.filter((sow) => stageGroupOf(sow) === 'open'),
    [filteredSows, stageGroupOf],
  )
  const statusFilteredSows =
    statusTab === 'all'
      ? filteredSows
      : statusTab === 'inGestation'
      ? filteredSowsInGestation
      : statusTab === 'awaiting'
        ? filteredSowsAwaiting
        : statusTab === 'lactating'
        ? filteredSowsLactating
        : filteredSowsOpen
  const filteredArchivedSows = useMemo(
    () => archivedSows.filter(matchesSow),
    [archivedSows, matchesSow],
  )
  const filteredBoars = useMemo(
    () => activeBoars.filter((b) => matchesBoar(b) && (boarPens.length === 0 || inPen(b.pen, boarPenFilter))),
    [activeBoars, matchesBoar, boarPens, boarPenFilter],
  )
  const filteredArchivedBoars = useMemo(
    () => archivedBoars.filter(matchesBoar),
    [archivedBoars, matchesBoar],
  )

  return (
    <div className="min-h-full bg-neutral-50">
      {/* Header band */}
      <div className="border-b border-neutral-200 bg-white px-6 pt-6">
        <div className="mb-5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-neutral-900">
              {t('sowManagementTitle')}
            </h1>
            <p className="mt-1 text-sm text-neutral-600">
              {t('sbRecordsPurpose')} ·{' '}
              {activeTab === 'sows'
                ? t(activeSows.length === 1 ? 'activeSowsCountOne' : 'activeSowsCountMany', {
                    n: activeSows.length,
                  })
                : t(
                    activeBoars.length === 1 ? 'activeBoarsCountOne' : 'activeBoarsCountMany',
                    { n: activeBoars.length },
                  )}
            </p>
          </div>
          {activeTab === 'sows' ? (
            <Button size="sm" className="shrink-0 whitespace-nowrap" onClick={() => setSowModalOpen(true)}>
              <Plus className="size-4" />
              {t('registerSow')}
            </Button>
          ) : (
            <Button size="sm" className="shrink-0 whitespace-nowrap" onClick={() => setBoarModalOpen(true)}>
              <Plus className="size-4" />
              {t('registerBoar')}
            </Button>
          )}
        </div>

        {/* Tabs */}
        <div className="-mb-px flex gap-0">
          <button
            type="button"
            onClick={() => setTab('sows')}
            className={`border-b-2 px-6 py-2.5 text-sm font-medium transition-colors ${
              activeTab === 'sows'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-neutral-500 hover:text-neutral-700'
            }`}
          >
            {t('sows')}
          </button>
          <button
            type="button"
            onClick={() => setTab('boars')}
            className={`border-b-2 px-6 py-2.5 text-sm font-medium transition-colors ${
              activeTab === 'boars'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-neutral-500 hover:text-neutral-700'
            }`}
          >
            {t('boars')}
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="border-b border-neutral-200 bg-white px-6 pb-5 pt-5">
        <div className="flex items-center gap-3">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeTab === 'sows' ? t('searchSowPlaceholder') : t('searchBoarPlaceholder')
            }
            className="w-full rounded-xl border border-neutral-300 py-3 pl-12 pr-4 text-sm text-neutral-900 transition placeholder:text-neutral-400 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
        {activeTab === 'sows' && <HealthIssuesChip on={issuesOnly} count={issueCount} onChange={setIssuesOnly} />}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
            {showPenControls && (
            <>
            <PenFilter
              pens={activeTab === 'sows' ? activeSows.map((s) => s.pen) : activeBoars.map((b) => b.pen)}
              showWithoutPens={activeTab === 'boars'}
              value={activeTab === 'sows' ? sowPenFilter : boarPenFilter}
              onChange={(v) => {
                if (activeTab === 'sows') setSowPenFilter(v)
                else setBoarPenFilter(v)
                savePenFilter(activeTab, v)
              }}
            />
            <GroupByPenSwitch
              on={grouped}
              onChange={(on) => {
                setGrouped(on)
                setGroupByPenOn(on)
              }}
            />
            </>
            )}
            {/* Short list: one row per animal, tap one for the card. */}
            <ShortListSwitch on={tabShortList.on} onChange={tabShortList.setOn} />
        </div>
      </div>

      {/* Content */}
      <div className="p-6">
        {isUsingMockSowApi && (
          <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {t('mockDataNotice')}
          </p>
        )}

        {status === 'loading' && (
          <div className="flex items-center justify-center gap-3 py-12 text-sm text-neutral-500">
            <span
              aria-hidden="true"
              className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent"
            />
            {t('loading')}
          </div>
        )}

        {status === 'error' && (
          <div className="py-12 text-center">
            <p className="text-sm text-neutral-600">{errorMessage}</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={retry}>
              {t('tryAgain')}
            </Button>
          </div>
        )}

        {/* ── SOWS TAB ── */}
        {status === 'ready' && activeTab === 'sows' && (
          <div className="anim-page">
            {sows.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm font-medium text-neutral-900">
                  {t('noSowsRegisteredYet')}
                </p>
                <p className="mt-1 text-sm text-neutral-500">
                  {t('registerFirstSowPrompt')}
                </p>
                <Button
                  size="sm"
                  className="mt-4"
                  onClick={() => setSowModalOpen(true)}
                >
                  <Plus className="size-4" />
                  {t('registerSow')}
                </Button>
              </div>
            ) : (
              <div className="space-y-6">
                {/* In Gestation / Open filter — same pill-switch style as
                    Mobile's status tab (neutral-100 track, active tab white
                    with a soft shadow), filtering within the Sows tab rather
                    than switching herds. */}
                {/* The stage filter — the same segmented bar as Breeding &
                    Farrowing and Health Assessment. */}
                <div data-testid="sow-filter-chips" className="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl bg-neutral-100 p-1">
                  {(
                    [
                      ['all', t('sbFilterAll'), null, filteredSows.length],
                      ['inGestation', t('inGestation'), 'bg-emerald-500', filteredSowsInGestation.length],
                      ['awaiting', t('awaitingCheckGroup'), 'bg-amber-500', filteredSowsAwaiting.length],
                      ['lactating', t('lactatingSectionTitle'), 'bg-pink-500', filteredSowsLactating.length],
                      ['open', t('openStatus'), 'bg-blue-500', filteredSowsOpen.length],
                    ] as const
                  ).map(([key, label, dot, n]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setStatusTab(key)}
                      aria-pressed={statusTab === key}
                      className={`flex flex-shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                        statusTab === key ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
                      }`}
                    >
                      {dot && <span aria-hidden="true" className={`size-2 rounded-full ${dot}`} />}
                      {label} ({n})
                    </button>
                  ))}
                </div>

                {shortList.on && statusFilteredSows.length > 0 && (
                  <>
                    {shortList.showTip && <ShortListTip onOk={shortList.dismissTip} />}
                    <ShortListCount n={statusFilteredSows.length} />
                  </>
                )}
                {statusFilteredSows.length > 0 ? (
                  // Grouped by pen (pens A–Z, "No pen" last) — or one grid.
                  (grouped && sowPens.length > 0 ? groupByPen(statusFilteredSows, (s) => s.pen) : [{ pen: null, items: statusFilteredSows }]).map((g) => (
                    <section key={g.pen ?? 'all'} className="space-y-2">
                      {g.pen !== null && <PenGroupHeading pen={g.pen} count={g.items.length} />}
                      {shortList.on ? (
                        // Short list: one row each; her open card is the same card as below.
                        <div className="anim-list grid grid-cols-1 gap-2">
                          {g.items.map((sow) =>
                            shortList.openId === sow.id ? (
                              <OpenCard key={sow.id} id={sow.id} onHide={shortList.close}>
                                <div data-sow-id={sow.id} className="rounded-2xl">
                                  <SowCard
                                    sow={sow}
                                    health={healthOf(sow)}
                                    breedings={breedings}
                                    careRecords={careRecords}
                                    onCareChanged={(updated) =>
                                      setCareRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
                                    }
                                  />
                                </div>
                              </OpenCard>
                            ) : (
                              <div key={sow.id} data-sow-id={sow.id} className="rounded-2xl">
                                <SowShortRow sow={sow} breedings={breedings} onOpen={() => shortList.toggle(sow.id)} />
                              </div>
                            ),
                          )}
                        </div>
                      ) : (
                      <div className="anim-list grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
                        {g.items.map((sow) => (
                          <div key={sow.id} data-sow-id={sow.id} className="rounded-2xl">
                            <SowCard
                              sow={sow}
                              health={healthOf(sow)}
                              breedings={breedings}
                              careRecords={careRecords}
                              onCareChanged={(updated) =>
                                setCareRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
                              }
                            />
                          </div>
                        ))}
                      </div>
                      )}
                    </section>
                  ))
                ) : (
                  <div className="py-12 text-center">
                    <p className="text-neutral-500">
                      {q || issuesOnly
                        ? t('noSowsFoundSearch')
                        : statusTab === 'all'
                          ? t('noSowsFoundSearch')
                          : statusTab === 'inGestation'
                          ? t('noSowsInGestationMessage')
                          : statusTab === 'awaiting'
                            ? t('noAwaitingSowsMessage')
                            : statusTab === 'lactating'
                            ? t('noLactatingSowsMessage')
                            : t('noOpenSowsMessage')}
                    </p>
                  </div>
                )}
              </div>
            )}

            {archivedSows.length > 0 && (
              <div className="pt-4">
                <button
                  type="button"
                  onClick={() => setShowArchived((v) => !v)}
                  className="flex w-full items-center gap-2 py-2 text-sm font-medium text-neutral-500 transition-colors hover:text-neutral-700"
                >
                  <Archive className="size-4" />
                  {t('archivedSowsCount', { n: archivedSows.length })}
                  <span className="ml-auto text-xs">
                    {showArchived ? t('hide') : t('show')}
                  </span>
                </button>

                {showArchived && (
                  <div className="mt-2 grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
                    {filteredArchivedSows.map((sow) => (
                      <Link
                        key={sow.id}
                        to={`/sows/${sow.id}`}
                        className="block rounded-2xl border border-neutral-100 bg-white p-4 opacity-60 shadow-sm transition-opacity hover:opacity-80"
                      >
                        <div className="mb-2 flex items-start justify-between">
                          <div>
                            <h3 className="text-lg font-semibold text-neutral-700">
                              {sow.tagId}
                            </h3>
                            <p className="text-sm text-neutral-500">
                              {sow.breed || '—'}
                            </p>
                          </div>
                          <span className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-500">
                            {t('archived')}
                          </span>
                        </div>
                        {(sow.archivedAt || sow.leftOn) && (
                          // "Died Nov 3, 2026 · Sick" (older ones: "Archived Nov 7, 2026 · Died").
                          <p className="text-xs text-neutral-400">
                            {archiveLine(sow, t, (d) => formatDisplayDate(d, language))}
                          </p>
                        )}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── BOARS TAB ── */}
        {status === 'ready' && activeTab === 'boars' && (
          <div className="anim-page">
            {boars.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm font-medium text-neutral-900">
                  {t('noBoarsRegisteredYet')}
                </p>
                <p className="mt-1 text-sm text-neutral-500">
                  {t('noBoarsRegisteredShort')}
                </p>
                <Button
                  size="sm"
                  className="mt-4"
                  onClick={() => setBoarModalOpen(true)}
                >
                  <Plus className="size-4" />
                  {t('registerBoar')}
                </Button>
              </div>
            ) : (
              <>
                {boarShortList.on && filteredBoars.length > 0 && (
                  <>
                    {boarShortList.showTip && <ShortListTip boars onOk={boarShortList.dismissTip} />}
                    <ShortListCount boars n={filteredBoars.length} />
                  </>
                )}
                {(grouped && farmHasPens ? groupByPen(filteredBoars, (b) => b.pen) : [{ pen: null, items: filteredBoars }]).map((g) => (
                  <section key={g.pen ?? 'all'} className="space-y-2">
                    {g.pen !== null && <PenGroupHeading pen={g.pen} count={g.items.length} />}
                    {boarShortList.on ? (
                      // Short list: one row each; his open card is the same card as below.
                      <div className="anim-list grid grid-cols-1 gap-2">
                        {g.items.map((boar) =>
                          boarShortList.openId === boar.id ? (
                            <OpenCard key={boar.id} id={boar.id} onHide={boarShortList.close}>
                              <div data-boar-id={boar.id} className="rounded-2xl">
                                <BoarCard boar={boar} breedings={breedings} />
                              </div>
                            </OpenCard>
                          ) : (
                            <div key={boar.id} data-boar-id={boar.id} className="rounded-2xl">
                              <BoarShortRow boar={boar} breedings={breedings} onOpen={() => boarShortList.toggle(boar.id)} />
                            </div>
                          ),
                        )}
                      </div>
                    ) : (
                    <div className="anim-list grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
                      {g.items.map((boar) => (
                        <div key={boar.id} data-boar-id={boar.id} className="rounded-2xl">
                          <BoarCard boar={boar} breedings={breedings} />
                        </div>
                      ))}
                    </div>
                    )}
                  </section>
                ))}
                {filteredBoars.length === 0 && (
                  <div className="py-12 text-center">
                    <p className="text-neutral-500">{t('noBoarsFoundSearch')}</p>
                  </div>
                )}
              </>
            )}

            {archivedBoars.length > 0 && (
              <div className="pt-4">
                <button
                  type="button"
                  onClick={() => setShowArchivedBoars((v) => !v)}
                  className="flex w-full items-center gap-2 py-2 text-sm font-medium text-neutral-500 transition-colors hover:text-neutral-700"
                >
                  <Archive className="size-4" />
                  {t('archivedBoarsCount', { n: archivedBoars.length })}
                  <span className="ml-auto text-xs">
                    {showArchivedBoars ? t('hide') : t('show')}
                  </span>
                </button>

                {showArchivedBoars && (
                  <div className="mt-2 grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
                    {filteredArchivedBoars.map((boar) => (
                      <Link
                        key={boar.id}
                        to={`/boars/${boar.id}`}
                        className="block rounded-2xl border border-neutral-100 bg-white p-4 opacity-60 shadow-sm transition-opacity hover:opacity-80"
                      >
                        <div className="mb-2 flex items-start justify-between">
                          <div>
                            <h3 className="text-lg font-semibold text-neutral-700">
                              {boar.boarNumber}
                            </h3>
                            <p className="text-sm text-neutral-500">
                              {boar.breed || '—'}
                            </p>
                          </div>
                          <span className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-500">
                            {t('archived')}
                          </span>
                        </div>
                        {boar.archivedAt && (
                          <p className="text-xs text-neutral-400">
                            {t('archivedOn', { date: formatDisplayDate(boar.archivedAt, language) })}
                          </p>
                        )}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <Modal
        open={sowModalOpen}
        onClose={handleSowDone}
        title={t('addSow')}
      >
        <SowRegistrationForm onSaved={handleSowSaved} onDone={handleSowDone} />
      </Modal>

      <Modal
        open={boarModalOpen}
        onClose={handleBoarDone}
        title={t('registerBoar')}
      >
        <BoarRegistrationForm onSaved={handleBoarSaved} onDone={handleBoarDone} />
      </Modal>
    </div>
  )
}
