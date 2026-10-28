import { useEffect, useRef, useState, type ComponentType, type SVGProps } from 'react'
import { Bell, Calendar, CheckSquare, ClipboardCheck, Hand, PiggyBank, Syringe, User, UserCheck, Users, X, Zap } from 'lucide-react'
import { HealthIcon } from '../icons/HealthIcon'
import { FarmIcon } from '../icons/FarmIcon'
import { BrandMark } from '../BrandMark'
import { useLanguage } from '../../hooks/useLanguage'
import type { TranslationKey } from '../../lib/i18n/translations'

export type AboutTab = 'features' | 'roles' | 'howto'
type Who = 'owner' | 'caretaker'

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

// What each role has in the app, grouped — the same as the phone's About.
type Feature = { icon: Icon; title: TranslationKey; text: TranslationKey }
const FEATURES: Record<Who, { name: TranslationKey; items: Feature[] }[]> = {
  owner: [
    {
      name: 'aboutGroupSows',
      items: [
        { icon: FarmIcon, title: 'navHome', text: 'aboutFeatBreeding' },
        { icon: PiggyBank, title: 'navSowBoarManagement', text: 'aboutFeatSowsBoars' },
      ],
    },
    {
      name: 'aboutGroupHealth',
      items: [
        { icon: HealthIcon, title: 'navSowCondition', text: 'aboutFeatHealth' },
        { icon: Syringe, title: 'navCare', text: 'aboutFeatCare' },
      ],
    },
    {
      name: 'aboutGroupDaily',
      items: [
        { icon: Calendar, title: 'navCalendar', text: 'aboutFeatCalendar' },
        { icon: CheckSquare, title: 'navTasks', text: 'aboutFeatTasks' },
        { icon: Users, title: 'navCaretaker', text: 'aboutFeatTeam' },
      ],
    },
  ],
  caretaker: [
    {
      name: 'aboutGroupSows',
      items: [
        { icon: FarmIcon, title: 'navHome', text: 'aboutFeatCtBreeding' },
        { icon: PiggyBank, title: 'aboutFeatCtSowsTitle', text: 'aboutFeatCtSows' },
      ],
    },
    {
      name: 'aboutGroupHealth',
      items: [
        { icon: HealthIcon, title: 'navSowCondition', text: 'aboutFeatHealth' },
        { icon: Syringe, title: 'navCare', text: 'aboutFeatCtCare' },
      ],
    },
    {
      name: 'aboutGroupDailyCt',
      items: [
        { icon: Calendar, title: 'navCalendar', text: 'aboutFeatCalendar' },
        { icon: CheckSquare, title: 'navTasks', text: 'aboutFeatCtTasks' },
      ],
    },
  ],
}

type CaretakerCan = 'yes' | 'given' | 'no'
const ROLE_GROUPS: { label: TranslationKey; dot: string; rows: { what: TranslationKey; caretaker: CaretakerCan }[] }[] = [
  {
    label: 'aboutRolesBoth',
    dot: 'bg-emerald-600',
    rows: [
      { what: 'aboutRoleSeeSows', caretaker: 'yes' },
      { what: 'aboutRoleChecks', caretaker: 'yes' },
    ],
  },
  {
    label: 'aboutRolesGiven',
    dot: 'bg-blue-500',
    rows: [
      { what: 'aboutRoleFarrowing', caretaker: 'given' },
      { what: 'aboutRoleWeaning', caretaker: 'given' },
      { what: 'aboutRoleCareGiven', caretaker: 'given' },
      { what: 'aboutRoleTasks', caretaker: 'given' },
    ],
  },
  {
    label: 'aboutRolesOwner',
    dot: 'bg-neutral-400',
    rows: [
      { what: 'aboutRoleRegister', caretaker: 'no' },
      { what: 'aboutRoleBreeding', caretaker: 'no' },
      { what: 'aboutRolePlanCare', caretaker: 'no' },
      { what: 'aboutRoleInvite', caretaker: 'no' },
    ],
  },
]

