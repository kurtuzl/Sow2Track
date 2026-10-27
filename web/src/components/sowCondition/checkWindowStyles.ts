import { formatDate } from '../../lib/dates'
import type { RiskLevel } from '../../lib/types'

/** The check window's status band (a soft tint), its round icon, and the
 *  sign chips of the same result. */
export const BAND: Record<RiskLevel, { box: string; title: string; icon: string; glyph: string; sign: string }> = {
  high: {
    box: 'border-red-200 bg-red-50',
    title: 'text-red-700',
    icon: 'bg-red-600',
    glyph: '!',
    sign: 'border-red-200 bg-red-50 text-red-700',
  },
  medium: {
    box: 'border-amber-200 bg-amber-50',
    title: 'text-amber-800',
    icon: 'bg-amber-600',
    glyph: '⚠',
    sign: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  low: {
    box: 'border-emerald-200 bg-emerald-50',
    title: 'text-emerald-700',
    icon: 'bg-emerald-600',
    glyph: '✓',
    sign: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
}

/** "Oct 21" — the date without its year. */
export const shortDate = (iso: string) => formatDate(iso).replace(/,? \d{4}$/, '')
