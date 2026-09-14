import { ChevronLeft, ChevronRight } from 'lucide-react'
import { DayPicker } from 'react-day-picker'

// react-day-picker v9, themed to match the Figma Make calendar popover:
// emerald selected day, neutral grid, lucide chevrons. Stylesheet-free — every
// structural class is supplied here so it inherits our Tailwind v3 tokens.
export type CalendarProps = React.ComponentProps<typeof DayPicker>

export function Calendar({ className = '', classNames, ...props }: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays
      className={className}
      classNames={{
        months: 'relative',
        month: 'space-y-3',
        // Not `relative` — `nav` (see below) is an absolutely-positioned
        // sibling rendered before this caption in the DOM. Giving this a
        // position would make it paint on top of `nav`'s buttons (later DOM
        // order wins between two positioned, z-index:auto elements),
        // silently swallowing every click on Previous/Next.
        month_caption: 'flex h-9 items-center justify-center',
        caption_label: 'text-sm font-semibold text-neutral-900',
        nav: 'absolute inset-x-0 top-0 flex items-center justify-between',
        button_previous:
          'inline-flex size-7 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-700 disabled:opacity-40',
        button_next:
          'inline-flex size-7 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-700 disabled:opacity-40',
        month_grid: 'w-full border-collapse',
        weekdays: 'flex',
        weekday: 'w-9 text-[0.75rem] font-normal text-neutral-400',
        week: 'mt-1 flex w-full',
        day: 'p-0 text-center text-sm',
        day_button:
          'inline-flex size-9 items-center justify-center rounded-lg font-normal text-neutral-700 transition-colors hover:bg-neutral-100 aria-selected:font-medium',
        selected:
          '[&_button]:bg-emerald-600 [&_button]:text-white [&_button:hover]:bg-emerald-700',
        today: '[&_button]:ring-1 [&_button]:ring-inset [&_button]:ring-emerald-500',
        outside: '[&_button]:text-neutral-300',
        disabled: '[&_button]:cursor-not-allowed [&_button]:opacity-40 [&_button]:hover:bg-transparent',
        hidden: 'invisible',
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === 'left' ? (
            <ChevronLeft className="size-4" />
          ) : (
            <ChevronRight className="size-4" />
          ),
      }}
      {...props}
    />
  )
}
