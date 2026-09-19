import { useId, useMemo, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { breedingApi } from '../../lib/api/breedings'
import { formatDate } from '../../lib/dates'
import { DEFAULT_GESTATION_DAYS, expectedFarrowingDate } from '../../lib/gestation'
import { useLanguage } from '../../hooks/useLanguage'
import type { Boar, Breeding, Sow } from '../../lib/types'

const SELECT_CLASS =
  'block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500'

interface EditBreedingModalProps {
  breeding: Breeding
  /** All of the owner's boars — the picker lists non-archived ones plus the
   *  breeding's current boar (even if since archived). */
  boars: Boar[]
  /** All of the owner's sows — used to look up this breeding's sow for her
   *  own previously-recorded gestation length. */
  sows: Sow[]
  onClose: () => void
  onUpdated: (breeding: Breeding) => void
}

export function EditBreedingModal({
  breeding,
  boars,
  sows,
  onClose,
  onUpdated,
}: EditBreedingModalProps) {
  const { t } = useLanguage()
  const gestationSelectId = useId()
  const boarSelectId = useId()
  const [breedingDate, setBreedingDate] = useState(breeding.breedingDate)
  const [gestationDays, setGestationDays] = useState(breeding.gestationDays)
  const [boarId, setBoarId] = useState(breeding.boarId)
  const [notes, setNotes] = useState(breeding.notes)
  const [submitting, setSubmitting] = useState(false)

  const sow = sows.find((s) => s.id === breeding.sowId) ?? null

  // Always 114 (Standard) + this sow's own previous record if she has one —
  // plus, unconditionally, the breeding's existing value so an already-saved
  // custom gestationDays is never dropped from the menu or silently changed.
  const gestationOptions = useMemo(() => {
    const options = new Set<number>([DEFAULT_GESTATION_DAYS])
    if (sow?.previousGestationDays != null) {
      options.add(sow.previousGestationDays)
    }
    options.add(breeding.gestationDays)
    return Array.from(options).sort((a, b) => a - b)
  }, [sow, breeding.gestationDays])

  function gestationOptionLabel(day: number): string {
    if (sow?.previousGestationDays === day && day !== DEFAULT_GESTATION_DAYS) {
      return ` (${t('previousRecord')})`
    }
    if (day === DEFAULT_GESTATION_DAYS) return ` (${t('standard')})`
    if (day === breeding.gestationDays) return ` (${t('current')})`
    return ''
  }

  // Non-archived boars, plus the current boar if it isn't already in that set.
  const boarOptions = useMemo(() => {
    const options = boars.filter((b) => !b.archived)
    const current = boars.find((b) => b.id === breeding.boarId)
    if (current && current.archived) options.push(current)
    return options
  }, [boars, breeding.boarId])

  // A legacy free-text boarId that matches no boar record — keep it selectable so
  // an unrelated edit doesn't blank it.
  const unknownBoar =
    breeding.boarId && !boars.some((b) => b.id === breeding.boarId)
      ? breeding.boarId
      : ''

  const efdPreview =
    breedingDate && /^\d{4}-\d{2}-\d{2}$/.test(breedingDate)
      ? expectedFarrowingDate(breedingDate, gestationDays)
      : breeding.expectedFarrowingDate

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!boarId) {
      toast.error(t('selectBoarError'))
      return
    }

    setSubmitting(true)
    try {
      const updated = await breedingApi.update(breeding.id, {
        breedingDate,
        gestationDays,
        boarId,
        notes,
      })
      toast.success(t('breedingUpdatedMessage'))
      onUpdated(updated)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotUpdateBreeding'),
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={t('editBreedingTitle')}>
      <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
        <div>
          <span className="mb-1.5 block text-sm font-medium text-neutral-700">
            {t('sowLabel')}
          </span>
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-700">
            {breeding.sowNumber} - {breeding.breed || t('unknownBreed')}
          </div>
        </div>

        <DateField
          label={t('breedingDate')}
          required
          value={breedingDate}
          onChange={setBreedingDate}
        />

        <div>
          <label
            htmlFor={gestationSelectId}
            className="mb-1.5 block text-sm font-medium text-neutral-700"
          >
            {t('gestationDaysLabel')}
          </label>
          <select
            id={gestationSelectId}
            value={gestationDays}
            onChange={(e) => setGestationDays(Number(e.target.value))}
            className={SELECT_CLASS}
          >
            {gestationOptions.map((day) => (
              <option key={day} value={day}>
                {t('daysLeftShort', { n: day })}
                {gestationOptionLabel(day)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor={boarSelectId}
            className="mb-1.5 block text-sm font-medium text-neutral-700"
          >
            {t('selectBoar')}
          </label>
          <select
            id={boarSelectId}
            required
            value={boarId}
            onChange={(e) => setBoarId(e.target.value)}
            className={SELECT_CLASS}
          >
            <option value="">{t('chooseBoar')}</option>
            {boarOptions.map((boar) => (
              <option key={boar.id} value={boar.id}>
                {boar.boarNumber} — {boar.breed || t('unknownBreed')}
                {boar.archived ? ` ${t('archivedTag')}` : ''}
              </option>
            ))}
            {unknownBoar && (
              <option value={unknownBoar}>{unknownBoar}</option>
            )}
          </select>
        </div>

        <TextArea
          label={`${t('notes')} (${t('optional')})`}
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t('notesPlaceholder')}
        />

        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {t('expectedFarrowingDate')}{' '}
          <span className="font-semibold">{formatDate(efdPreview)}</span>
          <span className="text-emerald-600"> ({gestationDays} {t('daysAfterBreeding')})</span>
        </div>

        <Button type="submit" fullWidth size="lg" loading={submitting}>
          {t('updateBreeding')}
        </Button>
      </form>
    </Modal>
  )
}
