import { useState, type ComponentType, type ReactNode } from 'react'
import { ArrowRight, HeartCrack, ShieldCheck } from 'lucide-react'
import type { Breeding, LitterEndReason, LitterEndWhy } from '../../lib/types'
import type { LitterEndInput } from '../../lib/api/breedings'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { addDaysToDate, daysBetween, PLANNED_WEANING_DAYS } from '../../lib/vaccinationTimeline'
import { LITTER_DIED_WHY, LITTER_END_CHOICES, LITTER_GONE_WHY, LITTER_NOTE_MAX } from '../../lib/litterEnd'
import { useLanguage } from '../../hooks/useLanguage'
import { Modal, ModalFooter } from '../ui/Modal'
import { DateField } from '../ui/DateField'
import { Button } from '../ui/Button'
import { PenPickField } from '../pens/PenControls'

/** Piglets are weaned from 3 weeks old (same as the server). */
const WEAN_MIN_DAYS = 21

type Choice = Exclude<LitterEndReason, 'fostered'>
const ICONS: Record<Choice, ComponentType<{ className?: string }>> = {
  weaned: ShieldCheck,
  died: HeartCrack,
  gone: ArrowRight,
}

/** "What happened to all her piglets?" — weaned (from 3 weeks old), all
 *  died (why, optional; "Other" is typed), or gone early (sold or moved,
 *  with a typed note). Nothing is picked first; each choice shows only its
 *  own fields. */
