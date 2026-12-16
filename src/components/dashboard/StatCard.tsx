import type { LucideIcon } from 'lucide-react'
import { formatBytes } from '../../lib/utils'

interface StatCardProps {
  title: string
  value: string | number
  icon: LucideIcon
  color?: 'sage' | 'blush' | 'beige' | 'taupe'
}

const colorClasses = {
  sage: 'bg-sage-light text-sage-deep',
  blush: 'bg-blush text-[#96655C]',
  beige: 'bg-beige text-[#8A6D3B]',
  taupe: 'bg-line text-muted',
}

export function StatCard({ title, value, icon: Icon, color = 'sage' }: StatCardProps) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
      <div className="flex items-start justify-between">
        <div>
          <p className="mb-1 text-sm font-medium text-muted">
            {title}
          </p>
          <p className="text-2xl font-bold text-ink">
            {typeof value === 'number' && value > 1000 ? formatBytes(value) : value}
          </p>
        </div>
        <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${colorClasses[color]}`}>
          <Icon size={22} strokeWidth={1.8} aria-hidden="true" />
        </div>
      </div>
    </div>
  )
}
