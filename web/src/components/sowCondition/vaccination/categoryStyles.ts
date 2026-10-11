import { Hand, Pill, Syringe, type LucideIcon } from 'lucide-react'
import type { VaccinationCategory } from '../../../lib/types'
import type { TranslationKey } from '../../../lib/i18n/translations'

export interface CategoryStyle {
  labelKey: TranslationKey
  Icon: LucideIcon
}

// Deliberately neutral, not color-coded — the Figma prototype gives each
// category its own tinted card (blue/purple/teal), but that conflicts with
// Sow2Track's restrained palette (red/amber reserved for meaningful status,
// no strong blue/purple). Category is distinguished by icon + label only;
// color is reserved entirely for completion/urgency status — see
// `lib/vaccinationTimeline.ts`'s `recordUrgency`.
export const CATEGORY_STYLES: Record<VaccinationCategory, CategoryStyle> = {
  vaccine: { labelKey: 'vaccineCategory', Icon: Syringe },
  // A pill (medicine) and a hand (hands-on practices: teeth cutting, pen
  // transfer…) — never a heart or pulse line, which read as Health.
  medication: { labelKey: 'medicationCategory', Icon: Pill },
  practice: { labelKey: 'practiceCategory', Icon: Hand },
}

export const CATEGORY_ORDER: VaccinationCategory[] = ['vaccine', 'medication', 'practice']
