import { PenTag } from '../pens/PenControls'
import { RowChevron } from '../shortList/ShortList'
import { RISK_STYLES } from './riskStyles'
import type { AssessmentStage, Breeding, HealthAssessment, Sow } from '../../lib/types'
import { getTodayString } from '../../lib/dates'
import { daysBetweenDates } from '../../lib/gestation'
import { useLanguage } from '../../hooks/useLanguage'

// The Health card's own colours (its stage dot and red / amber edge) — a
// test keeps them the same as the card.
const STAGE_DOT: Record<AssessmentStage, string> = {
  gestation: 'bg-emerald-500',
  lactating: 'bg-pink-500',
  bred: 'bg-amber-400',
  open: 'bg-blue-500',
}
const STAGE_TEXT: Record<AssessmentStage, string> = {
  gestation: 'text-emerald-700',
  lactating: 'text-pink-700',
  bred: 'text-amber-800',
  open: 'text-blue-700',
}
const EDGE = { high: 'shadow-[inset_3px_0_0_#ef4444]', medium: 'shadow-[inset_3px_0_0_#f59e0b]', low: '' } as const

/** Her short row on Health (Short list on): the card's red / amber edge, her
 *  stage, last check and the same Normal / Monitoring / Attention badge.
 *  Tap: her card (Start Assessment / Reassess). */
export function HealthShortRow({
  sow,
  stage,
  breeding,
  latestAssessment,
  hasAssessmentToday,
  pens,
  onOpen,
}: {
  sow: Sow
  stage: AssessmentStage
  breeding: Breeding | null
  latestAssessment: HealthAssessment | null
  hasAssessmentToday: boolean
  pens: string[]
  onOpen: () => void
}) {
  const { t } = useLanguage()
  const cfg = latestAssessment ? RISK_STYLES[latestAssessment.riskLevel] : null
  const ago = latestAssessment ? daysBetweenDates(latestAssessment.assessmentDate, getTodayString()) : null
  const stageLabel =
    stage === 'lactating'
      ? t('lactatingSectionTitle')
      : stage === 'gestation'
        ? t('inGestation')
        : stage === 'bred'
          ? t('awaitingCheckGroup')
          : breeding && !breeding.completed && breeding.pregnancyStatus === 'unsuccessful'
            ? t('stageNeedsRebreeding')
            : t('stageOpen')
  return (
    <button
      type="button"
      data-testid={`health-row-${sow.id}`}
      onClick={onOpen}
      className={`flex w-full min-w-0 items-center gap-3 overflow-hidden rounded-2xl border border-neutral-200 bg-white px-3 py-2.5 text-left shadow-sm ${
        latestAssessment ? EDGE[latestAssessment.riskLevel] : ''
      }`}
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-neutral-900">{sow.tagId}</span>
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-neutral-500">
          <span className={`inline-flex items-center gap-1.5 font-medium ${STAGE_TEXT[stage]}`}>
            <span aria-hidden="true" className={`size-1.5 rounded-full ${STAGE_DOT[stage]}`} />
            {stageLabel}
          </span>
          <PenTag pen={sow.pen} farmHasPens={pens.length > 0} />
        </span>
      </span>
      <span className="hidden whitespace-nowrap text-xs text-neutral-500 sm:inline">
        {t('lastCheckLabel')}:{' '}
        <b className={ago === null ? 'font-medium text-neutral-400' : ago >= 7 ? 'text-amber-700' : 'text-neutral-800'}>
          {ago === null
            ? t('lastCheckNever')
            : hasAssessmentToday || ago === 0
              ? t('planCheckToday')
              : ago === 1
                ? t('yesterdayWord')
                : t('daysAgoShort', { n: ago })}
        </b>
      </span>
      <span
        data-testid="health-row-badge"
        className={`inline-flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${
          cfg ? `${cfg.bg} ${cfg.border} ${cfg.text}` : 'border-neutral-200 bg-neutral-50 text-neutral-500'
        }`}
      >
        <span aria-hidden="true" className={`size-1.5 rounded-full ${cfg ? cfg.dot : 'bg-neutral-400'}`} />
        {cfg ? t(cfg.shortLabelKey) : t('notAssessed')}
      </span>
      <RowChevron />
    </button>
  )
}
