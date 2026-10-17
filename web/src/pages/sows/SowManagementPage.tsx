import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Archive, Circle, Clock, Plus, Search } from 'lucide-react'
import { BoarHeadIcon, SowHeadIcon, SowWithPigletIcon } from '../../components/icons/PigIcons'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { SowCard } from '../../components/sows/SowCard'
import { BoarCard } from '../../components/boars/BoarCard'
import { isUsingMockSowApi, sowApi } from '../../lib/api/sows'
import { boarApi } from '../../lib/api/boars'
import { breedingApi } from '../../lib/api/breedings'
import { vaccinationRecordApi } from '../../lib/api/vaccinationRecords'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { sowListGroupOf, type SowListGroup } from '../../lib/vaccinationTimeline'
import { useLanguage } from '../../hooks/useLanguage'
import type { Boar, Breeding, Sow, VaccinationRecord } from '../../lib/types'
import { ARCHIVE_REASON_KEY } from '../../lib/archiveReason'
import { SowRegistrationForm } from './SowRegistrationForm'
import { BoarRegistrationForm } from './BoarRegistrationForm'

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
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')
  const [sowModalOpen, setSowModalOpen] = useState(false)
  const [boarModalOpen, setBoarModalOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [showArchivedBoars, setShowArchivedBoars] = useState(false)
  const [statusTab, setStatusTab] = useState<'inGestation' | 'awaiting' | 'lactating' | 'open'>('inGestation')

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

  const loadData = useCallback(async () => {
    try {
      const [sowList, boarList, breedingList, careList] = await Promise.all([
        sowApi.list(),
        boarApi.list(),
        breedingApi.list(),
        vaccinationRecordApi.list().catch(() => [] as VaccinationRecord[]),
      ])
      setSows(sowList)
      setBoars(boarList)
      setBreedings(breedingList)
      setCareRecords(careList)
      setStatus('ready')
    } catch (error) {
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

  function retry() {
    setStatus('loading')
    void loadData()
  }

  // Called after every successful registration — single mode's one save, or
  // each "Save & Add Another" in multiple mode — to keep the list live while
  // the form may still be open.
  function handleSowSaved(sow: Sow) {
    setSows((prev) => [sow, ...prev.filter((s) => s.id !== sow.id)])
  }

  // Called once the registration flow is finished (single mode's submit, or
  // "Done" in multiple mode) — closes the form and reconciles with the server.
  function handleSowDone() {
    setSowModalOpen(false)
    void loadData()
  }

  // Called after every successful registration — single mode's one save, or
  // each "Save & Add Another" in multiple mode — to keep the list live while
  // the form may still be open.
  function handleBoarSaved(boar: Boar) {
    setBoars((prev) => [boar, ...prev.filter((b) => b.id !== boar.id)])
  }

  // Called once the registration flow is finished (single mode's submit, or
  // "Done" in multiple mode) — closes the form and reconciles with the server.
  function handleBoarDone() {
    setBoarModalOpen(false)
    void loadData()
  }

  // ── Sow data ──────────────────────────────────────────────────────────────
  const activeSows = useMemo(() => sows.filter((sow) => !sow.archived), [sows])
  const archivedSows = useMemo(() => sows.filter((sow) => sow.archived), [sows])

  // In Gestation / Awaiting Check / Lactating / Open — from each sow's
  // breeding records (a farrowed sow nursing her litter is Lactating; a bred
  // sow waiting for her pregnancy check is Awaiting Check, not Open).
  const stageGroupOf = useCallback(
    (sow: Sow): SowListGroup => sowListGroupOf(sow, breedings, getTodayString()),
    [breedings],
  )
  const sowCounts = useMemo(() => {
    const c = { inGestation: 0, awaiting: 0, lactating: 0, open: 0 }
    for (const sow of activeSows) {
      const group = stageGroupOf(sow)
      if (group === 'gestation') c.inGestation++
      else if (group === 'awaiting') c.awaiting++
      else if (group === 'lactating') c.lactating++
      else c.open++
    }
    return c
  }, [activeSows, stageGroupOf])

  // ── Boar data ─────────────────────────────────────────────────────────────
  const activeBoars = useMemo(() => boars.filter((b) => !b.archived), [boars])
  const archivedBoars = useMemo(() => boars.filter((b) => b.archived), [boars])

  const q = searchQuery.trim().toLowerCase()

  const matchesSow = useCallback(
    (sow: Sow) =>
      !q ||
      // Her ID (tag / notch number or name), how she looks, her pen.
      [sow.tagId, sow.looks ?? '', sow.pen ?? ''].some((v) => v.toLowerCase().includes(q)),
    [q],
  )
  const matchesBoar = useCallback(
    (boar: Boar) =>
      !q ||
      [boar.boarNumber, boar.looks ?? '', boar.pen ?? ''].some((v) => v.toLowerCase().includes(q)),
    [q],
  )

  const filteredSows = useMemo(
    () => activeSows.filter(matchesSow),
    [activeSows, matchesSow],
  )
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
    statusTab === 'inGestation'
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
    () => activeBoars.filter(matchesBoar),
    [activeBoars, matchesBoar],
  )
  const filteredArchivedBoars = useMemo(
    () => archivedBoars.filter(matchesBoar),
    [archivedBoars, matchesBoar],
  )

  return (
    <div className="min-h-full bg-neutral-50">
      {/* Header band */}
      <div className="border-b border-neutral-200 bg-white px-6 pt-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-neutral-900">
              {t('sowManagementTitle')}
            </h1>
            <p className="mt-1 text-sm text-neutral-600">
              {t('sowsPagePurpose')} ·{' '}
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
            <Button size="sm" onClick={() => setSowModalOpen(true)}>
              <Plus className="size-4" />
              {t('registerSow')}
            </Button>
          ) : (
            <Button size="sm" onClick={() => setBoarModalOpen(true)}>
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
        <div className="relative">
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
      </div>

      {/* Stat cards — same look as the Tasks page's. */}
      <div className="px-6 pb-1 pt-5">
        {activeTab === 'sows' ? (
          <div data-testid="sow-stats" className="grid grid-cols-2 gap-4 lg:grid-cols-4 xl:grid-cols-5">
          <div className="rounded-xl border-2 border-emerald-200 bg-emerald-50 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="text-2xl font-bold text-emerald-700">{sowCounts.inGestation}</div>
              <span className="flex size-8 flex-shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <SowHeadIcon className="size-5" aria-hidden="true" />
              </span>
            </div>
            <div className="mt-1 text-sm font-semibold text-emerald-700">{t('inGestation')}</div>
            <div className="mt-0.5 text-xs leading-snug text-neutral-500">{t('activePregnanciesCaption')}</div>
          </div>
          <div className="rounded-xl border-2 border-amber-200 bg-amber-50 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="text-2xl font-bold text-amber-700">{sowCounts.awaiting}</div>
              <span className="flex size-8 flex-shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                <Clock className="size-4" aria-hidden="true" />
              </span>
            </div>
            <div className="mt-1 text-sm font-semibold text-amber-700">{t('awaitingCheckGroup')}</div>
            <div className="mt-0.5 text-xs leading-snug text-neutral-500">{t('awaitingCheckCaption')}</div>
          </div>
          <div className="rounded-xl border-2 border-pink-200 bg-pink-50 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="text-2xl font-bold text-pink-700">{sowCounts.lactating}</div>
              <span className="flex size-8 flex-shrink-0 items-center justify-center rounded-full bg-pink-100 text-pink-600">
                <SowWithPigletIcon className="size-5" aria-hidden="true" />
              </span>
            </div>
            <div className="mt-1 text-sm font-semibold text-pink-700">{t('lactatingSectionTitle')}</div>
            <div className="mt-0.5 text-xs leading-snug text-neutral-500">{t('nursingPigletsCaption')}</div>
          </div>
          <div className="rounded-xl border-2 border-blue-200 bg-blue-50 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="text-2xl font-bold text-blue-700">{sowCounts.open}</div>
              <span className="flex size-8 flex-shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600">
                <Circle className="size-4" aria-hidden="true" />
              </span>
            </div>
            <div className="mt-1 text-sm font-semibold text-blue-700">{t('openStatus')}</div>
            <div className="mt-0.5 text-xs leading-snug text-neutral-500">{t('readyForBreeding')}</div>
          </div>
          <div className="rounded-xl border-2 border-neutral-200 bg-white p-3 hidden xl:block">
            <div className="flex items-start justify-between gap-2">
              <div className="text-2xl font-bold text-neutral-700">{activeSows.length}</div>
              <span className="flex size-8 flex-shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-500">
                <SowHeadIcon className="size-5" aria-hidden="true" />
              </span>
            </div>
            <div className="mt-1 text-sm font-semibold text-neutral-700">{t('totalActive')}</div>
            <div className="mt-0.5 text-xs leading-snug text-neutral-500">{t('allActiveSowsCaption')}</div>
          </div>
          </div>
        ) : (
          <div data-testid="boar-stats" className="grid grid-cols-2 gap-4 lg:grid-cols-4 xl:grid-cols-5">
          <div className="rounded-xl border-2 border-teal-200 bg-teal-50 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="text-2xl font-bold text-teal-700">{activeBoars.length}</div>
              <span className="flex size-8 flex-shrink-0 items-center justify-center rounded-full bg-teal-100 text-teal-600">
                <BoarHeadIcon className="size-5" aria-hidden="true" />
              </span>
            </div>
            <div className="mt-1 text-sm font-semibold text-teal-700">{t('totalBoars')}</div>
            <div className="mt-0.5 text-xs leading-snug text-neutral-500">{t('allActiveBoarsCaption')}</div>
          </div>
          </div>
        )}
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
          <>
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
                <div className="inline-flex max-w-full gap-0 overflow-x-auto rounded-xl bg-neutral-100 p-1">
                  <button
                    type="button"
                    onClick={() => setStatusTab('inGestation')}
                    className={`flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                      statusTab === 'inGestation'
                        ? 'bg-white text-neutral-900 shadow-sm'
                        : 'text-neutral-500 hover:text-neutral-700'
                    }`}
                  >
                    <span className="size-2 rounded-full bg-emerald-600" />
                    {t('inGestation')} ({filteredSowsInGestation.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusTab('awaiting')}
                    className={`flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                      statusTab === 'awaiting'
                        ? 'bg-white text-neutral-900 shadow-sm'
                        : 'text-neutral-500 hover:text-neutral-700'
                    }`}
                  >
                    <span className="size-2 rounded-full bg-amber-500" />
                    {t('awaitingCheckGroup')} ({filteredSowsAwaiting.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusTab('lactating')}
                    className={`flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                      statusTab === 'lactating'
                        ? 'bg-white text-neutral-900 shadow-sm'
                        : 'text-neutral-500 hover:text-neutral-700'
                    }`}
                  >
                    <span className="size-2 rounded-full bg-pink-500" />
                    {t('lactatingSectionTitle')} ({filteredSowsLactating.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusTab('open')}
                    className={`flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                      statusTab === 'open'
                        ? 'bg-white text-neutral-900 shadow-sm'
                        : 'text-neutral-500 hover:text-neutral-700'
                    }`}
                  >
                    <span className="size-2 rounded-full bg-blue-600" />
                    {t('openStatus')} ({filteredSowsOpen.length})
                  </button>
                </div>

                {statusFilteredSows.length > 0 ? (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
                    {statusFilteredSows.map((sow) => (
                      <SowCard
                        key={sow.id}
                        sow={sow}
                        breedings={breedings}
                        careRecords={careRecords}
                        onCareChanged={(updated) =>
                          setCareRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
                        }
                      />
                    ))}
                  </div>
                ) : (
                  <div className="py-12 text-center">
                    <p className="text-neutral-500">
                      {q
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
                        {sow.archivedAt && (
                          <p className="text-xs text-neutral-400">
                            {t('archivedOn', { date: formatDisplayDate(sow.archivedAt, language) })}
                            {sow.archiveReason ? ` · ${t(ARCHIVE_REASON_KEY[sow.archiveReason])}` : ''}
                          </p>
                        )}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ── BOARS TAB ── */}
        {status === 'ready' && activeTab === 'boars' && (
          <>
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
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
                  {filteredBoars.map((boar) => (
                    <BoarCard key={boar.id} boar={boar} breedings={breedings} />
                  ))}
                </div>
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
          </>
        )}
      </div>

      <Modal
        open={sowModalOpen}
        onClose={() => setSowModalOpen(false)}
        title={t('addSow')}
      >
        <SowRegistrationForm onSaved={handleSowSaved} onDone={handleSowDone} />
      </Modal>

      <Modal
        open={boarModalOpen}
        onClose={() => setBoarModalOpen(false)}
        title={t('registerBoar')}
      >
        <BoarRegistrationForm onSaved={handleBoarSaved} onDone={handleBoarDone} />
      </Modal>
    </div>
  )
}
