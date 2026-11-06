import { useRef, useState } from 'react'
import { Archive } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { breedingApi } from '../../lib/api/breedings'
import { sowApi } from '../../lib/api/sows'
import { getTodayString, manilaDateOf } from '../../lib/dates'
import { daysBetweenDates } from '../../lib/gestation'
import {
  ARCHIVE_REASONS,
  ARCHIVE_REASON_KEY,
  ARCHIVE_WHEN_KEY,
  ARCHIVE_WHYS,
  ARCHIVE_WHY_KEY,
} from '../../lib/archiveReason'
import { DateField } from '../ui/DateField'
import { REQUIRED_MARK } from '../../lib/formStyles'
import { useLanguage } from '../../hooks/useLanguage'
import type { TranslationKey } from '../../lib/i18n/translations'
import type { ArchiveReason, ArchiveWhy, Breeding, LitterTakenTo, Sow } from '../../lib/types'

interface Props {
  sow: Sow
  /** Her breedings (to see if she's pregnant or nursing). */
  breedings: Breeding[]
  /** "Sow died?" opens it with Died already picked. */
  reason?: ArchiveReason | null
  onCancel: () => void
  /** Archived. `undo` takes it all back (Restore, and her litter's end). */
  onArchived: (undo: () => Promise<Sow>) => void
}

/**
 * Archive a sow — why she's leaving, what happened to her piglets if she's
 * nursing, and what happens. Used on her page and right on a gestation card
 * ("Sow died?"), so the farmer stays where they were.
 */
