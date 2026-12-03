import { useEffect, useMemo, useState } from 'react'
import { fileRepository, isDesktopEnvironment } from '../data/repository'
import type { Category, FileRecord, OrganizationOperation, ProposedMove } from '../types'
import type { AppSettings } from '../lib/appSettings'

const folderName = (category: string) => category === 'Editing Assets and Plugins' ? 'Editing Assets' : category

function splitName(name: string) {
  const dot = name.lastIndexOf('.')
  return dot > 0
    ? { stem: name.slice(0, dot), extension: name.slice(dot) }
    : { stem: name, extension: '' }
}

function comparablePath(path: string) {
  return path.replace(/\\/g, '/').replace(/\/+$/, '').toLocaleLowerCase()
}

function uniqueVirtualPath(requested: string, fileId: number, files: FileRecord[], planned: ProposedMove[]) {
  let destination = requested
  const separator = requested.includes('\\') ? '\\' : '/'
  const { stem, extension } = splitName(requested.split(/[\\/]/).pop() || '')
  const lastSeparator = Math.max(requested.lastIndexOf('/'), requested.lastIndexOf('\\'))
  const directory = lastSeparator >= 0 ? requested.slice(0, lastSeparator) : ''
  let suffix = 2
  while (
    files.some(file => file.id !== fileId && comparablePath(file.path) === comparablePath(destination)) ||
    planned.some(move => move.file_id !== fileId && comparablePath(move.destination_path) === comparablePath(destination))
  ) {
    destination = `${directory ? `${directory}${separator}` : ''}${stem} (${suffix++})${extension}`
  }
  return destination
}

function isVirtualPathOccupied(requested: string, fileId: number, files: FileRecord[], planned: ProposedMove[]) {
  return files.some(file => file.id !== fileId && comparablePath(file.path) === comparablePath(requested)) ||
    planned.some(move => move.file_id !== fileId && comparablePath(move.destination_path) === comparablePath(requested))
}

