import type Database from '@tauri-apps/plugin-sql'
import type {
  Category,
  DashboardStats,
  FileQueryOptions,
  FileRecord,
  FileSource,
  FolderRestoreResult,
  OrganizationMoveRequest,
  OrganizationOperation,
  ProposedMove,
  ScanProgress,
  ScanWarning,
  StorageStats,
  WatchedFolder,
} from '../types'
import type { FileRepository } from './FileRepository'
import { DEFAULT_DESKTOP_APP_SETTINGS, parseStoredAppSettings } from '../lib/appSettings'

const DATABASE_PATH = 'sqlite:tidynest.db'
const CATEGORY_NAMES = [
  'Images',
  'Videos',
  'Audio',
  'Documents',
  'Archives',
  'Editing Assets',
  'Installers',
  'Other',
]

const CATEGORY_EXTENSIONS: Record<string, string[]> = {
  Images: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp'],
  Videos: ['mp4', 'mov', 'avi', 'mkv', 'webm'],
  Audio: ['mp3', 'wav', 'm4a', 'flac', 'ogg', 'aac'],
  Documents: ['pdf', 'doc', 'docx', 'txt', 'ppt', 'pptx', 'xls', 'xlsx'],
  Archives: ['zip', 'rar', '7z', 'tar', 'gz'],
  'Editing Assets': ['drx', 'drfx', 'cube', 'lut'],
  Installers: ['exe', 'msi'],
}

const SORT_COLUMNS = {
  name: 'name',
  size_bytes: 'size_bytes',
  modified_at: 'modified_at',
  created_at: 'created_at',
} as const

interface DatabaseFile extends Omit<FileRecord, 'is_favorite' | 'is_missing' | 'smart_category_manual'> {
  is_favorite: number | boolean
  is_missing: number | boolean
  smart_category_manual?: number | boolean
}

interface DatabaseCategoryStorage {
  category_id: number
  category_name: string
  size_bytes: number
  file_count: number
}

interface DatabaseOperation {
  id: number
  created_at: string
  status: OrganizationOperation['status']
  undone_at: string | null
  operation_type: 'apply' | 'undo' | null
}

interface DatabaseOperationItem {
  id: number
  file_id: number | null
  from_path: string
  to_path: string
  status: 'pending' | 'completed' | 'failed' | 'undone'
  error: string | null
}

interface NativeScannedFile {
  path: string
  name: string
  extension: string | null
  size_bytes: number
  created_at: string | null
  modified_at: string | null
  category: string
  smart_category?: string | null
}

function mapFile(row: DatabaseFile): FileRecord {
  return {
    ...row,
    is_favorite: Boolean(row.is_favorite),
    is_missing: Boolean(row.is_missing),
    smart_category: row.smart_category ?? null,
    smart_category_manual: Boolean(row.smart_category_manual),
  }
}