export function ArchiveSowDialog({ sow, breedings, reason: preset = null, onCancel, onArchived }: Props) {
  const { t } = useLanguage()
  const today = getTodayString()
  const [busy, setBusy] = useState(false)
  const [archiveReason, setArchiveReason] = useState<ArchiveReason | null>(preset)
  const [archiveNote, setArchiveNote] = useState('')
  // Nursing: where her piglets went (her litter ends with this).
  const [archivePiglets, setArchivePiglets] = useState<LitterTakenTo | 'died' | null>(null)
  const nursing = breedings.find((b) => b.completed && b.farrowingDate && !b.weanedOn) ?? null
  const active = breedings.find((b) => !b.completed && b.pregnancyStatus !== 'unsuccessful') ?? null
  // The day she died / was sold / culled / left: today unless earlier —
  // never before she was added, nor (nursing) before she farrowed.
  const [leftOn, setLeftOn] = useState(today)
  const added = sow.createdAt ? manilaDateOf(sow.createdAt) : null
  const earliest = [added, nursing?.farrowingDate ?? null].filter(Boolean).sort().pop() ?? undefined
  const leftOnOk = Boolean(leftOn) && leftOn <= today && (!earliest || leftOn >= earliest)
  // What happened (Died / Culled), optional.
  const [archiveWhy, setArchiveWhy] = useState<ArchiveWhy | null>(null)
  const whys = archiveReason ? (ARCHIVE_WHYS[archiveReason] ?? []) : []
  // The note is required for "Other" — why she's leaving, or what happened.
  const noteRequired = archiveReason === 'other' || archiveWhy === 'other'
  const noteRef = useRef<HTMLInputElement>(null)

  async function handleArchive() {
    if (!archiveReason || !leftOnOk) return
    setBusy(true)
    try {
      // Nursing: her litter ends first (the day she left), with where the
      // piglets went.
      const litterEnded = Boolean(nursing && archivePiglets)
      if (nursing && archivePiglets) {
        await breedingApi.wean(nursing.id, {
          weanedOn: leftOn,
          reason: archivePiglets === 'died' ? 'died' : 'fostered',
          takenTo: archivePiglets === 'died' ? null : archivePiglets,
          why: archiveReason === 'died' ? 'sow-died' : null,
        })
      }
      await sowApi.update(sow.id, {
        archived: true,
        archiveReason,
        leftOn,
        ...(archiveWhy && whys.includes(archiveWhy) ? { archiveWhy } : {}),
        ...(archiveNote.trim() ? { archiveNote: archiveNote.trim() } : {}),
      })
      onArchived(async () => {
        const restored = await sowApi.update(sow.id, { archived: false })
        if (litterEnded && nursing) await breedingApi.clearWean(nursing.id)
        return restored
      })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotArchiveSow'))
      setBusy(false)
    }
  }

  // What archiving her does (her pregnancy is said above, when she has one).
  const whatHappens: TranslationKey[] = [
    'archiveWhatPlans',
    'archiveWhatTasks',
    ...(sow.assignedTo ? (['archiveWhatCaretaker'] as const) : []),
  ]

  return (
    <ConfirmDialog
      icon={Archive}
      tone="amber"
      title={t('archiveSowTitle')}
      message={t('archiveSowDescription')}
      cancelLabel={t('cancel')}
      confirmLabel={t('archive')}
      confirmTestId="archive-confirm"
      busy={busy}
      confirmDisabled={
        !archiveReason ||
        !leftOnOk ||
        (noteRequired && !archiveNote.trim()) ||
        (Boolean(nursing) && !archivePiglets)
      }
      onCancel={onCancel}
      onConfirm={handleArchive}
      wide
    >
      {/* Pregnant / waiting for her check: archiving ends it. */}
      {active && (
        <p
          data-testid="archive-pregnant-warning"
          className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm leading-relaxed text-amber-800"
        >
          {active.pregnancyStatus === 'confirmed'
            ? t('archivePregnantWarning', {
                sow: sow.tagId,
                n: Math.max(0, daysBetweenDates(active.breedingDate, today)),
              })
            : t('archivePendingWarning', { sow: sow.tagId })}
        </p>
      )}
      {/* Why is she leaving? — kept in her history. */}
      <p className="mb-2 mt-4 text-sm font-semibold text-neutral-800">{t('archiveWhyTitle')}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {ARCHIVE_REASONS.map((reason) => (
          <button
            key={reason}
            type="button"
            data-testid={`archive-reason-${reason}`}
            aria-pressed={archiveReason === reason}
            onClick={() => {
              setArchiveReason(reason)
              setArchiveWhy(null)
              setArchivePiglets(reason === 'sold' || reason === 'culled' ? 'with-her' : null)
            }}
            className={`rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${
              archiveReason === reason
                ? 'border-amber-500 bg-amber-50 text-amber-800'
                : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
            }`}
          >
            {t(ARCHIVE_REASON_KEY[reason])}
          </button>
        ))}
      </div>
      {/* The day she died / was sold / culled / left, and a note — side by
          side (stacked on a narrow screen). */}
      {archiveReason && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="min-w-0" data-testid="archive-left-on">
            <DateField
              id="archive-left-on"
              label={t(ARCHIVE_WHEN_KEY[archiveReason])}
              required
              value={leftOn}
              onChange={setLeftOn}
              minDate={earliest}
              maxDate={today}
            />
            <p className="mt-1 text-xs text-neutral-500">{t('archiveWhenHint')}</p>
          </div>
          {/* A note — required for "Other" (why she's leaving / what happened). */}
          <div className="min-w-0">
            <label
              htmlFor="archive-note"
              className={`mb-1.5 block text-sm font-medium text-neutral-700 ${noteRequired ? REQUIRED_MARK : ''}`}
            >
              {t(
                archiveReason === 'other'
                  ? 'archiveOtherLabel'
                  : archiveWhy === 'other'
                    ? 'archiveWhyOtherLabel'
                    : 'archiveNoteLabel',
              )}
              {!noteRequired && <span className="ml-1 font-normal text-neutral-400">({t('optional')})</span>}
            </label>
            <input
              ref={noteRef}
              id="archive-note"
              data-testid="archive-note"
              maxLength={120}
              value={archiveNote}
              onChange={(e) => setArchiveNote(e.target.value)}
              placeholder={t(
                archiveReason === 'other'
                  ? 'archiveOtherPlaceholder'
                  : archiveWhy === 'other'
                    ? 'archiveWhyOtherPlaceholder'
                    : archiveReason === 'sold'
                      ? 'archiveNotePlaceholderSold'
                      : 'archiveNotePlaceholder',
              )}
              className="w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>
      )}
      {/* Died / Culled: what happened (optional, one tap). */}
      {whys.length > 0 && (
        <div className="mt-4" data-testid="archive-why">
          <p className="mb-2 text-sm font-semibold text-neutral-800">
            {t(archiveReason === 'died' ? 'archiveWhyDiedTitle' : 'archiveWhyCulledTitle')}{' '}
            <span className="font-normal text-neutral-400">({t('optional')})</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {whys.map((why) => (
              <button
                key={why}
                type="button"
                data-testid={`archive-why-${why}`}
                aria-pressed={archiveWhy === why}
                onClick={() => {
                  const next = archiveWhy === why ? null : why
                  setArchiveWhy(next)
                  // Other: type what happened (the note just above).
                  if (next === 'other') requestAnimationFrame(() => noteRef.current?.focus())
                }}
                className={`rounded-full border px-3 py-1 text-sm transition-colors ${
                  archiveWhy === why
                    ? 'border-emerald-500 bg-emerald-50 font-semibold text-emerald-700'
                    : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                }`}
              >
                {t(ARCHIVE_WHY_KEY[why])}
              </button>
            ))}
          </div>
        </div>
      )}
      {/* Nursing: what happened to her piglets — her litter ends too. */}
      {nursing && archiveReason && (
        <div data-testid="archive-piglets">
          <p className="mb-1 mt-4 text-sm font-semibold text-neutral-800">{t('archivePigletsQuestion')}</p>
          <p className="mb-2 text-xs text-neutral-500">
            {t('archiveNursingSub', {
              n: nursing.bornAlive ?? 0,
              day: Math.max(0, daysBetweenDates(nursing.farrowingDate!, today)),
            })}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ...(archiveReason === 'sold' || archiveReason === 'culled'
                  ? [{ value: 'with-her' as const, key: 'litterTakenWithHer' as const }]
                  : []),
                { value: 'bottle', key: 'litterTakenBottle' },
                { value: 'farm', key: 'litterTakenFarm' },
                { value: 'died', key: 'litterEndDied' },
              ] as { value: LitterTakenTo | 'died'; key: TranslationKey }[]
            ).map((o) => (
              <button
                key={o.value}
                type="button"
                data-testid={`archive-piglets-${o.value}`}
                aria-pressed={archivePiglets === o.value}
                onClick={() => setArchivePiglets(o.value)}
                className={`rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${
                  archivePiglets === o.value
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                    : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                }`}
              >
                {t(o.key)}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-neutral-500">{t('archiveLitterEnds')}</p>
        </div>
      )}
      {/* What happens — and that it can be taken back. */}
      {archiveReason && (
        <div data-testid="archive-what-happens" className="mt-4 rounded-lg bg-neutral-50 px-3 py-2 text-xs leading-relaxed text-neutral-700">
          <p className="font-semibold text-neutral-800">{t('archiveWhatHappens')}</p>
          <ul className="mt-1 list-disc pl-4">
            {whatHappens.map((key) => (
              <li key={key}>{t(key)}</li>
            ))}
          </ul>
          <p className="mt-1.5 text-neutral-500">{t('archiveWhatUndo')}</p>
        </div>
      )}
    </ConfirmDialog>
  )
}
