import { useEffect, useState } from 'react'
import { Database, File, Files, LayoutGrid } from 'lucide-react'
import { fileRepository } from '../data/repository'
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
      const data = await fileRepository.getDashboardStats()
      setStats(data)
    } catch (err) {
      setError(`Failed to load dashboard stats: ${err}`)
    } finally {
      setIsLoading(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-muted">Loading dashboard...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-xl border border-danger/30 bg-danger-bg p-4 text-danger">
        {error}
      </div>
    )
  }

  if (!stats) {
    return (
      <div className="text-muted">No data available</div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Files"
          value={stats.total_files}
          icon={Files}
          color="sage"
        />
        <StatCard
          title="Total Storage"
          value={stats.total_size_bytes}
          icon={Database}
          color="beige"
        />
        <StatCard
          title="Categories"
          value={stats.category_storage.length}
          icon={LayoutGrid}
          color="blush"
        />
        <StatCard
          title="Largest File"
          value={stats.largest_files[0]?.size_bytes || 0}
          icon={File}
          color="taupe"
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
