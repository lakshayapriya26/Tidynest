import { useEffect, useState } from 'react'
import { sampleRepository } from '../data/sampleRepository'
import { formatBytes } from '../lib/utils'
import type { FileRecord, FileSource } from '../types'

interface SourceCollection {
  name: string
  icon: string
  count: number
  storage: number
  filter: string | null
}

export function Sources() {
  const [files, setFiles] = useState<FileRecord[]>([])
  const [sources, setSources] = useState<FileSource[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string>('')
  const [selectedSource, setSelectedSource] = useState<string | null>(null)

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    try {
      setIsLoading(true)
      setError('')
      const allFiles = await sampleRepository.getFiles()
      const sourceRecords = await Promise.all(allFiles.map(file => sampleRepository.getFileSource(file.id)))
      const allSources = sourceRecords.filter((source): source is FileSource => source !== null)
      setFiles(allFiles)
      setSources(allSources)
    } catch (err) {
      setError(`Failed to load sources: ${err}`)
    } finally {
      setIsLoading(false)
    }
  }

  const getSourceCollections = (): SourceCollection[] => {
    const collections: SourceCollection[] = []

    // Pinterest collection
    const pinterestFiles = files.filter(f => {
      const source = sources.find(s => s.file_id === f.id)
      return source?.website === 'pinterest.com'
    })
    if (pinterestFiles.length > 0) {
      collections.push({
        name: 'Pinterest',
        icon: '📌',
        count: pinterestFiles.length,
        storage: pinterestFiles.reduce((sum, f) => sum + f.size_bytes, 0),
        filter: 'pinterest.com',
      })
    }

    // Chrome Downloads collection
    const chromeFiles = files.filter(f => {
      const source = sources.find(s => s.file_id === f.id)
      return source?.browser === 'Chrome'
    })
    if (chromeFiles.length > 0) {
      collections.push({
        name: 'Chrome Downloads',
        icon: '🌐',
        count: chromeFiles.length,
        storage: chromeFiles.reduce((sum, f) => sum + f.size_bytes, 0),
        filter: 'Chrome',
      })
    }

    // Other Websites collection
    const otherWebsiteFiles = files.filter(f => {
      const source = sources.find(s => s.file_id === f.id)
      return source?.website && source.website !== 'pinterest.com' && source.website !== 'unknown'
    })
    if (otherWebsiteFiles.length > 0) {
      collections.push({
        name: 'Other Websites',
        icon: '🌍',
        count: otherWebsiteFiles.length,
        storage: otherWebsiteFiles.reduce((sum, f) => sum + f.size_bytes, 0),
        filter: 'other-websites',
      })
    }

    // Unknown Sources collection
    const unknownFiles = files.filter(f => {
      const source = sources.find(s => s.file_id === f.id)
      return !source || source.website === 'unknown'
    })
    if (unknownFiles.length > 0) {
      collections.push({
        name: 'Unknown Sources',
        icon: '❓',
        count: unknownFiles.length,
        storage: unknownFiles.reduce((sum, f) => sum + f.size_bytes, 0),
        filter: 'unknown',
      })
    }

    return collections
  }

  const handleSourceClick = async (filter: string | null) => {
    if (!filter) {
      setSelectedSource(null)
      setFiles(await sampleRepository.getFiles())
      return
    }

    setSelectedSource(filter)
    const allFiles = await sampleRepository.getFiles()
    setFiles(allFiles.filter(file => {
      const source = sources.find(item => item.file_id === file.id)
      if (filter === 'pinterest.com') return source?.website === filter
      if (filter === 'Chrome') return source?.browser === filter
      if (filter === 'other-websites') return Boolean(source?.website && source.website !== 'pinterest.com' && source.website !== 'unknown')
      return !source || !source.website || source.website === 'unknown'
    }))
  }

  const getFileSource = (fileId: number): FileSource | null => {
    return sources.find(s => s.file_id === fileId) || null
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-gray-400">Loading sources...</p>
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

  const collections = getSourceCollections()

  return (
    <div className="space-y-6">
      {selectedSource ? (
        <>
          {/* Back button */}
          <button
            onClick={() => handleSourceClick(null)}
            className="px-4 py-2 bg-slate-875 hover:bg-slate-850 text-gray-300 rounded-lg text-sm font-medium transition-colors border border-slate-700"
          >
            ← Back to Collections
          </button>

          {/* Filtered files */}
          <div className="bg-slate-875 rounded-lg shadow-sm border border-slate-700 p-6">
            <h3 className="text-lg font-semibold text-gray-50 mb-4">
              {selectedSource === 'pinterest.com' ? 'Pinterest' : 
               selectedSource === 'Chrome' ? 'Chrome Downloads' :
               selectedSource === 'unknown' ? 'Unknown Sources' : 'Files'}
            </h3>
            <div className="space-y-2">
              {files.map((file) => {
                const source = getFileSource(file.id)
                return (
                  <div
                    key={file.id}
                    className="flex items-center justify-between py-3 px-4 rounded-lg hover:bg-slate-850 transition-colors border border-slate-700"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-300 truncate">
                        {file.name}
                      </p>
                      <div className="flex items-center gap-4 mt-1">
                        <span className="text-xs text-gray-500">
                          {source?.website || source?.browser || 'Unknown'}
                        </span>
                        {source?.page_url && (
                          <a
                            href={source.page_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-lavender-400 hover:underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            View Source
                          </a>
                        )}
                      </div>
                    </div>
                    <div className="text-right ml-4">
                      <p className="text-sm text-gray-400">
                        {formatBytes(file.size_bytes)}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
            {files.length === 0 && (
              <p className="text-gray-400 text-center py-8">No files in this collection</p>
            )}
          </div>
        </>
      ) : (
        <>
          {/* Source Collections */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {collections.map((collection) => (
              <div
                key={collection.name}
                onClick={() => handleSourceClick(collection.filter)}
                className="bg-slate-875 rounded-lg shadow-sm border border-slate-700 p-6 hover:shadow-md hover:border-lavender-400/50 transition-all cursor-pointer"
              >
                <div className="flex items-center gap-3 mb-4">
                  <span className="text-3xl">{collection.icon}</span>
                  <h3 className="text-lg font-semibold text-gray-50">
                    {collection.name}
                  </h3>
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-400">Files</span>
                    <span className="text-gray-300 font-medium">{collection.count}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-400">Storage</span>
                    <span className="text-gray-300 font-medium">
                      {formatBytes(collection.storage)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* All Sources Table */}
          <div className="bg-slate-875 rounded-lg shadow-sm border border-slate-700 p-6">
            <h3 className="text-lg font-semibold text-gray-50 mb-4">
              Source Metadata
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-700">
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-400">
                      File
                    </th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-400">
                      Website
                    </th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-400">
                      Browser
                    </th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-400">
                      Captured
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {files.slice(0, 10).map((file) => {
                    const source = getFileSource(file.id)
                    return (
                      <tr
                        key={file.id}
                        className="border-b border-slate-700 hover:bg-slate-850 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <p className="text-sm text-gray-300 truncate max-w-xs">
                            {file.name}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-400">
                          {source?.website || '-'}
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-400">
                          {source?.browser || '-'}
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-400">
                          {source?.captured_at 
                            ? new Date(source.captured_at).toLocaleDateString()
                            : '-'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
