import { Fragment, useState } from 'react'
import { Modal, ModalFooter } from '../ui/Modal'
import { DateField } from '../ui/DateField'
import { useLanguage } from '../../hooks/useLanguage'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { LOST_REASON_KEYS } from '../../lib/gestation'
import type { Breeding, LostReason } from '../../lib/types'
import { FieldError, FieldNote, StillNeeded } from '../ui/FormNotes'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import { REQUIRED_MARK } from '../../lib/formStyles'
import { useFormCheck } from '../../hooks/useFormCheck'
import { PenPickField } from '../pens/PenControls'

// How a confirmed pregnancy is found to have failed (RRL 3.2.7 [51][52]; abortion [12]); "Other"
// needs a short note.
const CHOICES: LostReason[] = ['returned-to-heat', 'aborted', 'negative-scan', 'not-farrowed', 'other']
const NOTE_MAX = 200

/**
 * "Pregnancy lost?" on a confirmed card — she came back into heat or
 * aborted before farrowing. Kept as a failed breeding (she moves to Needs
 * Rebreeding), never deleted.
 */
export function PregnancyLostModal({
  breeding,
  onClose,
  pens = [],
  sowPen = '',
  onSave,
}: {
  breeding: Breeding
  /** The farm's pens, and hers now (moved to farrow: asks where she goes back). */
  pens?: string[]
  sowPen?: string
  onClose: () => void
  onSave: (input: { lostDate: string; reason: LostReason; note?: string; backPen?: string }) => Promise<boolean>
}) {
  const { t, language } = useLanguage()
  const [lostDate, setLostDate] = useState(getTodayString())
  const [reason, setReason] = useState<LostReason | null>(null)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  // Moved to a farrowing pen before it was lost: which pen she goes back to.
  const askBack = pens.length > 0 && Boolean(breeding.penMovedTo)
  const [backPen, setBackPen] = useState(breeding.penBeforeMove ?? '')
  // "Didn't farrow by her due date" — only from her due date.
  const beforeDue = Boolean(lostDate) && lostDate < breeding.expectedFarrowingDate
  const noteMissing = reason === 'other' && !note.trim()
  const notFarrowedEarly = reason === 'not-farrowed' && beforeDue
  // Gestation can run up to about 125 days (her due date is Day 114): before
  // that, a note — never a block.
  const latestFarrowing = addDaysToDate(breeding.expectedFarrowingDate, 11)
  const mayStillFarrow = reason === 'not-farrowed' && !beforeDue && Boolean(lostDate) && lostDate < latestFarrowing
  // What needs fixing — red on its field once Save is pressed.
  const check = useFormCheck()
  const problems = {
    date: !lostDate && t('pickDate'),
    reason: !reason
      ? t('pickWhatHappened')
      : notFarrowedEarly && t('lostNotFarrowedFrom', { date: formatDisplayDate(breeding.expectedFarrowingDate, language) }),
    note: noteMissing && t('writeWhatHappened'),
  }

  async function save() {
    if (!check.passes(Object.values(problems)) || !reason) return
    setSaving(true)
    const ok = await onSave({
      lostDate,
      reason,
      ...(reason === 'other' ? { note: note.trim() } : {}),
      ...(askBack && backPen.trim() ? { backPen: backPen.trim() } : {}),
    })
    if (!ok) setSaving(false)
  }

  return (
    <Modal open onClose={onClose} title={t('pregnancyLostTitle', { sow: breeding.sowNumber })}>
      <div data-testid="pregnancy-lost-modal" className="space-y-4 p-6">
        <p className="text-sm text-neutral-500">{t('pregnancyLostHint')}</p>
        <DateField
          label={t('pregnancyLostDate')}
          required
          value={lostDate}
          onChange={setLostDate}
          minDate={breeding.breedingDate}
          maxDate={getTodayString()}
          error={check.show(problems.date)}
        />
        <fieldset data-invalid={check.show(problems.reason) ? true : undefined}>
          <legend className={`mb-1.5 block text-sm font-medium text-neutral-700 ${REQUIRED_MARK}`}>
            {t('pregnancyLostReason')}
          </legend>
          <div className="space-y-1.5">
            {CHOICES.map((value) => {
              const disabled = value === 'not-farrowed' && beforeDue
              return (
                <Fragment key={value}>
                <label
                  data-testid={`lost-reason-${value}`}
                  className={`flex items-start gap-3 rounded-xl border px-3 py-2.5 text-sm ${
                    disabled
                      ? 'cursor-not-allowed border-neutral-100 text-neutral-400'
                      : reason === value
                        ? 'cursor-pointer border-red-300 bg-red-50 text-red-800'
                        : check.show(problems.reason)
                          ? 'cursor-pointer border-red-400 text-neutral-800 hover:bg-neutral-50'
                          : 'cursor-pointer border-neutral-200 text-neutral-800 hover:bg-neutral-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="lost-reason"
                    className="mt-0.5 accent-red-600"
                    checked={reason === value}
                    disabled={disabled}
                    onChange={() => setReason(value)}
                  />
                  <span>
                    {t(LOST_REASON_KEYS[value])}
                    {disabled && (
                      <span className="block text-xs text-neutral-400">
                        {t('lostNotFarrowedFrom', { date: formatDisplayDate(breeding.expectedFarrowingDate, language) })}
                      </span>
                    )}
                  </span>
                </label>
                {value === 'not-farrowed' && mayStillFarrow && (
                  <FieldNote tone="warn" testId="lost-may-still-farrow">
                    {t('lostNotFarrowedLateNote', {
                      date: formatDisplayDate(latestFarrowing, language).replace(/,? \d{4}$/, ''),
                    })}
                  </FieldNote>
                )}
                </Fragment>
              )
            })}
          </div>
          <FieldError error={check.show(problems.reason)} />
        </fieldset>
        {reason === 'other' && (
          <div>
            <label htmlFor="lost-note" className="mb-1.5 block text-sm font-medium text-neutral-700">
              {t('lostOtherNoteLabel')} <span className="text-red-500">*</span>
            </label>
            <textarea
              id="lost-note"
              data-testid="lost-note"
              rows={2}
              maxLength={NOTE_MAX}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('lostOtherNotePlaceholder')}
              aria-invalid={check.show(problems.note) ? true : undefined}
              className={`w-full rounded-xl border px-3 py-2 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-red-400 ${
                check.show(problems.note) ? 'border-red-400' : 'border-neutral-300'
              }`}
            />
            <FieldError error={check.show(problems.note)} />
          </div>
        )}
        {askBack && (
          <PenPickField
            testId="lost-back-pen"
            label={t('penQBack')}
            hint={t('penBackHint')}
            pens={pens}
            current={sowPen}
            value={backPen}
            onChange={setBackPen}
          />
        )}
        <ModalFooter>
          <StillNeeded
            items={[
              ...(lostDate ? [] : [t('pregnancyLostDate')]),
              ...(reason ? [] : [t('pregnancyLostReason')]),
              ...(noteMissing ? [t('lostOtherNoteLabel')] : []),
            ]}
            tried={check.tried}
          />
          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-neutral-300 py-2.5 font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              data-testid="pregnancy-lost-save"
              disabled={saving}
              onClick={() => void save()}
              className="flex-1 rounded-xl bg-red-600 py-2.5 font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {t('markPregnancyLost')}
            </button>
          </div>
        </ModalFooter>
      </div>
    </Modal>
  )
}
