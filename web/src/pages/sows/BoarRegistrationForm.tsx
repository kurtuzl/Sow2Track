import { useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button'
import { TextArea } from '../../components/ui/TextArea'
import { TextField } from '../../components/ui/TextField'
import { boarApi } from '../../lib/api/boars'
import { getTodayString } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import type { Boar, BoarRegistrationInput } from '../../lib/types'
import { StillNeeded } from '../../components/ui/FormNotes'
import { ModalFooter } from '../../components/ui/Modal'
import { useTakenIds } from '../../hooks/useTakenIds'
import { IdentificationFields } from '../../components/sows/IdentificationFields'
import { useFormCheck } from '../../hooks/useFormCheck'
import { RotateCcw } from 'lucide-react'
import { RegisterWayPicker, type RegisterWay } from '../../components/sows/RegisterWayPicker'
import { RegisterInARow } from '../../components/sows/RegisterInARow'
import { nextFreeId } from '../../lib/nextId'
import { MenuSelect } from '../../components/ui/MenuSelect'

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

const EMPTY: BoarRegistrationInput = {
  boarNumber: '',
  idType: null,
  looks: '',
  pen: '',
  breed: 'Landrace',
  weight: '',
  notes: '',
  registrationDate: '',
}

type Mode = 'single' | 'multiple'

interface BoarRegistrationFormProps {
  /** Called after every successful registration (single mode, or each save
   *  in multiple mode) so the caller can keep its own boar list in sync. */
  onSaved: (boar: Boar) => void
  /** Called once the flow is finished — single mode's submit, or clicking
   *  "Done" in multiple mode — signaling the caller to close the form. */
  onDone: () => void
}

// Mirrors `SowRegistrationForm` — the Figma Make `AddBoarModal`, both modes.
export function BoarRegistrationForm({ onSaved, onDone }: BoarRegistrationFormProps) {
  const { t } = useLanguage()
  const [mode, setMode] = useState<Mode>('single')
  const [form, setForm] = useState<BoarRegistrationInput>(EMPTY)
  const [otherBreedText, setOtherBreedText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [addedThisSession, setAddedThisSession] = useState<string[]>([])
  // Register Multiple: one by one or ear tags in a row; the last one saved
  // one by one (its breed and pen stay; the next number is suggested).
  const [way, setWay] = useState<RegisterWay>('oneByOne')
  const [lastSaved, setLastSaved] = useState<{ id: string; what: string } | null>(null)
  const breedId = useId()
  // Early warnings: a used ID, a bad weight, and what's still needed.
  const takenIds = useTakenIds('boar')
  const typedId = form.boarNumber.trim()
  const idTaken =
    Boolean(typedId) &&
    (takenIds.has(typedId.toLowerCase()) || addedThisSession.some((n) => n.toLowerCase() === typedId.toLowerCase()))
  const isTaken = (lower: string) => takenIds.has(lower) || addedThisSession.some((n) => n.toLowerCase() === lower)
  // The next number after the last one saved (used ones skipped) — with a
  // note while the box still holds it. Names: none.
  const suggestion = mode === 'multiple' && lastSaved && form.idType !== 'name' ? nextFreeId(lastSaved.id, isTaken) : null
  const suggested = Boolean(suggestion?.id) && typedId === suggestion?.id
  const weightBad = form.weight !== '' && Number(form.weight) <= 0
  const missing = [
    ...(form.idType ? [] : [t('idTypeStillNeeded')]),
    ...(typedId || !form.idType ? [] : [t('boarIdLabel')]),
    ...(form.breed === OTHER_BREED && !otherBreedText.trim() ? [t('otherBreed')] : []),
  ]
  // What needs fixing — red on its field once Save is pressed (a used ID
  // is red right away).
  const check = useFormCheck()
  const problems = {
    idType: !form.idType && t('pickIdType'),
    boarNumber: form.idType && !typedId ? t('boarIdRequired') : idTaken && t('idAlreadyUsed', { id: typedId }),
    otherBreed: form.breed === OTHER_BREED && !otherBreedText.trim() && t('pleaseEnterBreed'),
    weight: weightBad && t('weightPositive'),
  }

  function update<K extends keyof BoarRegistrationInput>(
    key: K,
    value: BoarRegistrationInput[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function switchMode(next: Mode) {
    setMode(next)
    if (next === 'single') {
      setAddedThisSession([])
      setLastSaved(null)
    }
  }

  // Register Multiple: the next one is usually marked the same way and has
  // the same breed and pen — only the number is new (suggested: the next
  // free one). Weight, looks and notes clear.
  function resetFields(savedId: string) {
    const lower = savedId.toLowerCase()
    const used = (x: string) => x === lower || isTaken(x)
    setLastSaved({
      id: savedId,
      what: [form.breed === OTHER_BREED ? otherBreedText.trim() : form.breed, (form.pen ?? '').trim()].filter(Boolean).join(' · '),
    })
    setForm((prev) => ({
      ...EMPTY,
      idType: prev.idType,
      breed: prev.breed,
      pen: prev.pen,
      boarNumber: prev.idType === 'name' ? '' : nextFreeId(savedId, used).id,
    }))
    check.reset()
  }

  /** Validates and creates one boar. Returns it on success, `null` on failure
   *  (a toast has already been shown). */
  async function create(): Promise<Boar | null> {
    // A used ID includes ones added earlier this session (the backend also
    // rejects duplicates with a 409 + the same message).
    if (!check.passes(Object.values(problems))) return null
    const boarNumber = form.boarNumber.trim()
    // "Other" saves the typed text as the actual breed — never the literal
    // word "Other".
    const breed = form.breed === OTHER_BREED ? otherBreedText.trim() : form.breed

    setSubmitting(true)
    try {
      const boar = await boarApi.create({
        ...form,
        boarNumber,
        breed,
        // Looks only go with a name.
        looks: form.idType === 'name' ? (form.looks ?? '').trim() : '',
        pen: (form.pen ?? '').trim(),
        registrationDate: form.registrationDate || getTodayString(),
      })
      return boar
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotRegisterBoar'),
      )
      return null
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSingleSubmit(event: FormEvent) {
    event.preventDefault()
    const boar = await create()
    if (!boar) return
    onSaved(boar)
    toast.success(t('boarRegisteredSuccess'))
    onDone()
  }

  async function handleSaveAndAddAnother(event: FormEvent) {
    event.preventDefault()
    const boar = await create()
    if (!boar) return
    onSaved(boar)
    setAddedThisSession((prev) => [...prev, boar.boarNumber])
    resetFields(boar.boarNumber)
    toast.success(
      t('registeredAddNext', { name: boar.boarNumber, type: t('boar').toLowerCase() }),
    )
  }

  function handleDone() {
    if (addedThisSession.length > 0) {
      toast.success(
        t('multipleRegisteredSuccess', {
          count: addedThisSession.length,
          type:
            addedThisSession.length > 1 ? t('boars').toLowerCase() : t('boar').toLowerCase(),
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

      {mode === 'multiple' && <RegisterWayPicker way={way} onWay={setWay} />}

      {mode === 'multiple' && way === 'inARow' ? (
        <RegisterInARow
          kind="boar"
          breeds={BREEDS}
          otherBreed={OTHER_BREED}
          onSaved={(animal) => onSaved(animal as Boar)}
          onDone={onDone}
        />
      ) : (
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

        {/* One by one: what's kept from the last one. */}
        {mode === 'multiple' && lastSaved && (
          <div
            data-testid="register-kept"
            className="flex items-start gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-600"
          >
            <RotateCcw className="mt-px size-3.5 flex-shrink-0 text-neutral-400" aria-hidden="true" />
            <span>
              <span className="font-semibold text-neutral-800">{t('regKept', { prev: lastSaved.id, what: lastSaved.what })}</span>
              <br />
              {t('regKeptNote')}
            </span>
          </div>
        )}

        <IdentificationFields
          idHint={
            suggested && suggestion && lastSaved ? (
              <span data-testid="register-next-hint" className="text-emerald-700">
                {suggestion.skipped.length
                  ? t('regNextSkip', { used: suggestion.skipped.join(', '), id: suggestion.id })
                  : t('regNextHint', { prev: lastSaved.id })}
              </span>
            ) : undefined
          }
          kind="boar"
          idType={form.idType ?? null}
          onIdType={(type) => update('idType', type)}
          idValue={form.boarNumber}
          onIdValue={(value) => update('boarNumber', value)}
          idError={idTaken ? t('idAlreadyUsed', { id: typedId }) : check.show(problems.boarNumber)}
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
          <MenuSelect
            id={breedId}
            size="field"
            value={form.breed}
            onChange={(v) => update('breed', v)}
            options={BREEDS.map((b) => ({ value: b, label: b }))}
          />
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
          min="0.1"
          value={form.weight}
          onChange={(e) => update('weight', e.target.value)}
          placeholder="200"
          error={check.show(problems.weight)}
        />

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
              {t('add')} {t('boar')}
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
      )}
    </>
  )
}
