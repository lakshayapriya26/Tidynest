import type { ReactNode } from 'react'

type BadgeTone = 'sage' | 'blush' | 'beige' | 'danger' | 'warn' | 'muted'

const toneClasses: Record<BadgeTone, string> = {
  sage: 'bg-sage-light text-sage-deep',
  blush: 'bg-blush text-[#96655C]',
  beige: 'bg-beige text-[#8A6D3B]',
  danger: 'bg-danger-bg text-danger',
  warn: 'bg-warn-bg text-warn',
  muted: 'bg-line/70 text-muted',
}

interface StatusBadgeProps {
  tone?: BadgeTone
  children: ReactNode
  className?: string
}

export function StatusBadge({ tone = 'muted', children, className = '' }: StatusBadgeProps) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${toneClasses[tone]} ${className}`}>
      {children}
    </span>
  )
}
