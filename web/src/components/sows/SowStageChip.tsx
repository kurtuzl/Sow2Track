import { useLanguage } from '../../hooks/useLanguage'
import type { TranslationKey } from '../../lib/i18n/translations'
import type { SowStage } from '../../lib/vaccinationTimeline'

// The same stage chip — same name, same colour — wherever a sow is shown.
const STAGE: Record<SowStage, { labelKey: TranslationKey; cls: string; dot: string }> = {
  gestation: { labelKey: 'inGestationSectionTitle', cls: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  lactating: { labelKey: 'lactatingSectionTitle', cls: 'bg-pink-50 text-pink-700', dot: 'bg-pink-500' },
  awaiting: { labelKey: 'awaitingCheckGroup', cls: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500' },
  none: { labelKey: 'notInGestationSectionTitle', cls: 'bg-blue-50 text-blue-700', dot: 'bg-blue-500' },
}

export function SowStageChip({
  stage,
  className = '',
  size = 'md',
}: {
  stage: SowStage
  className?: string
  /** 'sm' for dense lists (sow pickers). */
  size?: 'sm' | 'md'
}) {
  const { t } = useLanguage()
  const s = STAGE[stage]
  const sizing = size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-3 py-1 text-xs'
  return (
    <span
      data-testid="sow-stage-chip"
      data-stage={stage}
      className={`inline-flex flex-shrink-0 items-center gap-1.5 rounded-full font-medium ${sizing} ${s.cls} ${className}`}
    >
      <span className={`size-1.5 rounded-full ${s.dot}`} />
      {t(s.labelKey)}
    </span>
  )
}
