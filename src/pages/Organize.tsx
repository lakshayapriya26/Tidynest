import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, X, XCircle } from 'lucide-react'
import { fileRepository, isDesktopEnvironment } from '../data/repository'
import type { Category, FileRecord, OrganizationOperation, ProposedMove } from '../types'
import type { AppSettings } from '../lib/appSettings'
import {
  buildDestinationPath,
  isVirtualPathOccupied,
  resolveParentFolder,
  smartCategoryOptionsFor,
  uniqueVirtualPath,
} from '../lib/smartCategories'
import { approvablePreviewMoves } from '../lib/organization'

const folderName = (category: string) => category === 'Editing Assets and Plugins' ? 'Editing Assets' : category

const baseName = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path

interface OrganizeProps {
  settings: AppSettings
  onSettingsChange: (settings: AppSettings) => void
}

export function Organize({ settings, onSettingsChange }: OrganizeProps) {
  const [files, setFiles] = useState<FileRecord[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [root, setRoot] = useState(settings.defaultDestination)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [previewMoves, setPreviewMoves] = useState<ProposedMove[]>([])
  const [planning, setPlanning] = useState(false)
  const [applying, setApplying] = useState(false)
  const [result, setResult] = useState<OrganizationOperation | null>(null)
  const [skippedCount, setSkippedCount] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([fileRepository.getFiles(), fileRepository.getCategories()])
      .then(([allFiles, allCategories]) => {
        setFiles(allFiles)
        setCategories(allCategories)
      })
      .catch(err => setError(`Could not load organization data: ${String(err)}`))
  }, [])

  const grouped = useMemo(() => categories.map(category => ({
    category,
    files: files.filter(file => file.category_id === category.id),
  })).filter(group => group.files.length > 0), [files, categories])

  const proposed = useMemo(() => {
    const moves: ProposedMove[] = []
    for (const file of files) {
      if (!selected.has(file.id)) continue
      const category = categories.find(item => item.id === file.category_id)
      const categoryName = folderName(category?.name || 'Other')
      const parentFolder = resolveParentFolder(
        file.category_id,
        category?.name || 'Other',
        settings.categoryFolderNames,
      )
      const requested = buildDestinationPath(root, parentFolder, file.smart_category, file.name)
      const destinationPath = settings.duplicateHandling === 'rename'
        ? uniqueVirtualPath(requested, file.id, files, moves)
        : requested
      const isDuplicate = isVirtualPathOccupied(requested, file.id, files, moves)
      moves.push({
        file_id: file.id,
        file_name: file.name,
        original_path: file.path,
        destination_path: destinationPath,
        category_name: categoryName,
        is_duplicate: isDuplicate,
        conflict_resolution: settings.duplicateHandling,
      })
    }
    return moves
  }, [files, categories, selected, root, settings])

  const toggleFile = (id: number) => {
    setSelected(previous => {
      const next = new Set(previous)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  const toggleCategory = (categoryFiles: FileRecord[]) => {
    setSelected(previous => {
      const next = new Set(previous)
      const allSelected = categoryFiles.every(file => next.has(file.id))
      categoryFiles.forEach(file => allSelected ? next.delete(file.id) : next.add(file.id))
      return next
    })
  }

  const openPreview = async () => {
    setError('')
    setPlanning(true)
    try {
      let planned = proposed
      if (isDesktopEnvironment) {
        if (!fileRepository.planOrganization || !fileRepository.restoreSelectedFolders) {
          throw new Error('Native organization preview is unavailable')
        }
        await fileRepository.restoreSelectedFolders(settings.defaultWatchedFolderId, root)
        planned = await fileRepository.planOrganization(proposed)
      }
      setPreviewMoves(planned)
      setSkippedCount(0)
      setConfirmOpen(true)
    } catch (err) {
      setError(`Could not prepare the organization preview: ${String(err)}`)
    } finally {
      setPlanning(false)
    }
  }

  const apply = async () => {
    if (!root.trim()) {
      setError('Select a destination folder before applying the organization plan.')
      return
    }
    if (settings.confirmBeforeMove && !window.confirm('Apply the organization plan shown in the preview?')) return
    const approvable = approvablePreviewMoves(previewMoves)
    if (approvable.length === 0) {
      setError('No files in the preview can be moved. Skipped and failed items were excluded.')
      return
    }
    setSkippedCount(previewMoves.length - approvable.length)
    setApplying(true)
    setError('')
    try {
      if (isDesktopEnvironment) {
        if (!fileRepository.restoreSelectedFolders) {
          throw new Error('Native folder access is unavailable')
        }
        await fileRepository.restoreSelectedFolders(settings.defaultWatchedFolderId, root)
      }
      const operation = await fileRepository.applyOrganization(approvable.map(move => ({
        file_id: move.file_id,
        destination_path: move.destination_path,
        conflict_resolution: move.conflict_resolution,
      })))
      setResult(operation)
      setSelected(new Set())
      setConfirmOpen(false)
      setFiles(await fileRepository.getFiles())
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setApplying(false)
    }
  }

  const changeSmartCategory = async (fileId: number, value: string) => {
    if (!fileRepository.setSmartCategory) return
    setError('')
    try {
      const updated = await fileRepository.setSmartCategory(fileId, value === '' ? null : value)
      setFiles(previous => previous.map(file => file.id === fileId ? updated : file))
    } catch (err) {
      setError(`Could not update the smart category: ${String(err)}`)
    }
  }

  const selectDestination = async () => {
    setError('')
    try {
      if (!fileRepository.selectDestinationFolder || !fileRepository.restoreSelectedFolders) {
        throw new Error('Native destination folder selection is unavailable')
      }
      const path = await fileRepository.selectDestinationFolder()
      await fileRepository.restoreSelectedFolders(settings.defaultWatchedFolderId, path)
      setRoot(path)
      onSettingsChange({ ...settings, defaultDestination: path })
    } catch (err) {
      setError(`Could not select the destination folder: ${String(err)}`)
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-line bg-surface p-4 shadow-card">
        <div className="flex flex-col gap-3">
          <label htmlFor="organization-destination" className="text-sm font-medium text-ink">Base destination folder</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="organization-destination"
              value={root}
              readOnly={isDesktopEnvironment}
              onChange={event => {
                setRoot(event.target.value)
                onSettingsChange({ ...settings, defaultDestination: event.target.value })
              }}
              className="min-w-0 flex-1 rounded-xl border border-line bg-page px-3 py-2 text-ink read-only:text-muted"
            />
            {isDesktopEnvironment && (
              <button
                type="button"
                onClick={selectDestination}
                className="rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink transition-colors hover:bg-sage-light/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sage-deep"
              >
                Choose destination...
              </button>
            )}
          </div>
          {isDesktopEnvironment && (
            <p className="text-xs text-muted">
              Native moves are implemented but await desktop runtime testing. Choose a destination with the folder picker; moves require the preview and explicit Apply confirmation.
            </p>
          )}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {categories.map(category => (
              <label key={category.id} className="text-xs text-muted">
                {category.name} folder
                <input
                  value={settings.categoryFolderNames[category.id] || folderName(category.name)}
                  onChange={event => onSettingsChange({
                    ...settings,
                    categoryFolderNames: {
                      ...settings.categoryFolderNames,
                      [category.id]: event.target.value,
                    },
                  })}
                  className="mt-1 w-full rounded-lg border border-line bg-page px-2 py-1.5 text-sm text-ink"
                />
              </label>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{selected.size} file(s) selected</p>
        <button
          disabled={planning || selected.size === 0 || !root.trim()}
          onClick={openPreview}
          className="rounded-xl bg-sage px-4 py-2 font-medium text-ink transition-colors hover:bg-sage-deep hover:text-surface disabled:cursor-not-allowed disabled:opacity-40"
        >
          {planning ? 'Checking destination...' : `Preview ${selected.size} operation(s)`}
        </button>
      </div>

      {error && <div className="rounded-xl border border-danger/30 bg-danger-bg p-3 text-danger">{error}</div>}

      {grouped.map(({ category, files: categoryFiles }) => (
        <section key={category.id} className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          <div className="flex min-w-0 items-center gap-3 border-b border-line p-3">
            <input
              type="checkbox"
              checked={categoryFiles.every(file => selected.has(file.id))}
              onChange={() => toggleCategory(categoryFiles)}
              className="shrink-0"
            />
            <h2 className="min-w-0 flex-1 truncate font-semibold text-ink">{folderName(category.name)}</h2>
            <span className="shrink-0 rounded-full bg-sage-light px-2 py-0.5 text-xs text-sage-deep">{categoryFiles.length} files</span>
          </div>
          {categoryFiles.map(file => {
            const smartOptions = smartCategoryOptionsFor(category.name)
            return (
            <label key={file.id} className="grid cursor-pointer grid-cols-[24px_minmax(0,1fr)] gap-3 border-b border-line/60 p-3 last:border-0 hover:bg-sage-light/30">
              <input type="checkbox" checked={selected.has(file.id)} onChange={() => toggleFile(file.id)} />
              <div className="min-w-0">
                <p className="truncate font-medium text-ink">{file.name}</p>
                <p className="truncate text-xs text-muted">{file.path}</p>
                {smartOptions.length > 0 && (
                  <select
                    value={file.smart_category ?? ''}
                    onChange={event => void changeSmartCategory(file.id, event.target.value)}
                    onClick={event => event.stopPropagation()}
                    className="mt-1 max-w-full rounded-lg border border-line bg-page px-2 py-1 text-xs text-ink"
                    aria-label={`Smart category for ${file.name}`}
                  >
                    <option value="">Auto</option>
                    {file.smart_category && !smartOptions.includes(file.smart_category) && (
                      <option value={file.smart_category}>{file.smart_category}</option>
                    )}
                    {smartOptions.map(option => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </select>
                )}
              </div>
            </label>
            )
          })}
        </section>
      ))}

      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-5xl overflow-hidden rounded-2xl border border-line bg-surface shadow-lift">
            <div className="flex items-center justify-between border-b border-line p-4">
              <h2 className="text-lg font-bold text-ink">Confirm organization</h2>
              <button onClick={() => setConfirmOpen(false)} aria-label="Close" className="rounded-lg p-1.5 text-muted transition-colors hover:bg-sage-light/60 hover:text-ink"><X size={18} aria-hidden="true" /></button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-4">
              <p className="mb-3 text-sm font-medium text-ink">
                {previewMoves.length} file(s) in the organization plan
              </p>
              <div className="space-y-2">
                {previewMoves.map(move => (
                  <div key={move.file_id} className="rounded-xl border border-line bg-page p-3 text-sm text-ink">
                    <p>
                      <strong>{move.file_name}</strong>
                      {move.preview_status === 'will_skip' ? (
                        <span className="ml-2 rounded-full bg-warn-bg px-2 py-0.5 text-xs text-warn">will be skipped</span>
                      ) : move.preview_status === 'failed' ? (
                        <span className="ml-2 rounded-full bg-danger-bg px-2 py-0.5 text-xs text-danger">cannot be moved</span>
                      ) : move.is_duplicate && (
                        <span className="ml-2 rounded-full bg-warn-bg px-2 py-0.5 text-xs text-warn">
                          name in use
                        </span>
                      )}
                    </p>
                    <p className="break-all text-muted">From: {move.original_path}</p>
                    <p className="break-all">To: {move.destination_path}</p>
                    {move.is_duplicate && move.preview_status === 'ready' && baseName(move.destination_path) !== move.file_name && (
                      <p className="mt-1 text-xs text-warn">
                        “{move.file_name}” already exists at the destination — it will be moved as “{baseName(move.destination_path)}”.
                      </p>
                    )}
                    {move.preview_error && <p className="mt-1 text-danger">{move.preview_error}</p>}
                  </div>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-3 border-t border-line p-4">
              <button type="button" onClick={() => setConfirmOpen(false)} className="rounded-xl border border-line bg-surface px-4 py-2 text-ink transition-colors hover:bg-sage-light/50">Cancel</button>
              <button disabled={applying} onClick={apply} className="rounded-xl bg-sage px-4 py-2 font-semibold text-ink transition-colors hover:bg-sage-deep hover:text-surface disabled:opacity-50">
                {applying ? 'Applying...' : 'Apply organization'}
              </button>
            </div>
          </div>
        </div>
      )}

      {result && skippedCount > 0 && (
        <p className="text-sm text-muted">
          {skippedCount} file(s) were skipped in the preview and are not part of this operation.
        </p>
      )}

      {result && (
        <div className="grid gap-4 md:grid-cols-2">
          <section className="rounded-2xl border border-success/30 bg-success-bg p-4">
            <h2 className="mb-2 flex items-center gap-2 font-semibold text-success"><CheckCircle2 size={18} aria-hidden="true" />Successful ({result.successful_files})</h2>
            {result.file_operations.filter(item => item.status === 'completed').map(item => <p key={item.file_id} className="break-all text-sm text-ink">{item.destination_path}</p>)}
            {result.successful_files === 0 && <p className="text-sm text-muted">No successful operations</p>}
          </section>
          <section className="rounded-2xl border border-danger/30 bg-danger-bg p-4">
            <h2 className="mb-2 flex items-center gap-2 font-semibold text-danger"><XCircle size={18} aria-hidden="true" />Failed ({result.failed_files})</h2>
            {result.file_operations.filter(item => item.status === 'failed').map(item => <p key={item.file_id} className="text-sm text-ink">{item.error || 'Operation failed'}</p>)}
            {result.failed_files === 0 && <p className="text-sm text-muted">No failed operations</p>}
          </section>
        </div>
      )}
    </div>
  )
}
