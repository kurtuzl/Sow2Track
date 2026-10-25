import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Check } from 'lucide-react'

type Variant = 'primary' | 'outline' | 'ghost'
type Size = 'sm' | 'md' | 'lg'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
  /** Finished: a white check pops in where the spinner was (e.g. signed in). */
  done?: boolean
  /** While loading, show only the spinner (no label). */
  spinnerOnly?: boolean
  fullWidth?: boolean
  children: ReactNode
}

// Matches the Figma Make prototype: emerald fill, rounded-xl, semibold label.
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-emerald-300',
  outline:
    'border-2 border-emerald-600 text-emerald-700 hover:bg-emerald-50 disabled:border-emerald-200 disabled:text-emerald-300',
  ghost: 'text-neutral-600 hover:bg-neutral-100 disabled:text-neutral-300',
}

const SIZES: Record<Size, string> = {
  sm: 'px-4 py-2',
  md: 'px-4 py-3',
  lg: 'px-4 py-4',
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  done = false,
  spinnerOnly = false,
  fullWidth = false,
  disabled,
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      disabled={disabled || loading || done}
      className={`inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed ${
        SIZES[size]
      } ${VARIANTS[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
    >
      {done ? (
        <span aria-hidden="true" className="auth-pop-in grid size-[18px] place-items-center rounded-full bg-white text-emerald-600">
          <Check className="size-3" strokeWidth={3.5} />
        </span>
      ) : (
        loading && (
          <span
            aria-hidden="true"
            className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent"
          />
        )
      )}
      {/* Loading with spinnerOnly: just the spinner, the label hidden (login screens). */}
      {loading && spinnerOnly ? <span className="sr-only">{children}</span> : children}
    </button>
  )
}
