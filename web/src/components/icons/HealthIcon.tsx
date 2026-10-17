import type { SVGProps } from 'react'

/** Health Assessment: a health chart (heart + lines) with a stethoscope.
 *  Drawn like the Lucide icons (24×24, 2px round lines, currentColor) so it
 *  sits with the others; Lucide has none like it. Same shape as Mobile's
 *  `healthGlyph`. */
export function HealthIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {/* the chart: its page, a heart, two lines */}
      <path d="M15 4 H6.5 A2 2 0 0 0 4.5 6 V19 A2 2 0 0 0 6.5 21 H15" />
      <path d="M9.2 10.6 C7.4 9.3 7.6 7.4 9 7.2 C9.8 7.1 10.3 7.7 10.4 8.1 C10.5 7.7 11 7.1 11.8 7.2 C13.2 7.4 13.4 9.3 11.6 10.6 L10.4 11.5 Z" />
      <path d="M7.5 14 H12.5 M7.5 17 H12.5" />
      {/* the stethoscope */}
      <path d="M16.5 5.5 V9.5 A2 2 0 0 0 20.5 9.5 V5.5" />
      <path d="M18.5 11.5 V15.5 A2.5 2.5 0 0 1 13.5 15.5" />
      <circle cx="18.5" cy="17.6" r="1.4" />
    </svg>
  )
}
