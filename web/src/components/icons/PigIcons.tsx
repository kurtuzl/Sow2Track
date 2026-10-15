import type { SVGProps } from 'react'

// Pig head icons, drawn in the same line style as the app's other icons
// (24×24, round thin 1.5px strokes, currentColor) so they sit naturally next
// to them. Same shapes as Mobile's `pig_icons.dart`.

type IconProps = SVGProps<SVGSVGElement>

const base = {
  xmlns: 'http://www.w3.org/2000/svg',
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

/** The shared face: head, ears, snout with nostrils, eyes. */
function Face({ cx = 12, cy = 13.5, s = 1 }: { cx?: number; cy?: number; s?: number }) {
  return (
    <g transform={`translate(${cx} ${cy}) scale(${s})`} strokeWidth={1.5 / s}>
      <path d="M-5.6 -4.2 L-7 -9.5 L-1.8 -6.6" />
      <path d="M5.6 -4.2 L7 -9.5 L1.8 -6.6" />
      <ellipse cx="0" cy="0" rx="8" ry="7" />
      <ellipse cx="0" cy="2.4" rx="3.3" ry="2.4" />
      <circle cx="-1.2" cy="2.4" r="0.35" fill="currentColor" />
      <circle cx="1.2" cy="2.4" r="0.35" fill="currentColor" />
      <circle cx="-3.4" cy="-2" r="0.45" fill="currentColor" />
      <circle cx="3.4" cy="-2" r="0.45" fill="currentColor" />
    </g>
  )
}

/** A sow: pig head with a bow. */
export function SowHeadIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <Face />
      {/* bow on top of her head */}
      <path d="M12 6.3 L9.4 4.6 L9.4 8 Z" fill="currentColor" strokeWidth={1} />
      <path d="M12 6.3 L14.6 4.6 L14.6 8 Z" fill="currentColor" strokeWidth={1} />
    </svg>
  )
}

/** A boar: pig head with tusks and a stern brow. */
export function BoarHeadIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <Face />
      {/* brows */}
      <path d="M7.2 10.2 L10.2 11.1" strokeWidth={1.25} />
      <path d="M16.8 10.2 L13.8 11.1" strokeWidth={1.25} />
      {/* tusks */}
      <path d="M8.4 17.2 Q7.6 18.8 8.4 20.2" strokeWidth={1.25} />
      <path d="M15.6 17.2 Q16.4 18.8 15.6 20.2" strokeWidth={1.25} />
    </svg>
  )
}

/** After farrowing: the sow with her piglet. */
export function SowWithPigletIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <Face cx={9.5} cy={11} s={0.78} />
      <Face cx={18} cy={17.6} s={0.48} />
    </svg>
  )
}
