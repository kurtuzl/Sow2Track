import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal } from '../../ui/Modal'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/TextField'
import { TextArea } from '../../ui/TextArea'
import { DateField } from '../../ui/DateField'
import { vaccinationRecordApi } from '../../../lib/api/vaccinationRecords'
import { getTodayString } from '../../../lib/dates'
import { useAuth } from '../../../hooks/useAuth'
import { useLanguage } from '../../../hooks/useLanguage'
import { formatDate } from '../../../lib/dates'
import type { VaccinationCategory, VaccinationRecord, VaccinationRecordType } from '../../../lib/types'
import { CATEGORY_ORDER, CATEGORY_STYLES } from './categoryStyles'

interface CreateModeProps {
  mode: 'create'
  sowId: string
  breedingId: string | null
  type: VaccinationRecordType
  /** Sow (or litter) display label for the slot-context header, e.g. "S-001"
   *  or "S-001's Litter" — mirrors the Figma prototype's `sowNumber` prop. */
  sowLabel: string
  /** Set when opened from a timeline column's own "+ Add" button — pre-fills
   *  and locks the slot; omitted (or `"__none__"`) for "Add Custom", which
   *  leaves the date freely editable instead (see below). */
  timingKey?: string
  timingLabel?: string
  scheduledDate?: string
}

interface EditModeProps {
  mode: 'edit'
  record: VaccinationRecord
}

type Props = (CreateModeProps | EditModeProps) & {
  onClose: () => void
  onSaved: (record: VaccinationRecord) => void
}

/** Shared Add/Edit form for a vaccination/medication/practice record —
 *  adapted from the Figma prototype's `AddTimelineModal` + `EditPracticeModal`
 *  into one component, using Sow2Track's own `Modal`/`Button`/`TextField`
 *  shell instead of Figma's bespoke fixed-position modal markup. */
