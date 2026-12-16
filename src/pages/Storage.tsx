import { useEffect, useState } from 'react'
import { Database, Files } from 'lucide-react'
import { fileRepository } from '../data/repository'
import { formatBytes } from '../lib/utils'
import { StatCard } from '../components/dashboard/StatCard'
import { CategoryStorageChart } from '../components/dashboard/CategoryStorageChart'
import { LargestFilesList } from '../components/dashboard/LargestFilesList'
import type { StorageStats, FileRecord } from '../types'

export function Storage() {
  const [stats, setStats] = useState<StorageStats | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string>('')

  const [largestFiles, setLargestFiles] = useState<FileRecord[]>([])

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    try {
      setIsLoading(true)
      setError('')
      const [data, largest] = await Promise.all([
        fileRepository.getStorageStats(),
        fileRepository.getLargestFiles(10)
      ])
      setStats(data)
      setLargestFiles(largest)
    } catch (err) {
      setError(`Failed to load storage stats: ${err}`)
    } finally {
      setIsLoading(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-muted">Loading storage analytics...</p>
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
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
      </div>

      {/* Category Storage Chart */}
      <CategoryStorageChart categoryStorage={stats.category_storage} />

      {/* Category Details Table */}
      <div className="rounded-2xl border border-line bg-surface p-6 shadow-card">
        <h3 className="mb-4 text-lg font-semibold text-ink">
          Storage Details by Category
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-line">
                <th className="px-4 py-3 text-left text-sm font-medium text-muted">
                  Category
                </th>
                <th className="px-4 py-3 text-right text-sm font-medium text-muted">
                  Files
                </th>
                <th className="px-4 py-3 text-right text-sm font-medium text-muted">
                  Storage
                </th>
                <th className="px-4 py-3 text-right text-sm font-medium text-muted">
                  Percentage
                </th>
              </tr>
            </thead>
            <tbody>
              {stats.category_storage.map((cat) => (
                <tr
                  key={cat.category_id}
                  className="border-b border-line transition-colors last:border-0 hover:bg-sage-light/40"
                >
                  <td className="px-4 py-3 text-ink">
                    {cat.category_name}
                  </td>
                  <td className="px-4 py-3 text-right text-muted">
                    {cat.file_count}
                  </td>
                  <td className="px-4 py-3 text-right text-muted">
                    {formatBytes(cat.size_bytes)}
                  </td>
                  <td className="px-4 py-3 text-right text-muted">
                    {cat.percentage.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Largest Files */}
      <LargestFilesList files={largestFiles} />
    </div>
  )
}
