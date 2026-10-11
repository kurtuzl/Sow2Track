import type { TranslationKey } from './i18n/translations'
import type { SowStage } from './vaccinationTimeline'

/** Each stage's name — the same wherever a sow is shown (chip, list, select). */
export const SOW_STAGE_LABEL_KEY: Record<SowStage, TranslationKey> = {
  gestation: 'inGestationSectionTitle',
  lactating: 'lactatingSectionTitle',
  awaiting: 'awaitingCheckGroup',
  none: 'notInGestationSectionTitle',
}

export const sowStageLabelKey = (stage: SowStage): TranslationKey => SOW_STAGE_LABEL_KEY[stage]