function joinDestination(root: string, category: string, fileName: string) {
  const separator = root.includes('\\') ? '\\' : '/'
  const cleanRoot = root.replace(/[\\/]+$/, '')
  return [cleanRoot, category, fileName].join(separator)
}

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
      const categoryFolder = settings.categoryFolderNames[file.category_id] || categoryName
      const requested = joinDestination(root, categoryFolder, file.name)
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
    setApplying(true)
    setError('')
    try {
      if (isDesktopEnvironment) {
        if (!fileRepository.restoreSelectedFolders) {
          throw new Error('Native folder access is unavailable')
        }
        await fileRepository.restoreSelectedFolders(settings.defaultWatchedFolderId, root)
      }
      const operation = await fileRepository.applyOrganization(previewMoves.map(move => ({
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
      <div className="rounded-lg border border-slate-700 bg-slate-875 p-4">
        <div className="flex flex-col gap-3">
          <label htmlFor="organization-destination" className="text-sm font-medium text-gray-200">Base destination folder</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="organization-destination"
              value={root}
              readOnly={isDesktopEnvironment}
              onChange={event => {
                setRoot(event.target.value)
                onSettingsChange({ ...settings, defaultDestination: event.target.value })
              }}
              className="min-w-0 flex-1 rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-gray-100 read-only:text-gray-300"
            />
            {isDesktopEnvironment && (
              <button
                type="button"
                onClick={selectDestination}
                className="rounded-lg border border-slate-600 px-3 py-2 text-sm text-gray-200 hover:border-lavender-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F59E0B]"
              >
                Choose destination...
              </button>
            )}
          </div>
          {isDesktopEnvironment && (
            <p className="text-xs text-gray-400">
              Native moves are implemented but await desktop runtime testing. Choose a destination with the folder picker; moves require the preview and explicit Apply confirmation.
            </p>
          )}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {categories.map(category => (
              <label key={category.id} className="text-xs text-gray-400">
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
                  className="mt-1 w-full rounded border border-slate-600 bg-slate-900 px-2 py-1.5 text-sm text-gray-100"
                />
              </label>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-300">{selected.size} file(s) selected</p>
        <button
          disabled={planning || selected.size === 0 || !root.trim()}
          onClick={openPreview}
          className="rounded-lg bg-[#F59E0B] px-4 py-2 font-medium text-[#422006] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {planning ? 'Checking destination...' : `Preview ${selected.size} operation(s)`}
        </button>
      </div>

      {error && <div className="rounded-lg border border-red-800 bg-red-950 p-3 text-red-300">{error}</div>}

      {grouped.map(({ category, files: categoryFiles }) => (
        <section key={category.id} className="overflow-hidden rounded-lg border border-slate-700 bg-slate-875">
          <div className="flex items-center gap-3 border-b border-slate-700 p-3">
            <input
              type="checkbox"
              checked={categoryFiles.every(file => selected.has(file.id))}
              onChange={() => toggleCategory(categoryFiles)}
            />
            <h2 className="font-semibold text-gray-100">{folderName(category.name)}</h2>
            <span className="text-sm text-gray-400">{categoryFiles.length} files</span>
          </div>
          {categoryFiles.map(file => (
            <label key={file.id} className="grid cursor-pointer grid-cols-[24px_minmax(0,1fr)] gap-3 border-b border-slate-800 p-3 last:border-0 hover:bg-slate-800/60">
              <input type="checkbox" checked={selected.has(file.id)} onChange={() => toggleFile(file.id)} />
              <div className="min-w-0">
                <p className="truncate font-medium text-gray-200">{file.name}</p>
                <p className="truncate text-xs text-gray-500">{file.path}</p>
              </div>
            </label>
          ))}
        </section>
      ))}

      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="max-h-[90vh] w-full max-w-5xl overflow-hidden rounded-lg border-2 border-[#F59E0B] bg-[#FEF3C7]">
            <div className="flex items-center justify-between border-b border-[#F59E0B] bg-[#FDE68A] p-4 text-[#422006]">
              <h2 className="text-lg font-bold">Confirm organization</h2>
              <button onClick={() => setConfirmOpen(false)} aria-label="Close">✕</button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-4">
              <p className="mb-3 text-sm font-medium text-[#422006]">
                {previewMoves.length} file(s) in the organization plan
              </p>
              <div className="space-y-2">
                {previewMoves.map(move => (
                  <div key={move.file_id} className="rounded border border-[#F59E0B]/40 bg-white/50 p-3 text-sm text-[#422006]">
                    <p>
                      <strong>{move.file_name}</strong>
                      {move.preview_status === 'will_skip' ? (
                        <span className="ml-2 rounded bg-[#F59E0B] px-2 py-0.5 text-xs">will be skipped</span>
                      ) : move.preview_status === 'failed' ? (
                        <span className="ml-2 rounded bg-red-200 px-2 py-0.5 text-xs text-red-900">cannot be moved</span>
                      ) : move.is_duplicate && (
                        <span className="ml-2 rounded bg-[#F59E0B] px-2 py-0.5 text-xs">
                          safe name
                        </span>
                      )}
                    </p>
                    <p className="break-all opacity-70">From: {move.original_path}</p>
                    <p className="break-all">To: {move.destination_path}</p>
                    {move.preview_error && <p className="mt-1 text-red-900">{move.preview_error}</p>}
                  </div>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-3 border-t border-[#F59E0B] bg-[#FDE68A] p-4">
              <button type="button" onClick={() => setConfirmOpen(false)} className="rounded-lg border border-[#422006]/30 px-4 py-2 text-[#422006]">Cancel</button>
              <button disabled={applying} onClick={apply} className="rounded-lg bg-[#F59E0B] px-4 py-2 font-semibold text-[#422006] disabled:opacity-50">
                {applying ? 'Applying...' : 'Apply organization'}
              </button>
            </div>
          </div>
        </div>
      )}

      {result && (
        <div className="grid gap-4 md:grid-cols-2">
          <section className="rounded-lg border border-emerald-700 bg-emerald-950/40 p-4">
            <h2 className="mb-2 font-semibold text-emerald-300">Successful ({result.successful_files})</h2>
            {result.file_operations.filter(item => item.status === 'completed').map(item => <p key={item.file_id} className="break-all text-sm text-emerald-100">{item.destination_path}</p>)}
            {result.successful_files === 0 && <p className="text-sm text-gray-400">No successful operations</p>}
          </section>
          <section className="rounded-lg border border-red-800 bg-red-950/40 p-4">
            <h2 className="mb-2 font-semibold text-red-300">Failed ({result.failed_files})</h2>
            {result.file_operations.filter(item => item.status === 'failed').map(item => <p key={item.file_id} className="text-sm text-red-100">{item.error || 'Operation failed'}</p>)}
            {result.failed_files === 0 && <p className="text-sm text-gray-400">No failed operations</p>}
          </section>
        </div>
      )}
    </div>
  )
}
