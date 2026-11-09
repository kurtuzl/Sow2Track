import { useState } from 'react'
import { CheckCircle2, XCircle } from 'lucide-react'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { formatReadableDate, getTodayString } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import type { Breeding } from '../../lib/types'
import type { NotPregnantReason } from '../../lib/api/breedings'
import { attemptChecks, checkStatusOf, checksDisagree, type PregnancyCheck } from '../../lib/pregnancyCheck'

// The Owner's pregnancy decision, asked first — the same on Breeding &
// Farrowing and on her Sow page, so the rules live in one place.

/** Confirm pregnant: what happens next, and how sure her checks are.
 *  [withChecks]: her heat checks count here (she's waiting, bred already). */
export function ConfirmPregnantDialog({
  breeding,
  checks,
  withChecks,
  onConfirm,
  onCancel,
}: {
  breeding: Breeding
  checks: PregnancyCheck[]
  withChecks: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const { t, language } = useLanguage()
  const today = getTodayString()
  const thisAttempt = attemptChecks(checks, breeding.id, breeding.breedingDate)
  const status = withChecks ? checkStatusOf(breeding.breedingDate, thisAttempt, today) : null
  // Heat was seen (the app says not pregnant): Confirm warns, in red.
  const heatSeenCheck =
    status?.phase === 'heat-seen'
      ? ([...thisAttempt].reverse().find((c) => c.result === 'heat' || c.result === 'not-pregnant') ?? null)
      : null
  const note = !withChecks
    ? null
    : thisAttempt.length === 0
      ? t('confirmWithoutCheckBody', { sow: breeding.sowNumber })
      : checksDisagree(thisAttempt)
        ? t('heatMeaningDisagree')
        : status && ['waiting-second', 'second-due', 'second-missed'].includes(status.phase)
          ? t('confirmAfterFirstNote', {
              date: formatReadableDate(status.windows.second.from, language).replace(/,? \d{4}$/, ''),
            })
          : null
  return (
    <ConfirmDialog
      icon={CheckCircle2}
      tone="emerald"
      testId="confirm-pregnant-dialog"
      confirmTestId="confirm-pregnant-yes"
      title={t('confirmDialogTitle', { sow: breeding.sowNumber })}
      message={t('confirmDialogBody', {
        date: formatReadableDate(breeding.expectedFarrowingDate, language),
      })}
      confirmLabel={t('confirmPregnant')}
      cancelLabel={t('cancel')}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      {heatSeenCheck && (
        <p data-testid="confirm-heat-seen" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-left text-xs text-red-800">
          {t('confirmHeatSeenWarning', {
            date: formatReadableDate(heatSeenCheck.checkDate, language).replace(/,? \d{4}$/, ''),
            name: heatSeenCheck.checkedByName,
          })}
        </p>
      )}
      {note && (
        <p data-testid="confirm-without-check" className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-left text-xs text-amber-800">
          {note}
        </p>
      )}
    </ConfirmDialog>
  )
}

/** Not pregnant: asked first, with why (heat seen is picked when it was). */
export function NotPregnantDialog({
  breeding,
  checks,
  onConfirm,
  onCancel,
}: {
  breeding: Breeding
  checks: PregnancyCheck[]
  onConfirm: (reason: NotPregnantReason) => void
  onCancel: () => void
}) {
  const { t } = useLanguage()
  const [reason, setReason] = useState<NotPregnantReason>(() =>
    attemptChecks(checks, breeding.id, breeding.breedingDate).some((c) => c.result === 'heat') ? 'heat-seen' : 'other',
  )
  return (
    <ConfirmDialog
      icon={XCircle}
      tone="red"
      testId="not-pregnant-dialog"
      confirmTestId="not-pregnant-yes"
      title={t('notPregnantTitle', { sow: breeding.sowNumber })}
      message={t('notPregnantBody')}
      confirmLabel={t('notPregnantButton')}
      cancelLabel={t('cancel')}
      onConfirm={() => onConfirm(reason)}
      onCancel={onCancel}
    >
      <fieldset className="mt-3 text-left">
        <legend className="mb-1.5 text-xs font-semibold text-neutral-700">{t('notPregnantWhy')}</legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['heat-seen', 'notPregnantReasonHeat'],
              ['other', 'notPregnantReasonOther'],
            ] as const
          ).map(([value, key]) => (
            <label
              key={value}
              className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                reason === value ? 'border-red-300 bg-red-50 text-red-800' : 'border-neutral-200 text-neutral-700'
              }`}
            >
              <input
                type="radio"
                name={`not-pregnant-${breeding.id}`}
                checked={reason === value}
                onChange={() => setReason(value)}
                className="size-4 text-red-600 focus:ring-red-500"
              />
              {t(key)}
            </label>
          ))}
        </div>
      </fieldset>
    </ConfirmDialog>
  )
}
