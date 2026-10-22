import {
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { REQUIRED_MARK } from '../../lib/formStyles'

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: ReactNode
  /** Rendered on the right side of the label row (e.g. a "Forgot Password?" link). */
  labelAccessory?: ReactNode
  hint?: ReactNode
  error?: string
  /** A small icon inside the field, on the left (e.g. a mail or lock icon). */
  leadingIcon?: ReactNode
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
  ...props
}: TextFieldProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const describedBy = error
    ? `${inputId}-error`
    : hint
      ? `${inputId}-hint`
      : undefined

  const isPassword = type === 'password'
  const [revealed, setRevealed] = useState(false)
  const resolvedType = isPassword && revealed ? 'text' : type

  return (
    <div className={className}>
      <div className="mb-1.5 flex items-center justify-between">
        <label
          // A label that brings its own * (a fragment) keeps it.
          htmlFor={inputId}
          className={`block text-sm font-medium text-neutral-700 ${props.required && typeof label === 'string' ? REQUIRED_MARK : ''}`}
        >
          {label}
        </label>
        {labelAccessory}
      </div>
      <div className="group relative">
        {leadingIcon && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors [&>svg]:size-[18px] ${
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
          className={`block w-full rounded-xl border bg-white px-4 py-3 text-sm text-neutral-900 transition placeholder:text-neutral-400 focus:outline-none focus:ring-2 disabled:bg-neutral-50 disabled:text-neutral-500 ${
            isPassword ? 'pr-12' : ''
          } ${leadingIcon ? 'pl-11' : ''} ${
            error
              ? 'border-red-400 focus:border-transparent focus:ring-red-300'
              : 'border-neutral-300 focus:border-transparent focus:ring-emerald-500'
          }`}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setRevealed((v) => !v)}
            aria-label={revealed ? 'Hide password' : 'Show password'}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 transition-colors hover:text-neutral-600"
          >
            {revealed ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </button>
        )}
      </div>
      {error ? (
        <p id={`${inputId}-error`} className="mt-1.5 text-sm text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="mt-1.5 text-sm text-neutral-500">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
