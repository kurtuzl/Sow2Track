import { useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button'
import { TextArea } from '../../components/ui/TextArea'
import { TextField } from '../../components/ui/TextField'
import { boarApi } from '../../lib/api/boars'
import { getTodayString } from '../../lib/dates'
import type { Boar, BoarRegistrationInput } from '../../lib/types'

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
  const [mode, setMode] = useState<Mode>('single')
  const [form, setForm] = useState<BoarRegistrationInput>(EMPTY)
  const [otherBreedText, setOtherBreedText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [addedThisSession, setAddedThisSession] = useState<string[]>([])
  const breedId = useId()

  function update<K extends keyof BoarRegistrationInput>(
    key: K,
    value: BoarRegistrationInput[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function switchMode(next: Mode) {
    setMode(next)
    if (next === 'single') setAddedThisSession([])
  }

  function resetFields() {
    setForm(EMPTY)
    setOtherBreedText('')
  }

  /** Validates and creates one boar. Returns it on success, `null` on failure
   *  (a toast has already been shown). */
  async function create(): Promise<Boar | null> {
    const boarNumber = form.boarNumber.trim()
    if (!boarNumber) {
      toast.error('Boar ID is required.')
      return null
    }
    if (form.weight !== '' && Number(form.weight) <= 0) {
      toast.error('Weight must be a positive number.')
      return null
    }

    // Instant check against IDs added earlier this session (the backend also
    // rejects duplicates with a 409 + the same message).
    if (
      addedThisSession.some((n) => n.toLowerCase() === boarNumber.toLowerCase())
    ) {
      toast.error('This Boar ID already exists. Please use a different ID.')
      return null
    }

    // "Other" saves the typed text as the actual breed — never the literal
    // word "Other".
    const breed = form.breed === OTHER_BREED ? otherBreedText.trim() : form.breed
    if (form.breed === OTHER_BREED && !breed) {
      toast.error('Please enter the breed.')
      return null
    }

    setSubmitting(true)
    try {
      const boar = await boarApi.create({
        ...form,
        boarNumber,
        breed,
        registrationDate: form.registrationDate || getTodayString(),
      })
      return boar
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not register the boar.',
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
    toast.success('Boar registered successfully')
    onDone()
  }

  async function handleSaveAndAddAnother(event: FormEvent) {
    event.preventDefault()
    const boar = await create()
    if (!boar) return
    onSaved(boar)
    setAddedThisSession((prev) => [...prev, boar.boarNumber])
    resetFields()
    toast.success(`${boar.boarNumber} registered! Add the next boar.`)
  }

  function handleDone() {
    if (addedThisSession.length > 0) {
      toast.success(
        `${addedThisSession.length} boar${addedThisSession.length > 1 ? 's' : ''} registered successfully`,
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
            Register Single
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
            Register Multiple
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
              Registered this session ({addedThisSession.length})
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

        <TextField
          label="Boar ID"
          required
          value={form.boarNumber}
          onChange={(e) => update('boarNumber', e.target.value)}
          placeholder="BR-001"
        />

        <div>
          <label
            htmlFor={breedId}
            className="mb-1.5 block text-sm font-medium text-neutral-700"
          >
            Breed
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
            label="Other Breed"
            required
            value={otherBreedText}
            onChange={(e) => setOtherBreedText(e.target.value)}
            placeholder="e.g. Duroc × Landrace"
          />
        )}

        <TextField
          label={
            <>
              Weight (kg){' '}
              <span className="font-normal text-neutral-500">(Optional)</span>
            </>
          }
          type="number"
          step="0.1"
          min="0.1"
          value={form.weight}
          onChange={(e) => update('weight', e.target.value)}
          placeholder="200"
        />

        <TextArea
          label="Notes (Optional)"
          rows={3}
          value={form.notes}
          onChange={(e) => update('notes', e.target.value)}
          placeholder="Any additional information..."
        />

        {mode === 'single' ? (
          <Button type="submit" loading={submitting} fullWidth size="lg">
            Register Boar
          </Button>
        ) : (
          <div className="flex gap-3">
            <Button type="submit" loading={submitting} fullWidth size="lg">
              Save &amp; Add Another
            </Button>
            <Button
              type="button"
              variant="outline"
              fullWidth
              size="lg"
              disabled={submitting}
              onClick={handleDone}
            >
              Done
            </Button>
          </div>
        )}
      </form>
    </>
  )
}
