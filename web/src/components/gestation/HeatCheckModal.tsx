import { ClipboardCheck } from 'lucide-react'
import { useState } from 'react'
import { Modal, ModalFooter } from '../ui/Modal'
import { DateField } from '../ui/DateField'
import { TextArea } from '../ui/TextArea'
import { Button } from '../ui/Button'
import { useLanguage } from '../../hooks/useLanguage'
import { getTodayString } from '../../lib/dates'
import {
  addDays,
  checkInputError,
  dayOf,
  FIRST_WINDOW,
  type CheckMethod,
  type CheckResult,
  type PregnancyCheckInput,
} from '../../lib/pregnancyCheck'

interface HeatCheckModalProps {
  open: boolean
  onClose: () => void
  sowNumber: string
  breedingDate: string
  saving: boolean
  onSave: (input: PregnancyCheckInput) => void
  /** "This completes the heat check task (due Nov 1)" — when she has one. */
  taskLine?: string | null
}

const METHODS: [CheckMethod, 'heatMethodBoar' | 'heatMethodBackPressure' | 'heatMethodUltrasound'][] = [
  ['boar', 'heatMethodBoar'],
  ['back-pressure', 'heatMethodBackPressure'],
  ['ultrasound', 'heatMethodUltrasound'],
]

/** "Record heat check": how she was checked and what was seen. */
export function HeatCheckModal({ open, onClose, sowNumber, breedingDate, saving, onSave, taskLine }: HeatCheckModalProps) {
  const { t } = useLanguage()
  const today = getTodayString()
  const [method, setMethod] = useState<CheckMethod | null>(null)
  const [result, setResult] = useState<CheckResult | null>(null)
  const [checkDate, setCheckDate] = useState(today)
  const [notes, setNotes] = useState('')

  const scan = method === 'ultrasound'
  const results: [CheckResult, 'heatResultHeat' | 'heatResultNoHeat' | 'scanResultPregnant' | 'scanResultNotPregnant'][] =
    scan
      ? [
          ['pregnant', 'scanResultPregnant'],
          ['not-pregnant', 'scanResultNotPregnant'],
        ]
      : [
          ['heat', 'heatResultHeat'],
          ['no-heat', 'heatResultNoHeat'],
        ]
  const input = method && result ? { method, result, checkDate, notes: notes.trim() } : null
  const error = input ? checkInputError(input, breedingDate, today) : null

  function pickMethod(m: CheckMethod) {
    // Heat results and scan results are different answers.
    if ((m === 'ultrasound') !== scan) setResult(null)
    setMethod(m)
  }

  const choice = (selected: boolean, label: string, onClick: () => void, testId: string) => (
    <button
      key={testId}
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      data-testid={testId}
      className={`flex items-center gap-2 rounded-xl border-2 px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
        selected ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300'
      }`}
    >
      <span
        className={`flex size-4 flex-shrink-0 items-center justify-center rounded-full border-2 ${
          selected ? 'border-emerald-600 bg-emerald-600' : 'border-neutral-300'
        }`}
      >
        {selected && <span className="size-1.5 rounded-full bg-white" />}
      </span>
      {label}
    </button>
  )

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('recordHeatCheck')}
      description={`${sowNumber} · ${t('heatCheckDayLine', { day: dayOf(breedingDate, checkDate || today) })}`}
    >
      <div className="space-y-5 p-6" data-testid="heat-check-form">
        {taskLine && (
          <p
            data-testid="heat-sheet-task-line"
            className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700"
          >
            <ClipboardCheck aria-hidden="true" className="size-4 flex-shrink-0" />
            {taskLine}
          </p>
        )}
        <div>
          <p className="mb-2 text-sm font-semibold text-neutral-800">{t('heatCheckHowLabel')}</p>
          <div className="flex flex-wrap gap-2">
            {METHODS.map(([m, key]) => choice(method === m, t(key), () => pickMethod(m), `heat-method-${m}`))}
          </div>
        </div>

        {method && (
          <div>
            <p className="text-sm font-semibold text-neutral-800">{t(scan ? 'scanResultLabel' : 'heatCheckSignsLabel')}</p>
            {!scan && <p className="mb-2 mt-0.5 text-xs text-neutral-500">{t('heatSignsHint')}</p>}
            <div className={`flex flex-wrap gap-2 ${scan ? 'mt-2' : ''}`}>
              {results.map(([r, key]) => choice(result === r, t(key), () => setResult(r), `heat-result-${r}`))}
            </div>
          </div>
        )}

        <DateField
          label={t('heatCheckDateLabel')}
          required
          value={checkDate}
          onChange={setCheckDate}
          minDate={addDays(breedingDate, FIRST_WINDOW.from)}
          maxDate={today}
        />

        <TextArea label={t('heatCheckNotesLabel')} value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={500} />

        {error && (
          <p data-testid="heat-check-error" className="text-sm text-red-600">
            {t(error)}
          </p>
        )}

        <ModalFooter>
          <div className="flex gap-2">
            <Button
              type="button"
              className="flex-1"
              disabled={!input || Boolean(error) || saving}
              loading={saving}
              onClick={() => input && onSave(input)}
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

