import { useEffect, useState } from 'react'
import { sampleRepository } from '../data/sampleRepository'
import { FilterBar } from '../components/library/FilterBar'
import { FileCard } from '../components/library/FileCard'
import { FileList } from '../components/library/FileList'
import { PreviewPanel } from '../components/preview/PreviewPanel'
import type { FileRecord, Category, SortField, SortDirection } from '../types'

export function Favorites() {
  const [files, setFiles] = useState<FileRecord[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string>('')
  
  // Filter and sort state
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<number | undefined>()
  const [sortField, setSortField] = useState<SortField>('name')
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  
  // Preview state
  const [previewFile, setPreviewFile] = useState<FileRecord | null>(null)

  // Load data on mount
  useEffect(() => {
    loadData()
  }, [])

  // Reload when filters change
  useEffect(() => {
    if (!isLoading) {
      loadFilteredFiles()
    }
  }, [searchQuery, selectedCategory, sortField, sortDirection])

  const loadData = async () => {
    try {
      setIsLoading(true)
      setError('')
      
      const [allFiles, allCategories] = await Promise.all([
        sampleRepository.getFavorites(),
        sampleRepository.getCategories(),
      ])
      
      setFiles(allFiles)
      setCategories(allCategories)
    } catch (err) {
      setError(`Failed to load favorites: ${err}`)
    } finally {
      setIsLoading(false)
    }
  }

  const loadFilteredFiles = async () => {
    try {
      const filtered = await sampleRepository.getFavorites({
        filters: {
          search: searchQuery || undefined,
          category_id: selectedCategory,
        },
        sort: { field: sortField, direction: sortDirection },
      })
      setFiles(filtered)
    } catch (err) {
      setError(`Failed to filter favorites: ${err}`)
    }
  }

  const handleToggleFavorite = async (fileId: number) => {
    try {
      await sampleRepository.toggleFavorite(fileId)
      // Reload files to reflect the change
      loadFilteredFiles()
    } catch (err) {
      setError(`Failed to toggle favorite: ${err}`)
    }
  }

  const isFavorite = (fileId: number) => {
    return files.find(f => f.id === fileId)?.is_favorite || false
  }

  const handleOpenPreview = (file: FileRecord) => {
    setPreviewFile(file)
  }

  const handleClosePreview = () => {
    setPreviewFile(null)
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-gray-400">Loading favorites...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-red-900/30 text-red-400 p-4 rounded-lg mb-6">
        {error}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <FilterBar
        categories={categories}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedCategory={selectedCategory}
        onCategoryChange={setSelectedCategory}
        sortField={sortField}
        onSortFieldChange={setSortField}
        sortDirection={sortDirection}
        onSortDirectionChange={setSortDirection}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
      />

      {files.length === 0 ? (
        <div className="bg-slate-875 rounded-lg shadow-sm border border-slate-700 p-12 text-center">
          <div className="text-6xl mb-4">⭐</div>
          <p className="text-gray-400 mb-2">No favorites yet</p>
          <p className="text-sm text-gray-500">
            Star files in the Library to add them to your favorites
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {files.map((file) => {
            const category = categories.find(c => c.id === file.category_id)
            return (
              <FileCard
                key={file.id}
                file={file}
                category={category || { id: 0, name: 'Unknown' }}
                isFavorite={isFavorite(file.id)}
                onToggleFavorite={handleToggleFavorite}
                onOpenPreview={handleOpenPreview}
              />
            )
          })}
        </div>
      ) : (
        <FileList
          files={files}
          categories={categories}
          isFavorite={isFavorite}
          onToggleFavorite={handleToggleFavorite}
          onOpenPreview={handleOpenPreview}
        />
      )}

      <div className="text-sm text-gray-400">
        {files.length} favorite{files.length !== 1 ? 's' : ''}
      </div>

      {/* Preview Panel */}
      {previewFile && (
        <PreviewPanel
          file={previewFile}
          category={categories.find(c => c.id === previewFile.category_id) || null}
          onClose={handleClosePreview}
          onToggleFavorite={handleToggleFavorite}
        />
      )}
    </div>
  )
}
