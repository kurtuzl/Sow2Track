import { useLanguage } from '../../hooks/useLanguage'

export type RegisterWay = 'oneByOne' | 'inARow'

/** Register Multiple: one by one (names, notches, scattered tags) or ear
 *  tags in a row (001 to 100). Same as Mobile. */
export function RegisterWayPicker({ way, onWay }: { way: RegisterWay; onWay: (way: RegisterWay) => void }) {
  const { t } = useLanguage()
  const card = (value: RegisterWay, title: string, sub: string) => {
    const on = way === value
    return (
      <button
        type="button"
        aria-pressed={on}
        data-testid={`register-way-${value}`}
        onClick={() => onWay(value)}
        className={`flex-1 rounded-xl border px-3 py-2.5 text-left transition-colors ${
          on ? 'border-emerald-500 bg-emerald-50' : 'border-neutral-200 bg-white hover:bg-neutral-50'
        }`}
      >
        <span className={`block text-sm font-semibold ${on ? 'text-emerald-700' : 'text-neutral-800'}`}>{title}</span>
        <span className="block text-xs text-neutral-500">{sub}</span>
      </button>
    )
  }
  return (
    <div className="px-6 pt-3">
      <div className="flex gap-2">
        {card('oneByOne', t('regWayOneByOne'), t('regWayOneByOneSub'))}
        {card('inARow', t('regWayRow'), t('regWayRowSub'))}
      </div>
    </div>
  )
}