// The caretaker's guide: when this happens → what they do, and who can.
const CARETAKER_WHEN: { icon: Icon; when: TranslationKey; doIt: TranslationKey; anyone: boolean }[] = [
  { icon: ClipboardCheck, when: 'aboutCtHeatWhen', doIt: 'aboutCtHeatDo', anyone: true },
  { icon: HealthIcon, when: 'aboutCtHealthWhen', doIt: 'aboutCtHealthDo', anyone: true },
  { icon: Syringe, when: 'aboutCtCareWhen', doIt: 'aboutCtCareDo', anyone: false },
  { icon: FarmIcon, when: 'aboutCtFarrowWhen', doIt: 'aboutCtFarrowDo', anyone: false },
  { icon: Hand, when: 'aboutCtWeanWhen', doIt: 'aboutCtWeanDo', anyone: false },
  { icon: CheckSquare, when: 'aboutCtTaskWhen', doIt: 'aboutCtTaskDo', anyone: false },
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
 *  what, and how one sow's cycle runs — for the Owner or a Caretaker. The
 *  same as the phone's About sheet. */
export function AboutSow2TrackModal({ openTab, onClose, onGetStarted }: AboutSow2TrackModalProps) {
  const { t } = useLanguage()
  const [tab, setTab] = useState<AboutTab>(openTab)
  const [tabTarget, setTabTarget] = useState<AboutTab>(openTab)
  const [tabLeaving, setTabLeaving] = useState(false)
  const [who, setWho] = useState<Who>('owner')
  const [whoKey, setWhoKey] = useState(0)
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

  function pickWho(next: Who) {
    if (next === who) return
    setWho(next)
    setWhoKey((k) => k + 1)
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
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 ${closing ? 'auth-fade-out' : 'auth-fade-in'}`}
      onClick={() => close()}
    >
      {/* The mockup's About window: 420 px of content, 16 × 18 px padding. */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-title"
        onClick={(event) => event.stopPropagation()}
        className={`flex max-h-[calc(100vh-32px)] w-full max-w-[456px] flex-col overflow-hidden rounded-[22px] bg-white px-[18px] py-4 text-neutral-900 shadow-[0_30px_60px_-24px_rgba(0,0,0,0.45)] ${closing ? 'auth-pop-out' : 'auth-pop-in'}`}
      >
        {/* Header */}
        <div className="flex items-center gap-2.5">
          <BrandMark size={34} rounded="lg" withWordmark={false} />
          <div className="min-w-0 flex-1">
            <h2 id="about-title" className="text-[14px] font-bold leading-tight">{t('aboutAppTitle')}</h2>
            <p className="text-[11px] text-neutral-500">{t('aboutSubtitle')}</p>
          </div>
          <button
            type="button"
            onClick={() => close()}
            aria-label={t('close')}
            className="grid size-[30px] flex-shrink-0 place-items-center rounded-[10px] bg-neutral-100 text-neutral-600 transition-colors hover:bg-neutral-200 hover:text-neutral-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-500"
          >
            <X className="size-[15px]" />
          </button>
        </div>

        {/* Tabs — the white pill slides to the picked tab */}
        <div role="tablist" className="relative my-2.5 grid grid-cols-3 rounded-xl bg-neutral-100 p-[3px]">
          <span
            aria-hidden="true"
            className="absolute bottom-[3px] left-[3px] top-[3px] w-[calc((100%-6px)/3)] rounded-[9px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.1)] transition-transform duration-[400ms] ease-[cubic-bezier(.2,.8,.2,1)]"
            style={{ transform: `translateX(${tabIndex * 100}%)` }}
          />
          {TABS.map((x) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={x.id === tabTarget}
              onClick={() => pickTab(x.id)}
              className={`relative h-[30px] select-none rounded-[9px] text-[12px] font-semibold transition-colors duration-[250ms] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500 ${
                x.id === tabTarget ? 'text-neutral-900' : 'text-neutral-500 hover:text-neutral-800'
              }`}
            >
              {t(x.label)}
            </button>
          ))}
        </div>

        {/* Showing for: Owner | Caretaker (not on Roles, which shows both) */}
        {tab !== 'roles' && (
          <div className={`mb-2 flex items-center justify-between text-[11.5px] text-neutral-500 ${tabAnim}`}>
            <span>{t('aboutShowingFor')}</span>
            <div role="group" className="relative grid grid-cols-2 rounded-full bg-neutral-100 p-[2px]">
              <span
                aria-hidden="true"
                className="absolute bottom-[2px] left-[2px] top-[2px] w-[calc(50%-2px)] rounded-full bg-emerald-600 transition-transform duration-[350ms] ease-[cubic-bezier(.2,.8,.2,1)]"
                style={{ transform: `translateX(${who === 'owner' ? 0 : 100}%)` }}
              />
              {(['owner', 'caretaker'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  aria-pressed={who === w}
                  onClick={() => pickWho(w)}
                  className={`relative rounded-full px-[11px] py-[5px] text-[11px] font-semibold transition-colors duration-[250ms] ${who === w ? 'text-white' : 'text-neutral-600 hover:text-neutral-900'}`}
                >
                  {t(w === 'owner' ? 'roleOwnerWord' : 'roleCaretakerWord')}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Body */}
        <div className="-mr-[18px] min-h-0 flex-1 overflow-y-auto pr-[18px] [scrollbar-width:none]">
          {tab === 'features' && (
            <div key={whoKey} className={tabAnim}>
              {FEATURES[who].map((group) => (
                <section key={group.name}>
                  <h3 className="mb-1.5 mt-3 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[.06em] text-neutral-500">
                    <span className="size-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
                    {t(group.name)}
                  </h3>
                  {group.items.map(({ icon: ItemIcon, title, text }, i) => (
                    <div key={title} className="auth-tab-in flex items-center gap-[11px] py-1.5" style={{ animationDelay: `${i * 40}ms` }}>
                      <span className="grid size-8 flex-shrink-0 place-items-center rounded-[10px] bg-emerald-50 text-emerald-600">
                        <ItemIcon className="size-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-semibold">{t(title)}</div>
                        <div className="mt-px text-[11px] text-neutral-500">{t(text)}</div>
                      </div>
                    </div>
                  ))}
                </section>
              ))}
              {who === 'owner' && (
                <p className="mt-3 rounded-xl bg-neutral-50 px-3 py-2.5 text-[11px] leading-normal text-neutral-600">{t('aboutWebNote')}</p>
              )}
            </div>
          )}

          {tab === 'roles' && (
            <div className={`overflow-hidden rounded-[14px] border border-neutral-100 text-[11.5px] ${tabAnim}`}>
              <div className="grid grid-cols-[1fr_52px_64px] items-center px-3 py-[9px] text-[10.5px] font-semibold text-neutral-600">
                <span />
                <span className="text-center">{t('roleOwnerWord')}</span>
                <span className="text-center">{t('roleCaretakerWord')}</span>
              </div>
              {ROLE_GROUPS.map((group) => (
                <div key={group.label} role="rowgroup">
                  <div className="flex items-center gap-1.5 border-t border-neutral-100 bg-neutral-50 px-3 py-2 text-[10px] font-bold uppercase tracking-[.05em] text-neutral-600">
                    <span className={`size-1.5 rounded-full ${group.dot}`} aria-hidden="true" />
                    {t(group.label)}
                  </div>
                  {group.rows.map((row) => (
                    <div key={row.what} className="grid grid-cols-[1fr_52px_64px] items-center border-t border-neutral-100 px-3 py-[9px]">
                      <span>{t(row.what)}</span>
                      <span className="text-center font-bold text-emerald-600" aria-label={t('aboutYes')}>✓</span>
                      <span className="text-center">
                        {row.caretaker === 'yes' && <span className="font-bold text-emerald-600" aria-label={t('aboutYes')}>✓</span>}
                        {row.caretaker === 'given' && (
                          <span className="whitespace-nowrap rounded-full bg-blue-100 px-2 py-[3px] text-[10px] font-semibold text-blue-700">{t('aboutIfGiven')}</span>
                        )}
                        {row.caretaker === 'no' && <span className="text-neutral-300" aria-label={t('aboutNo')}>—</span>}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          {tab === 'howto' && who === 'caretaker' && (
            <div key={`ct${whoKey}`} className={tabAnim}>
              <div className="mb-2.5 flex gap-2.5 rounded-[14px] border border-emerald-200 bg-emerald-50 p-[11px]">
                <span className="grid size-8 flex-shrink-0 place-items-center rounded-[10px] bg-white text-emerald-600">
                  <UserCheck className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <div className="text-[12.5px] font-bold text-emerald-800">{t('aboutCtJoinTitle')}</div>
                  <div className="text-[11px] text-emerald-700">{t('aboutCtJoinDesc')}</div>
                </div>
              </div>
              <div className="overflow-hidden rounded-[14px] border border-neutral-200">
                <div className="bg-neutral-50 px-3 py-[9px] text-[10px] font-bold uppercase tracking-[.05em] text-neutral-600">{t('aboutCtWhenHeader')}</div>
                {CARETAKER_WHEN.map(({ icon: ItemIcon, when, doIt, anyone }, i) => (
                  <div key={when} className="auth-tab-in flex items-center gap-[11px] border-t border-neutral-100 px-3 py-[9px]" style={{ animationDelay: `${i * 40}ms` }}>
                    <span className="grid size-8 flex-shrink-0 place-items-center rounded-[10px] bg-emerald-50 text-emerald-600">
                      <ItemIcon className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] font-semibold">{t(when)}</div>
                      <div className="mt-px text-[11px] text-neutral-500">{t(doIt)}</div>
                    </div>
                    <span
                      className={`flex-shrink-0 whitespace-nowrap rounded-full px-2 py-[3px] text-[10px] font-semibold ${anyone ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-700'}`}
                    >
                      {t(anyone ? 'aboutAnyone' : 'aboutOnlyYou')}
                    </span>
                  </div>
                ))}
              </div>
              <p className="mt-2.5 flex items-center justify-center gap-1.5 text-center text-[10.5px] text-neutral-500">
                <Bell className="size-[13px] flex-shrink-0" aria-hidden="true" />
                {t('aboutCtBell')}
              </p>
            </div>
          )}

          {tab === 'howto' && who === 'owner' && (
            <div key={`ow${whoKey}`} className={tabAnim}>
              {/* Step bar — a green line fills between the circles as you go */}
              <ol className="relative mb-2 flex justify-between">
                <span aria-hidden="true" className="absolute left-[10%] right-[10%] top-[11px] h-0.5 rounded-sm bg-neutral-100" />
                <span
                  aria-hidden="true"
                  className="absolute left-[10%] top-[11px] h-0.5 rounded-sm bg-emerald-600 transition-[width] duration-[450ms] ease-[cubic-bezier(.2,.8,.2,1)]"
                  style={{ width: `${stepTarget * 20}%` }}
                />
                {STEPS.map((s, i) => (
                  <li key={s.n} className="relative z-[1] flex-1">
                    <button
                      type="button"
                      onClick={() => goStep(i)}
                      aria-current={i === stepTarget ? 'step' : undefined}
                      className={`flex w-full select-none flex-col items-center gap-[3px] text-center text-[9px] focus:outline-none ${i === stepTarget ? 'font-semibold text-emerald-700' : 'text-neutral-500'}`}
                    >
                      <span
                        className={`grid size-[22px] place-items-center rounded-full text-[10.5px] font-bold transition-[background-color,color,box-shadow,transform] duration-300 ${
                          i === stepTarget
                            ? 'scale-[1.08] bg-emerald-600 text-white shadow-[0_0_0_4px_#d1fae5]'
                            : i < stepTarget
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-neutral-100 text-neutral-500'
                        }`}
                      >
                        {s.n}
                      </span>
                      {t(`aboutStep${s.n}Short` as TranslationKey)}
                    </button>
                  </li>
                ))}
              </ol>

              {/* The step */}
              <div
                className={`flex flex-col rounded-[14px] border border-neutral-200 px-[11px] py-2.5 ${
                  stepLeaving ? 'auth-tab-out' : stepMoved ? 'auth-tab-in' : ''
                }`}
              >
                <h4 className="flex flex-wrap items-center gap-2 text-[13.5px] font-bold leading-normal">
                  {t(`aboutStep${current.n}Title` as TranslationKey)}
                  <span className={`rounded-full px-2 py-[3px] text-[10px] font-semibold ${STAGES[current.stages[0]].pill}`}>
                    {t(`aboutStep${current.n}When` as TranslationKey)}
                  </span>
                </h4>
                <div className="mb-[3px] mt-2 flex items-center gap-[5px] text-[10px] font-bold uppercase tracking-[.05em] text-neutral-500">
                  <User className="size-3" aria-hidden="true" />
                  {t('aboutYouDo')}
                </div>
                <ul className="list-disc pl-4 text-[11px] leading-[1.45] text-neutral-700">
                  {list(`aboutStep${current.n}You` as TranslationKey).map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                <div className="my-2 rounded-[10px] bg-emerald-50 px-2.5 py-[7px]">
                  <div className="mb-[3px] flex items-center gap-[5px] text-[10px] font-bold uppercase tracking-[.05em] text-emerald-700">
                    <Zap className="size-3" aria-hidden="true" />
                    {t('aboutAutomatic')}
                  </div>
                  <ul className="list-disc pl-4 text-[11px] leading-[1.45] text-emerald-900">
                    {list(`aboutStep${current.n}Auto` as TranslationKey).map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div className="flex items-center gap-1 whitespace-nowrap border-t border-neutral-100 pt-2 text-[10.5px] text-neutral-600">
                  <span>{t('aboutSowIn')}</span>
                  {current.stages.map((stage, i) => (
                    <span key={stage} className="inline-flex items-center gap-1">
                      {i > 0 && <span aria-hidden="true" className="text-neutral-400">→</span>}
                      <span className={`inline-flex items-center gap-1 rounded-full px-[7px] py-0.5 text-[10px] font-semibold ${STAGES[stage].pill}`}>
                        <span className={`size-1.5 rounded-full ${STAGES[stage].dot}`} aria-hidden="true" />
                        {t(STAGES[stage].label)}
                      </span>
                    </span>
                  ))}
                </div>
              </div>

              {/* Always visible */}
              <p className="mt-2 text-center text-[10px] leading-normal text-neutral-600">
                <HealthIcon className="mr-1 inline size-3 align-[-2px] text-emerald-600" />
                <b className="font-semibold text-neutral-900">{t('aboutStripHealthTitle')}</b> {t('aboutStripHealth')}
                <br />
                <Syringe className="mr-1 inline size-3 align-[-2px] text-emerald-600" aria-hidden="true" />
                <b className="font-semibold text-neutral-900">{t('aboutStripCareTitle')}</b> {t('aboutStripCare')}
              </p>

              {/* Back / Next */}
              <div className="mt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => goStep(stepTarget - 1)}
                  disabled={stepTarget === 0}
                  className="rounded-[10px] bg-neutral-100 px-3 py-2 text-[12px] font-semibold text-neutral-600 transition-colors hover:bg-neutral-200 disabled:opacity-45 disabled:hover:bg-neutral-100"
                >
                  ← {t('back')}
                </button>
                <small className="text-[11px] text-neutral-500">{t('aboutStepOf', { n: stepTarget + 1, total: STEPS.length })}</small>
                <button
                  type="button"
                  onClick={() => (lastStep ? close(onGetStarted) : goStep(stepTarget + 1))}
                  className="rounded-[10px] bg-emerald-600 px-3 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
                >
                  {lastStep ? t('aboutGetStarted') : `${t('aboutNext')} →`}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="mt-2.5 flex-none border-t border-neutral-100 pt-2 text-center text-[10px] text-neutral-500">{t('aboutFooter')}</div>
      </div>
    </div>
  )
}
