import { useState } from 'react'
import { User } from 'lucide-react'
import { toast } from 'sonner'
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

/** "Who will farrow her?" — You (default), unless you give it to her
 *  caretaker: then they get the farrowing reminders and can record it.
 *  "Take back" makes it yours again. With no caretaker it's just yours.
 *  Same look as "Who will check her for heat?". */
export function FarrowingSwitch({ breeding, assignedTo, caretakers, onChanged }: FarrowingSwitchProps) {
  const { t } = useLanguage()
  const [saving, setSaving] = useState(false)
  const caretaker = caretakers.find((c) => c.id === assignedTo && c.status === 'active') ?? null
  const on = Boolean(caretaker) && breeding.farrowingCaretakerId === caretaker!.id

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
    // One plain row on the card's list (no box): who farrows her, and one
    // small button. Her caretaker's name is green once it's given to her.
    <div
      data-testid={`farrowing-who-${breeding.id}`}
      data-given={on ? 'caretaker' : 'me'}
      className="flex items-center gap-2.5 px-1 py-2"
    >
      <User aria-hidden="true" className={`size-4 flex-shrink-0 ${on ? 'text-emerald-600' : 'text-neutral-400'}`} />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-neutral-500">{t('farrowingWhoLabel')}</p>
        <p
          data-testid={`farrowing-who-value-${breeding.id}`}
          className={`truncate text-sm font-semibold ${on ? 'text-emerald-700' : 'text-neutral-900'}`}
        >
          {on && caretaker ? t('heatWhoHer', { name: caretaker.name }) : t('heatWhoNobody')}
          {!caretaker && (
            <span className="font-normal text-neutral-500">
              {' · '}
              {t('heatNoCaretakerNote')}
            </span>
          )}
        </p>
      </div>
      {caretaker && (
        <button
          type="button"
          data-testid={`farrowing-switch-${breeding.id}`}
          disabled={saving}
          onClick={() => void toggle()}
          className={`flex-shrink-0 rounded-lg border bg-white px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-60 ${on ? 'border-neutral-200 text-neutral-600 hover:bg-neutral-50' : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'}`}
        >
          {on ? t('farrowingTakeBack') : t('farrowingGiveTo', { name: caretaker.name })}
        </button>
      )}
    </div>
  )
}

/** On a gestation card: who looks after her (Assigned — set on the Caretaker
 *  page) and the switch for who can record THIS farrowing. */
export function FarrowingHandlerLine(props: FarrowingSwitchProps) {
  return (
    <div data-testid={`farrowing-handler-${props.breeding.id}`}>
      <FarrowingSwitch {...props} />
    </div>
  )
}
