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
import { formatDisplayDate } from '../../lib/dates'
import { gestationDay, gestationProgress } from '../../lib/gestation'
import { useLanguage } from '../../hooks/useLanguage'
import type { TranslationKey } from '../../lib/i18n/translations'
import type { Boar, Breeding } from '../../lib/types'

// Pink sow badge from the Figma Make `BoarDetails.tsx` (`SOW_BADGE`).
const SOW_BADGE =
  'border-pink-300 bg-pink-50 text-pink-600'

function timeValue(value: string | null | undefined): number {
  const t = value ? new Date(value).getTime() : Number.NaN
  return Number.isNaN(t) ? 0 : t
}

export function BoarDetailsPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { t, language } = useLanguage()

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

  const loadData = useCallback(async () => {
    try {
      const [boarData, breedingList] = await Promise.all([
        boarApi.get(id),
        breedingApi.list(),
      ])
      setBoar(boarData)
      setBreedings(breedingList)
      setStatus('ready')
    } catch (error) {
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

  const totalAttempts = useMemo(
    () =>
      boarBreedings.reduce((sum, br) => {
        const count = br.breedingAttempts.filter((a) => a.boarId === id).length
        return sum + (count || (br.boarId === id ? 1 : 0))
      }, 0),
    [boarBreedings, id],
  )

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
    <div className="min-h-full bg-neutral-50">
      {/* Header band */}
      <div className="border-b border-neutral-200 bg-white px-8 pb-6 pt-6">
        <button
          type="button"
          onClick={() => navigate('/sows?tab=boars')}
          className="mb-4 flex items-center gap-2 text-neutral-600 transition-colors hover:text-neutral-900"
        >
          <ArrowLeft className="size-5" />
          <span>{t('back')}</span>
        </button>

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="whitespace-nowrap text-2xl font-bold text-neutral-900">
              {boar.boarNumber}
            </h1>
            <p className="mt-1 text-neutral-600">{boar.breed || '—'}</p>
          </div>

          <div className="flex flex-shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setShowEdit(true)}
              className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700"
            >
              <Pencil className="size-4" />
              {t('edit')}
            </button>

            {boar.archived ? (
              <button
                type="button"
                onClick={handleRestore}
                disabled={busy}
                className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RotateCcw className="size-4" />
                {t('restore')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowArchiveConfirm(true)}
                className="flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-amber-600"
              >
                <Archive className="size-4" />
                {t('archive')}
              </button>
            )}

            <div className="relative" ref={moreMenuRef}>
              <button
                type="button"
                onClick={() => setShowMoreMenu((v) => !v)}
                aria-label={t('moreActions')}
                aria-haspopup="menu"
                aria-expanded={showMoreMenu}
                className="rounded-xl p-2 text-neutral-600 transition-colors hover:bg-neutral-100"
              >
                <MoreVertical className="size-5" />
              </button>
              {showMoreMenu && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-10 mt-1 w-40 overflow-hidden rounded-2xl border border-neutral-200 bg-white py-1 shadow-lg"
                >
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
      </div>

      {boar.archived && (
        <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-8 py-3">
          <Archive className="size-4 flex-shrink-0 text-amber-600" />
          <p className="text-sm font-medium text-amber-800">
            {t('thisBoarIsArchived')}
            {boar.archivedAt ? ` · ${formatDisplayDate(boar.archivedAt, language)}` : ''}
          </p>
        </div>
      )}

      <div className="space-y-6 px-8 py-6">
        {/* Boar Information */}
        <div className="rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm">
          <h2 className="mb-4 font-semibold text-neutral-900">{t('boarInformation')}</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="mb-1 text-sm text-neutral-500">{t('breed')}</div>
              <div className="font-medium text-neutral-900">
                {boar.breed || '—'}
              </div>
            </div>
            <div>
              <div className="mb-1 text-sm text-neutral-500">{t('registrationDate')}</div>
              <div className="font-medium text-neutral-900">
                {formatDisplayDate(boar.registrationDate, language)}
              </div>
            </div>
            <div>
              <div className="mb-1 text-sm text-neutral-500">{t('weight')}</div>
              <div className="font-medium text-neutral-900">
                {boar.weight ? `${boar.weight} kg` : '—'}
              </div>
            </div>
            <div>
              <div className="mb-1 text-sm text-neutral-500">
                {t('totalBreedingAttempts')}
              </div>
              <div className="font-medium text-neutral-900">{totalAttempts}</div>
            </div>
          </div>
          {boar.notes && (
            <div className="mt-4 border-t border-neutral-100 pt-4">
              <div className="mb-1 text-sm text-neutral-500">{t('notes')}</div>
              <div className="text-neutral-900">{boar.notes}</div>
            </div>
          )}
        </div>

        {/* Breeding History */}
        <div className="rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm">
          <h2 className="mb-4 font-semibold text-neutral-900">{t('breedingHistory')}</h2>
          {boarBreedings.length === 0 ? (
            <p className="text-sm text-neutral-500">
              {t('noBreedingHistoryForBoar')}
            </p>
          ) : (
            <>
              {/* Sow filter — "All Sows" plus one pill per sow this boar has
               *  bred, each with its own record count. Only worth showing
               *  once there's more than one sow to tell apart. */}
              {sowGroups.length > 1 && (
                <div className="mb-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSowFilter(null)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      sowFilter === null
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                    }`}
                  >
                    {t('allSowsFilterLabel')} ({boarBreedings.length})
                  </button>
                  {sowGroups.map((group) => (
                    <button
                      key={group.sowId}
                      type="button"
                      onClick={() => setSowFilter(group.sowId)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        sowFilter === group.sowId
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                      }`}
                    >
                      {group.sowNumber} ({group.records.length})
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-5">
                {sowGroups
                  .filter((group) => sowFilter === null || sowFilter === group.sowId)
                  .map((group, groupIndex) => (
                    <div
                      key={group.sowId}
                      className={groupIndex > 0 ? 'border-t border-neutral-100 pt-5' : ''}
                    >
                      {/* Sow section header — shown once per sow so its
                       *  name/breed never has to repeat on every card below. */}
                      <div className="mb-2.5 flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${SOW_BADGE}`}
                        >
                          {group.sowNumber}
                        </span>
                        <span className="text-xs text-neutral-500">{group.breed || '—'}</span>
                        <span className="text-xs text-neutral-400">
                          ·{' '}
                          {t(
                            group.records.length === 1
                              ? 'breedingCycleCountOne'
                              : 'breedingCycleCountMany',
                            { n: group.records.length },
                          )}
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {group.records.map((br) => {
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

                          const badge: { labelKey: TranslationKey; cls: string } = isActive
                            ? br.pregnancyStatus === 'pending'
                              ? { labelKey: 'pendingConfirmation', cls: 'bg-amber-50 text-amber-700' }
                              : br.pregnancyStatus === 'unsuccessful'
                                ? { labelKey: 'unsuccessful', cls: 'bg-red-50 text-red-700' }
                                : { labelKey: 'inGestation', cls: 'bg-emerald-50 text-emerald-700' }
                            : { labelKey: 'farrowed', cls: 'bg-teal-50 text-teal-700' }

                          return (
                            <div
                              key={br.id}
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
                                <span
                                  className={`flex-shrink-0 rounded-full px-2 py-1 text-xs font-medium ${badge.cls}`}
                                >
                                  {t(badge.labelKey)}
                                </span>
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
                                          className={`ml-auto font-semibold capitalize ${
                                            attempt.result === 'confirmed'
                                              ? 'text-emerald-600'
                                              : attempt.result === 'unsuccessful'
                                                ? 'text-red-500'
                                                : 'text-amber-600'
                                          }`}
                                        >
                                          {attempt.result}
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
                        })}
                      </div>
                    </div>
                  ))}
              </div>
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
          }}
        />
      )}

      {showArchiveConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-6">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start gap-3">
              <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-amber-100">
                <Archive className="size-5 text-amber-600" />
              </div>
              <div>
                <h3 className="mb-1 font-semibold text-neutral-900">
                  {t('archiveBoarTitle')}
                </h3>
                <p className="text-sm leading-relaxed text-neutral-500">
                  {t('archiveBoarDescription')}
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowArchiveConfirm(false)}
                className="flex-1 rounded-xl border border-neutral-300 py-3 font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={handleArchive}
                disabled={busy}
                className="flex-1 rounded-xl bg-amber-500 py-3 font-semibold text-white transition-colors hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {t('archive')}
              </button>
            </div>
          </div>
        </div>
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
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-6">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start gap-3">
              <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-red-100">
                <Trash2 className="size-5 text-red-600" />
              </div>
              <div>
                <h3 className="mb-1 font-semibold text-neutral-900">
                  {t('deleteBoarTitle')}
                </h3>
                <p className="text-sm leading-relaxed text-neutral-500">
                  {t('deleteBoarPermanentWarning')}
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1 rounded-xl border border-neutral-300 py-3 font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={busy}
                className="flex-1 rounded-xl bg-red-600 py-3 font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {t('delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
