import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

/** A link between login screens (AuthStage slides the cards). */
export function AuthLink({
  to,
  className,
  onClick,
  children,
}: {
  to: string
  className?: string
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <Link to={to} onClick={onClick} className={className}>
      {children}
    </Link>
  )
}
