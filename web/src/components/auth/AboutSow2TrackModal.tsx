import { useEffect, useRef, useState, type ComponentType, type SVGProps } from 'react'
import {
  BarChart3,
  Calendar,
  Check,
  CheckSquare,
  LayoutDashboard,
  PiggyBank,
  Syringe,
  User,
  Users,
  X,
  Zap,
} from 'lucide-react'
import { HealthIcon } from '../icons/HealthIcon'
import { FarmIcon } from '../icons/FarmIcon'
import { BrandMark } from '../BrandMark'
import { useLanguage } from '../../hooks/useLanguage'
import type { TranslationKey } from '../../lib/i18n/translations'

export type AboutTab = 'features' | 'roles' | 'howto'

interface AboutSow2TrackModalProps {
  /** The tab it opens on (it's mounted only while open). */
  openTab: AboutTab
  onClose: () => void
  /** "Get started" on the last How-to-use step. */
  onGetStarted: () => void
}

type Icon = ComponentType<SVGProps<SVGSVGElement>>

const TABS: { id: AboutTab; label: TranslationKey }[] = [
  { id: 'features', label: 'aboutTabFeatures' },
  { id: 'roles', label: 'aboutTabRoles' },
  { id: 'howto', label: 'aboutTabHowTo' },
]

// The sidebar's own pages, names and descriptions, grouped so the
// relationships read at a glance. All green, like the sidebar: blue, amber
// and pink stay reserved for the sow's lists.
const FEATURE_GROUPS: { name: TranslationKey; items: { icon: Icon; title: TranslationKey; text: TranslationKey; wide?: boolean }[] }[] = [
  {
    name: 'aboutGroupDaily',
    items: [
      { icon: LayoutDashboard, title: 'navDashboard', text: 'navDescDashboard' },
      { icon: CheckSquare, title: 'navTasks', text: 'navDescTasks' },
      { icon: Calendar, title: 'navCalendar', text: 'navDescCalendar' },
      { icon: Users, title: 'navCaretaker', text: 'navDescCaretaker' },
    ],
  },
  {
    name: 'aboutGroupCycle',
    items: [
      { icon: PiggyBank, title: 'navSowBoarManagement', text: 'navDescSowsBoars' },
      { icon: FarmIcon, title: 'navHome', text: 'navDescBreeding' },
    ],
  },
  {
    name: 'aboutGroupHealth',
    items: [
      { icon: HealthIcon, title: 'navSowCondition', text: 'navDescHealth' },
      { icon: Syringe, title: 'navCare', text: 'navDescCare' },
    ],
  },
  {
    name: 'aboutGroupResults',
    items: [{ icon: BarChart3, title: 'navAnalytics', text: 'aboutAnalyticsLong', wide: true }],
  },
]

type CaretakerCan = 'yes' | 'given' | 'no'
const ROLE_GROUPS: { label: TranslationKey; tone: string; rows: { what: TranslationKey; caretaker: CaretakerCan }[] }[] = [
  {
    label: 'aboutRolesBoth',
    tone: 'text-emerald-700',
    rows: [
      { what: 'aboutRoleSeeSows', caretaker: 'yes' },
      { what: 'aboutRoleChecks', caretaker: 'yes' },
    ],
  },
  {
    label: 'aboutRolesGiven',
    tone: 'text-amber-800',
    rows: [
      { what: 'aboutRoleFarrowing', caretaker: 'given' },
      { what: 'aboutRoleCareGiven', caretaker: 'given' },
      { what: 'aboutRoleTasks', caretaker: 'given' },
    ],
  },
  {
    label: 'aboutRolesOwner',
    tone: 'text-neutral-600',
    rows: [
      { what: 'aboutRoleRegister', caretaker: 'no' },
      { what: 'aboutRoleBreeding', caretaker: 'no' },
      { what: 'aboutRolePlanCare', caretaker: 'no' },
      { what: 'aboutRoleInvite', caretaker: 'no' },
    ],
  },
]

// The sow's lists, in the app's own colours.
const STAGES = {
  open: { label: 'aboutStageOpen', dot: 'bg-blue-600', pill: 'bg-blue-100 text-blue-800' },
  awaiting: { label: 'aboutStageAwaiting', dot: 'bg-amber-500', pill: 'bg-amber-100 text-amber-800' },
  gestation: { label: 'aboutStageGestation', dot: 'bg-emerald-600', pill: 'bg-emerald-100 text-emerald-800' },
  after: { label: 'aboutStageAfter', dot: 'bg-pink-500', pill: 'bg-pink-100 text-pink-800' },
} as const satisfies Record<string, { label: TranslationKey; dot: string; pill: string }>
type Stage = keyof typeof STAGES

