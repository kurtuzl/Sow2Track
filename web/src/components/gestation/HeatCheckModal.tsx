import { Check, ClipboardCheck } from 'lucide-react'
import { useState } from 'react'
import { Modal, ModalFooter } from '../ui/Modal'
import { DateField } from '../ui/DateField'
import { TextArea } from '../ui/TextArea'
import { Button } from '../ui/Button'
import { useLanguage } from '../../hooks/useLanguage'
import { formatReadableDate, getTodayString } from '../../lib/dates'
import {
  addDays,
  checkInputError,
  checkRoundOf,
  dayOf,
  duplicateCheckOf,
  duplicateText,
  FIRST_WINDOW,
  meaningOf,
  METHOD_KEYS,
  methodOfChoices,
  sawHeatOf,
  toggleMethodChoice,
  ULTRASOUND_FROM_DAY,
  type CheckResult,
  type MethodChoice,
  type PregnancyCheck,
  type PregnancyCheckInput,
} from '../../lib/pregnancyCheck'
import { HeatMeaningBox } from './HeatMeaningBox'
import { FieldError } from '../ui/FormNotes'
import { REQUIRED_MARK } from '../../lib/formStyles'
import { useFormCheck } from '../../hooks/useFormCheck'

interface HeatCheckModalProps {
  open: boolean
  onClose: () => void
  sowNumber: string
  breedingDate: string
  saving: boolean
  onSave: (input: PregnancyCheckInput) => void
  /** "This completes the heat check task (due Nov 1)" — when she has one. */
  taskLine?: string | null
  /** This attempt's checks so far — "What this means" counts them too. */
  checks?: PregnancyCheck[]
}

// Pressing on her back and the boar can be picked together; a scan is on its own.
const METHODS: MethodChoice[] = ['back-pressure', 'boar', 'ultrasound']

const RESULTS: [CheckResult, 'heatResultHeat' | 'heatResultNoHeat'][] = [
  ['no-heat', 'heatResultNoHeat'],
  ['heat', 'heatResultHeat'],
]

const SCAN_RESULTS: [CheckResult, 'scanResultPregnant' | 'scanResultNotPregnant'][] = [
  ['pregnant', 'scanResultPregnant'],
  ['not-pregnant', 'scanResultNotPregnant'],
]

/** "Record heat check": which check it is, how she was checked, whether she
 *  is in heat — and what that means, shown while choosing. */
