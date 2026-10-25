import {
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react'
import { Check, Eye, EyeOff } from 'lucide-react'
import { REQUIRED_MARK } from '../../lib/formStyles'
import { useCompactFields } from '../../lib/fieldSize'

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: ReactNode
  /** Rendered on the right side of the label row (e.g. a "Forgot Password?" link). */
  labelAccessory?: ReactNode
  hint?: ReactNode
  error?: string
  /** A small icon inside the field, on the left (e.g. a mail or lock icon). */
  leadingIcon?: ReactNode
  /** Looks right (e.g. a whole email): a small green check shows at the end. */
  valid?: boolean
}

// Input styling mirrors the Figma Make prototype:
// `w-full px-4 py-3 rounded-xl border border-neutral-300 focus:ring-2 focus:ring-emerald-500 focus:border-transparent`.
export function TextField({
  label,
  labelAccessory,
  hint,
  error,
  className = '',
  id,
  type = 'text',
  leadingIcon,
  valid,
  ...props
}: TextFieldProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const describedBy = error
    ? `${inputId}-error`
    : hint
      ? `${inputId}-hint`
      : undefined

  const compact = useCompactFields()
  const isPassword = type === 'password'
  const [revealed, setRevealed] = useState(false)
  const resolvedType = isPassword && revealed ? 'text' : type

  return (
    <div className={className}>
      <div className={`${compact ? 'mb-[5px]' : 'mb-1.5'} flex items-center justify-between`}>
        <label
          // A label that brings its own * (a fragment) keeps it.
          htmlFor={inputId}
          className={`block ${compact ? 'text-[12.5px] font-semibold' : 'text-sm font-medium'} text-neutral-700 ${props.required && typeof label === 'string' ? REQUIRED_MARK : ''}`}
        >
          {label}
        </label>
        {labelAccessory}
      </div>
      <div className="group relative">
        {leadingIcon && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 transition-colors ${compact ? 'left-3 [&>svg]:size-[15px]' : 'left-3.5 [&>svg]:size-[18px]'} ${
              error ? 'text-red-400' : 'text-neutral-400 group-focus-within:text-emerald-600'
            }`}
          >
            {leadingIcon}
          </span>
        )}
        <input
          id={inputId}
          type={resolvedType}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`block w-full border bg-white px-4 text-neutral-900 ${compact ? 'h-10 rounded-[11px] text-[13.5px]' : 'rounded-xl py-3 text-sm'} transition placeholder:text-neutral-400 focus:outline-none focus:ring-2 disabled:bg-neutral-50 disabled:text-neutral-500 ${
            isPassword || valid !== undefined ? 'pr-12' : ''
          } ${leadingIcon ? (compact ? 'pl-9' : 'pl-11') : ''} ${
            error
              ? 'border-red-400 focus:border-transparent focus:ring-red-300'
              : 'border-neutral-300 focus:border-transparent focus:ring-emerald-500'
          }`}
          {...props}
        />
        {valid !== undefined && !isPassword && (
          <Check
            aria-hidden="true"
            strokeWidth={2.5}
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-emerald-600 ${compact ? 'right-3 size-[15px]' : 'right-3.5 size-[18px]'} transition-[opacity,transform] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] ${
              valid && !error ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
            }`}
          />
        )}
        {isPassword && (
          <button
            type="button"
            onClick={() => setRevealed((v) => !v)}
            aria-label={revealed ? 'Hide password' : 'Show password'}
            className={`absolute top-1/2 -translate-y-1/2 transition-colors ${compact ? 'right-1.5 rounded-lg p-1.5 text-neutral-500 hover:text-neutral-700' : 'right-3 text-neutral-400 hover:text-neutral-600'}`}
          >
            {revealed ? <EyeOff className={compact ? 'size-[15px]' : 'size-5'} /> : <Eye className={compact ? 'size-[15px]' : 'size-5'} />}
          </button>
        )}
      </div>
      {error ? (
        <p id={`${inputId}-error`} className={compact ? 'mt-[5px] text-[11px] text-red-600' : 'mt-1.5 text-sm text-red-600'}>
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className={compact ? 'mt-[5px] text-[11px] text-emerald-700' : 'mt-1.5 text-sm text-neutral-500'}>
          {hint}
        </p>
      ) : null}
    </div>
  )
}
