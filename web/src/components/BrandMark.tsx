interface BrandMarkProps {
  /** Size of the icon badge in pixels. */
  size?: number
  /** Corner radius of the icon badge. Figma uses `xl` in the sidebar and `2xl` on the auth screens. */
  rounded?: 'lg' | 'xl' | '2xl'
  /** Render the "Sow2Track" wordmark next to the badge. */
  withWordmark?: boolean
  /** Optional second line under the wordmark (e.g. "Owner Portal"). */
  subtitle?: string
  className?: string
}

const RADIUS: Record<NonNullable<BrandMarkProps['rounded']>, string> = {
  lg: 'rounded-lg',
  xl: 'rounded-xl',
  '2xl': 'rounded-2xl',
}

export function BrandMark({
  size = 36,
  rounded = 'xl',
  withWordmark = true,
  subtitle,
  className = '',
}: BrandMarkProps) {
  return (
    <span className={`inline-flex items-center gap-3 ${className}`}>
      <span
        className={`inline-flex shrink-0 items-center justify-center bg-emerald-600 text-white ${RADIUS[rounded]}`}
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="h-[62%] w-[62%]"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 13c0-3.3 3.6-6 8-6s8 2.7 8 6c0 1.2-.5 2.3-1.3 3.2.2.9.1 1.9-.4 2.8-1-.2-1.9-.7-2.5-1.4-1.1.4-2.4.6-3.8.6s-2.7-.2-3.8-.6c-.6.7-1.5 1.2-2.5 1.4-.5-.9-.6-1.9-.4-2.8C4.5 15.3 4 14.2 4 13Z" />
          <path d="M9.5 12h.01M14.5 12h.01" />
          <path d="M10.5 15h3" />
          <path d="M9 7c-.5-1.2-1.6-2-2.8-2 0 1 .4 2 1.1 2.7" />
          <path d="M15 7c.5-1.2 1.6-2 2.8-2 0 1-.4 2-1.1 2.7" />
        </svg>
      </span>
      {withWordmark && (
        <span className="min-w-0">
          <span className="block font-bold text-base leading-tight text-neutral-900">
            Sow2Track
          </span>
          {subtitle && (
            <span className="block text-xs font-medium leading-tight text-emerald-600">
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  )
}
