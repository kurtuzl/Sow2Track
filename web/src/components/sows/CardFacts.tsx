import type { LucideIcon } from 'lucide-react'

export interface CardFact {
  icon: LucideIcon
  text: string
}

/** The small grey facts at the foot of a sow / boar card — each with its
 *  own little icon, side by side (they wrap on narrow cards). Empty facts
 *  are left out by the caller. Same as Mobile's CardFacts. */
export function CardFacts({ facts, testId }: { facts: CardFact[]; testId: string }) {
  return (
    <div className="mt-auto pt-3">
      <div
        data-testid={testId}
        className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-neutral-100 pt-3 text-xs text-neutral-500"
      >
        {facts.map(({ icon: Icon, text }) => (
          <span key={text} data-testid={`${testId}-fact`} className="inline-flex items-center gap-1.5">
            <Icon aria-hidden="true" className="size-3.5 flex-shrink-0 text-neutral-400" />
            {text}
          </span>
        ))}
      </div>
    </div>
  )
}