const STEPS: { n: 1 | 2 | 3 | 4 | 5; stages: Stage[] }[] = [
  { n: 1, stages: ['open'] },
  { n: 2, stages: ['awaiting'] },
  { n: 3, stages: ['gestation'] },
  { n: 4, stages: ['gestation'] },
  { n: 5, stages: ['after', 'open'] },
]

const LEAVE_MS = 180
const CLOSE_MS = 220

/** "About Sow2Track" from the sign-in screens: what the app has, who does
 *  what, and how one sow's cycle runs — a fixed size, so switching tabs or
 *  steps never makes it jump. */
export function AboutSow2TrackModal({ openTab, onClose, onGetStarted }: AboutSow2TrackModalProps) {
  const { t } = useLanguage()
  const [tab, setTab] = useState<AboutTab>(openTab)
  const [tabTarget, setTabTarget] = useState<AboutTab>(openTab)
  const [tabLeaving, setTabLeaving] = useState(false)
  const [step, setStep] = useState(0)
  const [stepTarget, setStepTarget] = useState(0)
  const [stepLeaving, setStepLeaving] = useState(false)
  const [stepMoved, setStepMoved] = useState(false)
  const [closing, setClosing] = useState(false)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])

  const later = (fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms))
  }

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  function close(after?: () => void) {
    if (closing) return
    setClosing(true)
    later(() => {
      setClosing(false)
      onClose()
      after?.()
    }, CLOSE_MS)
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
    // close() only reads state through setters; re-binding on each render
    // would just churn the listener.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])


  function pickTab(id: AboutTab) {
    if (id === tabTarget || tabLeaving) return
    setTabTarget(id)
    setTabLeaving(true)
    later(() => {
      setTab(id)
      setTabLeaving(false)
    }, LEAVE_MS)
  }

  function goStep(i: number) {
    if (i < 0 || i >= STEPS.length || i === stepTarget || stepLeaving) return
    setStepMoved(true)
    setStepTarget(i)
    setStepLeaving(true)
    later(() => {
      setStep(i)
      setStepLeaving(false)
    }, LEAVE_MS)
  }

  const tabIndex = TABS.findIndex((x) => x.id === tabTarget)
  const tabAnim = tabLeaving ? 'auth-tab-out' : 'auth-tab-in'
  const current = STEPS[step]
  const lastStep = stepTarget === STEPS.length - 1
  const list = (key: TranslationKey) => t(key).split('|')

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-emerald-950/50 p-4 backdrop-blur-sm ${closing ? 'auth-fade-out' : 'auth-fade-in'}`}
      onClick={() => close()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-title"
        onClick={(event) => event.stopPropagation()}
        className={`flex h-[600px] max-h-[calc(100vh-2rem)] w-full max-w-[640px] flex-col overflow-hidden rounded-3xl bg-white shadow-2xl ${closing ? 'auth-pop-out' : 'auth-pop-in'}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 pt-5">
          <div className="flex items-center gap-3">
            <BrandMark size={40} rounded="xl" withWordmark={false} />
            <div>
              <h2 id="about-title" className="text-[17px] font-bold text-neutral-900">{t('aboutAppTitle')}</h2>
              <p className="text-[13px] text-neutral-600">{t('aboutSubtitle')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => close()}
            aria-label={t('close')}
            className="flex size-[38px] flex-shrink-0 items-center justify-center rounded-[10px] bg-neutral-100 text-neutral-600 transition-colors hover:bg-neutral-200 hover:text-neutral-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-500"
          >
            <X className="size-[18px]" />
          </button>
        </div>

        {/* Tabs — the white pill slides to the picked tab */}
        <div role="tablist" className="relative mx-6 mt-4 grid grid-cols-3 rounded-xl bg-neutral-100 p-1">
          <span
            aria-hidden="true"
            className="absolute bottom-1 left-1 top-1 w-[calc((100%-8px)/3)] rounded-[9px] bg-white shadow-sm transition-transform duration-[400ms] ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
            style={{ transform: `translateX(${tabIndex * 100}%)` }}
          />
          {TABS.map((x) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={x.id === tabTarget}
              onClick={() => pickTab(x.id)}
              className={`relative h-9 select-none rounded-[9px] text-sm font-semibold transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500 ${
                x.id === tabTarget ? 'text-neutral-900' : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {t(x.label)}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4 pt-5">
          {tab === 'features' && (
            <div className={`flex flex-col gap-3.5 ${tabAnim}`}>
              {FEATURE_GROUPS.map((group) => (
                <section key={group.name}>
                  <h3 className="mb-1.5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                    <span className="size-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
                    {t(group.name)}
                  </h3>
                  <div className="grid grid-cols-1 gap-x-4 gap-y-0.5 sm:grid-cols-2">
                    {group.items.map(({ icon: ItemIcon, title, text, wide }) => (
                      <div key={title} className={`flex items-center gap-2.5 py-1.5 ${wide ? 'sm:col-span-2' : ''}`}>
                        <span className="flex size-8 flex-shrink-0 items-center justify-center rounded-[9px] bg-emerald-50 text-emerald-600">
                          <ItemIcon className="size-[17px]" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-semibold text-neutral-900">{t(title)}</div>
                          <div className="text-[12.5px] text-neutral-600">{t(text)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          {tab === 'roles' && (
            <div className={`overflow-x-auto rounded-2xl border border-neutral-200 ${tabAnim}`}>
              <table className="w-full min-w-[460px] border-collapse text-[13px]">
                <thead>
                  <tr className="bg-neutral-50">
                    <th scope="col" className="border-b border-neutral-200 px-4 py-2 text-left text-[12.5px] font-semibold text-neutral-700">
                      {t('aboutWhatCanDo')}
                    </th>
                    <th scope="col" className="w-[110px] border-b border-neutral-200 px-2.5 py-2 text-center">
                      <span className="block text-[13.5px] font-bold text-neutral-900">{t('aboutOwner')}</span>
                      <span className="block text-[11.5px] font-medium text-neutral-600">{t('aboutOwnerSub')}</span>
                    </th>
                    <th scope="col" className="w-[130px] border-b border-neutral-200 px-2.5 py-2 text-center">
                      <span className="block text-[13.5px] font-bold text-neutral-900">{t('aboutCaretaker')}</span>
                      <span className="block text-[11.5px] font-medium text-neutral-600">{t('aboutCaretakerSub')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ROLE_GROUPS.flatMap((group) => [
                    <tr key={group.label}>
                      <th scope="rowgroup" colSpan={3} className={`px-4 pb-0.5 pt-2 text-left text-[10.5px] font-bold uppercase tracking-wider ${group.tone}`}>
                        {t(group.label)}
                      </th>
                    </tr>,
                    ...group.rows.map((row) => (
                      <tr key={row.what}>
                        <td className="border-b border-neutral-100 px-4 py-1.5 text-neutral-800">{t(row.what)}</td>
                        <td className="border-b border-neutral-100 px-2.5 py-1.5 text-center">
                          <Check className="mx-auto size-[18px] text-emerald-600" strokeWidth={2.6} aria-label={t('aboutYes')} />
                        </td>
                        <td className="border-b border-neutral-100 px-2.5 py-1.5 text-center">
                          {row.caretaker === 'yes' && (
                            <Check className="mx-auto size-[18px] text-emerald-600" strokeWidth={2.6} aria-label={t('aboutYes')} />
                          )}
                          {row.caretaker === 'given' && (
                            <span className="inline-block whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-[11.5px] font-semibold text-amber-900">
                              {t('aboutIfGiven')}
                            </span>
                          )}
                          {row.caretaker === 'no' && (
                            <span role="img" aria-label={t('aboutNo')} className="inline-block h-0.5 w-3 rounded bg-neutral-300 align-middle" />
                          )}
                        </td>
                      </tr>
                    )),
                  ])}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'howto' && (
            <div className={`flex flex-col gap-3 ${tabAnim}`}>
              {/* Step bar */}
              <ol className="grid grid-cols-5 gap-1">
                {STEPS.map((s, i) => (
                  <li key={s.n} className="relative">
                    {i > 0 && (
                      <span
                        aria-hidden="true"
                        className={`absolute right-[calc(50%+18px)] top-[15px] h-0.5 w-[calc(100%-32px)] rounded transition-colors duration-300 ${i <= stepTarget ? 'bg-emerald-300' : 'bg-neutral-200'}`}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => goStep(i)}
                      aria-current={i === stepTarget ? 'step' : undefined}
                      className="group relative flex w-full select-none flex-col items-center gap-1.5 px-0.5 pb-1 pt-0.5 focus:outline-none"
                    >
                      <span
                        className={`flex size-7 items-center justify-center rounded-full text-[13px] font-bold transition-all duration-300 group-focus-visible:ring-2 group-focus-visible:ring-emerald-500 group-focus-visible:ring-offset-2 ${
                          i === stepTarget
                            ? 'bg-emerald-600 text-white shadow-[0_0_0_4px_rgba(16,185,129,0.18)]'
                            : i < stepTarget
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-neutral-100 text-neutral-600'
                        }`}
                      >
                        {s.n}
                      </span>
                      <span className={`whitespace-nowrap text-center text-[11px] leading-tight ${i === stepTarget ? 'font-bold text-neutral-900' : 'font-medium text-neutral-600'}`}>
                        {t(`aboutStep${s.n}Short` as TranslationKey)}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>

              {/* The step — fixed height, so Back / Next never move */}
              <div
                className={`flex h-[226px] flex-col gap-2.5 overflow-hidden rounded-2xl border border-neutral-200 px-4 pb-3 pt-3.5 ${
                  stepLeaving ? 'auth-tab-out' : stepMoved ? 'auth-tab-in' : ''
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[15px] font-bold text-neutral-900">{t(`aboutStep${current.n}Title` as TranslationKey)}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STAGES[current.stages[0]].pill}`}>
                    {t(`aboutStep${current.n}When` as TranslationKey)}
                  </span>
                </div>
                <div className="grid min-h-0 flex-1 grid-cols-1 items-start gap-3.5 sm:grid-cols-2">
                  <div>
                    <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                      <User className="size-[13px]" aria-hidden="true" />
                      {t('aboutYouDo')}
                    </div>
                    <ul className="list-disc space-y-[3px] pl-[18px] text-[12.5px] leading-snug text-neutral-800">
                      {list(`aboutStep${current.n}You` as TranslationKey).map((item) => <li key={item}>{item}</li>)}
                    </ul>
                  </div>
                  <div className="rounded-[10px] bg-emerald-50/70 px-3 py-2.5">
                    <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                      <Zap className="size-[13px]" aria-hidden="true" />
                      {t('aboutAutomatic')}
                    </div>
                    <ul className="list-disc space-y-[3px] pl-[18px] text-[12.5px] leading-snug text-emerald-900">
                      {list(`aboutStep${current.n}Auto` as TranslationKey).map((item) => <li key={item}>{item}</li>)}
                    </ul>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-dashed border-neutral-200 pt-2.5 text-xs text-neutral-600">
                  <span>{t('aboutSowIn')}</span>
                  {current.stages.map((stage, i) => (
                    <span key={stage} className="inline-flex items-center gap-1.5">
                      {i > 0 && <span aria-hidden="true" className="text-neutral-400">→</span>}
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold ${STAGES[stage].pill}`}>
                        <span className={`size-[7px] rounded-full ${STAGES[stage].dot}`} aria-hidden="true" />
                        {t(STAGES[stage].label)}
                      </span>
                    </span>
                  ))}
                </div>
              </div>

              {/* Always visible */}
              <p className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-neutral-600">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <HealthIcon className="size-3.5 text-emerald-600" />
                  <strong className="font-semibold text-neutral-800">{t('aboutStripHealthTitle')}</strong> {t('aboutStripHealth')}
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Syringe className="size-3.5 text-emerald-600" aria-hidden="true" />
                  <strong className="font-semibold text-neutral-800">{t('aboutStripCareTitle')}</strong> {t('aboutStripCare')}
                </span>
              </p>

              {/* Back / Next */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => goStep(stepTarget - 1)}
                  disabled={stepTarget === 0}
                  className="h-9 rounded-[10px] bg-neutral-100 px-3.5 text-[13px] font-semibold text-neutral-800 transition-colors hover:bg-neutral-200 disabled:cursor-default disabled:text-neutral-400 disabled:hover:bg-neutral-100"
                >
                  ← {t('back')}
                </button>
                <span className="text-xs text-neutral-600">{t('aboutStepOf', { n: stepTarget + 1, total: STEPS.length })}</span>
                <button
                  type="button"
                  onClick={() => (lastStep ? close(onGetStarted) : goStep(stepTarget + 1))}
                  className="h-9 rounded-[10px] bg-emerald-600 px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-emerald-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
                >
                  {lastStep ? t('aboutGetStarted') : t('aboutNext')} →
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex-none border-t border-neutral-100 bg-neutral-50 px-6 py-3 text-center text-xs text-neutral-600">
          {t('aboutFooter')}
        </div>
      </div>
    </div>
  )
}