export function AddEditVaxRecordModal(props: Props) {
  const { t } = useLanguage()
  const { user } = useAuth()
  const isEdit = props.mode === 'edit'
  const existing = isEdit ? props.record : null
  // A real timeline slot (not "Add Custom", which passes no timingKey or the
  // "__none__" sentinel) — its date is fixed by the column that was clicked,
  // mirroring the Figma prototype's AddTimelineModal exactly.
  const isSlot = props.mode === 'create' && Boolean(props.timingKey) && props.timingKey !== '__none__'

  const [name, setName] = useState(existing?.name ?? '')
  const [category, setCategory] = useState<VaccinationCategory>(existing?.category ?? 'vaccine')
  const [notes, setNotes] = useState(existing?.notes ?? '')
  const [isAdHoc, setIsAdHoc] = useState(false)
  const [scheduledDate, setScheduledDate] = useState(
    existing?.scheduledDate ?? (props.mode === 'create' ? (props.scheduledDate ?? '') : ''),
  )
  const [completedDate, setCompletedDate] = useState(existing?.completedDate ?? getTodayString())
  const [completedBy, setCompletedBy] = useState(
    existing?.completedBy ?? user?.displayName ?? user?.email ?? '',
  )
  const [completionNotes, setCompletionNotes] = useState(existing?.completionNotes ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [nameError, setNameError] = useState<string | undefined>()

  // Completion fields show in two cases: creating an already-completed
  // (ad-hoc) record, or editing a record that's already completed (mirrors
  // EditPracticeModal, which only exposes these once `record.completed`).
  const showCompletionFields = isEdit ? Boolean(existing?.completed) : isAdHoc

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) {
      setNameError(t('recordNameRequired'))
      return
    }
    setNameError(undefined)
    setSubmitting(true)
    try {
      if (props.mode === 'create') {
        const record = await vaccinationRecordApi.create({
          sowId: props.sowId,
          breedingId: props.breedingId ?? undefined,
          type: props.type,
          category,
          name: name.trim(),
          notes: notes.trim() || undefined,
          timingKey: props.timingKey && props.timingKey !== '__none__' ? props.timingKey : undefined,
          isAdHoc,
          scheduledDate: isAdHoc ? undefined : scheduledDate || undefined,
          completedDate: isAdHoc ? completedDate : undefined,
          completedBy: isAdHoc ? completedBy.trim() || undefined : undefined,
          completionNotes: isAdHoc ? completionNotes.trim() || undefined : undefined,
        })
        toast.success(t('recordSavedSuccess'))
        props.onSaved(record)
      } else {
        const record = await vaccinationRecordApi.update(props.record.id, {
          name: name.trim(),
          category,
          notes: notes.trim(),
          ...(props.record.completed
            ? {
                completedDate,
                completedBy: completedBy.trim() || undefined,
                completionNotes: completionNotes.trim() || undefined,
              }
            : { scheduledDate: scheduledDate || null }),
        })
        toast.success(t('recordUpdatedSuccess'))
        props.onSaved(record)
      }
      props.onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotSaveRecordGeneric'))
    } finally {
      setSubmitting(false)
    }
  }

  const slotDescription =
    props.mode === 'create' && isSlot
      ? t('vaxModalSlotContext', {
          sow: props.sowLabel,
          timing: props.timingLabel ?? '',
          date: formatDate(props.scheduledDate ?? null),
        })
      : undefined

  return (
    <Modal
      open
      onClose={props.onClose}
      title={t(isEdit ? 'editVaxRecordTitle' : 'addVaxRecordTitle')}
      description={slotDescription}
    >
      <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
        <TextField
          label={
            <>
              {t('recordNameLabel')} <span className="text-red-500">*</span>
            </>
          }
          required
          error={nameError}
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            setNameError(undefined)
          }}
          placeholder={t('recordNamePlaceholder')}
          autoFocus
        />

        <div>
          <span className="mb-1.5 block text-sm font-medium text-neutral-700">{t('categoryLabel')}</span>
          <div className="flex gap-2">
            {CATEGORY_ORDER.map((c) => {
              const cfg = CATEGORY_STYLES[c]
              const selected = category === c
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(c)}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition-colors ${
                    selected
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                      : 'border-neutral-200 bg-white text-neutral-500 hover:bg-neutral-50'
                  }`}
                >
                  <cfg.Icon className="size-3.5" />
                  {t(cfg.labelKey)}
                </button>
              )
            })}
          </div>
        </div>

        {!isEdit && (
          <div className="flex items-center justify-between rounded-xl border border-neutral-100 bg-neutral-50 p-3">
            <div>
              <div className="text-sm font-semibold text-neutral-700">{t('alreadyCompletedToggleLabel')}</div>
              <div className="text-[11px] text-neutral-500">{t('alreadyCompletedToggleHint')}</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isAdHoc}
              onClick={() => setIsAdHoc((v) => !v)}
              className={`relative h-6 w-10 flex-shrink-0 rounded-full transition-colors ${
                isAdHoc ? 'bg-emerald-600' : 'bg-neutral-200'
              }`}
            >
              <span
                className={`absolute top-0.5 size-5 rounded-full bg-white transition-transform ${
                  isAdHoc ? 'translate-x-4' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
        )}

        {/* A slot-created record's date comes from the column that was
            clicked — shown as fixed context in the header above, not an
            editable field here (matches the Figma prototype's
            AddTimelineModal exactly). A custom (non-slot) record keeps a
            normal editable date field. */}
        {!isEdit && !isAdHoc && !isSlot && (
          <DateField label={t('scheduledDateLabel')} value={scheduledDate} onChange={setScheduledDate} />
        )}
        {isEdit && !existing?.completed && (
          <DateField label={t('scheduledDateLabel')} value={scheduledDate} onChange={setScheduledDate} />
        )}

        {showCompletionFields && (
          <div className="space-y-3 rounded-xl border border-emerald-100 bg-emerald-50 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
              {t('completionDetailsLabel')}
            </p>
            <DateField label={t('vaxCompletedDateLabel')} value={completedDate} onChange={setCompletedDate} />
            <TextField
              label={t('vaxCompletedByLabel')}
              value={completedBy}
              onChange={(e) => setCompletedBy(e.target.value)}
            />
            <TextArea
              label={t('vaxCompletionNotesLabel')}
              rows={2}
              value={completionNotes}
              onChange={(e) => setCompletionNotes(e.target.value)}
            />
          </div>
        )}

        <TextArea
          label={t('notesLabel')}
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t('recordNotesPlaceholder')}
        />

        <Button type="submit" fullWidth size="lg" loading={submitting}>
          {t('save')}
        </Button>
      </form>
    </Modal>
  )
}