export function HeatCheckModal({
  open,
  onClose,
  sowNumber,
  breedingDate,
  saving,
  onSave,
  taskLine,
  checks = [],
}: HeatCheckModalProps) {
  const { t, language } = useLanguage()
  const today = getTodayString()
  // This heat check already has "No heat": only heat can still be recorded.
  const saw = sawHeatOf(breedingDate, checks, today)
  const [methods, setMethods] = useState<MethodChoice[]>([])
  const method = methodOfChoices(methods)
  const scanning = method === 'ultrasound'
  const [result, setResult] = useState<CheckResult | null>(saw ? 'heat' : null)
  const [checkDate, setCheckDate] = useState(today)
  const [notes, setNotes] = useState('')

  const input = method && result ? { method, result, checkDate, notes: notes.trim() } : null
  const error = input ? checkInputError(input, breedingDate, today) : null
  // One record per day, one "No heat" per heat check (the server checks too).
  const duplicate = input && !error ? duplicateCheckOf(input, checks, breedingDate) : null
  const day = dayOf(breedingDate, checkDate || today)
  const round = checkRoundOf(breedingDate, checkDate || today)
  // What this check would mean, counted with her earlier ones.
  const preview =
    result && !error && dayOf(breedingDate, today) >= FIRST_WINDOW.from ? meaningOf(breedingDate, [...checks, { checkDate, result, createdAt: '~' }], today) : null
  const short = (d: string) => formatReadableDate(d, language).replace(/,? \d{4}$/, '')
  // Before Day 18 the form opens so people can see inside; it can't save yet.
  const opensOn = dayOf(breedingDate, today) < FIRST_WINDOW.from ? addDays(breedingDate, FIRST_WINDOW.from) : null

  // What needs fixing — red on its field once Save is pressed (a date
  // outside her check days says so right away).
  const check = useFormCheck()
  const problems = {
    result: !result && t(scanning ? 'pickScanResult' : 'pickHeatResult'),
    method: !method && t('pickHeatMethod'),
    date: !checkDate && t('pickDate'),
  }
  function save() {
    if (!check.passes(Object.values(problems)) || !input || duplicate) return
    onSave(input)
  }
  // A scan has its own answers, so switching to or from it clears the answer.
  function pickMethod(m: MethodChoice) {
    const next = toggleMethodChoice(methods, m)
    if (next.includes('ultrasound') !== scanning) setResult(!scanning || !saw ? null : 'heat')
    setMethods(next)
  }
  const choice = (selected: boolean, label: string, onClick: () => void, testId: string, invalid = false, many = false) => (
    <button
      key={testId}
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      data-testid={testId}
      className={`flex items-center gap-2 rounded-xl border-2 px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
        selected
          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
          : invalid
            ? 'border-red-400 bg-white text-neutral-700 hover:border-red-500'
            : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300'
      }`}
    >
      <span
        className={`flex size-4 flex-shrink-0 items-center justify-center border-2 ${many ? 'rounded' : 'rounded-full'} ${
          selected ? 'border-emerald-600 bg-emerald-600' : 'border-neutral-300'
        }`}
      >
        {selected && (many ? <Check className="size-3 text-white" strokeWidth={3} /> : <span className="size-1.5 rounded-full bg-white" />)}
      </span>
      {label}
    </button>
  )

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={saw ? t('sawHeatButton') : t('recordHeatCheck')}
      description={`${sowNumber} · ${t(round === 1 ? 'heatRowFirst' : 'heatRowSecond')} · ${t('heatCheckDayLine', { day })}`}
    >
      <div className="space-y-5 p-6" data-testid="heat-check-form">
        {opensOn && (
          <p data-testid="heat-sheet-early" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
            {t('heatTaskBannerFrom', { date: short(opensOn) })}
          </p>
        )}
        {saw && !scanning && (
          <p data-testid="heat-sheet-saw-note" className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
            {t('sawHeatSheetNote', {
              round: t(saw.round === 2 ? 'heatRowSecond' : 'heatRowFirst'),
              date: short(saw.check.checkDate),
              name: saw.check.checkedByName,
            })}
          </p>
        )}
        {taskLine && (
          <p
            data-testid="heat-sheet-task-line"
            className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700"
          >
            <ClipboardCheck aria-hidden="true" className="size-4 flex-shrink-0" />
            {taskLine}
          </p>
        )}
        <div data-invalid={check.show(problems.result) ? true : undefined}>
          <p className={`text-sm font-semibold text-neutral-800 ${REQUIRED_MARK} ${scanning ? 'mb-2' : ''}`}>
            {t(scanning ? 'scanResultLabel' : 'heatCheckSignsLabel')}
          </p>
          {!scanning && <p className="mb-2 mt-0.5 text-xs text-neutral-500">{t('heatSignsHint')}</p>}
          <div className="flex flex-wrap gap-2">
            {(scanning ? SCAN_RESULTS : RESULTS.filter(([r]) => !saw || r === 'heat')).map(([r, key]) =>
              choice(result === r, t(key), () => setResult(r), `heat-result-${r}`, Boolean(check.show(problems.result))),
            )}
          </div>
          <FieldError error={check.show(problems.result)} />
          {saw && !scanning && <p className="mt-1.5 text-xs text-neutral-500">{t('sawHeatNoHeatHidden')}</p>}
        </div>

        <div data-invalid={check.show(problems.method) ? true : undefined}>
          <p className={`text-sm font-semibold text-neutral-800 ${REQUIRED_MARK}`}>{t('heatCheckHowLabel')}</p>
          <p className="mb-2 mt-0.5 text-xs text-neutral-500">{t('heatMethodPickHint')}</p>
          <div className="flex flex-wrap gap-2">
            {METHODS.map((m) =>
              choice(methods.includes(m), t(METHOD_KEYS[m]), () => pickMethod(m), `heat-method-${m}`, Boolean(check.show(problems.method)), true),
            )}
          </div>
          <FieldError error={check.show(problems.method)} />
          {scanning && !opensOn && day < ULTRASOUND_FROM_DAY && (
            <p data-testid="heat-scan-early-note" className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
              {t('heatCheckUltrasoundFrom')}
            </p>
          )}
        </div>

        <DateField
          label={t('heatCheckDateLabel')}
          required
          value={checkDate}
          onChange={setCheckDate}
          minDate={addDays(breedingDate, FIRST_WINDOW.from)}
          maxDate={today}
          error={check.show(problems.date)}
        />

        {preview && (
          <HeatMeaningBox
            testId="heat-check-meaning"
            title={t('heatMeaningTitle')}
            meaning={preview}
            text={t(preview.key, preview.next ? { from: short(preview.next.from), to: short(preview.next.to) } : {})}
          />
        )}

        <TextArea label={t('heatCheckNotesLabel')} value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={500} />

        {duplicate && (
          <p data-testid="heat-check-duplicate" role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {duplicateText(duplicate, t, language)}
          </p>
        )}

        {error && error !== 'heatCheckTooEarly' && (
          <p data-testid="heat-check-error" className="text-sm text-red-600">
            {t(error)}
          </p>
        )}

        <ModalFooter>
          <div className="flex gap-2">
            <Button
              type="button"
              className="flex-1"
              disabled={Boolean(opensOn) || Boolean(error) || Boolean(duplicate) || saving}
              loading={saving}
              onClick={save}
              data-testid="save-heat-check"
            >
              {t('saveHeatCheck')}
            </Button>
            <Button type="button" variant="ghost" className="flex-1" onClick={onClose}>
              {t('cancel')}
            </Button>
          </div>
        </ModalFooter>
      </div>
    </Modal>
  )
}