export function LitterEndWindow({
  breeding,
  sowTag,
  busy,
  onClose,
  onSave,
  initial = false,
  startWeaned = false,
  pens = [],
  sowPen = '',
}: {
  breeding: Breeding
  sowTag: string
  busy: boolean
  onClose: () => void
  onSave: (input: LitterEndInput) => Promise<boolean>
  /** Fixing a saved record: start from what was saved. */
  initial?: boolean
  /** Opened from her Weaning plan's Mark done: Weaned picked (from Day 21). */
  startWeaned?: boolean
  /** The farm's pens, and hers now (moved to a farrowing pen: asks where she goes back). */
  pens?: string[]
  sowPen?: string
}) {
  const { t, language } = useLanguage()
  const today = getTodayString()
  const short = (iso: string) => formatDisplayDate(iso, language).replace(/,? \d{4}$/, '')
  const farrowed = breeding.farrowingDate!
  const bornAlive = breeding.bornAlive ?? 0
  const day = Math.max(0, daysBetween(farrowed, today))
  const weaning = addDaysToDate(farrowed, PLANNED_WEANING_DAYS)
  const weanFrom = addDaysToDate(farrowed, WEAN_MIN_DAYS)
  const canWean = weanFrom <= today

  // Fixing: start from what was saved (older "moved away" records start empty).
  const saved = initial && breeding.weanedOn ? breeding : null
  const savedReason = saved?.litterEndReason && saved.litterEndReason !== 'fostered' ? saved.litterEndReason : null
  const [reason, setReason] = useState<Choice | null>(savedReason ?? (startWeaned && canWean ? 'weaned' : null))
  const [date, setDate] = useState(saved?.weanedOn ?? today)
  const [count, setCount] = useState(saved?.weanedCount != null ? String(saved.weanedCount) : '')
  // All died: why; gone early: what happened — one each, "Other" is typed.
  // (Older gone records kept only a typed note: that's "Other".)
  const savedText = savedReason === 'died' || savedReason === 'gone' ? saved?.litterEndNote ?? '' : ''
  const [why, setWhy] = useState<LitterEndWhy | null>(
    savedReason === 'died' || savedReason === 'gone' ? saved?.litterEndWhy ?? (savedText ? 'other' : null) : null,
  )
  const [whyText, setWhyText] = useState(savedText)
  // Moved to a farrowing pen this cycle: which pen she goes back to — her
  // pen before it picked for her (not when fixing a saved record).
  const askBack = !initial && pens.length > 0 && Boolean(breeding.penMovedTo)
  const [backPen, setBackPen] = useState(breeding.penBeforeMove ?? '')

  const minDate = reason === 'weaned' ? weanFrom : farrowed
  const pick = (next: Choice) => {
    setReason(next)
    setWhy(null)
    setWhyText('')
    const min = next === 'weaned' ? weanFrom : farrowed
    if (date < min) setDate(min <= today ? min : today)
  }

  const countNumber = count.trim() === '' ? null : Number(count)
  const lost = countNumber != null && Number.isInteger(countNumber) ? bornAlive - countNumber : 0
  const early = reason === 'weaned' && date < weaning
  // Save waits for a choice and a date; Weaned also needs how many (a
  // survival count for every weaning).
  const blocked = !reason || !date || (reason === 'weaned' && (countNumber == null || !Number.isInteger(countNumber)))

  async function save() {
    if (!reason || blocked) return
    const ok = await onSave({
      weanedOn: date,
      reason,
      weanedCount: reason === 'weaned' && countNumber != null && Number.isInteger(countNumber) ? countNumber : null,
      why: reason === 'died' || reason === 'gone' ? why : null,
      note: (reason === 'died' || reason === 'gone') && why === 'other' ? whyText.trim() || null : null,
      ...(askBack && backPen.trim() ? { backPen: backPen.trim() } : {}),
    })
    if (ok) onClose()
  }

  const section = (title: string, optional: boolean, children: ReactNode) => (
    <div className="flex flex-col gap-2 border-t border-neutral-100 pt-3">
      <p className="flex items-baseline justify-between text-[13.5px] font-semibold text-neutral-700">
        {title}
        {optional && <span className="text-xs font-normal text-neutral-400">{t('optional').toLowerCase()}</span>}
      </p>
      {children}
    </div>
  )

  const dateField = <DateField value={date} onChange={setDate} minDate={minDate} maxDate={today} />
  const textBox = (value: string, onChange: (v: string) => void, hint: string, testId: string) => (
    <textarea
      value={value}
      maxLength={LITTER_NOTE_MAX}
      placeholder={hint}
      onChange={(e) => onChange(e.target.value)}
      data-testid={testId}
      className="min-h-16 w-full resize-y rounded-xl border border-neutral-300 px-3 py-[9px] text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
    />
  )

  return (
    <Modal
      open
      onClose={onClose}
      title={t('litterEndTitle', { sow: sowTag })}
      description={t('litterWindowSub', {
        date: short(farrowed),
        alive: bornAlive,
        day,
        total: PLANNED_WEANING_DAYS,
        wean: short(weaning),
      })}
    >
      <div className="flex flex-col gap-2.5 p-6" data-testid={`after-farrowing-reason-${breeding.id}`}>
        <p className="text-[13.5px] font-semibold text-neutral-700">{t('litterEndQuestion')}</p>

        <div className="grid grid-cols-3 gap-2">
          {LITTER_END_CHOICES.map(({ value, labelKey }) => {
            const Icon = ICONS[value]
            const on = reason === value
            const disabled = value === 'weaned' && !canWean
            const sub = disabled ? t('litterWeanedFrom', { date: short(weanFrom) }) : value === 'gone' ? t('litterGoneSub') : null
            return (
              <button
                key={value}
                type="button"
                aria-pressed={on}
                disabled={disabled}
                onClick={() => pick(value)}
                data-testid={`after-farrowing-reason-${breeding.id}-${value}`}
                className={`flex flex-col items-center gap-1.5 rounded-xl border px-1.5 pb-2.5 pt-3 text-center text-[13px] leading-tight transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                  disabled
                    ? 'cursor-not-allowed border-neutral-200 bg-neutral-50 text-neutral-400'
                    : on
                      ? value === 'died'
                        ? 'border-red-200 bg-red-50 font-semibold text-red-700 ring-1 ring-inset ring-red-200'
                        : 'border-emerald-600 bg-emerald-50 font-semibold text-emerald-900 ring-1 ring-inset ring-emerald-600'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                }`}
              >
                <Icon
                  aria-hidden="true"
                  className={`size-[22px] ${
                    disabled ? 'text-neutral-300' : on ? (value === 'died' ? 'text-red-700' : 'text-emerald-700') : 'text-neutral-500'
                  }`}
                />
                <span>
                  {t(labelKey)}
                  {sub && <span className="block text-[11px] font-normal text-neutral-400">{sub}</span>}
                </span>
              </button>
            )
          })}
        </div>
        <p className="text-xs text-neutral-500">{t('litterOnlySome')}</p>

        {reason === 'weaned' && (
          <>
            {section(
              t('litterEndDateLabel'),
              false,
              <>
                {dateField}
                {early && (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs leading-[1.45] text-amber-800">
                    {t('litterWeanEarly', { date: short(weaning) })}
                  </p>
                )}
              </>,
            )}
            {section(
              t('litterCountLabel'),
              false,
              <>
                <div className="flex items-center gap-2 text-[13.5px] text-neutral-500">
                  <input
                    type="number"
                    min={0}
                    max={bornAlive}
                    inputMode="numeric"
                    placeholder={String(bornAlive)}
                    value={count}
                    onChange={(e) => {
                      // 0 up to born alive: weaning more than she had is a typo.
                      const v = e.target.value
                      setCount(v.trim() === '' ? v : String(Math.min(bornAlive, Math.max(0, Math.round(Number(v)) || 0))))
                    }}
                    data-testid={`after-farrowing-count-${breeding.id}`}
                    className="w-24 rounded-xl border border-neutral-300 px-3 py-[9px] text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <span>{t('litterCountOf', { n: bornAlive })}</span>
                </div>
                {lost > 0 && (
                  <p className="text-xs text-neutral-500">
                    {lost === 1 ? t('litterCountLostOne') : t('litterCountLost', { n: lost })}
                  </p>
                )}
              </>,
            )}
          </>
        )}

        {(reason === 'died' || reason === 'gone') && (
          <>
            {section(
              t(reason === 'died' ? 'litterWhyLabel' : 'litterGoneNoteLabel'),
              true,
              <>
                <div className="grid grid-cols-3 gap-1.5">
                  {(reason === 'died' ? LITTER_DIED_WHY : LITTER_GONE_WHY).map(({ value, key }) => {
                    const on = why === value
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setWhy(on ? null : value)}
                        data-testid={`litter-${reason}-why-${value}`}
                        className={`truncate whitespace-nowrap rounded-lg border px-1.5 py-2 text-xs leading-[1.3] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                          on
                            ? 'border-emerald-600 bg-emerald-50 font-semibold text-emerald-800'
                            : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                        }`}
                      >
                        {t(key)}
                      </button>
                    )
                  })}
                </div>
                {why === 'other' &&
                  textBox(
                    whyText,
                    setWhyText,
                    t(reason === 'died' ? 'litterDiedOtherHint' : 'litterGoneNoteHint'),
                    reason === 'died' ? 'litter-died-other-text' : 'litter-gone-note',
                  )}
              </>,
            )}
            {section(t('litterEndDateLabel'), false, dateField)}
          </>
        )}

        {reason && (
          <p className="rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-xs leading-[1.55] text-neutral-700">
            {reason === 'weaned' ? t('litterSumWeaned') : t('litterSumEnded')}{' '}
            {t('litterHeatSoon')}
          </p>
        )}

        {reason && askBack && (
          <PenPickField
            testId="litter-back-pen"
            label={t('penQBack')}
            hint={t('penBackHint')}
            pens={pens}
            current={sowPen}
            value={backPen}
            onChange={setBackPen}
          />
        )}

        <ModalFooter>
          <Button
            fullWidth
            size="lg"
            loading={busy}
            disabled={blocked}
            data-testid={`after-farrowing-wean-save-${breeding.id}`}
            onClick={() => void save()}
          >
            {reason ? t('save') : t('litterPickFirst')}
          </Button>
        </ModalFooter>
      </div>
    </Modal>
  )
}
