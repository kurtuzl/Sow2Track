import { useState, type FormEvent } from 'react'
import { FileText, MapPin, Phone, X } from 'lucide-react'
import { toast } from 'sonner'
import { useFarm } from '../../hooks/useFarm'
import { useLanguage } from '../../hooks/useLanguage'
import { FieldError, StillNeeded } from '../ui/FormNotes'
import { FarmIcon } from '../icons/FarmIcon'
import { ScrollHint } from '../ui/ScrollHint'

interface Props {
  onClose: () => void
  onCreated?: (farmId: string) => void
}

const FIELD =
  'w-full rounded-xl border border-neutral-300 py-3 pl-10 pr-4 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500'

// Figma Make `modals/AddFarmModal.tsx` → `POST /api/farms`.
export function AddFarmModal({ onClose, onCreated }: Props) {
  const { createFarm } = useFarm()
  const { t } = useLanguage()
  const [form, setForm] = useState({
    name: '',
    location: '',
    contactNumber: '',
    description: '',
  })
  const [submitting, setSubmitting] = useState(false)
  // Saved with no name: red under it until one is typed.
  const [nameError, setNameError] = useState('')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const name = form.name.trim()
    if (!name) {
      setNameError(t('farmNameRequired'))
      return
    }
    setSubmitting(true)
    try {
      const farm = await createFarm({
        name,
        location: form.location.trim() || undefined,
        contactNumber: form.contactNumber.trim() || undefined,
        description: form.description.trim() || undefined,
      })
      toast.success(t('farmCreatedSuccess', { name: farm.name }))
      onCreated?.(farm.id)
      onClose()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotCreateFarm'),
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 anim-fade">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl anim-pop">
        {/* "↓ More below" while there is more (same as every window). */}
        <ScrollHint>
        <div className="flex items-center justify-between border-b border-neutral-200 bg-white px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-50">
              <FarmIcon className="size-5 text-emerald-600" />
            </div>
            <h2 className="text-xl font-semibold text-neutral-900">{t('addNewFarm')}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="rounded-full p-2 transition-colors hover:bg-neutral-100"
          >
            <X className="size-5 text-neutral-500" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-neutral-700">
              {t('farmNameLabel')} <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <FarmIcon className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => {
                  setForm({ ...form, name: e.target.value })
                  setNameError('')
                }}
                aria-invalid={nameError ? true : undefined}
                className={nameError ? FIELD.replace('border-neutral-300', 'border-red-400') : FIELD}
                placeholder="e.g. Main Farm"
              />
            </div>
            <FieldError error={nameError} />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-neutral-700">
              {t('locationLabel')}{' '}
              <span className="font-normal text-neutral-400">({t('optional')})</span>
            </label>
            <div className="relative">
              <MapPin className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className={FIELD}
                placeholder="e.g. Laguna, Philippines"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-neutral-700">
              {t('contactNumber')}{' '}
              <span className="font-normal text-neutral-400">({t('optional')})</span>
            </label>
            <div className="relative">
              <Phone className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={form.contactNumber}
                onChange={(e) =>
                  setForm({ ...form, contactNumber: e.target.value })
                }
                className={FIELD}
                placeholder="+63 912 345 6789"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-neutral-700">
              {t('descriptionLabel')}{' '}
              <span className="font-normal text-neutral-400">({t('optional')})</span>
            </label>
            <div className="relative">
              <FileText className="absolute left-3 top-3.5 size-4 text-neutral-400" />
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                className={`${FIELD} resize-none`}
                placeholder={t('briefDescriptionPlaceholder')}
              />
            </div>
          </div>

          <StillNeeded items={form.name.trim() ? [] : [t('farmNameLabel')]} tried={Boolean(nameError)} />
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-neutral-300 py-3.5 font-medium text-neutral-700 transition-colors hover:bg-neutral-50"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 rounded-xl bg-emerald-600 py-3.5 font-medium text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {t('createFarmButton')}
            </button>
          </div>
        </form>
        </ScrollHint>
      </div>
    </div>
  )
}
