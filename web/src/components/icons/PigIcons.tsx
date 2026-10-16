import type { SVGProps } from 'react'

// Pig head icons — round face, soft rounded ears, a big snout, with a light
// fill in the icon's own colour (so each card tints it), drawn in the same
// line style as the app's other icons (24×24, round lines, currentColor).
// Same shapes as Mobile's `pig_icons.dart`.

type IconProps = SVGProps<SVGSVGElement>

const base = {
  xmlns: 'http://www.w3.org/2000/svg',
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

const SOFT = { fill: 'currentColor', fillOpacity: 0.14 }
const SNOUT = { fill: 'currentColor', fillOpacity: 0.22 }

/** The shared head: ears, face, snout — and, unless it's a piglet, the
 *  nostrils and eyes (too small to show on a piglet). */
function Head({ piglet = false }: { piglet?: boolean }) {
  return (
    <>
      <path d="M6.25 8.18 A2.7 2.7 0 1 1 10.06 5.76" {...SOFT} />
      <path d="M17.75 8.18 A2.7 2.7 0 1 0 13.94 5.76" {...SOFT} />
      <circle cx="12" cy="13" r="7.5" {...SOFT} />
      <rect x="8.6" y="13.2" width="6.8" height="4.6" rx="2.3" {...SNOUT} />
      {!piglet && (
        <>
          <path d="M10.9 14.8 v1.4 M13.1 14.8 v1.4" strokeWidth={1.4} />
          <circle cx="9.2" cy="10.6" r="0.85" fill="currentColor" stroke="none" />
          <circle cx="14.8" cy="10.6" r="0.85" fill="currentColor" stroke="none" />
        </>
      )}
    </>
  )
}

/** Her bow, between the ears. */
function Bow() {
  return <path d="M12 3.5 L9.5 2 V5 Z M12 3.5 L14.5 2 V5 Z" fill="currentColor" strokeWidth={1} />
}

/** A head drawn smaller at (x, y), keeping its lines `lineWidth` thick. */
function Small({ x, y, s, lineWidth, children }: { x: number; y: number; s: number; lineWidth: number; children: React.ReactNode }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s}) translate(-12 -12)`} strokeWidth={lineWidth / s}>
      {children}
    </g>
  )
}

/** A sow: pig head with a bow. */
export function SowHeadIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <Head />
      <Bow />
    </svg>
  )
}

/** A boar: pig head with a stern brow and tusks. */
export function BoarHeadIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <Head />
      <path d="M7.8 8.8 L10.2 9.7 M16.2 8.8 L13.8 9.7" />
      <path d="M8.6 16.6 Q7.4 16.7 7.2 15.3" />
      <path d="M15.4 16.6 Q16.6 16.7 16.8 15.3" />
    </svg>
  )
}

/** After farrowing: the sow with her piglet. */
export function SowWithPigletIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <Small x={9} y={10} s={0.74} lineWidth={1.75}>
        <Head />
        <Bow />
      </Small>
      <Small x={18.6} y={18.6} s={0.44} lineWidth={1.2}>
        <Head piglet />
      </Small>
    </svg>
  )
}
