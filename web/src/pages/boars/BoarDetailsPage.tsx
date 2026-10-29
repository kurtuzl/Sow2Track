import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  Clock,
  MoreVertical,
  Pencil,
  RotateCcw,
  Trash2,
  XCircle,
} from 'lucide-react'
import { EditBoarModal } from '../../components/sows/EditBoarModal'
import { DeleteWithCodeModal } from '../../components/ui/DeleteWithCodeModal'
import { boarApi } from '../../lib/api/boars'
import { breedingApi } from '../../lib/api/breedings'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { boarStatsOf } from '../../lib/boarStats'
import { cycleStatusOf } from '../../lib/cycleStatus'
import { LOST_REASON_KEYS, attemptOutcomeOf, gestationDay, gestationProgress } from '../../lib/gestation'
import { useLanguage } from '../../hooks/useLanguage'
import type { Boar, Breeding } from '../../lib/types'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { IdTypeBadge } from '../../components/sows/IdentificationFields'
import { useFlash } from '../../hooks/useFlash'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'

function timeValue(value: string | null | undefined): number {
  const t = value ? new Date(value).getTime() : Number.NaN
  return Number.isNaN(t) ? 0 : t
}

/** One box of "How he performs". */
function PerfCell({
  label,
  value,
  sub,
  tone = 'plain',
  testId,
}: {
  label: string
  value: string
  sub?: string
  tone?: 'plain' | 'amber'
  testId: string
}) {
  return (
    <div
      data-testid={testId}
      className={`flex min-w-0 flex-col gap-1 rounded-[14px] border px-3.5 py-3 ${tone === 'amber' ? 'border-amber-200 bg-amber-50' : 'border-neutral-100 bg-neutral-50/70'}`}
    >
      <span className="text-xs text-neutral-500">{label}</span>
      <span className="text-[15px] font-semibold text-neutral-900">{value}</span>
      {sub && <span className="text-xs text-neutral-600">{sub}</span>}
    </div>
  )
}

