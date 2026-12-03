import { useEffect, useState } from 'react'
import { sampleRepository } from '../data/sampleRepository'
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
        sampleRepository.getStorageStats(),
        sampleRepository.getLargestFiles(10)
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
      <div className="flex items-center justify-center h-full">
        <p className="text-gray-400">Loading storage analytics...</p>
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
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
      </div>

      {/* Category Storage Chart */}
      <CategoryStorageChart categoryStorage={stats.category_storage} />

      {/* Category Details Table */}
      <div className="bg-slate-875 rounded-lg shadow-sm border border-slate-700 p-6">
        <h3 className="text-lg font-semibold text-gray-50 mb-4">
          Storage Details by Category
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-700">
                <th className="text-left py-3 px-4 text-sm font-medium text-gray-400">
                  Category
                </th>
                <th className="text-right py-3 px-4 text-sm font-medium text-gray-400">
                  Files
                </th>
                <th className="text-right py-3 px-4 text-sm font-medium text-gray-400">
                  Storage
                </th>
                <th className="text-right py-3 px-4 text-sm font-medium text-gray-400">
                  Percentage
                </th>
              </tr>
            </thead>
            <tbody>
              {stats.category_storage.map((cat) => (
                <tr
                  key={cat.category_id}
                  className="border-b border-slate-700 hover:bg-slate-850 transition-colors"
                >
                  <td className="py-3 px-4 text-gray-300">
                    {cat.category_name}
                  </td>
                  <td className="py-3 px-4 text-right text-gray-400">
                    {cat.file_count}
                  </td>
                  <td className="py-3 px-4 text-right text-gray-400">
                    {formatBytes(cat.size_bytes)}
                  </td>
                  <td className="py-3 px-4 text-right text-gray-400">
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
