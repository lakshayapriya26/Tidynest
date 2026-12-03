import { useEffect, useState } from 'react'
import { sampleRepository } from '../data/sampleRepository'
import { StatCard } from '../components/dashboard/StatCard'
import { CategoryStorageChart } from '../components/dashboard/CategoryStorageChart'
import { RecentFilesList } from '../components/dashboard/RecentFilesList'
import { LargestFilesList } from '../components/dashboard/LargestFilesList'
import type { DashboardStats } from '../types'

export function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string>('')

  useEffect(() => {
    loadStats()
  }, [])

  const loadStats = async () => {
    try {
      setIsLoading(true)
      setError('')
      const data = await sampleRepository.getDashboardStats()
      setStats(data)
    } catch (err) {
      setError(`Failed to load dashboard stats: ${err}`)
    } finally {
      setIsLoading(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-gray-400">Loading dashboard...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-red-900/30 text-red-400 p-4 rounded-lg">
        {error}
      </div>
    )
  }

  if (!stats) {
    return (
      <div className="text-gray-400">No data available</div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Files"
          value={stats.total_files}
          icon="📁"
          color="lavender"
        />
        <StatCard
          title="Total Storage"
          value={stats.total_size_bytes}
          icon="💾"
          color="blue"
        />
        <StatCard
          title="Categories"
          value={stats.category_storage.length}
          icon="📊"
          color="green"
        />
        <StatCard
          title="Largest File"
          value={stats.largest_files[0]?.size_bytes || 0}
          icon="📏"
          color="orange"
        />
      </div>

      {/* Charts and Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <CategoryStorageChart categoryStorage={stats.category_storage} />
        <RecentFilesList files={stats.recent_files} />
      </div>

      {/* Largest Files */}
      <LargestFilesList files={stats.largest_files} />
    </div>
  )
}
