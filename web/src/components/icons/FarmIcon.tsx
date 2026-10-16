import type { SVGProps } from 'react'

/** The farm: a pig shed from the front — pointed roof with trusses on
 *  posts, a low wall and a barred pen gate, with a light fill in the icon's
 *  own colour. Drawn like the Lucide icons (24×24, round lines,
 *  currentColor); Lucide has no piggery. Same shape as Mobile's `farmGlyph`. */
export function FarmIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {/* the roof and its trusses */}
      <path d="M2 11 L12 4 L22 11 Z" fill="currentColor" fillOpacity={0.15} />
      <path d="M6.3 8 L12 9.6 L17.7 8 M12 4 V9.6" strokeWidth={1.2} />
      {/* posts, the low wall, the pen gate */}
      <path d="M4.5 11 V20.5 M19.5 11 V20.5" />
      <path d="M4.5 15 H19.5 V20.5 H4.5 Z" fill="currentColor" fillOpacity={0.3} />
      <path d="M10 15 V20.5 M12 15 V20.5 M14 15 V20.5" strokeWidth={1.2} />
    </svg>
  )
}
