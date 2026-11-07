import { useState, type ComponentType, type SVGProps } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Bell, CheckSquare, PiggyBank, Syringe, Users } from 'lucide-react'
import { GreenLeaves } from '../../components/GreenDecor'
import { FarmIcon } from '../../components/icons/FarmIcon'
import { HealthIcon } from '../../components/icons/HealthIcon'
import { useLanguage } from '../../hooks/useLanguage'
import type { TranslationKey } from '../../lib/i18n/translations'
import { markTourSeen } from '../../lib/api/users'

type Icon = ComponentType<SVGProps<SVGSVGElement>>
type Tile = { icon: Icon; title: TranslationKey; text: TranslationKey }

const GROUPS: { name: TranslationKey; blue: boolean; tiles: Tile[] }[] = [
  {
    name: 'wcOwnerGroupSows',
    blue: false,
    tiles: [
      { icon: PiggyBank, title: 'navSowBoarManagement', text: 'wcWebSowsBoars' },
      { icon: FarmIcon, title: 'navHome', text: 'wcWebBreeding' },
      { icon: HealthIcon, title: 'navSowCondition', text: 'wcWebHealth' },
    ],
  },
  {
    name: 'wcOwnerGroupWork',
    blue: true,
    tiles: [
      { icon: Syringe, title: 'navCare', text: 'wcWebCare' },
      { icon: CheckSquare, title: 'navTasks', text: 'wcWebTasks' },
      { icon: Users, title: 'ctStatCaretakers', text: 'wcWebTeam' },
    ],
  },
]

/** Right after creating an account: "Your farm is ready" on the green — what
 *  an owner can do in the app. Continue opens the Dashboard, where the guided
 *  tour starts by itself (TourHost); Skip the tour opens it without. Same as
 *  the phone. */
