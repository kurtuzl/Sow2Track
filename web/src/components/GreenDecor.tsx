import type { CSSProperties } from 'react'

const LEAF = 'M10 90 C 10 40, 45 8, 92 8 C 92 55, 60 92, 10 90 Z'

/** The pig logo on a soft see-through circle with a thin white edge. */
export function LogoDisc({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return (
    <span
      className={`grid place-items-center rounded-full border-[1.5px] border-white/35 bg-white/15 shadow-[0_16px_36px_-16px_rgba(0,0,0,0.3)] ${className}`}
      style={style}
    >
      <img src="/pig_nobg.png" alt="" className="size-[80%]" draggable={false} />
    </span>
  )
}

// Where the leaves sit: big on the full green screens, small in a card's header.
const PLACES = {
  screen: [
    'left-[-6%] bottom-[4%] w-[24%] -rotate-[18deg] opacity-[0.07]',
    'right-[-6%] top-[6%] w-[24%] rotate-[160deg] opacity-[0.07]',
    'right-[6%] bottom-[-8%] w-[14%] -rotate-[60deg] opacity-[0.07]',
  ],
  header: [
    'left-[-5%] bottom-[4%] w-[16%] -rotate-[18deg] opacity-[0.09]',
    'right-[-7%] top-[-2%] w-[18%] rotate-[160deg] opacity-[0.09]',
    'right-[13%] bottom-[10%] w-[8%] -rotate-[60deg] opacity-[0.06]',
  ],
} as const

/**
 * The brand green's decoration: soft light drifting and faint leaves swaying
 * at the edges. Sits behind the content of a green area (`relative overflow-hidden`).
 */
export function GreenLeaves({ variant = 'screen' }: { variant?: keyof typeof PLACES }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="launch-drift-a absolute -left-[20%] -top-[15%] aspect-square w-[70%] rounded-full bg-[radial-gradient(circle,rgba(110,231,183,0.4),transparent_70%)] blur-3xl" />
      {variant === 'screen' && (
        <div className="launch-drift-b absolute -bottom-[10%] -right-[18%] aspect-square w-[60%] rounded-full bg-[radial-gradient(circle,rgba(16,185,129,0.35),transparent_70%)] blur-3xl" />
      )}
      {PLACES[variant].map((place) => (
        <svg key={place} viewBox="0 0 100 100" className={`absolute ${place}`}>
          <path d={LEAF} fill="white" className="launch-sway origin-[20%_90%]" />
        </svg>
      ))}
    </div>
  )
}