function normalizeTimestamp(value: string | null): string | null {
  if (!value) return null
  if (/^\d+$/.test(value)) {
    const date = new Date(Number(value) * 1000)
    return Number.isNaN(date.getTime()) ? null : date.toISOString()
  }
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function comparablePath(path: string): string {
  return path.replace(/\\/g, '/').replace(/\/+$/, '').toLocaleLowerCase()
}

function fileName(path: string): string {
  return path.split(/[\\/]/).pop() || path
}

function categoryName(name: string): string {
  return CATEGORY_NAMES.includes(name) ? name : 'Other'
}

export class NativeFileRepository implements FileRepository {
  private databasePromise: Promise<Database> | null = null

  private async database(): Promise<Database> {
    if (!this.databasePromise) {
      this.databasePromise = this.openDatabase()
    }
    try {
      return await this.databasePromise
    } catch (error) {
      this.databasePromise = null
      throw new Error(`Database connection failed: ${String(error)}`)
    }
  }

  private async openDatabase(): Promise<Database> {
    try {
      const { default: DatabaseConstructor } = await import('@tauri-apps/plugin-sql')
      const database = await DatabaseConstructor.load(DATABASE_PATH)

      for (const name of CATEGORY_NAMES) {
        await database.execute(
          'INSERT OR IGNORE INTO categories (name) VALUES ($1)',
          [name],
        )
      }

      const seededCategories = await database.select<Category[]>('SELECT id, name FROM categories')
      const seededIds = new Map(seededCategories.map(category => [category.name, category.id]))
      for (const [name, extensions] of Object.entries(CATEGORY_EXTENSIONS)) {
        const id = seededIds.get(name)
        if (id === undefined) continue
        for (const extension of extensions) {
          await database.execute(
            'INSERT OR IGNORE INTO extension_rules (extension, category_id) VALUES ($1, $2)',
            [extension, id],
          )
        }
      }

      await this.recoverPendingOperations(database)

      return database
    } catch (error) {
      throw new Error(`Failed to open database at ${DATABASE_PATH}: ${String(error)}`)
    }
  }

  private async recoverPendingOperations(database: Database): Promise<void> {
    const pendingOperations = await database.select<Array<{
      id: number
      operation_type: 'apply' | 'undo' | null
    }>>(
      "SELECT id, operation_type FROM operations WHERE status IN ('pending', 'in_progress')",
    )

    if (pendingOperations.length === 0) return

    for (const operation of pendingOperations) {
      try {
        await this.recoverOperation(database, operation.id, operation.operation_type ?? null)
      } catch (error) {
        // A failed recovery leaves the operation pending so it is retried on
        // the next launch instead of being silently discarded.
        console.error(`Crash recovery failed for operation ${operation.id}:`, error)
      }
    }
  }

  private async recoverOperation(
    database: Database,
    operationId: number,
    operationType: 'apply' | 'undo' | null,
  ): Promise<void> {
    if (operationType === null) {
      // Legacy operations predate direction tracking. Never guess whether an
      // interrupted move was an apply or an undo: fail unresolved items so
      // they require manual review instead of being restored incorrectly.
      await database.execute(
        `UPDATE operation_items SET status = 'failed',
           error = 'Legacy operation without recorded direction; manual review required'
         WHERE operation_id = $1 AND status = 'pending'`,
        [operationId],
      )
    } else {
      const items = await database.select<DatabaseOperationItem[]>(
        `SELECT id, file_id, from_path, to_path, status, error
         FROM operation_items WHERE operation_id = $1 AND status = 'pending'`,
        [operationId],
      )
      const { invoke } = await import('@tauri-apps/api/core')
      for (const item of items) {
        await this.recoverOperationItem(database, invoke, operationType, item)
      }
    }

    await this.finalizeRecoveredOperation(database, operationId, operationType)
  }

  private async recoverOperationItem(
    database: Database,
    invoke: typeof import('@tauri-apps/api/core').invoke,
    operationType: 'apply' | 'undo',
    item: DatabaseOperationItem,
  ): Promise<void> {
    if (item.file_id === null) {
      await database.execute(
        `UPDATE operation_items SET status = 'failed', error = 'Operation item has no file record'
         WHERE id = $1`,
        [item.id],
      )
      return
    }
    const fileId = item.file_id

    const fromCheck = await invoke<{ path: string; exists: boolean }>(
      'check_path_exists',
      { path: item.from_path },
    )
    const toCheck = await invoke<{ path: string; exists: boolean }>(
      'check_path_exists',
      { path: item.to_path },
    )
    const fromExists = fromCheck.exists
    const toExists = toCheck.exists
    const fileExists = fromExists || toExists

    // Filesystem reconciliation never moves files; it only aligns the database
    // with the state the interrupted operation actually produced. Item paths
    // always keep the original apply direction, so a completed undo leaves the
    // file at from_path.
    //
    // Ordering invariant: the files row is always updated BEFORE the item
    // status. If the app crashes between the two writes the item stays
    // 'pending' and the next recovery re-derives the same outcome, so the pair
    // always converges.
    if (operationType === 'apply' && !fromExists && toExists) {
      await database.execute(
        'UPDATE files SET path = $1, name = $2, is_missing = 0 WHERE id = $3',
        [item.to_path, fileName(item.to_path), fileId],
      )
    } else if (operationType === 'undo' && fromExists && !toExists) {
      await database.execute(
        'UPDATE files SET path = $1, name = $2, is_missing = 0 WHERE id = $3',
        [item.from_path, fileName(item.from_path), fileId],
      )
    } else if (!fileExists) {
      await database.execute(
        'UPDATE files SET is_missing = 1 WHERE id = $1',
        [fileId],
      )
    } else {
      // The file observably exists at one of the recorded locations (for
      // example it reappeared at the original path), so it is not missing.
      await database.execute(
        'UPDATE files SET is_missing = 0 WHERE id = $1',
        [fileId],
      )
    }

    let status: DatabaseOperationItem['status']
    let error: string | null = null
    if (operationType === 'apply') {
      if (fromExists && !toExists) {
        status = 'failed'
        error = 'File move did not complete before application closed'
      } else if (!fromExists && toExists) {
        status = 'completed'
      } else if (!fromExists && !toExists) {
        status = 'failed'
        error = 'File is missing from both original and destination locations'
      } else {
        status = 'failed'
        error = 'File exists at both original and destination locations; manual review required'
      }
    } else {
      if (fromExists && !toExists) {
        status = 'undone'
      } else if (!fromExists && toExists) {
        status = 'completed'
        error = 'Undo did not complete before application closed'
      } else if (!fromExists && !toExists) {
        status = 'failed'
        error = 'File is missing from both original and destination locations'
      } else {
        status = 'failed'
        error = 'File exists at both original and destination locations; manual review required'
      }
    }

    await database.execute(
      'UPDATE operation_items SET status = $1, error = $2 WHERE id = $3',
      [status, error, item.id],
    )
  }

  private async finalizeRecoveredOperation(
    database: Database,
    operationId: number,
    operationType: 'apply' | 'undo' | null,
  ): Promise<void> {
    // Finalize from every item, including ones resolved before the crash, so
    // partially completed operations stay accurate. This runs even when no
    // items were pending so an operation interrupted after its last item write
    // is still closed out instead of staying pending forever.
    const items = await database.select<Array<{ status: DatabaseOperationItem['status'] }>>(
      'SELECT status FROM operation_items WHERE operation_id = $1',
      [operationId],
    )
    let completed = 0
    let undone = 0
    let failed = 0
    let pending = 0
    for (const item of items) {
      if (item.status === 'completed') completed += 1
      else if (item.status === 'undone') undone += 1
      else if (item.status === 'failed') failed += 1
      else pending += 1
    }

    const isUndoOperation = operationType === 'undo'
    let status: OrganizationOperation['status']
    let undoneAt: string | null = null
    if (pending > 0) {
      status = 'pending'
    } else if (isUndoOperation && undone > 0) {
      if (completed === 0 && failed === 0) {
        status = 'undone'
        undoneAt = new Date().toISOString()
      } else {
        status = 'partially_completed'
      }
    } else if (failed === 0) {
      status = 'completed'
    } else if (completed + undone === 0) {
      status = 'failed'
    } else {
      status = 'partially_completed'
    }

    // status, undone_at, and operation_type are written together so history
    // never observes an undone operation without its timestamp. An undo that
    // resolved with nothing undone reverts to 'apply' (matching the live undo
    // failure path); legacy NULL direction is preserved.
    const recoveredType = operationType === null ? null : undone > 0 ? 'undo' : 'apply'
    await database.execute(
      'UPDATE operations SET status = $1, undone_at = $2, operation_type = $3 WHERE id = $4',
      [status, undoneAt, recoveredType, operationId],
    )
  }

  private async selectFiles(query: string, values: unknown[] = []): Promise<FileRecord[]> {
    const database = await this.database()
    const rows = await database.select<DatabaseFile[]>(query, values)
    return rows.map(mapFile)
  }

  private async upsertScannedFiles(
    folderId: number,
    files: NativeScannedFile[],
  ): Promise<void> {
    if (files.length === 0) return
    const database = await this.database()
    const categories = await database.select<Category[]>('SELECT id, name FROM categories')
    const categoryIds = new Map(categories.map(category => [category.name, category.id]))
    const scannedAt = new Date().toISOString()

    for (let offset = 0; offset < files.length; offset += 80) {
      const batch = files.slice(offset, offset + 80)
      const values: unknown[] = []
      const tuples = batch.map((file, index) => {
        const base = index * 11
        values.push(
          folderId,
          file.path,
          file.name,
          file.extension,
          categoryIds.get(categoryName(file.category)) ?? categoryIds.get('Other'),
          file.size_bytes,
          normalizeTimestamp(file.created_at),
          normalizeTimestamp(file.modified_at),
          scannedAt,
          file.smart_category ?? null,
          0,
        )
        return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10}, $${base + 11})`
      })

      await database.execute(
        `INSERT INTO files (
          folder_id, path, name, extension, category_id, size_bytes,
          created_at, modified_at, scanned_at, smart_category, smart_category_manual
        ) VALUES ${tuples.join(', ')}
        ON CONFLICT(path) DO UPDATE SET
          folder_id = excluded.folder_id,
          name = excluded.name,
          extension = excluded.extension,
          category_id = excluded.category_id,
          size_bytes = excluded.size_bytes,
          created_at = excluded.created_at,
          modified_at = excluded.modified_at,
          is_missing = 0,
          scanned_at = excluded.scanned_at,
          smart_category = CASE
            WHEN files.smart_category_manual = 1 THEN files.smart_category
            ELSE excluded.smart_category
          END,
          smart_category_manual = files.smart_category_manual`,
        values,
      )
    }
  }

  async getFiles(options?: FileQueryOptions): Promise<FileRecord[]> {
    const where = ['is_missing = 0']
    const values: unknown[] = []
    const addValue = (value: unknown) => {
      values.push(value)
      return `$${values.length}`
    }

    const filters = options?.filters
    if (filters?.search) {
      const escapedSearch = filters.search.replace(/[!%_]/g, character => `!${character}`)
      const placeholder = addValue(`%${escapedSearch}%`)
      where.push(`name LIKE ${placeholder} ESCAPE '!' COLLATE NOCASE`)
    }
    if (filters?.category_id !== undefined) {
      where.push(`category_id = ${addValue(filters.category_id)}`)
    }
    if (filters?.is_favorite !== undefined) {
      where.push(`is_favorite = ${addValue(filters.is_favorite ? 1 : 0)}`)
    }
    if (filters?.source) {
      const source = addValue(filters.source)
      where.push(`EXISTS (
        SELECT 1 FROM file_sources
        WHERE file_sources.file_id = files.id
          AND (file_sources.website = ${source} OR file_sources.browser = ${source})
      )`)
    }

    const sortField = options?.sort?.field ?? 'name'
    const sortColumn = SORT_COLUMNS[sortField] ?? 'name'
    const sortDirection = options?.sort?.direction === 'desc' ? 'DESC' : 'ASC'
    let query = `SELECT files.* FROM files WHERE ${where.join(' AND ')}
      ORDER BY ${sortColumn} ${sortDirection}`

    if (options?.limit !== undefined && options.limit > 0) {
      query += ` LIMIT ${addValue(options.limit)}`
    } else if (options?.offset !== undefined && options.offset > 0) {
      query += ' LIMIT -1'
    }
    if (options?.offset !== undefined && options.offset > 0) {
      query += ` OFFSET ${addValue(options.offset)}`
    }

    return this.selectFiles(query, values)
  }

  getFilesByCategory(categoryId: number, options?: FileQueryOptions): Promise<FileRecord[]> {
    return this.getFiles({
      ...options,
      filters: { ...options?.filters, category_id: categoryId },
    })
  }

  searchFiles(query: string, options?: FileQueryOptions): Promise<FileRecord[]> {
    return this.getFiles({
      ...options,
      filters: { ...options?.filters, search: query },
    })
  }

  async getFileById(id: number): Promise<FileRecord | null> {
    const rows = await this.selectFiles('SELECT * FROM files WHERE id = $1', [id])
    return rows[0] ?? null
  }

  async toggleFavorite(fileId: number): Promise<FileRecord> {
    const file = await this.getFileById(fileId)
    if (!file) throw new Error(`File with id ${fileId} not found`)
    const database = await this.database()
    await database.execute(
      'UPDATE files SET is_favorite = $1 WHERE id = $2',
      [file.is_favorite ? 0 : 1, fileId],
    )
    const updated = await this.getFileById(fileId)
    if (!updated) throw new Error(`File with id ${fileId} was not available after updating`)
    return updated
  }

  async setSmartCategory(fileId: number, smartCategory: string | null): Promise<FileRecord> {
    const file = await this.getFileById(fileId)
    if (!file) throw new Error(`File with id ${fileId} not found`)
    const database = await this.database()
    await database.execute(
      'UPDATE files SET smart_category = $1, smart_category_manual = $2 WHERE id = $3',
      [smartCategory, smartCategory === null ? 0 : 1, fileId],
    )
    const updated = await this.getFileById(fileId)
    if (!updated) throw new Error(`File with id ${fileId} was not available after updating`)
    return updated
  }

  getFavorites(options?: FileQueryOptions): Promise<FileRecord[]> {
    return this.getFiles({
      ...options,
      filters: { ...options?.filters, is_favorite: true },
    })
  }

  async getStorageStats(): Promise<StorageStats> {
    const categoryStorage = await this.getCategoryStorage()
    return {
      total_files: categoryStorage.reduce((sum, item) => sum + item.file_count, 0),
      total_size_bytes: categoryStorage.reduce((sum, item) => sum + item.size_bytes, 0),
      category_storage: categoryStorage,
    }
  }

  async getCategoryStorage(): Promise<StorageStats['category_storage']> {
    const database = await this.database()
    const rows = await database.select<DatabaseCategoryStorage[]>(`
      SELECT categories.id AS category_id,
        categories.name AS category_name,
        COALESCE(SUM(files.size_bytes), 0) AS size_bytes,
        COUNT(files.id) AS file_count
      FROM categories
      LEFT JOIN files
        ON files.category_id = categories.id AND files.is_missing = 0
      GROUP BY categories.id, categories.name
      ORDER BY categories.id
    `)
    const totalSize = rows.reduce((sum, row) => sum + Number(row.size_bytes), 0)
    return rows.map(row => ({
      category_id: Number(row.category_id),
      category_name: row.category_name,
      size_bytes: Number(row.size_bytes),
      file_count: Number(row.file_count),
      percentage: totalSize > 0 ? (Number(row.size_bytes) / totalSize) * 100 : 0,
    }))
  }

  async getDashboardStats(): Promise<DashboardStats> {
    const storage = await this.getStorageStats()
    const [recentFiles, largestFiles] = await Promise.all([
      this.getRecentFiles(5),
      this.getLargestFiles(5),
    ])
    return {
      total_files: storage.total_files,
      total_size_bytes: storage.total_size_bytes,
      category_storage: storage.category_storage,
      recent_files: recentFiles,
      largest_files: largestFiles,
    }
  }

  getRecentFiles(limit = 10): Promise<FileRecord[]> {
    return this.getFiles({
      sort: { field: 'modified_at', direction: 'desc' },
      limit,
    })
  }

  getLargestFiles(limit = 10): Promise<FileRecord[]> {
    return this.getFiles({
      sort: { field: 'size_bytes', direction: 'desc' },
      limit,
    })
  }

  async getCategories(): Promise<Category[]> {
    const database = await this.database()
    return database.select<Category[]>('SELECT id, name FROM categories ORDER BY id')
  }

  async getCategoryById(id: number): Promise<Category | null> {
    const database = await this.database()
    const rows = await database.select<Category[]>('SELECT id, name FROM categories WHERE id = $1', [id])
    return rows[0] ?? null
  }

  async getCategoryByName(name: string): Promise<Category | null> {
    const database = await this.database()
    const rows = await database.select<Category[]>('SELECT id, name FROM categories WHERE name = $1', [name])
    return rows[0] ?? null
  }

  async getFileSource(fileId: number): Promise<FileSource | null> {
    const database = await this.database()
    const rows = await database.select<FileSource[]>(
      'SELECT file_id, website, browser, page_url, referrer_url, download_url, captured_at FROM file_sources WHERE file_id = $1',
      [fileId],
    )
    return rows[0] ?? null
  }

  async getSources(): Promise<string[]> {
    const database = await this.database()
    const rows = await database.select<Array<{ source: string }>>(`
      SELECT website AS source FROM file_sources WHERE website IS NOT NULL AND website != ''
      UNION
      SELECT browser AS source FROM file_sources WHERE browser IS NOT NULL AND browser != ''
      ORDER BY source
    `)
    return rows.map(row => row.source)
  }

  getFilesBySource(source: string, options?: FileQueryOptions): Promise<FileRecord[]> {
    return this.getFiles({
      ...options,
      filters: { ...options?.filters, source },
    })
  }

  async getWatchedFolders(): Promise<WatchedFolder[]> {
    const database = await this.database()
    return database.select<WatchedFolder[]>(
      'SELECT id, path, last_scanned_at FROM watched_folders WHERE is_watched = 1 ORDER BY id',
    )
  }

  async addWatchedFolder(path: string): Promise<WatchedFolder> {
    const database = await this.database()
    await database.execute(
      `INSERT INTO watched_folders (path, is_watched)
       VALUES ($1, 1)
       ON CONFLICT(path) DO UPDATE SET is_watched = 1`,
      [path],
    )
    const folders = await database.select<WatchedFolder[]>(
      'SELECT id, path, last_scanned_at FROM watched_folders WHERE path = $1',
      [path],
    )
    if (!folders[0]) throw new Error('The selected folder could not be saved')
    return folders[0]
  }

  async removeWatchedFolder(folderId: number): Promise<void> {
    const database = await this.database()
    await database.execute(
      'UPDATE watched_folders SET is_watched = 0 WHERE id = $1',
      [folderId],
    )
  }

  async updateFolderScanTime(folderId: number): Promise<void> {
    const database = await this.database()
    await database.execute(
      'UPDATE watched_folders SET last_scanned_at = $1 WHERE id = $2',
      [new Date().toISOString(), folderId],
    )
  }

  async getSetting(key: string): Promise<string | null> {
    const database = await this.database()
    const rows = await database.select<Array<{ value: string }>>(
      'SELECT value FROM settings WHERE key = $1',
      [key],
    )
    return rows[0]?.value ?? null
  }

  async setSetting(key: string, value: string): Promise<void> {
    const database = await this.database()
    await database.execute(
      `INSERT INTO settings (key, value) VALUES ($1, $2)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [key, value],
    )
  }

  async selectFolder(): Promise<string> {
    const { invoke } = await import('@tauri-apps/api/core')
    return invoke<string>('select_folder')
  }

  async selectDestinationFolder(): Promise<string> {
    const { invoke } = await import('@tauri-apps/api/core')
    return invoke<string>('select_destination_folder')
  }

  async planOrganization(moves: ProposedMove[]): Promise<ProposedMove[]> {
    const prepared = await Promise.all(moves.map(async move => ({
      move,
      file: await this.getFileById(move.file_id),
    })))
    const valid = prepared.filter(
      (item): item is { move: ProposedMove; file: FileRecord } => item.file !== null,
    )
    const nativeResults = valid.length > 0
      ? await (async () => {
        const { invoke } = await import('@tauri-apps/api/core')
        return invoke<Array<{
          file_id: number
          from_path: string
          to_path: string
          status: 'completed' | 'failed'
          error: string | null
        }>>('preview_safe_moves', {
          moves: valid.map(({ move, file }) => ({
            file_id: file.id,
            from_path: file.path,
            to_path: move.destination_path,
            conflict_resolution: move.conflict_resolution ?? 'rename',
          })),
        })
      })()
      : []
    const resultsByFileId = new Map(nativeResults.map(result => [result.file_id, result]))

    return prepared.map(({ move, file }) => {
      if (!file) {
        return {
          ...move,
          preview_status: 'failed',
          preview_error: 'File is no longer available in the local library',
        }
      }
      const result = resultsByFileId.get(file.id)
      if (!result) {
        return {
          ...move,
          preview_status: 'failed',
          preview_error: 'Native preview did not return a result for this file',
        }
      }
      const willSkip = move.conflict_resolution === 'skip' &&
        Boolean(result.error?.startsWith('Destination conflict'))
      return {
        ...move,
        destination_path: result.to_path,
        is_duplicate: move.is_duplicate || result.to_path !== move.destination_path || willSkip,
        preview_status: result.status === 'completed'
          ? 'ready'
          : willSkip
            ? 'will_skip'
            : 'failed',
        preview_error: result.error ?? undefined,
      }
    })
  }

  async restoreSelectedFolders(
    defaultFolderId: number | null,
    destinationPath: string,
  ): Promise<FolderRestoreResult[]> {
    const database = await this.database()
    const { invoke } = await import('@tauri-apps/api/core')
    const folders = await database.select<WatchedFolder[]>(
      'SELECT id, path, last_scanned_at FROM watched_folders WHERE is_watched = 1 ORDER BY id',
    )

    const results: FolderRestoreResult[] = []
    const defaultFolder = folders.find(folder => folder.id === defaultFolderId) ?? null

    // Re-authorize every watched folder so previews keep working after a
    // restart. authorize_folder_path grants asset-protocol scope only; it
    // does not touch the selected source/destination roots.
    const seen = new Set<string>()
    for (const folder of folders) {
      const key = comparablePath(folder.path)
      if (seen.has(key)) continue
      seen.add(key)
      if (defaultFolder && folder.id === defaultFolder.id) continue
      try {
        await invoke('authorize_folder_path', { folderPath: folder.path })
        results.push({ path: folder.path, accessible: true })
      } catch (error) {
        results.push({ path: folder.path, accessible: false, error: String(error) })
      }
    }

    // The operational source root stays the default folder; restoring it also
    // grants its asset scope, so it is not authorized twice.
    if (defaultFolder) {
      try {
        await invoke('restore_source_folder', { folderPath: defaultFolder.path })
        results.push({ path: defaultFolder.path, accessible: true })
      } catch (error) {
        results.push({ path: defaultFolder.path, accessible: false, error: String(error) })
        await invoke('clear_source_folder').catch(() => undefined)
      }
    } else {
      await invoke('clear_source_folder')
    }

    // The destination restores independently of source failures.
    if (destinationPath.trim()) {
      try {
        await invoke('restore_destination_folder', { folderPath: destinationPath })
        results.push({ path: destinationPath, accessible: true })
      } catch (error) {
        results.push({ path: destinationPath, accessible: false, error: String(error) })
        await invoke('clear_destination_folder').catch(() => undefined)
      }
    } else {
      await invoke('clear_destination_folder')
    }

    return results
  }

  private async restorePersistedFolders(): Promise<void> {
    const savedSettings = await this.getSetting('appSettings')
    if (!savedSettings) return
    const settings = parseStoredAppSettings(savedSettings, DEFAULT_DESKTOP_APP_SETTINGS)
    await this.restoreSelectedFolders(
      settings.defaultWatchedFolderId,
      settings.defaultDestination,
    )
  }

  async scanFolder(
    path: string,
    onProgress?: (progress: ScanProgress) => void,
    onWarnings?: (warnings: ScanWarning[]) => void,
  ): Promise<FileRecord[]> {
    const folder = await this.addWatchedFolder(path)
    const { invoke } = await import('@tauri-apps/api/core')
    await invoke('restore_source_folder', { folderPath: path })
    const { listen } = await import('@tauri-apps/api/event')
    const unlistenProgress = await listen<ScanProgress>('scan-progress', event => {
      onProgress?.(event.payload)
    })
    const unlistenWarnings = await listen<ScanWarning[]>('scan-warnings', event => {
      onWarnings?.(event.payload)
    })

    let scanned: NativeScannedFile[]
    try {
      scanned = await invoke<NativeScannedFile[]>('scan_folder', { folderPath: path })
    } finally {
      await unlistenProgress()
      await unlistenWarnings()
    }

    const database = await this.database()
    const existing = await database.select<Array<{ id: number; path: string }>>(
      'SELECT id, path FROM files WHERE folder_id = $1',
      [folder.id],
    )
    const scannedPaths = new Set(scanned.map(file => comparablePath(file.path)))
    const missingIds = existing
      .filter(file => !scannedPaths.has(comparablePath(file.path)))
      .map(file => file.id)

    await this.upsertScannedFiles(folder.id, scanned)

    for (let offset = 0; offset < missingIds.length; offset += 200) {
      const batch = missingIds.slice(offset, offset + 200)
      const placeholders = batch.map((_, index) => `$${index + 1}`).join(', ')
      await database.execute(
        `UPDATE files SET is_missing = 1 WHERE id IN (${placeholders})`,
        batch,
      )
    }

    await this.updateFolderScanTime(folder.id)
    const files = await database.select<DatabaseFile[]>(
      'SELECT * FROM files WHERE folder_id = $1 AND is_missing = 0 ORDER BY name COLLATE NOCASE',
      [folder.id],
    )
    return files.map(mapFile)
  }

  async saveScanResults(files: FileRecord[]): Promise<void> {
    const byFolder = new Map<number, FileRecord[]>()
    for (const file of files) {
      const group = byFolder.get(file.folder_id) ?? []
      group.push(file)
      byFolder.set(file.folder_id, group)
    }
    for (const [folderId, folderFiles] of byFolder) {
      const nativeFiles: NativeScannedFile[] = []
      for (const file of folderFiles) {
        nativeFiles.push({
          path: file.path,
          name: file.name,
          extension: file.extension,
          size_bytes: file.size_bytes,
          created_at: file.created_at,
          modified_at: file.modified_at,
          category: (await this.getCategoryById(file.category_id))?.name ?? 'Other',
          smart_category: file.smart_category,
        })
      }
      await this.upsertScannedFiles(folderId, nativeFiles)
    }
  }

  async getOrganizationOperations(): Promise<OrganizationOperation[]> {
    const database = await this.database()
    const operations = await database.select<DatabaseOperation[]>(
      'SELECT id, created_at, status, undone_at, operation_type FROM operations ORDER BY id DESC',
    )
    const results: OrganizationOperation[] = []
    for (const operation of operations) {
      const items = await database.select<DatabaseOperationItem[]>(
        `SELECT id, file_id, from_path, to_path, status, error
         FROM operation_items WHERE operation_id = $1 ORDER BY id`,
        [operation.id],
      )
      const successful = items.filter(item => item.status === 'completed' || item.status === 'undone').length
      const failed = items.filter(item => item.status === 'failed').length
      results.push({
        id: operation.id,
        operation_type: operation.operation_type === 'undo' || operation.undone_at
          ? 'undo'
          : 'organize',
        status: operation.status,
        created_at: operation.created_at,
        file_operations: items.map(item => ({
          file_id: item.file_id ?? -1,
          original_path: item.from_path,
          destination_path: item.to_path,
          status: item.status,
          error: item.error ?? undefined,
        })),
        total_files: items.length,
        successful_files: successful,
        failed_files: failed,
      })
    }
    return results
  }

  async applyOrganization(moves: OrganizationMoveRequest[]): Promise<OrganizationOperation> {
    if (moves.length === 0) throw new Error('Select at least one file')
    const database = await this.database()
    const prepared = await Promise.all(moves.map(async move => ({
      move,
      file: await this.getFileById(move.file_id),
    })))
    const createdAt = new Date().toISOString()
    const insertedOperation = await database.execute(
      'INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)',
      [createdAt, 'pending', 'apply'],
    )
    if (insertedOperation.lastInsertId === undefined) {
      throw new Error('Could not create an organization history record')
    }
    const operationId = insertedOperation.lastInsertId

    for (const { move, file } of prepared) {
      await database.execute(
        `INSERT INTO operation_items
          (operation_id, file_id, from_path, to_path, status, error)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          operationId,
          file?.id ?? null,
          file?.path ?? '',
          move.destination_path,
          file && move.destination_path.trim() ? 'pending' : 'failed',
          file && move.destination_path.trim() ? null : 'File or destination is unavailable',
        ],
      )
    }

    const operationItems = await database.select<DatabaseOperationItem[]>(
      `SELECT id, file_id, from_path, to_path, status, error
       FROM operation_items WHERE operation_id = $1 ORDER BY id`,
      [operationId],
    )
    const validPrepared = prepared.filter(
      (item): item is { move: OrganizationMoveRequest; file: FileRecord } =>
        item.file !== null && Boolean(item.move.destination_path.trim()),
    )
    const requests = validPrepared.map(({ file, move }) => ({
      file_id: file.id,
      from_path: file.path,
      to_path: move.destination_path,
      conflict_resolution: move.conflict_resolution ?? 'rename',
    }))

    if (requests.length === 0) {
      await database.execute(
        'UPDATE operations SET status = $1 WHERE id = $2',
        ['failed', operationId],
      )
      const operation = (await this.getOrganizationOperations()).find(item => item.id === operationId)
      if (!operation) throw new Error('Failed organization could not be read from history')
      return operation
    }

    let results: Array<{
        file_id: number
        from_path: string
        to_path: string
        status: 'completed' | 'failed'
        error: string | null
    }>
    try {
      const { invoke } = await import('@tauri-apps/api/core')
      results = await invoke<typeof results>('apply_safe_moves', { confirmed: true, moves: requests })
    } catch (error) {
      await database.execute(
        `UPDATE operation_items SET error = $1
         WHERE operation_id = $2 AND status = 'pending'`,
        [`Native operation did not return a result: ${String(error)}`, operationId],
      )
      throw new Error(`Native organization failed: ${String(error)}`)
    }

    for (const result of results) {
      const item = operationItems.find(
        candidate => candidate.file_id === result.file_id && candidate.status === 'pending',
      )
      if (!item) continue
      if (result.status === 'completed') {
        await database.execute(
          'UPDATE files SET path = $1, name = $2, is_missing = 0 WHERE id = $3',
          [result.to_path, fileName(result.to_path), result.file_id],
        )
      }
      await database.execute(
        'UPDATE operation_items SET to_path = $1, status = $2, error = $3 WHERE id = $4',
        [result.to_path, result.status, result.error, item.id],
      )
    }

    const finalItems = await database.select<DatabaseOperationItem[]>(
      'SELECT id, file_id, from_path, to_path, status, error FROM operation_items WHERE operation_id = $1',
      [operationId],
    )
    const successful = finalItems.filter(item => item.status === 'completed').length
    const failed = finalItems.filter(item => item.status === 'failed').length
    const pending = finalItems.some(item => item.status === 'pending')
    const status: OrganizationOperation['status'] = pending
      ? 'pending'
      : failed === 0
        ? 'completed'
        : successful === 0
          ? 'failed'
          : 'partially_completed'
    await database.execute('UPDATE operations SET status = $1 WHERE id = $2', [status, operationId])
    const operation = (await this.getOrganizationOperations()).find(item => item.id === operationId)
    if (!operation) throw new Error('Organization completed but its history record could not be read')
    return operation
  }

  async undoOrganization(operationId: number): Promise<OrganizationOperation> {
    const database = await this.database()
    const operation = (await this.getOrganizationOperations()).find(item => item.id === operationId)
    if (!operation) throw new Error('Operation not found')
    if (operation.status === 'undone') throw new Error('This operation has already been undone')
    const storedItems = await database.select<DatabaseOperationItem[]>(
      `SELECT id, file_id, from_path, to_path, status, error
       FROM operation_items WHERE operation_id = $1 ORDER BY id`,
      [operationId],
    )
    const completedItems = storedItems.filter(item => item.status === 'completed')
    if (completedItems.length === 0) throw new Error('No files remain available to undo')
    const eligible = completedItems.filter(
      (item): item is DatabaseOperationItem & { file_id: number } =>
        item.file_id !== null,
    )
    if (eligible.length !== completedItems.length) {
      throw new Error('Undo history contains a missing file ID')
    }

    const fileIds = new Set<number>()
    const paths = new Set<string>()
    for (const item of eligible) {
      if (fileIds.has(item.file_id)) {
        throw new Error('Undo history contains a duplicate file ID')
      }
      fileIds.add(item.file_id)
      const fromPath = comparablePath(item.to_path)
      const toPath = comparablePath(item.from_path)
      if (fromPath === toPath || paths.has(fromPath) || paths.has(toPath)) {
        throw new Error('Undo history contains duplicate file paths')
      }
      paths.add(fromPath)
      paths.add(toPath)
    }

    await this.restorePersistedFolders()

    const directionRows = await database.select<Array<{
      operation_type: 'apply' | 'undo' | null
    }>>('SELECT operation_type FROM operations WHERE id = $1', [operationId])
    const originalOperationType = directionRows[0]?.operation_type ?? null

    const stagedItems: DatabaseOperationItem[] = []
    let operationMarkedPending = false
    const restoreStagedItems = async (error: string) => {
      for (const item of stagedItems) {
        const restored = await database.execute(
          `UPDATE operation_items SET status = $1, error = $2
           WHERE id = $3 AND status = 'pending'`,
          ['completed', error, item.id],
        )
        if (restored.rowsAffected !== 1) {
          throw new Error(`Could not restore undo status for operation item ${item.id}`)
        }
      }
      if (operationMarkedPending) {
        await database.execute(
          'UPDATE operations SET status = $1, undone_at = $2, operation_type = $3 WHERE id = $4',
          [operation.status, null, originalOperationType, operationId],
        )
      }
    }

    try {
      // Mark the operation as an in-progress undo before staging items so a
      // crash at any point is still detected as an interrupted undo.
      await database.execute(
        'UPDATE operations SET status = $1, undone_at = NULL, operation_type = $2 WHERE id = $3',
        ['pending', 'undo', operationId],
      )
      operationMarkedPending = true
      for (const item of eligible) {
        const staged = await database.execute(
          `UPDATE operation_items SET status = $1, error = NULL
           WHERE id = $2 AND status = 'completed'`,
          ['pending', item.id],
        )
        if (staged.rowsAffected !== 1) {
          throw new Error(`Operation item ${item.id} changed before undo could start`)
        }
        stagedItems.push(item)
      }
    } catch (error) {
      try {
        await restoreStagedItems(`Undo did not start: ${String(error)}`)
      } catch (restoreError) {
        throw new Error(`Could not stage undo: ${String(error)}; status recovery failed: ${String(restoreError)}`)
      }
      throw error
    }

    const requests = eligible.map(item => ({
      file_id: item.file_id,
      from_path: item.to_path,
      to_path: item.from_path,
    }))
    type UndoResult = {
      file_id: number
      from_path: string
      to_path: string
      status: 'undone' | 'failed'
      error: string | null
    }
    let results: UndoResult[]
    try {
      const { invoke } = await import('@tauri-apps/api/core')
      results = await invoke<typeof results>('undo_safe_moves', { confirmed: true, moves: requests })
    } catch (error) {
      try {
        await restoreStagedItems(`Native undo did not return a result: ${String(error)}`)
      } catch (restoreError) {
        throw new Error(`Native undo failed: ${String(error)}; status recovery failed: ${String(restoreError)}`)
      }
      throw new Error(`Native undo failed: ${String(error)}`)
    }

    const resultsByFileId = new Map<number, UndoResult>()
    const duplicateResultIds = new Set<number>()
    for (const result of results) {
      if (resultsByFileId.has(result.file_id)) {
        duplicateResultIds.add(result.file_id)
      } else {
        resultsByFileId.set(result.file_id, result)
      }
    }

    for (const item of stagedItems) {
      const fileId = item.file_id
      if (fileId === null) {
        throw new Error(`Undo history lost the file ID for operation item ${item.id}`)
      }
      const result = resultsByFileId.get(fileId)
      const resultMatchesItem = result &&
        result.from_path === item.to_path &&
        result.to_path === item.from_path
      if (!result || duplicateResultIds.has(fileId) || !resultMatchesItem) {
        await database.execute(
          `UPDATE operation_items SET status = $1, error = $2
           WHERE id = $3 AND status = 'pending'`,
          [
            'completed',
            !result
              ? 'Native undo did not return a result for this file'
              : 'Native undo returned an ambiguous or mismatched result',
            item.id,
          ],
        )
        continue
      }

      if (result.status === 'undone') {
        await database.execute(
          'UPDATE files SET path = $1, name = $2, is_missing = 0 WHERE id = $3',
          [item.from_path, fileName(item.from_path), fileId],
        )
        await database.execute(
          `UPDATE operation_items SET status = $1, error = NULL
           WHERE id = $2 AND status = 'pending'`,
          ['undone', item.id],
        )
      } else {
        await database.execute(
          `UPDATE operation_items SET status = $1, error = $2
           WHERE id = $3 AND status = 'pending'`,
          ['completed', result.error ?? 'Native undo failed', item.id],
        )
      }
    }

    const finalItems = await database.select<DatabaseOperationItem[]>(
      `SELECT id, file_id, from_path, to_path, status, error
       FROM operation_items WHERE operation_id = $1 ORDER BY id`,
      [operationId],
    )
    const remainingCount = finalItems.filter(item => item.status === 'completed').length
    const pendingCount = finalItems.filter(item => item.status === 'pending').length
    const undoneCount = finalItems.filter(item => item.status === 'undone').length
    const isUndone = remainingCount === 0 && pendingCount === 0
    const status: OrganizationOperation['status'] = pendingCount > 0
      ? 'pending'
      : isUndone
        ? 'undone'
        : undoneCount > 0
          ? 'partially_completed'
          : operation.status
    // An undo that moved nothing restores the operation's original direction
    // so history keeps showing the organize result; partial and full undos
    // remain 'undo'.
    const restoredDirection = undoneCount === 0 && pendingCount === 0
    await database.execute(
      'UPDATE operations SET status = $1, undone_at = $2, operation_type = $3 WHERE id = $4',
      [
        status,
        isUndone ? new Date().toISOString() : null,
        restoredDirection ? originalOperationType : 'undo',
        operationId,
      ],
    )
    const updated = (await this.getOrganizationOperations()).find(item => item.id === operationId)
    if (!updated) throw new Error('Undo completed but its history record could not be read')
    return updated
  }
}
