import { formatBytes } from '../../lib/utils'

interface StatCardProps {
  title: string
  value: string | number
  icon: string
  color?: 'lavender' | 'blue' | 'green' | 'orange' | 'red'
}

const colorClasses = {
  lavender: 'bg-lavender-400/20 text-lavender-400',
  blue: 'bg-blue-400/20 text-blue-400',
  green: 'bg-green-400/20 text-green-400',
  orange: 'bg-orange-400/20 text-orange-400',
  red: 'bg-red-400/20 text-red-400',
}

export function StatCard({ title, value, icon, color = 'lavender' }: StatCardProps) {
  return (
    <div className="bg-slate-875 rounded-lg shadow-sm border border-slate-700 p-6">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-gray-400 mb-1">
            {title}
          </p>
          <p className="text-2xl font-bold text-gray-50">
            {typeof value === 'number' && value > 1000 ? formatBytes(value) : value}
          </p>
        </div>
        <div className={`w-12 h-12 rounded-lg flex items-center justify-center text-2xl ${colorClasses[color]}`}>
          {icon}
        </div>
      </div>
    </div>
  )
}
