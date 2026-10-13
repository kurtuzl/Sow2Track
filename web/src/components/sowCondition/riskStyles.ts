import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  type LucideIcon,
} from 'lucide-react'
import type { RiskLevel } from '../../lib/types'
import type { TranslationKey } from '../../lib/i18n/translations'

/**
 * Risk-band colour + label tokens shared by the Sow Condition page and its
 * modals. Values are pinned to the Figma Make prototype's inline `RISK_CONFIG`
 * maps (SowCondition.tsx, HealthAssessmentModal.tsx, AssessmentViewModal.tsx,
 * AssessmentHistoryModal.tsx).
 */
export interface RiskStyle {
  labelKey: TranslationKey
  shortLabelKey: TranslationKey
  /** Lucide icon for the band — render as `<cfg.Icon className="…" />`. */
  Icon: LucideIcon
  /** Icon/text colour. */
  text: string
  /** Tint background for chips, cards, indicator rows. */
  bg: string
  /** Border colour that pairs with `bg`. */
  border: string
  /** Border colour when a stat card is the active filter. */
  activeBorder: string
  /** Focus ring colour for the active stat card. */
  ring: string
  /** Solid dot colour. */
  dot: string
  /** Solid header background (AssessmentViewModal hero) — a darker shade so
   *  its white text stays readable. */
  headerBg: string
}

export const RISK_STYLES: Record<RiskLevel, RiskStyle> = {
  low: {
    labelKey: 'normal',
    shortLabelKey: 'normalShort',
    Icon: CheckCircle2,
    text: 'text-emerald-700',
    bg: 'bg-emerald-50',
    border: 'border-emerald-200',
    activeBorder: 'border-emerald-500',
    ring: 'ring-emerald-200',
    dot: 'bg-emerald-500',
    headerBg: 'bg-emerald-700',
  },
  medium: {
    labelKey: 'needsMonitoringLabel',
    shortLabelKey: 'monitoringShort',
    Icon: AlertTriangle,
    text: 'text-amber-700',
    bg: 'bg-amber-50',
    border: 'border-amber-200',
    activeBorder: 'border-amber-500',
    ring: 'ring-amber-200',
    dot: 'bg-amber-500',
    headerBg: 'bg-amber-700',
  },
  high: {
    labelKey: 'needsAttention',
    shortLabelKey: 'attentionShort',
    Icon: AlertCircle,
    text: 'text-red-700',
    bg: 'bg-red-50',
    border: 'border-red-200',
    activeBorder: 'border-red-500',
    ring: 'ring-red-200',
    dot: 'bg-red-500',
    headerBg: 'bg-red-700',
  },
}