export function FarmReadyPage() {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const state = (useLocation().state ?? {}) as { name?: string; farm?: string }
  const name = state.name ?? ''
  const [skipping, setSkipping] = useState(false)

  /** Skip the tour: remember it (so it doesn't open by itself), then the Dashboard. */
  async function skipTour() {
    setSkipping(true)
    try {
      await markTourSeen('web')
    } catch {
      // It may show once on the Dashboard; it can be skipped there too.
    }
    navigate('/dashboard', { replace: true })
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[radial-gradient(130%_90%_at_50%_20%,#12a87d_0%,#047857_50%,#053d2f_100%)] text-white">
      <GreenLeaves />
      <div className="relative mx-auto grid min-h-screen max-w-[900px] items-center gap-8 px-5 py-10 md:px-[44px] md:py-[34px] md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.25fr)] md:gap-10">
        <div className="text-center">
          {/* The ring draws itself, the check pops in, two soft rings ripple out. */}
          <div className="relative mx-auto mb-3.5 size-[88px]">
            <span aria-hidden="true" className="ready-halo absolute inset-0 rounded-full border-[1.5px] border-white/60" />
            <span aria-hidden="true" className="ready-halo ready-halo-2 absolute inset-0 rounded-full border-[1.5px] border-white/60" />
            <svg viewBox="0 0 70 70" className="absolute inset-0" aria-hidden="true">
              <circle cx="35" cy="35" r="32" fill="none" strokeWidth="3" className="stroke-white/20" />
              <circle cx="35" cy="35" r="32" fill="none" strokeWidth="3" strokeLinecap="round" className="ready-arc stroke-white" />
            </svg>
            <span className="ready-dot absolute inset-[13px] grid place-items-center rounded-full bg-white shadow-[0_10px_24px_-10px_rgba(0,0,0,0.4)]">
              <svg viewBox="0 0 24 24" className="size-[30px]" aria-hidden="true">
                <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#047857" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="ready-check" />
              </svg>
            </span>
          </div>
          <h1 className="ready-rise text-[26px] font-bold tracking-tight [animation-delay:.35s]">
            {name ? t('wcReadyTitle', { name }) : t('wcReadyTitleNoName')}
          </h1>
          <p className="ready-rise mt-1 text-sm text-white/85 [animation-delay:.45s]">{t('wcNextTour')}</p>
          <div className="ready-rise mt-[18px] flex items-center gap-[11px] rounded-2xl border border-white/[0.28] bg-white/[0.14] px-3 py-[11px] text-left [animation-delay:.6s]">
            <span className="grid size-10 flex-shrink-0 place-items-center rounded-xl bg-white text-emerald-600 shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
              <FarmIcon className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13.5px] font-bold">{state.farm || t('wcYourFarm')}</div>
              <div className="text-[11px] text-white/[0.82]">{t('wcCreatedToday')}</div>
            </div>
            <span className="rounded-full bg-white/95 px-[9px] py-[3px] text-[10.5px] font-bold text-emerald-700">{t('roleOwnerWord')}</span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/dashboard', { replace: true })}
            className="ready-rise mt-4 inline-flex h-[46px] w-full items-center justify-center gap-[7px] rounded-xl bg-white text-[14px] font-semibold text-emerald-700 shadow-[0_12px_28px_-14px_rgba(0,0,0,0.5)] transition-colors hover:bg-emerald-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white [animation-delay:.85s]"
          >
            {t('wcContinue')} →
          </button>
          {/* Continue opens the Dashboard with the tour on it; Skip opens it without. */}
          <div className="ready-rise mt-3 [animation-delay:.95s]">
            <button
              type="button"
              disabled={skipping}
              onClick={() => void skipTour()}
              className="text-[14px] font-semibold text-white hover:text-emerald-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-70"
            >
              {t('wcSkipTour')}
            </button>
            <p className="mt-0.5 text-[12px] text-emerald-200">{t('wcFindLater')}</p>
          </div>
        </div>

        {/* What an owner can do: two groups of three tiles, then the bell. */}
        <div className="ready-rise overflow-hidden rounded-[20px] bg-[#f1faf5] text-neutral-900 shadow-[0_28px_56px_-28px_rgba(2,44,34,0.6)] [animation-delay:.7s]">
          <div className="space-y-3 p-3.5">
            {GROUPS.map((group) => (
              <section key={group.name}>
                <h2
                  className={`mb-1.5 flex items-center gap-1.5 px-0.5 text-[11px] font-bold uppercase tracking-wider ${group.blue ? 'text-blue-700' : 'text-emerald-700'}`}
                >
                  <span
                    aria-hidden="true"
                    className={`size-[7px] rounded-full ${group.blue ? 'bg-blue-500 shadow-[0_0_0_3px_#dbeafe]' : 'bg-emerald-500 shadow-[0_0_0_3px_#d1fae5]'}`}
                  />
                  {t(group.name)}
                </h2>
                <div className="grid grid-cols-3 gap-2">
                  {group.tiles.map(({ icon: TileIcon, title, text }) => (
                    <div
                      key={title}
                      className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border bg-white px-2.5 pb-3 pt-3.5 text-center shadow-[0_2px_6px_-3px_rgba(4,120,87,0.18)] ${group.blue ? 'border-blue-200' : 'border-emerald-200'}`}
                    >
                      <span
                        className={`grid size-7 place-items-center rounded-[9px] ${group.blue ? 'bg-blue-50 text-blue-600' : 'bg-emerald-50 text-emerald-600'}`}
                      >
                        <TileIcon className="size-4" aria-hidden="true" />
                      </span>
                      <b className="text-[12.5px] font-bold leading-tight text-neutral-900">{t(title)}</b>
                      <span className="text-[10.5px] leading-[1.35] text-neutral-600">{t(text)}</span>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
          <p className="flex items-center gap-2 border-t border-emerald-100 bg-emerald-50 px-3.5 py-[11px] text-[12px] font-medium text-emerald-700">
            <span className="grid size-[26px] flex-shrink-0 place-items-center rounded-full bg-emerald-600 text-white">
              <Bell className="size-3.5" aria-hidden="true" />
            </span>
            {t('wcOwnerBell')}
          </p>
        </div>
      </div>
    </div>
  )
}
