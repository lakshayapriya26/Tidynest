import { useEffect, useState } from 'react'
import { FolderSearch } from 'lucide-react'
import { fileRepository } from '../data/repository'
import { EmptyState } from '../components/ui/EmptyState'
import { FilterBar } from '../components/library/FilterBar'
import { FileCard } from '../components/library/FileCard'
import { FileList } from '../components/library/FileList'
import { PreviewPanel } from '../components/preview/PreviewPanel'
import type { FileRecord, Category, SortField, SortDirection } from '../types'

export function Library({ categoryId }: { categoryId?: number }) {
  const [files, setFiles] = useState<FileRecord[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string>('')
  
  // Filter and sort state
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<number | undefined>(categoryId)
  const [sortField, setSortField] = useState<SortField>('name')
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  
  // Preview state
  const [previewFile, setPreviewFile] = useState<FileRecord | null>(null)

  // Load data on mount
  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    setSelectedCategory(categoryId)
  }, [categoryId])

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
        fileRepository.getFiles({ filters: { category_id: categoryId } }),
        fileRepository.getCategories(),
      ])
      
      setFiles(allFiles)
      setCategories(allCategories)
    } catch (err) {
      setError(`Failed to load data: ${err}`)
    } finally {
      setIsLoading(false)
    }
  }

  const loadFilteredFiles = async () => {
    try {
      const filtered = await fileRepository.getFiles({
        filters: {
          search: searchQuery || undefined,
          category_id: selectedCategory,
        },
        sort: { field: sortField, direction: sortDirection },
      })
      setFiles(filtered)
    } catch (err) {
      setError(`Failed to filter files: ${err}`)
    }
  }

  const handleToggleFavorite = async (fileId: number) => {
    try {
      await fileRepository.toggleFavorite(fileId)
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
      <div className="flex h-full items-center justify-center">
        <p className="text-muted">Loading files...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="mb-6 rounded-xl border border-danger/30 bg-danger-bg p-4 text-danger">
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
        <EmptyState
          icon={FolderSearch}
          title={searchQuery || selectedCategory ? 'No files match your filters' : 'No files available'}
          hint={searchQuery || selectedCategory ? 'Try a different search or category' : undefined}
        />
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

      <div className="text-sm text-muted">
        Showing {files.length} file{files.length !== 1 ? 's' : ''}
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