export function BoarDetailsPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { t, language } = useLanguage()
  const flash = useFlash()

  const [boar, setBoar] = useState<Boar | null>(null)
  const [breedings, setBreedings] = useState<Breeding[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')

  const [showEdit, setShowEdit] = useState(false)
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  // Used in breedings: the warning + code before he's deleted.
  const [showDeleteUsed, setShowDeleteUsed] = useState(false)
  const [showMoreMenu, setShowMoreMenu] = useState(false)
  const [busy, setBusy] = useState(false)
  const moreMenuRef = useRef<HTMLDivElement>(null)
  // null = "All Sows". Breeding History groups by sow below; this narrows
  // that grouped list down to one sow's section at a time.
  const [sowFilter, setSowFilter] = useState<string | null>(null)
  // Breeding history: the lines opened by tap.
  const [openLines, setOpenLines] = useState<Set<string>>(new Set())

  const loadData = useCallback(async (quiet = false) => {
    try {
      const [boarData, breedingList] = await Promise.all([
        boarApi.get(id),
        breedingApi.list(),
      ])
      setBoar(boarData)
      setBreedings(breedingList)
      setStatus('ready')
    } catch (error) {
      // A background re-read keeps what's on screen.
      if (quiet) return
      setErrorMessage(
        error instanceof Error ? error.message : t('couldNotLoadBoar'),
      )
      setStatus('error')
    }
  }, [id, t])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

  // Someone else may change the farm meanwhile (a caretaker on the phone).
  useLiveRefresh(() => loadData(true))

  useEffect(() => {
    if (!showMoreMenu) return
    function onClick(event: MouseEvent) {
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(event.target as Node)
      ) {
        setShowMoreMenu(false)
      }
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [showMoreMenu])

  // Every breeding this boar was used in — directly or via a breeding attempt.
  const boarBreedings = useMemo(() => {
    const matched = breedings.filter(
      (b) =>
        b.boarId === id ||
        b.breedingAttempts.some((a) => a.boarId === id),
    )
    // Active first, then newest by breeding date (matches the Figma).
    return [...matched].sort((a, b) => {
      if (!a.completed && b.completed) return -1
      if (a.completed && !b.completed) return 1
      return timeValue(b.breedingDate) - timeValue(a.breedingDate)
    })
  }, [breedings, id])

  // Groups boarBreedings by sow for the Breeding History section, preserving
  // boarBreedings' own order (active-first, then newest) both across groups
  // (a sow's group appears where its first/most-relevant record would have)
  // and within each group's own records.
  const sowGroups = useMemo(() => {
    const order: string[] = []
    const bySow = new Map<string, Breeding[]>()
    for (const br of boarBreedings) {
      if (!bySow.has(br.sowId)) {
        bySow.set(br.sowId, [])
        order.push(br.sowId)
      }
      bySow.get(br.sowId)!.push(br)
    }
    return order.map((sowId) => {
      const records = bySow.get(sowId)!
      return { sowId, sowNumber: records[0].sowNumber, breed: records[0].breed, records }
    })
  }, [boarBreedings])

  // How he performs (lib/boarStats.ts).
  const stats = useMemo(() => boarStatsOf(breedings, id), [breedings, id])
  const today = getTodayString()

  // Chronological cycle number for a breeding within its sow's history
  // (Cycle #1 = that sow's first breeding). Mirrors Figma `getSowCycleNumber`.
  const cycleNumberFor = useCallback(
    (breeding: Breeding) => {
      const sowBreedings = breedings
        .filter((b) => b.sowId === breeding.sowId)
        .sort((a, b) => timeValue(a.breedingDate) - timeValue(b.breedingDate))
      return sowBreedings.findIndex((b) => b.id === breeding.id) + 1
    },
    [breedings],
  )

  /** What came of an attempt, in words — the same as her Sow page
   *  ("Pregnancy lost — Day 37 (Oct 27, 2026) · Scan showed she's not pregnant"). */
  function attemptText(attempt: {
    date: string
    result: string
    lostDate?: string
    lostReason?: string
    lostNote?: string
    reason?: string
  }) {
    const out = attemptOutcomeOf(attempt)
    if (out.kind === 'pregnant') return t('attemptPregnant')
    if (out.kind === 'waiting') return t('attemptWaiting')
    if (out.kind === 'not-pregnant') return t(attempt.reason === 'heat-seen' ? 'attemptNotPregnantHeat' : 'attemptNotPregnant')
    const lost = t('attemptLost', {
      day: out.day ?? 0,
      date: formatDisplayDate(attempt.lostDate!, language),
      reason: t(LOST_REASON_KEYS[attempt.lostReason ?? 'other'] ?? 'lostReasonOther'),
    })
    return attempt.lostNote ? `${lost} — ${attempt.lostNote}` : lost
  }

  function fail(error: unknown, fallback: string) {
    toast.error(error instanceof Error ? error.message : fallback)
  }

  async function handleArchive() {
    if (!boar) return
    setBusy(true)
    try {
      await boarApi.update(boar.id, { archived: true })
      toast.success(t('boarArchivedToast', { tag: boar.boarNumber }))
      navigate('/sows?tab=boars')
    } catch (error) {
      fail(error, t('couldNotArchiveBoar'))
      setBusy(false)
      setShowArchiveConfirm(false)
    }
  }

  async function handleRestore() {
    if (!boar || busy) return
    setBusy(true)
    try {
      const updated = await boarApi.update(boar.id, { archived: false })
      setBoar(updated)
      toast.success(t('boarRestoredToast', { tag: updated.boarNumber }))
    } catch (error) {
      fail(error, t('couldNotRestoreBoar'))
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete() {
    if (!boar) return
    setBusy(true)
    try {
      // His breedings stay on the sows (with his number).
      await boarApi.remove(boar.id, { withRecords: boarBreedings.length > 0 })
      toast.success(t('boarDeletedSuccess'))
      navigate('/sows?tab=boars')
    } catch (error) {
      fail(error, t('couldNotDeleteBoar'))
      setBusy(false)
      setShowDeleteConfirm(false)
    }
  }

  /** One breeding with him, opened from its line. */
  function renderBreeding(br: Breeding) {
    const isActive = !br.completed
    const cycleNumber = cycleNumberFor(br)
    const day = gestationDay(br.breedingDate)
    const progress = gestationProgress(day, br.gestationDays)

    const thisBoarAttempts = br.breedingAttempts.filter(
      (a) => a.boarId === id,
    )
    const displayAttempts =
      thisBoarAttempts.length > 0
        ? thisBoarAttempts
        : br.boarId === id
          ? [
              {
                date: br.breedingDate,
                boarId: id,
                result: br.pregnancyStatus,
              },
            ]
          : []

    return (
      <div
        data-testid={`boar-breeding-${br.id}`}
        className={`rounded-xl border p-3.5 ${
          isActive
            ? 'border-neutral-200 bg-white'
            : 'border-neutral-100 bg-neutral-50/60'
        }`}
      >
        {/* Cycle header — the sow's own name/breed lives
         *  in the section header above, not here, so it
         *  isn't repeated on every card. */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-semibold text-neutral-900">
              {t('cycleNumber', { n: cycleNumber })}
            </span>
            {displayAttempts.length > 0 && (
              <span className="text-xs text-neutral-400">
                ·{' '}
                {t(
                  displayAttempts.length === 1
                    ? 'attemptCountInlineOne'
                    : 'attemptCountInlineMany',
                  { n: displayAttempts.length },
                )}
              </span>
            )}
          </div>
        </div>

        {/* Core dates grid */}
        <div className="mb-2 grid grid-cols-2 gap-x-3 gap-y-2">
          <div>
            <div className="text-xs text-neutral-500">{t('breedingDate')}</div>
            <div className="text-sm font-medium text-neutral-900">
              {formatDisplayDate(br.breedingDate, language)}
            </div>
          </div>
          <div>
            <div className="text-xs text-neutral-500">
              {t('expectedFarrowingLabel')}
            </div>
            <div className="text-sm font-medium text-neutral-900">
              {formatDisplayDate(br.expectedFarrowingDate, language)}
            </div>
          </div>

          {!isActive && (
            <>
              <div>
                <div className="text-xs text-neutral-500">
                  {t('actualFarrowingLabel')}
                </div>
                <div className="text-sm font-semibold text-neutral-900">
                  {br.farrowingDate
                    ? formatDisplayDate(br.farrowingDate, language)
                    : '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-neutral-500">{t('totalBorn')}</div>
                <div className="text-sm font-bold text-neutral-900">
                  {br.totalBorn ?? '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-emerald-600">{t('bornAlive')}</div>
                <div className="text-sm font-bold text-emerald-700">
                  {br.bornAlive ?? '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-neutral-500">{t('stillborn')}</div>
                <div className="text-sm font-semibold text-neutral-700">
                  {br.stillborn ?? 0}
                </div>
              </div>
              <div>
                <div className="text-xs text-neutral-500">{t('mummified')}</div>
                <div className="text-sm font-semibold text-neutral-700">
                  {br.mummified ?? 0}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Active: gestation progress */}
        {isActive && br.pregnancyStatus === 'confirmed' && (
          <div className="mb-2">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs text-neutral-600">
                {t('dayXofY', { day, total: br.gestationDays })}
              </span>
              <span className="text-xs font-semibold text-emerald-600">
                {progress}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200">
              <div
                className="h-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Breeding attempts — indented as a secondary
         *  detail beneath the cycle's own fields above,
         *  rather than another bordered card of its own. */}
        {displayAttempts.length > 0 && (
          <div className="mb-2 ml-1 border-l-2 border-neutral-200 pl-3">
            <div className="mb-1 text-xs font-medium text-neutral-500">
              {t('breedingAttemptsWithCount', { n: displayAttempts.length })}
            </div>
            <div className="space-y-1">
              {displayAttempts.map((attempt, i) => (
                <div
                  key={i}
                  className="flex items-center gap-2 text-xs"
                >
                  {attempt.result === 'confirmed' ? (
                    <CheckCircle2 className="size-3.5 flex-shrink-0 text-emerald-600" />
                  ) : attempt.result === 'unsuccessful' ? (
                    <XCircle className="size-3.5 flex-shrink-0 text-red-500" />
                  ) : (
                    <Clock className="size-3.5 flex-shrink-0 text-amber-500" />
                  )}
                  <span className="text-neutral-600">
                    {t('attemptLabel', { n: i + 1, date: formatDisplayDate(attempt.date, language) })}
                  </span>
                  <span
                    className={`ml-auto text-right font-semibold ${
                      attempt.result === 'confirmed'
                        ? 'text-emerald-600'
                        : attempt.result === 'unsuccessful'
                          ? 'text-red-500'
                          : 'text-amber-600'
                    }`}
                  >
                    {attemptText(attempt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Notes */}
        {(isActive ? br.notes : br.farrowingNotes) && (
          <div className="border-t border-neutral-100 pt-2">
            <div className="mb-0.5 text-xs text-neutral-500">{t('notes')}</div>
            <div className="text-sm text-neutral-800">
              {isActive ? br.notes : br.farrowingNotes}
            </div>
          </div>
        )}
      </div>
    )
  }

  if (status === 'loading') {
    return (
      <div className="flex min-h-full items-center justify-center bg-neutral-50">
        <span
          aria-hidden="true"
          className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent"
        />
      </div>
    )
  }

  if (status === 'error' || !boar) {
    return (
      <div className="min-h-full bg-neutral-50 px-8 py-6">
        <button
          type="button"
          onClick={() => navigate('/sows?tab=boars')}
          className="mb-4 flex items-center gap-2 text-neutral-600 transition-colors hover:text-neutral-900"
        >
          <ArrowLeft className="size-5" />
          <span>{t('back')}</span>
        </button>
        <p className="text-neutral-500">{errorMessage || t('boarNotFound')}</p>
      </div>
    )
  }

  return (
    <div className="min-h-full bg-[#F6F7F5]">
      <div className="mx-auto flex max-w-[1120px] flex-col gap-5 px-4 pb-14 pt-6 sm:px-8">
        <button
          type="button"
          onClick={() => navigate('/sows?tab=boars')}
          className="flex items-center gap-1.5 self-start text-sm text-neutral-700 transition-colors hover:text-neutral-900"
        >
          <ArrowLeft className="size-4" />
          <span>{t('back')}</span>
        </button>

        {/* Header: name, breed · Boar + how he's identified; Edit and ⋮. */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[28px] font-bold tracking-tight text-neutral-900">{boar.boarNumber}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-neutral-600">
              <span>
                {boar.breed || '—'} · {t('boarKindWord')}
              </span>
              {boar.idType || boar.pen?.trim() ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-neutral-300 bg-white px-2.5 py-0.5">
                  <IdTypeBadge kind="boar" type={boar.idType} pen={boar.pen} />
                  {boar.idType === 'name' && boar.looks?.trim() && (
                    <span data-testid="id-looks" className="text-xs text-neutral-500">· {boar.looks.trim()}</span>
                  )}
                </span>
              ) : null}
              {!boar.idType && (
                <button
                  type="button"
                  data-testid="id-type-set"
                  onClick={() => setShowEdit(true)}
                  className="rounded-full border border-dashed border-neutral-400 bg-neutral-100 px-2.5 py-0.5 text-xs text-neutral-600 hover:bg-neutral-200"
                >
                  {t('idTypeAddChip')}
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setShowEdit(true)}
              className="flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
            >
              <Pencil className="size-4" />
              {t('edit')}
            </button>
            <div className="relative" ref={moreMenuRef}>
              <button
                type="button"
                onClick={() => setShowMoreMenu((v) => !v)}
                aria-label={t('moreActions')}
                aria-haspopup="menu"
                aria-expanded={showMoreMenu}
                className="flex size-10 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                <MoreVertical className="size-[18px]" />
              </button>
              {showMoreMenu && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-10 mt-1 w-44 overflow-hidden rounded-2xl border border-neutral-200 bg-white py-1 shadow-lg"
                >
                  {!boar.archived && (
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="archive-boar-menu-item"
                      onClick={() => {
                        setShowMoreMenu(false)
                        setShowArchiveConfirm(true)
                      }}
                      className="flex w-full items-center gap-3 px-4 py-3 text-sm text-neutral-700 transition-colors hover:bg-neutral-50"
                    >
                      <Archive className="size-4" />
                      {t('archive')}
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="delete-boar-menu-item"
                    onClick={() => {
                      setShowMoreMenu(false)
                      // Used in breedings: the warning + code; never used: simple.
                      if (boarBreedings.length > 0) setShowDeleteUsed(true)
                      else setShowDeleteConfirm(true)
                    }}
                    className="flex w-full items-center gap-3 px-4 py-3 text-sm text-red-600 transition-colors hover:bg-red-50"
                  >
                    <Trash2 className="size-4" />
                    {t('deleteBoarMenuItem')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Archived: the banner, with Restore. */}
        {boar.archived && (
          <div className="flex flex-wrap items-center gap-3 rounded-[18px] border border-amber-200 bg-amber-50 px-5 py-3">
            <Archive className="size-4 flex-shrink-0 text-amber-600" />
            <p className="flex-1 text-sm font-medium text-amber-800">
              {t('thisBoarIsArchived')}
              {boar.archivedAt ? ` · ${formatDisplayDate(boar.archivedAt, language)}` : ''}
            </p>
            <button
              type="button"
              onClick={handleRestore}
              disabled={busy}
              className="flex min-h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
            >
              <RotateCcw className="size-4" />
              {t('restore')}
            </button>
          </div>
        )}

        {/* How he performs. */}
        <section data-testid="boar-performance" aria-label={t('boarPerfLabel')} className="flex flex-col gap-4 rounded-[18px] border-2 border-emerald-300 bg-white px-6 py-[22px]">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-[11px] font-bold uppercase tracking-[.08em] text-neutral-500">{t('boarPerfLabel')}</span>
            {stats.attempts > 0 && (
              <span className="text-xs text-neutral-500">
                {stats.attempts === 1 ? t('boarPerfFromOne') : t('boarPerfFrom', { n: stats.attempts, s: stats.sows })}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <PerfCell
              testId="boar-took"
              label={t('boarTook')}
              value={stats.decided > 0 ? t('boarTookValue', { took: stats.took, total: stats.decided }) : t('boarNoneDecided')}
              sub={
                stats.tookPct != null
                  ? t('boarTookPct', { pct: stats.tookPct }) +
                    (stats.lostLater > 0 ? ` · ${t('boarLostLater', { n: stats.lostLater })}` : '')
                  : undefined
              }
            />
            <PerfCell
              testId="boar-avg-born"
              label={t('boarAvgBornAlive')}
              value={stats.avgBornAlive != null ? t('boarPiglets', { n: stats.avgBornAlive }) : t('boarNoLitters')}
              sub={stats.avgBornAlive != null ? t('boarPerLitter') : undefined}
            />
            <PerfCell
              testId="boar-last-used"
              label={t('boarLastUsed')}
              value={stats.lastUsed ? formatDisplayDate(stats.lastUsed.date, language) : t('boarNotUsedYet')}
              sub={stats.lastUsed ? t('boarWithSow', { sow: stats.lastUsed.sowNumber }) : undefined}
            />
            <PerfCell
              testId="boar-waiting"
              tone={stats.waiting.length > 0 ? 'amber' : 'plain'}
              label={t('boarWaitingNow')}
              value={
                stats.waiting.length === 0
                  ? t('boarNobodyWaiting')
                  : stats.waiting.length === 1
                    ? t('boarWaitingOne')
                    : t('boarWaitingMany', { n: stats.waiting.length })
              }
              sub={stats.waiting.length > 0 ? `${stats.waiting.join(', ')} · ${t('cycleStatusAwaiting')}` : undefined}
            />
          </div>
        </section>

        {/* His facts, one row. */}
        <div data-flash-target="boar-info" data-testid="boar-facts" className="rounded-[18px] border border-neutral-200/80 bg-white px-[22px] py-5">
          <div className="grid grid-cols-3">
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-xs text-neutral-500">{t('factRegistered')}</span>
              <span className="text-base font-semibold text-neutral-900">{formatDisplayDate(boar.registrationDate, language)}</span>
            </div>
            <div className="flex min-w-0 flex-col gap-1 border-l border-neutral-100 pl-4">
              <span className="text-xs text-neutral-500">{t('weight')}</span>
              {boar.weight ? (
                <span className="text-base font-semibold text-neutral-900">{boar.weight} kg</span>
              ) : (
                <span className="text-base font-medium text-neutral-400">{t('factNotAdded')}</span>
              )}
            </div>
            <div className="flex min-w-0 flex-col gap-1 border-l border-neutral-100 pl-4">
              <span className="text-xs text-neutral-500">{t('factBreedings')}</span>
              <span className="text-base font-semibold text-neutral-900">{stats.attempts}</span>
            </div>
          </div>
          {boar.notes && (
            <div className="mt-3.5 border-t border-neutral-100 pt-3 text-sm text-neutral-700">
              <span className="mb-0.5 block text-xs font-medium text-neutral-500">{t('notes')}</span>
              {boar.notes}
            </div>
          )}
        </div>

        {/* Breeding history: sow chips, one line per breeding (tap to open). */}
        <div className="flex flex-col gap-3.5 rounded-[18px] border border-neutral-200/80 bg-white px-[22px] py-5">
          <h2 className="text-base font-semibold text-neutral-900">{t('breedingHistory')}</h2>
          {boarBreedings.length === 0 ? (
            <p className="text-sm text-neutral-500">{t('noBreedingHistoryForBoar')}</p>
          ) : (
            <>
              {sowGroups.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSowFilter(null)}
                    className={`min-h-8 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      sowFilter === null
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50'
                    }`}
                  >
                    {t('allSowsFilterLabel')} · {sowGroups.length}
                  </button>
                  {sowGroups.map((group) => (
                    <button
                      key={group.sowId}
                      type="button"
                      onClick={() => setSowFilter(group.sowId)}
                      className={`min-h-8 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                        sowFilter === group.sowId
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50'
                      }`}
                    >
                      {group.sowNumber} · {group.records.length}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex flex-col gap-2.5">
                {boarBreedings
                  .filter((br) => sowFilter === null || br.sowId === sowFilter)
                  .map((br) => {
                    const st = cycleStatusOf(br, today)
                    const open = openLines.has(br.id)
                    return (
                      <div key={br.id} className="flex flex-col gap-2">
                        <button
                          type="button"
                          data-testid={`boar-line-${br.id}`}
                          aria-expanded={open}
                          onClick={() =>
                            setOpenLines((prev) => {
                              const next = new Set(prev)
                              if (next.has(br.id)) next.delete(br.id)
                              else next.add(br.id)
                              return next
                            })
                          }
                          className="flex flex-wrap items-center gap-3 rounded-xl border border-neutral-100 bg-white px-4 py-3 text-left text-sm hover:bg-neutral-50"
                        >
                          <span className="font-semibold text-neutral-900">{br.sowNumber}</span>
                          <span className="min-w-0 flex-1 text-neutral-600">
                            {br.farrowingDate
                              ? t('boarLineBredFarrowed', {
                                  bred: formatDisplayDate(br.breedingDate, language),
                                  farrowed: formatDisplayDate(br.farrowingDate, language),
                                })
                              : !br.completed && br.pregnancyStatus !== 'unsuccessful'
                                ? t('boarLineBredDue', {
                                    bred: formatDisplayDate(br.breedingDate, language),
                                    due: formatDisplayDate(br.expectedFarrowingDate, language),
                                  })
                                : t('boarLineBred', { bred: formatDisplayDate(br.breedingDate, language) })}
                          </span>
                          <span className={`inline-flex flex-shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${st.cls}`}>
                            <span className={`size-[7px] rounded-full ${st.dot}`} />
                            {t(st.key)}
                          </span>
                        </button>
                        {open && renderBreeding(br)}
                      </div>
                    )
                  })}
              </div>
              <span className="text-xs text-neutral-500">{t('boarLineHint')}</span>
            </>
          )}
        </div>
      </div>

      {showEdit && (
        <EditBoarModal
          boar={boar}
          onClose={() => setShowEdit(false)}
          onUpdated={(updated) => {
            setBoar(updated)
            setShowEdit(false)
            flash('[data-flash-target="boar-info"]', t('flashUpdated'))
          }}
        />
      )}

      {showArchiveConfirm && (
        <ConfirmDialog
          icon={Archive}
          tone="amber"
          title={t('archiveBoarTitle')}
          message={t('archiveBoarDescription')}
          cancelLabel={t('cancel')}
          confirmLabel={t('archive')}
          busy={busy}
          onCancel={() => setShowArchiveConfirm(false)}
          onConfirm={handleArchive}
        />
      )}

      {showDeleteUsed && (
        <DeleteWithCodeModal
          title={t('deleteBoarUsedTitle', { tag: boar.boarNumber })}
          intro={t('deleteBoarUsedIntro', { n: boarBreedings.length })}
          hint={t('deleteBoarUsedHint', { tag: boar.boarNumber })}
          busy={busy}
          onConfirm={() => void handleDelete()}
          onClose={() => setShowDeleteUsed(false)}
          onArchiveInstead={
            boar.archived
              ? undefined
              : () => {
                  setShowDeleteUsed(false)
                  setShowArchiveConfirm(true)
                }
          }
        />
      )}

      {showDeleteConfirm && (
        <ConfirmDialog
          icon={Trash2}
          title={t('deleteBoarTitle')}
          message={t('deleteBoarPermanentWarning')}
          cancelLabel={t('cancel')}
          confirmLabel={t('delete')}
          busy={busy}
          onCancel={() => setShowDeleteConfirm(false)}
          onConfirm={handleDelete}
        />
      )}
    </div>
  )
}
