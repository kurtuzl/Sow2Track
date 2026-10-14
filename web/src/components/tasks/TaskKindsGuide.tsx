import type { ReactNode } from 'react'
import { Link, useInRouterContext } from 'react-router-dom'
import { Info } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import type { TranslationKey } from '../../lib/i18n/translations'

// Create Task makes plain tasks only ("Feed the sows", "Clean pen 3"). The
// other kinds are made where that work lives — this box points there, so the
// pages stay linked.
const KINDS: Array<{ what: TranslationKey; where: TranslationKey; to: string; state?: unknown }> = [
  { what: 'taskKindVax', where: 'navCare', to: '/care' },
  { what: 'taskKindHealth', where: 'navSowCondition', to: '/sow-condition' },
  { what: 'taskKindHeat', where: 'awaitingConfirmation', to: '/gestation', state: { view: 'awaiting' } },
  { what: 'taskKindFarrowing', where: 'navHome', to: '/gestation' },
]

export function TaskKindsGuide() {
  const { t } = useLanguage()
  const inRouter = useInRouterContext()
  const link = (to: string, state: unknown, children: ReactNode) =>
    inRouter ? (
      <Link to={to} state={state} className="font-semibold text-emerald-700 underline-offset-2 hover:underline">
        {children}
      </Link>
    ) : (
      <a href={to} className="font-semibold text-emerald-700 underline-offset-2 hover:underline">
        {children}
      </a>
    )
  return (
    <div data-testid="task-kinds-guide" className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs text-blue-900">
      <p className="mb-1.5 flex items-center gap-1.5 font-semibold">
        <Info className="size-3.5" />
        {t('taskKindsGuideTitle')}
      </p>
      <ul className="space-y-1">
        {KINDS.map((k) => (
          <li key={k.what}>
            {t(k.what)} → {link(k.to, k.state, t(k.where))}
          </li>
        ))}
      </ul>
    </div>
  )
}
