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
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden ${RADIUS[rounded]}`}
        style={{ width: size, height: size }}
      >
        <img
          src="/Logo.png"
          alt="Sow2Track"
          className="h-full w-full object-cover"
        />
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
