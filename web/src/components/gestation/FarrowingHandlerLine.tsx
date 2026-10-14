import { useState } from 'react'
import { User } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '../../hooks/useLanguage'
import { breedingApi } from '../../lib/api/breedings'
import type { Breeding, Caretaker } from '../../lib/types'
import { CaretakerBadge } from './CaretakerBadge'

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
    // White = yours; green = handed to her caretaker (same green as her badge).
    <div
      data-testid={`farrowing-who-${breeding.id}`}
      data-given={on ? 'caretaker' : 'me'}
      className={`rounded-xl border px-3 py-2 ${on ? 'border-emerald-300 bg-emerald-50' : 'border-neutral-200 bg-white'}`}
    >
      <p className={`text-xs font-semibold ${on ? 'text-emerald-800' : 'text-neutral-600'}`}>{t('farrowingWhoTitle')}</p>
      <div className="mt-1 flex items-center gap-2">
        {on && <User aria-hidden="true" className="size-4 flex-shrink-0 text-emerald-700" />}
        <p
          data-testid={`farrowing-who-value-${breeding.id}`}
          className={`min-w-0 flex-1 text-sm font-semibold ${on ? 'text-emerald-800' : 'text-neutral-900'}`}
        >
          {on && caretaker ? caretaker.name : t('heatWhoNobody')}
          {!caretaker && (
            <span className="font-normal text-neutral-500">
              {' · '}
              {t('heatNoCaretakerNote')}
            </span>
          )}
        </p>
        {caretaker && (
          <button
            type="button"
            data-testid={`farrowing-switch-${breeding.id}`}
            disabled={saving}
            onClick={() => void toggle()}
            className={on ? 'flex-shrink-0 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 disabled:opacity-60' : 'flex flex-shrink-0 items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60'}
          >
            {on ? t('farrowingTakeBack') : t('farrowingGiveTo', { name: caretaker.name })}
          </button>
        )}
      </div>
      {/* Always one note line — so every card's box is the same height. */}
      <p
        data-testid={`farrowing-who-note-${breeding.id}`}
        className={`mt-0.5 text-[11px] ${on ? 'text-emerald-700' : 'text-neutral-500'}`}
      >
        {on && caretaker ? t('farrowingGivenNote', { name: caretaker.name }) : t('farrowingMineNote')}
      </p>
    </div>
  )
}

/** On a gestation card: who looks after her (Assigned — set on the Caretaker
 *  page) and the switch for who can record THIS farrowing. */
export function FarrowingHandlerLine(props: FarrowingSwitchProps) {
  const assigned = props.caretakers.find((c) => c.id === props.assignedTo) ?? null
  return (
    <div data-testid={`farrowing-handler-${props.breeding.id}`} className="mt-2 space-y-2">
      <CaretakerBadge name={assigned?.name ?? null} />
      <div>
        <FarrowingSwitch {...props} />
      </div>
    </div>
  )
}
