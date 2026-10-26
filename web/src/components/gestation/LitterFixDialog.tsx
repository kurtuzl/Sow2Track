import { useState } from 'react'
import { toast } from 'sonner'
import type { Breeding } from '../../lib/types'
import { breedingApi, type LitterEndInput } from '../../lib/api/breedings'
import { formatDisplayDate } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { LitterEndWindow } from './LitterEndWindow'
import { litterEndSummaryKey } from '../../lib/litterEnd'

/** "Fix litter record" — like the farrowing fix: change what happened / the
 *  date (the same window, filled in), or remove it (her litter is open
 *  again and her Weaning plan comes back). */
export function LitterFixDialog({
  breeding,
  sowTag,
  onClose,
  onUpdated,
}: {
  breeding: Breeding
  sowTag: string
  onClose: () => void
  onUpdated: (breeding: Breeding) => void
}) {
  const { t, language } = useLanguage()
  const [choice, setChoice] = useState<'change' | 'remove'>('change')
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const date = formatDisplayDate(breeding.weanedOn!, language)
  const what = t(litterEndSummaryKey(breeding.litterEndReason), { date })

  async function save(input: LitterEndInput) {
    setBusy(true)
    try {
      const updated = await breedingApi.wean(breeding.id, input)
      toast.success(t('litterEndRecorded'))
      onUpdated(updated)
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotRecordWeaning'))
      return false
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    try {
      const updated = await breedingApi.clearWean(breeding.id)
      toast.success(t('litterFixRemoved'))
      onUpdated(updated)
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotRecordWeaning'))
    } finally {
      setBusy(false)
    }
  }

  if (editing)
    return (
      <LitterEndWindow
        initial
        breeding={breeding}
        sowTag={sowTag}
        busy={busy}
        onClose={onClose}
        onSave={save}
      />
    )

  const option = (value: 'change' | 'remove', label: string, hint: string) => {
    const on = choice === value
    return (
      <label
        className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition-colors ${
          on ? 'border-emerald-500 bg-emerald-50 font-semibold text-emerald-900' : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'
        }`}
      >
        <input
          type="radio"
          name={`litter-fix-${breeding.id}`}
          checked={on}
          onChange={() => setChoice(value)}
          data-testid={`litter-fix-${value}`}
          className="mt-0.5 size-4 accent-emerald-600"
        />
        <span>
          {label}
          <span className="block text-xs font-normal text-neutral-500">{hint}</span>
        </span>
      </label>
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t('litterFixTitle')}
      description={t('afBornAlive', { n: breeding.bornAlive ?? 0, date: formatDisplayDate(breeding.farrowingDate!, language) })}
    >
      <div className="space-y-3 p-6">
        <p className="rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-sm text-neutral-700">
          {t('litterFixSaved', { what })}
        </p>
        {option('change', t('litterFixChange'), t('litterFixChangeHint'))}
        {option('remove', t('litterFixRemove'), t('litterFixRemoveHint'))}
        <ModalFooter>
          <Button
            fullWidth
            size="lg"
            loading={busy}
            data-testid="litter-fix-continue"
            onClick={() => (choice === 'change' ? setEditing(true) : void remove())}
          >
            {t('litterFixContinue')}
          </Button>
        </ModalFooter>
      </div>
    </Modal>
  )
}
