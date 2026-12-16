import { useEffect, useState } from 'react'
import { Globe, HelpCircle, Pin, ArrowLeft } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { fileRepository } from '../data/repository'
import { formatBytes } from '../lib/utils'
import type { FileRecord, FileSource } from '../types'

interface SourceCollection {
  name: string
  icon: LucideIcon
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
      const allFiles = await fileRepository.getFiles()
      const sourceRecords = await Promise.all(allFiles.map(file => fileRepository.getFileSource(file.id)))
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
        icon: Pin,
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
        icon: Globe,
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
        icon: Globe,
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
        icon: HelpCircle,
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
      setFiles(await fileRepository.getFiles())
      return
    }

    setSelectedSource(filter)
    const allFiles = await fileRepository.getFiles()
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
      <div className="flex h-full items-center justify-center">
        <p className="text-muted">Loading sources...</p>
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

  const collections = getSourceCollections()

  return (
    <div className="space-y-6">
      {selectedSource ? (
        <>
          {/* Back button */}
          <button
            onClick={() => handleSourceClick(null)}
            className="rounded-xl border border-line bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-sage-light/50"
          >
            <ArrowLeft size={16} className="mr-1 inline-block align-[-2px]" aria-hidden="true" /> Back to Collections
          </button>

          {/* Filtered files */}
          <div className="rounded-2xl border border-line bg-surface p-6 shadow-card">
            <h3 className="mb-4 text-lg font-semibold text-ink">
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
                    className="flex items-center justify-between rounded-xl border border-line px-4 py-3 transition-colors hover:bg-sage-light/40"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">
                        {file.name}
                      </p>
                      <div className="mt-1 flex items-center gap-4">
                        <span className="text-xs text-muted">
                          {source?.website || source?.browser || 'Unknown'}
                        </span>
                        {source?.page_url && (
                          <a
                            href={source.page_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-sage-deep hover:underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            View Source
                          </a>
                        )}
                      </div>
                    </div>
                    <div className="ml-4 text-right">
                      <p className="text-sm text-muted">
                        {formatBytes(file.size_bytes)}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
            {files.length === 0 && (
              <p className="py-8 text-center text-muted">No files in this collection</p>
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
                className="cursor-pointer rounded-2xl border border-line bg-surface p-6 shadow-card transition-all hover:-translate-y-0.5 hover:border-sage hover:shadow-lift"
              >
                <div className="mb-4 flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-sage-light text-sage-deep">
                    <collection.icon size={22} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <h3 className="text-lg font-semibold text-ink">
                    {collection.name}
                  </h3>
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted">Files</span>
                    <span className="font-medium text-ink">{collection.count}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted">Storage</span>
                    <span className="font-medium text-ink">
                      {formatBytes(collection.storage)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* All Sources Table */}
          <div className="rounded-2xl border border-line bg-surface p-6 shadow-card">
            <h3 className="mb-4 text-lg font-semibold text-ink">
              Source Metadata
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-line">
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted">
                      File
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted">
                      Website
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted">
                      Browser
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted">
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
                        className="border-b border-line transition-colors last:border-0 hover:bg-sage-light/40"
                      >
                        <td className="px-4 py-3">
                          <p className="max-w-xs truncate text-sm text-ink">
                            {file.name}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-sm text-muted">
                          {source?.website || '-'}
                        </td>
                        <td className="px-4 py-3 text-sm text-muted">
                          {source?.browser || '-'}
                        </td>
                        <td className="px-4 py-3 text-sm text-muted">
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
