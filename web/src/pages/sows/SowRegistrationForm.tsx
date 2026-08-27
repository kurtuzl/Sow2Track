import { useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button'
import { TextArea } from '../../components/ui/TextArea'
import { TextField } from '../../components/ui/TextField'
import { sowApi } from '../../lib/api/sows'
import type { Sow, SowRegistrationInput } from '../../lib/types'

const EMPTY: SowRegistrationInput = {
  tagId: '',
  breed: 'Yorkshire',
  weight: '',
  notes: '',
}

const BREEDS = ['Yorkshire', 'Landrace']

interface SowRegistrationFormProps {
  onCreated: (sow: Sow) => void
}

export function SowRegistrationForm({ onCreated }: SowRegistrationFormProps) {
  const [form, setForm] = useState<SowRegistrationInput>(EMPTY)
  const [submitting, setSubmitting] = useState(false)
  const breedId = useId()

  function update<K extends keyof SowRegistrationInput>(
    key: K,
    value: SowRegistrationInput[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!form.tagId.trim()) {
      toast.error('Sow ID is required.')
      return
    }

    setSubmitting(true)
    try {
      const sow = await sowApi.create(form)
      toast.success('Sow added successfully')
      onCreated(sow)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not register the sow.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      {/* Register mode toggle — "Register Multiple" is a later slice. */}
      <div className="px-6 pt-5">
        <div className="flex overflow-hidden rounded-xl border border-neutral-200">
          <button
            type="button"
            aria-pressed="true"
            className="flex-1 bg-emerald-600 py-2.5 text-sm font-medium text-white"
          >
            Register Single
          </button>
          <button
            type="button"
            disabled
            aria-disabled="true"
            title="Coming in a later slice"
            className="flex-1 cursor-not-allowed bg-white py-2.5 text-sm font-medium text-neutral-600 opacity-40"
          >
            Register Multiple
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
        <TextField
          label="Sow ID"
          required
          value={form.tagId}
          onChange={(e) => update('tagId', e.target.value)}
          placeholder="SOW-001"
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

        <TextField
          label={
            <>
              Weight (kg){' '}
              <span className="font-normal text-neutral-500">(Optional)</span>
            </>
          }
          type="number"
          step="0.1"
          value={form.weight}
          onChange={(e) => update('weight', e.target.value)}
          placeholder="150"
        />

        <TextArea
          label="Notes (Optional)"
          rows={3}
          value={form.notes}
          onChange={(e) => update('notes', e.target.value)}
          placeholder="Any additional information..."
        />

        <Button type="submit" loading={submitting} fullWidth size="lg">
          Add Sow
        </Button>
      </form>
    </>
  )
}
