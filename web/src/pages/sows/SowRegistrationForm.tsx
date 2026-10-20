import { useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button'
import { TextArea } from '../../components/ui/TextArea'
import { TextField } from '../../components/ui/TextField'
import { sowApi } from '../../lib/api/sows'
import { useLanguage } from '../../hooks/useLanguage'
import type { Sow, SowRegistrationInput } from '../../lib/types'
import { StillNeeded } from '../../components/ui/FormNotes'
import { ModalFooter } from '../../components/ui/Modal'
import { useTakenIds } from '../../hooks/useTakenIds'
import { IdentificationFields } from '../../components/sows/IdentificationFields'
import { useFormCheck } from '../../hooks/useFormCheck'

const EMPTY: SowRegistrationInput = {
  tagId: '',
  idType: null,
  looks: '',
  pen: '',
  breed: 'Landrace',
  weight: '',
  notes: '',
}

// "Crossbred / Hybrid" is deliberately NOT a predefined option — a crossbred
// or hybrid animal is entered via "Other" (e.g. "Duroc × Landrace").
const OTHER_BREED = 'Other'
const BREEDS = [
  'Landrace',
  'Large White / Yorkshire',
  'Duroc',
  'Pietrain',
  'Hampshire',
  'Berkshire',
  'Philippine Native Pig',
  OTHER_BREED,
]
const STANDARD_GESTATION_DAYS = 114

type Mode = 'single' | 'multiple'

interface SowRegistrationFormProps {
  /** Called after every successful registration (single mode, or each save
   *  in multiple mode) so the caller can keep its own sow list in sync. */
  onSaved: (sow: Sow) => void
  /** Called once the flow is finished — single mode's submit, or clicking
   *  "Done" in multiple mode — signaling the caller to close the form. */
  onDone: () => void
}

export function SowRegistrationForm({ onSaved, onDone }: SowRegistrationFormProps) {
  const { t } = useLanguage()
  const [mode, setMode] = useState<Mode>('single')
  const [form, setForm] = useState<SowRegistrationInput>(EMPTY)
  const [otherBreedText, setOtherBreedText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [addedThisSession, setAddedThisSession] = useState<string[]>([])
  const breedId = useId()
  // Early warnings: a used ID and what's still needed, before Save.
  const takenIds = useTakenIds('sow')
  const typedId = form.tagId.trim()
  const idTaken =
    Boolean(typedId) &&
    (takenIds.has(typedId.toLowerCase()) || addedThisSession.some((n) => n.toLowerCase() === typedId.toLowerCase()))
  const missing = [
    ...(form.idType ? [] : [t('idTypeStillNeeded')]),
    ...(typedId || !form.idType ? [] : [t('sowIdLabel')]),
    ...(form.breed === OTHER_BREED && !otherBreedText.trim() ? [t('otherBreed')] : []),
  ]
  // What needs fixing — red on its field once Save is pressed (a used ID
  // is red right away).
  const check = useFormCheck()
  const problems = {
    idType: !form.idType && t('pickIdType'),
    tagId: form.idType && !typedId ? t('sowIdRequired') : idTaken && t('idAlreadyUsed', { id: typedId }),
    otherBreed: form.breed === OTHER_BREED && !otherBreedText.trim() && t('pleaseEnterBreed'),
  }

  function update<K extends keyof SowRegistrationInput>(
    key: K,
    value: SowRegistrationInput[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function switchMode(next: Mode) {
    setMode(next)
    if (next === 'single') setAddedThisSession([])
  }

  // Register Multiple: the next one is usually marked the same way.
  function resetFields() {
    setForm((prev) => ({ ...EMPTY, idType: prev.idType }))
    setOtherBreedText('')
    check.reset()
  }

  /** Validates and creates one sow. Returns it on success, `null` on failure
   *  (a toast has already been shown). */
  async function create(): Promise<Sow | null> {
    // A used ID includes ones added earlier this session (the backend also
    // rejects duplicates with a 409 + the same message).
    if (!check.passes(Object.values(problems))) return null
    const tagId = form.tagId.trim()
    // "Other" saves the typed text as the actual breed — never the literal
    // word "Other".
    const breed = form.breed === OTHER_BREED ? otherBreedText.trim() : form.breed

    setSubmitting(true)
    try {
      const sow = await sowApi.create({
        ...form,
        tagId,
        breed,
        // Looks only go with a name.
        looks: form.idType === 'name' ? (form.looks ?? '').trim() : '',
        pen: (form.pen ?? '').trim(),
      })
      return sow
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotRegisterSow'),
      )
      return null
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSingleSubmit(event: FormEvent) {
    event.preventDefault()
    const sow = await create()
    if (!sow) return
    onSaved(sow)
    toast.success(t('sowAddedSuccess'))
    onDone()
  }

  async function handleSaveAndAddAnother(event: FormEvent) {
    event.preventDefault()
    const sow = await create()
    if (!sow) return
    onSaved(sow)
    setAddedThisSession((prev) => [...prev, sow.tagId])
    resetFields()
    toast.success(t('registeredAddNext', { name: sow.tagId, type: t('sow').toLowerCase() }))
  }

  function handleDone() {
    if (addedThisSession.length > 0) {
      toast.success(
        t('multipleRegisteredSuccess', {
          count: addedThisSession.length,
          type: addedThisSession.length > 1 ? t('sows').toLowerCase() : t('sow').toLowerCase(),
        }),
      )
    }
    onDone()
  }

  return (
    <>
      {/* Register mode toggle */}
      <div className="px-6 pt-5">
        <div className="flex overflow-hidden rounded-xl border border-neutral-200">
          <button
            type="button"
            aria-pressed={mode === 'single'}
            onClick={() => switchMode('single')}
            className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
              mode === 'single'
                ? 'bg-emerald-600 text-white'
                : 'bg-white text-neutral-600 hover:bg-neutral-50'
            }`}
          >
            {t('registerSingle')}
          </button>
          <button
            type="button"
            aria-pressed={mode === 'multiple'}
            onClick={() => switchMode('multiple')}
            className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
              mode === 'multiple'
                ? 'bg-emerald-600 text-white'
                : 'bg-white text-neutral-600 hover:bg-neutral-50'
            }`}
          >
            {t('registerMultiple')}
          </button>
        </div>
      </div>

      <form
        onSubmit={mode === 'single' ? handleSingleSubmit : handleSaveAndAddAnother}
        className="space-y-4 p-6"
        noValidate
      >
        {mode === 'multiple' && addedThisSession.length > 0 && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
            <p className="mb-2 text-xs font-semibold text-emerald-700">
              {t('registeredThisSession')} ({addedThisSession.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {addedThisSession.map((name, i) => (
                <span
                  key={`${name}-${i}`}
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-white px-2.5 py-1 text-xs text-emerald-700"
                >
                  ✓ {name}
                </span>
              ))}
            </div>
          </div>
        )}

        <IdentificationFields
          kind="sow"
          idType={form.idType ?? null}
          onIdType={(type) => update('idType', type)}
          idValue={form.tagId}
          onIdValue={(value) => update('tagId', value)}
          idError={idTaken ? t('idAlreadyUsed', { id: typedId }) : check.show(problems.tagId)}
          idTypeError={check.show(problems.idType)}
          looks={form.looks ?? ''}
          onLooks={(value) => update('looks', value)}
          pen={form.pen ?? ''}
          onPen={(value) => update('pen', value)}
        />

        <div>
          <label
            htmlFor={breedId}
            className="mb-1.5 block text-sm font-medium text-neutral-700"
          >
            {t('breed')}
          </label>
          <select
            id={breedId}
            required
            value={form.breed}
            onChange={(e) => update('breed', e.target.value)}
            className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            {BREEDS.map((breed) => (
              <option key={breed} value={breed}>
                {breed}
              </option>
            ))}
          </select>
        </div>

        {form.breed === OTHER_BREED && (
          <TextField
            label={t('otherBreed')}
            required
            value={otherBreedText}
            onChange={(e) => setOtherBreedText(e.target.value)}
            placeholder={t('enterBreedName')}
            error={check.show(problems.otherBreed)}
          />
        )}

        <TextField
          label={
            <>
              {t('weightKg')}{' '}
              <span className="font-normal text-neutral-500">({t('optional')})</span>
            </>
          }
          type="number"
          step="0.1"
          value={form.weight}
          onChange={(e) => update('weight', e.target.value)}
          placeholder="150"
        />

        <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-neutral-700">
              {t('standardGestation')}
            </span>
            <span className="text-sm text-neutral-500">
              {t('daysLeftShort', { n: STANDARD_GESTATION_DAYS })}
            </span>
          </div>
        </div>

        <TextArea
          label={`${t('notes')} (${t('optional')})`}
          rows={3}
          value={form.notes}
          onChange={(e) => update('notes', e.target.value)}
          placeholder={t('notesPlaceholder')}
        />

        <ModalFooter>
          <StillNeeded items={missing} tried={check.tried} />
          {mode === 'single' ? (
            <Button type="submit" loading={submitting} fullWidth size="lg">
              {t('addSow')}
            </Button>
          ) : (
            <div className="flex gap-3">
              <Button type="submit" loading={submitting} fullWidth size="lg">
                {t('saveAndAddAnother')}
              </Button>
              <Button
                type="button"
                variant="outline"
                fullWidth
                size="lg"
                disabled={submitting}
                onClick={handleDone}
              >
                {t('done')}
              </Button>
            </div>
          )}
        </ModalFooter>
      </form>
    </>
  )
}
