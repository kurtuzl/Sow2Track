import { useState } from 'react'
import { toast } from 'sonner'
import { User } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { breedingApi } from '../../lib/api/breedings'
import type { Breeding, Caretaker } from '../../lib/types'

interface FarrowingSwitchProps {
  breeding: Breeding
  /** Her assigned caretaker (null: not assigned). */
  assignedTo: string | null
  caretakers: Caretaker[]
  onChanged: () => void
}

/** "Kurtaker can record farrowing [switch]" — only her assigned caretaker can
 *  be allowed; with nobody assigned it says to assign her first (Caretaker
 *  page). OFF (default): only the Owner records it. */
export function FarrowingSwitch({ breeding, assignedTo, caretakers, onChanged }: FarrowingSwitchProps) {
  const { t } = useLanguage()
  const [saving, setSaving] = useState(false)
  const caretaker = caretakers.find((c) => c.id === assignedTo && c.status === 'active') ?? null
  if (!caretaker) {
    return <p className="text-xs text-neutral-500">{t('assignOnCaretakerPageHint')}</p>
  }
  const on = breeding.farrowingCaretakerId === caretaker.id

  async function toggle() {
    if (!caretaker) return
    setSaving(true)
    try {
      await breedingApi.setFarrowingHandler(breeding.id, on ? null : caretaker.id)
      toast.success(
        on
          ? t('farrowingTakenToast', { sow: breeding.sowNumber })
          : t('farrowingHandedToast', { name: caretaker.name, sow: breeding.sowNumber }),
      )
      onChanged()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateSow'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-neutral-700">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={t('canRecordFarrowingSwitch', { name: caretaker.name })}
        data-testid={`farrowing-switch-${breeding.id}`}
        disabled={saving}
        onClick={() => void toggle()}
        className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${
          on ? 'bg-emerald-600' : 'bg-neutral-300'
        }`}
      >
        <span
          className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : 'translate-x-0.5'}`}
        />
      </button>
      <span className={on ? 'font-medium text-emerald-800' : ''}>
        {t('canRecordFarrowingSwitch', { name: caretaker.name })}
      </span>
    </label>
  )
}

/** On a gestation card: who looks after her (Assigned — set on the Caretaker
 *  page) and the switch for who can record THIS farrowing. */
export function FarrowingHandlerLine(props: FarrowingSwitchProps) {
  const { t } = useLanguage()
  const assigned = props.caretakers.find((c) => c.id === props.assignedTo) ?? null
  return (
    <div data-testid={`farrowing-handler-${props.breeding.id}`} className="mt-2 space-y-2">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-neutral-100 px-2.5 py-1 text-xs font-medium text-neutral-600">
        <User className="size-3.5" />
        {assigned ? t('assignedChip', { name: assigned.name }) : t('notAssignedChip')}
      </span>
      <div>
        <FarrowingSwitch {...props} />
      </div>
    </div>
  )
}
