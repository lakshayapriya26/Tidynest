// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NativeFileRepository } from './NativeFileRepository'
import {
  DEFAULT_DESKTOP_APP_SETTINGS,
  parseAppSettings,
  parseStoredAppSettings,
} from '../lib/appSettings'

const mocks = vi.hoisted(() => ({
  loadDatabase: vi.fn(),
  invoke: vi.fn(),
  listen: vi.fn(),
  pathExistsMap: new Map(),
}))

// When set, TemporarySqliteDatabase.execute throws on the first matching
// statement, simulating a crash between individual SQL writes.
let crashOnExecute = null

vi.mock('@tauri-apps/plugin-sql', () => ({
  default: {
    load: databaseName => mocks.loadDatabase(databaseName),
  },
}))

vi.mock('@tauri-apps/api/core', () => ({
  invoke: mocks.invoke,
}))

vi.mock('@tauri-apps/api/event', () => ({
  listen: mocks.listen,
}))

const migrations = [
  {
    version: 1,
    path: new URL('../../migrations/001_initial.sql', import.meta.url),
  },
  {
    version: 2,
    path: new URL('../../migrations/002_watched_folder_status.sql', import.meta.url),
  },
  {
    version: 3,
    path: new URL('../../migrations/003_operation_type.sql', import.meta.url),
  },
  {
    version: 4,
    path: new URL('../../migrations/004_smart_category.sql', import.meta.url),
  },
]

class TemporarySqliteDatabase {
  connection
  closed = false

  constructor(path) {
    this.connection = new DatabaseSync(path)
    this.connection.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS test_migrations (
        version INTEGER PRIMARY KEY
      );
    `)
    for (const migration of migrations) {
      const applied = this.connection
        .prepare('SELECT version FROM test_migrations WHERE version = ?')
        .get(migration.version)
      if (applied) continue
      this.connection.exec(readFileSync(fileURLToPath(migration.path), 'utf8'))
      this.connection
        .prepare('INSERT INTO test_migrations (version) VALUES (?)')
        .run(migration.version)
    }
  }

  async select(query, values = []) {
    return this.connection
      .prepare(query.replace(/\$\d+/g, '?'))
      .all(...values.map(toSqlValue))
  }

  async execute(query, values = []) {
    if (crashOnExecute?.(query, values)) {
      crashOnExecute = null
      throw new Error('Simulated crash during database write')
    }
    const result = this.connection
      .prepare(query.replace(/\$\d+/g, '?'))
      .run(...values.map(toSqlValue))
    return {
      rowsAffected: Number(result.changes),
      lastInsertId: Number(result.lastInsertRowid),
    }
  }

  exec(query) {
    this.connection.exec(query)
  }

  close() {
    if (this.closed) return
    this.connection.close()
    this.closed = true
  }
}

function toSqlValue(value) {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'bigint' ||
    value instanceof Uint8Array
  ) {
    return value
  }
  if (typeof value === 'boolean') return Number(value)
  throw new Error(`Unsupported SQLite test bind value: ${String(value)}`)
}

describe('NativeFileRepository SQLite persistence', () => {
  let temporaryDirectory
  let databasePath
  let connections
  let scanResults

  beforeEach(() => {
    vi.clearAllMocks()
    connections = []
    scanResults = []
    mocks.pathExistsMap.clear()
    crashOnExecute = null
    temporaryDirectory = mkdtempSync(join(tmpdir(), 'tidynest-sqlite-test-'))
    databasePath = join(temporaryDirectory, 'isolated-test.sqlite')
    mocks.loadDatabase.mockImplementation(async databaseName => {
      expect(databaseName).toBe('sqlite:tidynest.db')
      const connection = new TemporarySqliteDatabase(databasePath)
      connections.push(connection)
      return connection
    })
    mocks.listen.mockResolvedValue(vi.fn())
    mocks.invoke.mockImplementation(async (command, payload) => {
      if (command === 'scan_folder') return scanResults
      if (command === 'apply_safe_moves') {
        return (payload?.moves ?? []).map(move => ({
          ...move,
          status: 'completed',
          error: null,
        }))
      }
      if (command === 'undo_safe_moves') {
        return (payload?.moves ?? []).map(move => ({
          ...move,
          status: 'undone',
          error: null,
        }))
      }
      if (command === 'check_path_exists') {
        const exists = mocks.pathExistsMap.get(payload.path) ?? false
        return { path: payload.path, exists }
      }
      return undefined
    })
  })

  afterEach(() => {
    for (const connection of connections) connection.close()
    rmSync(temporaryDirectory, { recursive: true, force: true })
  })

  it('retains scanned files, favorites, watched folders, settings, and operation history after reopening', { timeout: 20000 }, async () => {
    expect(databasePath.startsWith(temporaryDirectory)).toBe(true)
    expect(databasePath).not.toContain('tidynest.db')

    let repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    scanResults = [{
      path: join(sourcePath, 'résumé.final.pdf'),
      name: 'résumé.final.pdf',
      extension: 'pdf',
      size_bytes: 4096,
      created_at: '2026-12-03T08:00:00.000Z',
      modified_at: '2026-12-04T08:00:00.000Z',
      category: 'Documents',
    }]
    const scanned = await repository.scanFolder(sourcePath)
    expect(scanned).toHaveLength(1)

    const file = scanned[0]
    const favorite = await repository.toggleFavorite(file.id)
    expect(favorite.is_favorite).toBe(true)
    const folder = (await repository.getWatchedFolders())[0]
    const settings = {
      ...DEFAULT_DESKTOP_APP_SETTINGS,
      theme: 'light',
      defaultDestination: destinationPath,
      defaultWatchedFolderId: folder.id,
    }
    await repository.setSetting('appSettings', JSON.stringify(settings))

    const operation = await repository.applyOrganization([{
      file_id: file.id,
      destination_path: join(destinationPath, 'Documents', file.name),
    }])
    expect(operation.status).toBe('completed')
    const undone = await repository.undoOrganization(operation.id)
    expect(undone.status).toBe('undone')

    connections[0].close()
    repository = new NativeFileRepository()

    const reopenedFiles = await repository.getFiles()
    const reopenedFile = reopenedFiles.find(item => item.id === file.id)
    expect(reopenedFile).toMatchObject({
      path: file.path,
      name: file.name,
      extension: 'pdf',
      size_bytes: 4096,
      is_favorite: true,
      is_missing: false,
    })
    expect(reopenedFile?.created_at).toBe('2026-12-03T08:00:00.000Z')
    expect(reopenedFile?.modified_at).toBe('2026-12-04T08:00:00.000Z')
    expect(await repository.getFavorites()).toContainEqual(reopenedFile)
    expect(await repository.getWatchedFolders()).toHaveLength(1)

    const savedSettings = await repository.getSetting('appSettings')
    expect(parseAppSettings(savedSettings, DEFAULT_DESKTOP_APP_SETTINGS)).toMatchObject({
      theme: 'light',
      defaultDestination: destinationPath,
      defaultWatchedFolderId: folder.id,
    })

    const history = await repository.getOrganizationOperations()
    expect(history).toHaveLength(1)
    expect(history[0]).toMatchObject({
      id: operation.id,
      status: 'undone',
      successful_files: 1,
      file_operations: [{
        original_path: file.path,
        destination_path: join(destinationPath, 'Documents', file.name),
        status: 'undone',
      }],
    })
  })

  it('does not mark prior scan rows missing if persisting the new scan fails', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const originalPath = join(sourcePath, 'first.pdf')
    scanResults = [{
      path: originalPath,
      name: 'first.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    const [original] = await repository.scanFolder(sourcePath)
    const database = connections[0]
    database.exec(`
      CREATE TRIGGER reject_new_scanned_file
      BEFORE INSERT ON files
      WHEN NEW.name = 'second.pdf'
      BEGIN
        SELECT RAISE(ABORT, 'simulated scan persistence failure');
      END;
    `)
    scanResults = [{
      ...scanResults[0],
      path: join(sourcePath, 'second.pdf'),
      name: 'second.pdf',
    }]

    await expect(repository.scanFolder(sourcePath))
      .rejects.toThrow('simulated scan persistence failure')

    expect(await repository.getFileById(original.id)).toMatchObject({
      path: originalPath,
      is_missing: false,
    })
  })

  it('applies migrations to a fresh database and preserves data on subsequent opens', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    await repository.getCategories()
    const database = connections[0]

    const tables = database.connection
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all()
    const tableNames = tables.map(t => t.name)
    expect(tableNames).toContain('watched_folders')
    expect(tableNames).toContain('categories')
    expect(tableNames).toContain('extension_rules')
    expect(tableNames).toContain('files')
    expect(tableNames).toContain('file_sources')
    expect(tableNames).toContain('operations')
    expect(tableNames).toContain('operation_items')
    expect(tableNames).toContain('settings')

    const columns = database.connection
      .prepare('PRAGMA table_info(watched_folders)')
      .all()
    const columnNames = columns.map(c => c.name)
    expect(columnNames).toContain('is_watched')

    await repository.setSetting('test_key', 'test_value')
    expect(await repository.getSetting('test_key')).toBe('test_value')

    connections[0].close()
    const reopened = new NativeFileRepository()
    expect(await reopened.getSetting('test_key')).toBe('test_value')
  })

  it('allows retry after database connection failure', { timeout: 20000 }, async () => {
    let shouldFail = true
    mocks.loadDatabase.mockImplementation(async databaseName => {
      if (shouldFail) {
        throw new Error('Simulated database connection failure')
      }
      const connection = new TemporarySqliteDatabase(databasePath)
      connections.push(connection)
      return connection
    })

    const repository = new NativeFileRepository()
    await expect(repository.getFiles()).rejects.toThrow('Database connection failed')

    shouldFail = false
    const files = await repository.getFiles()
    expect(files).toEqual([])
  })

  it('recovers operation when file move completed but database update failed', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    scanResults = [{
      path: join(sourcePath, 'test.pdf'),
      name: 'test.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    const scanned = await repository.scanFolder(sourcePath)
    const file = scanned[0]

    const database = connections[0]
    await database.execute(
      `INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)`,
      [new Date().toISOString(), 'pending', 'apply'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file.id, file.path, join(destinationPath, 'Documents', file.name), 'pending', null],
    )

    mocks.pathExistsMap.set(file.path, false)
    mocks.pathExistsMap.set(join(destinationPath, 'Documents', file.name), true)

    connections[0].close()
    const reopened = new NativeFileRepository()

    const recoveredFile = await reopened.getFileById(file.id)
    expect(recoveredFile.path).toBe(join(destinationPath, 'Documents', file.name))

    const history = await reopened.getOrganizationOperations()
    const operation = history.find(op => op.id === operationId)
    expect(operation?.status).toBe('completed')
  })

  it('recovers operation when file move did not complete', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    scanResults = [{
      path: join(sourcePath, 'test.pdf'),
      name: 'test.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    const scanned = await repository.scanFolder(sourcePath)
    const file = scanned[0]

    const database = connections[0]
    await database.execute(
      `INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)`,
      [new Date().toISOString(), 'pending', 'apply'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file.id, file.path, join(destinationPath, 'Documents', file.name), 'pending', null],
    )

    mocks.pathExistsMap.set(file.path, true)
    mocks.pathExistsMap.set(join(destinationPath, 'Documents', file.name), false)

    connections[0].close()
    const reopened = new NativeFileRepository()

    const recoveredFile = await reopened.getFileById(file.id)
    expect(recoveredFile.path).toBe(file.path)

    const history = await reopened.getOrganizationOperations()
    const operation = history.find(op => op.id === operationId)
    expect(operation?.status).toBe('failed')
    expect(operation?.file_operations[0].status).toBe('failed')
    expect(operation?.file_operations[0].error).toContain('File move did not complete')
  })

  it('recovers operation when file is missing from both locations', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    scanResults = [{
      path: join(sourcePath, 'test.pdf'),
      name: 'test.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    const scanned = await repository.scanFolder(sourcePath)
    const file = scanned[0]

    const database = connections[0]
    await database.execute(
      `INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)`,
      [new Date().toISOString(), 'pending', 'apply'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file.id, file.path, join(destinationPath, 'Documents', file.name), 'pending', null],
    )

    mocks.pathExistsMap.set(file.path, false)
    mocks.pathExistsMap.set(join(destinationPath, 'Documents', file.name), false)

    connections[0].close()
    const reopened = new NativeFileRepository()

    const recoveredFile = await reopened.getFileById(file.id)
    expect(recoveredFile.is_missing).toBe(true)

    const history = await reopened.getOrganizationOperations()
    const operation = history.find(op => op.id === operationId)
    expect(operation?.status).toBe('failed')
    expect(operation?.file_operations[0].error).toContain('File is missing')
  })

  it('recovers operation when file exists at both locations (conflict)', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    scanResults = [{
      path: join(sourcePath, 'test.pdf'),
      name: 'test.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    const scanned = await repository.scanFolder(sourcePath)
    const file = scanned[0]

    const database = connections[0]
    await database.execute(
      `INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)`,
      [new Date().toISOString(), 'pending', 'apply'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file.id, file.path, join(destinationPath, 'Documents', file.name), 'pending', null],
    )

    mocks.pathExistsMap.set(file.path, true)
    mocks.pathExistsMap.set(join(destinationPath, 'Documents', file.name), true)

    connections[0].close()
    const reopened = new NativeFileRepository()

    const recoveredFile = await reopened.getFileById(file.id)
    expect(recoveredFile.path).toBe(file.path)

    const history = await reopened.getOrganizationOperations()
    const operation = history.find(op => op.id === operationId)
    expect(operation?.status).toBe('failed')
    expect(operation?.file_operations[0].error).toContain('manual review required')
  })

  it('recovers partially completed operation with multiple files', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    scanResults = [
      {
        path: join(sourcePath, 'file1.pdf'),
        name: 'file1.pdf',
        extension: 'pdf',
        size_bytes: 100,
        created_at: null,
        modified_at: null,
        category: 'Documents',
      },
      {
        path: join(sourcePath, 'file2.jpg'),
        name: 'file2.jpg',
        extension: 'jpg',
        size_bytes: 200,
        created_at: null,
        modified_at: null,
        category: 'Images',
      },
    ]
    const scanned = await repository.scanFolder(sourcePath)
    const file1 = scanned[0]
    const file2 = scanned[1]

    const database = connections[0]
    await database.execute(
      `INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)`,
      [new Date().toISOString(), 'pending', 'apply'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file1.id, file1.path, join(destinationPath, 'Documents', file1.name), 'pending', null],
    )
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file2.id, file2.path, join(destinationPath, 'Images', file2.name), 'pending', null],
    )

    mocks.pathExistsMap.set(file1.path, false)
    mocks.pathExistsMap.set(join(destinationPath, 'Documents', file1.name), true)
    mocks.pathExistsMap.set(file2.path, true)
    mocks.pathExistsMap.set(join(destinationPath, 'Images', file2.name), false)

    connections[0].close()
    const reopened = new NativeFileRepository()

    const recoveredFile1 = await reopened.getFileById(file1.id)
    expect(recoveredFile1.path).toBe(join(destinationPath, 'Documents', file1.name))

    const recoveredFile2 = await reopened.getFileById(file2.id)
    expect(recoveredFile2.path).toBe(file2.path)

    const history = await reopened.getOrganizationOperations()
    const operation = history.find(op => op.id === operationId)
    expect(operation?.status).toBe('partially_completed')
    expect(operation?.successful_files).toBe(1)
  })

  it('recovers interrupted undo operation', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    scanResults = [{
      path: join(sourcePath, 'test.pdf'),
      name: 'test.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    const scanned = await repository.scanFolder(sourcePath)
    const file = scanned[0]

    const database = connections[0]
    await database.execute(
      `INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)`,
      [new Date().toISOString(), 'pending', 'undo'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file.id, file.path, join(destinationPath, 'Documents', file.name), 'pending', null],
    )

    mocks.pathExistsMap.set(file.path, true)
    mocks.pathExistsMap.set(join(destinationPath, 'Documents', file.name), false)

    connections[0].close()
    const reopened = new NativeFileRepository()

    const recoveredFile = await reopened.getFileById(file.id)
    expect(recoveredFile.path).toBe(file.path)
    expect(recoveredFile.is_missing).toBe(false)

    const history = await reopened.getOrganizationOperations()
    const operation = history.find(op => op.id === operationId)
    expect(operation?.status).toBe('undone')
    expect(operation?.operation_type).toBe('undo')
    expect(operation?.file_operations[0].status).toBe('undone')
    expect(operation?.file_operations[0].error).toBeUndefined()
  })

  it('recovers an interrupted undo that had not moved the file back', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    const movedPath = join(destinationPath, 'Documents', 'test.pdf')
    scanResults = [{
      path: join(sourcePath, 'test.pdf'),
      name: 'test.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    const scanned = await repository.scanFolder(sourcePath)
    const file = scanned[0]

    const database = connections[0]
    await database.execute(
      'UPDATE files SET path = $1, name = $2 WHERE id = $3',
      [movedPath, 'test.pdf', file.id],
    )
    await database.execute(
      `INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)`,
      [new Date().toISOString(), 'pending', 'undo'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file.id, file.path, movedPath, 'pending', null],
    )

    // The undo never ran: the file is still at the organized destination.
    mocks.pathExistsMap.set(file.path, false)
    mocks.pathExistsMap.set(movedPath, true)

    connections[0].close()
    const reopened = new NativeFileRepository()

    const recoveredFile = await reopened.getFileById(file.id)
    expect(recoveredFile.path).toBe(movedPath)
    expect(recoveredFile.is_missing).toBe(false)

    const history = await reopened.getOrganizationOperations()
    const operation = history.find(op => op.id === operationId)
    // The apply result still stands; the aborted undo must not be recorded as undone.
    expect(operation?.status).toBe('completed')
    expect(operation?.file_operations[0].status).toBe('completed')
    expect(operation?.file_operations[0].error).toContain('Undo did not complete')
  })

  it('recovers a partially completed undo without duplicating file records', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    scanResults = [
      {
        path: join(sourcePath, 'file1.pdf'),
        name: 'file1.pdf',
        extension: 'pdf',
        size_bytes: 100,
        created_at: null,
        modified_at: null,
        category: 'Documents',
      },
      {
        path: join(sourcePath, 'file2.pdf'),
        name: 'file2.pdf',
        extension: 'pdf',
        size_bytes: 100,
        created_at: null,
        modified_at: null,
        category: 'Documents',
      },
    ]
    const scanned = await repository.scanFolder(sourcePath)
    const file1 = scanned[0]
    const file2 = scanned[1]
    const moved1 = join(destinationPath, 'Documents', 'file1.pdf')
    const moved2 = join(destinationPath, 'Documents', 'file2.pdf')

    const database = connections[0]
    // file1 was fully undone before the crash, so its record already points at
    // the original path; file2 is still recorded at the organized path.
    await database.execute(
      'UPDATE files SET path = $1 WHERE id = $2',
      [moved2, file2.id],
    )
    await database.execute(
      `INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)`,
      [new Date().toISOString(), 'pending', 'undo'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    // file1 was already restored before the crash; file2 was still staged.
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file1.id, file1.path, moved1, 'undone', null],
    )
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file2.id, file2.path, moved2, 'pending', null],
    )

    mocks.pathExistsMap.set(file1.path, true)
    mocks.pathExistsMap.set(moved1, false)
    mocks.pathExistsMap.set(file2.path, false)
    mocks.pathExistsMap.set(moved2, true)

    connections[0].close()
    const reopened = new NativeFileRepository()

    expect((await reopened.getFileById(file1.id)).path).toBe(file1.path)
    expect((await reopened.getFileById(file2.id)).path).toBe(moved2)

    const history = await reopened.getOrganizationOperations()
    const operation = history.find(op => op.id === operationId)
    expect(operation?.status).toBe('partially_completed')
    expect(operation?.file_operations.map(item => item.status)).toEqual(['undone', 'completed'])
  })

  it('recovers an interrupted undo when the file is missing everywhere', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    const movedPath = join(destinationPath, 'Documents', 'test.pdf')
    scanResults = [{
      path: join(sourcePath, 'test.pdf'),
      name: 'test.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    const scanned = await repository.scanFolder(sourcePath)
    const file = scanned[0]

    const database = connections[0]
    await database.execute(
      'UPDATE files SET path = $1 WHERE id = $2',
      [movedPath, file.id],
    )
    await database.execute(
      `INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)`,
      [new Date().toISOString(), 'pending', 'undo'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file.id, file.path, movedPath, 'pending', null],
    )

    mocks.pathExistsMap.set(file.path, false)
    mocks.pathExistsMap.set(movedPath, false)

    connections[0].close()
    const reopened = new NativeFileRepository()

    const recoveredFile = await reopened.getFileById(file.id)
    expect(recoveredFile.is_missing).toBe(true)

    const history = await reopened.getOrganizationOperations()
    const operation = history.find(op => op.id === operationId)
    expect(operation?.status).toBe('failed')
    expect(operation?.file_operations[0].error).toContain('File is missing')
  })

  it('recovers an interrupted undo when both paths exist', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    const movedPath = join(destinationPath, 'Documents', 'test.pdf')
    scanResults = [{
      path: join(sourcePath, 'test.pdf'),
      name: 'test.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    const scanned = await repository.scanFolder(sourcePath)
    const file = scanned[0]

    const database = connections[0]
    await database.execute(
      'UPDATE files SET path = $1 WHERE id = $2',
      [movedPath, file.id],
    )
    await database.execute(
      `INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)`,
      [new Date().toISOString(), 'pending', 'undo'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file.id, file.path, movedPath, 'pending', null],
    )

    mocks.pathExistsMap.set(file.path, true)
    mocks.pathExistsMap.set(movedPath, true)

    connections[0].close()
    const reopened = new NativeFileRepository()

    const recoveredFile = await reopened.getFileById(file.id)
    expect(recoveredFile.path).toBe(movedPath)

    const history = await reopened.getOrganizationOperations()
    const operation = history.find(op => op.id === operationId)
    expect(operation?.status).toBe('failed')
    expect(operation?.file_operations[0].error).toContain('manual review required')
  })

  it('recovery is idempotent across repeated launches', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    const movedPath = join(destinationPath, 'Documents', 'test.pdf')
    scanResults = [{
      path: join(sourcePath, 'test.pdf'),
      name: 'test.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    const scanned = await repository.scanFolder(sourcePath)
    const file = scanned[0]

    const database = connections[0]
    await database.execute(
      `INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)`,
      [new Date().toISOString(), 'pending', 'apply'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file.id, file.path, movedPath, 'pending', null],
    )
    mocks.pathExistsMap.set(file.path, false)
    mocks.pathExistsMap.set(movedPath, true)

    connections[0].close()
    const first = new NativeFileRepository()
    const firstHistory = await first.getOrganizationOperations()
    expect(firstHistory.find(op => op.id === operationId)?.status).toBe('completed')

    // A second launch must not change the recovered state.
    const second = new NativeFileRepository()
    const secondHistory = await second.getOrganizationOperations()
    const operation = secondHistory.find(op => op.id === operationId)
    expect(operation?.status).toBe('completed')
    expect(operation?.file_operations[0].status).toBe('completed')
    expect((await second.getFileById(file.id)).path).toBe(movedPath)
  })

  it('marks legacy operations without operation_type as failed', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    scanResults = [{
      path: join(sourcePath, 'test.pdf'),
      name: 'test.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    const scanned = await repository.scanFolder(sourcePath)
    const file = scanned[0]

    const database = connections[0]
    await database.execute(
      `INSERT INTO operations (created_at, status) VALUES ($1, $2)`,
      [new Date().toISOString(), 'pending'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file.id, file.path, join(destinationPath, 'Documents', file.name), 'pending', null],
    )

    connections[0].close()
    const reopened = new NativeFileRepository()

    const history = await reopened.getOrganizationOperations()
    const operation = history.find(op => op.id === operationId)
    expect(operation?.status).toBe('failed')
    expect(operation?.file_operations[0].error).toContain('Legacy operation')
  })

  it('keeps interrupted operations pending when recovery fails, then retries', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    const movedPath = join(destinationPath, 'Documents', 'test.pdf')
    scanResults = [{
      path: join(sourcePath, 'test.pdf'),
      name: 'test.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    const scanned = await repository.scanFolder(sourcePath)
    const file = scanned[0]

    const database = connections[0]
    await database.execute(
      `INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)`,
      [new Date().toISOString(), 'pending', 'apply'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file.id, file.path, movedPath, 'pending', null],
    )
    mocks.pathExistsMap.set(file.path, false)
    mocks.pathExistsMap.set(movedPath, true)

    // Crash after the files row is updated but before the item status write.
    crashOnExecute = query => query.includes('UPDATE operation_items SET status')

    connections[0].close()
    const firstAttempt = new NativeFileRepository()

    // A crashed recovery must not discard or corrupt the operation: the item
    // stays pending even though the files row already reflects the move.
    const pendingHistory = await firstAttempt.getOrganizationOperations()
    expect(pendingHistory.find(op => op.id === operationId)?.status).toBe('pending')
    expect(pendingHistory.find(op => op.id === operationId)?.file_operations[0].status)
      .toBe('pending')
    expect((await firstAttempt.getFileById(file.id)).path).toBe(movedPath)

    const secondAttempt = new NativeFileRepository()
    const recoveredHistory = await secondAttempt.getOrganizationOperations()
    const operation = recoveredHistory.find(op => op.id === operationId)
    expect(operation?.status).toBe('completed')
    expect(operation?.file_operations[0].status).toBe('completed')
    expect((await secondAttempt.getFileById(file.id)).path).toBe(movedPath)
  })

  it('converges when a crash happens after the is_missing write but before the item write', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    const movedPath = join(destinationPath, 'Documents', 'test.pdf')
    scanResults = [{
      path: join(sourcePath, 'test.pdf'),
      name: 'test.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    const scanned = await repository.scanFolder(sourcePath)
    const file = scanned[0]

    const database = connections[0]
    await database.execute(
      `INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)`,
      [new Date().toISOString(), 'pending', 'apply'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file.id, file.path, movedPath, 'pending', null],
    )
    mocks.pathExistsMap.set(file.path, false)
    mocks.pathExistsMap.set(movedPath, false)

    crashOnExecute = query => query.includes('UPDATE operation_items SET status')

    connections[0].close()
    const firstAttempt = new NativeFileRepository()

    // is_missing was committed but the item is still pending.
    expect((await firstAttempt.getFileById(file.id)).is_missing).toBe(true)
    expect((await firstAttempt.getOrganizationOperations())
      .find(op => op.id === operationId)?.status).toBe('pending')

    const secondAttempt = new NativeFileRepository()
    const recoveredFile = await secondAttempt.getFileById(file.id)
    expect(recoveredFile.is_missing).toBe(true)
    const operation = (await secondAttempt.getOrganizationOperations())
      .find(op => op.id === operationId)
    expect(operation?.status).toBe('failed')
    expect(operation?.file_operations[0].status).toBe('failed')
    expect(operation?.file_operations[0].error).toContain('File is missing')
  })

  it('finalizes an operation when the crash happened after its last item write', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    const movedPath = join(destinationPath, 'Documents', 'test.pdf')
    scanResults = [{
      path: join(sourcePath, 'test.pdf'),
      name: 'test.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    const scanned = await repository.scanFolder(sourcePath)
    const file = scanned[0]

    const database = connections[0]
    await database.execute(
      `INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)`,
      [new Date().toISOString(), 'pending', 'apply'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file.id, file.path, movedPath, 'pending', null],
    )
    mocks.pathExistsMap.set(file.path, false)
    mocks.pathExistsMap.set(movedPath, true)

    // Crash on the operation finalization write, after every item resolved.
    crashOnExecute = query => query.startsWith('UPDATE operations SET status')

    connections[0].close()
    const firstAttempt = new NativeFileRepository()

    const pendingHistory = await firstAttempt.getOrganizationOperations()
    const pendingOperation = pendingHistory.find(op => op.id === operationId)
    expect(pendingOperation?.status).toBe('pending')
    expect(pendingOperation?.file_operations[0].status).toBe('completed')

    const secondAttempt = new NativeFileRepository()
    const operation = (await secondAttempt.getOrganizationOperations())
      .find(op => op.id === operationId)
    expect(operation?.status).toBe('completed')
    expect((await secondAttempt.getFileById(file.id)).path).toBe(movedPath)
  })

  it('converges when a crash happens between items of the same operation', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    scanResults = [
      {
        path: join(sourcePath, 'file1.pdf'),
        name: 'file1.pdf',
        extension: 'pdf',
        size_bytes: 100,
        created_at: null,
        modified_at: null,
        category: 'Documents',
      },
      {
        path: join(sourcePath, 'file2.pdf'),
        name: 'file2.pdf',
        extension: 'pdf',
        size_bytes: 100,
        created_at: null,
        modified_at: null,
        category: 'Documents',
      },
    ]
    const scanned = await repository.scanFolder(sourcePath)
    const file1 = scanned[0]
    const file2 = scanned[1]
    const moved1 = join(destinationPath, 'Documents', 'file1.pdf')
    const moved2 = join(destinationPath, 'Documents', 'file2.pdf')

    const database = connections[0]
    await database.execute(
      `INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)`,
      [new Date().toISOString(), 'pending', 'apply'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file1.id, file1.path, moved1, 'pending', null],
    )
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file2.id, file2.path, moved2, 'pending', null],
    )
    mocks.pathExistsMap.set(file1.path, false)
    mocks.pathExistsMap.set(moved1, true)
    mocks.pathExistsMap.set(file2.path, false)
    mocks.pathExistsMap.set(moved2, true)

    crashOnExecute = query => query.includes('UPDATE operation_items SET status')

    connections[0].close()
    const firstAttempt = new NativeFileRepository()
    expect((await firstAttempt.getOrganizationOperations())
      .find(op => op.id === operationId)?.status).toBe('pending')

    const secondAttempt = new NativeFileRepository()
    const operation = (await secondAttempt.getOrganizationOperations())
      .find(op => op.id === operationId)
    expect(operation?.status).toBe('completed')
    expect(operation?.successful_files).toBe(2)
    expect((await secondAttempt.getFileById(file1.id)).path).toBe(moved1)
    expect((await secondAttempt.getFileById(file2.id)).path).toBe(moved2)
  })

  it('converges when a crash happens during legacy operation handling', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    const movedPath = join(destinationPath, 'Documents', 'test.pdf')
    scanResults = [{
      path: join(sourcePath, 'test.pdf'),
      name: 'test.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    const scanned = await repository.scanFolder(sourcePath)
    const file = scanned[0]

    const database = connections[0]
    await database.execute(
      `INSERT INTO operations (created_at, status) VALUES ($1, $2)`,
      [new Date().toISOString(), 'pending'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file.id, file.path, movedPath, 'pending', null],
    )
    mocks.pathExistsMap.set(file.path, false)
    mocks.pathExistsMap.set(movedPath, true)

    crashOnExecute = query => query.includes('UPDATE operation_items SET status')

    connections[0].close()
    const firstAttempt = new NativeFileRepository()
    expect((await firstAttempt.getOrganizationOperations())
      .find(op => op.id === operationId)?.status).toBe('pending')

    const secondAttempt = new NativeFileRepository()
    const operation = (await secondAttempt.getOrganizationOperations())
      .find(op => op.id === operationId)
    expect(operation?.status).toBe('failed')
    expect(operation?.file_operations[0].error).toContain('Legacy operation')
    // The file stays at the moved location; recovery never moves files itself.
    expect((await secondAttempt.getFileById(file.id)).path).toBe(file.path)
  })

  it('marks pending items without a file record as failed instead of skipping them', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    scanResults = [{
      path: join(sourcePath, 'test.pdf'),
      name: 'test.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    await repository.scanFolder(sourcePath)

    const database = connections[0]
    await database.execute(
      `INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)`,
      [new Date().toISOString(), 'pending', 'apply'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, null, join(sourcePath, 'ghost.pdf'), join(destinationPath, 'ghost.pdf'), 'pending', null],
    )

    connections[0].close()
    const reopened = new NativeFileRepository()

    const operation = (await reopened.getOrganizationOperations())
      .find(op => op.id === operationId)
    expect(operation?.status).toBe('failed')
    expect(operation?.file_operations[0].status).toBe('failed')
    expect(operation?.file_operations[0].error).toContain('no file record')
  })

  it('clears is_missing when a file reappears at its original path during recovery', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    const movedPath = join(destinationPath, 'Documents', 'test.pdf')
    scanResults = [{
      path: join(sourcePath, 'test.pdf'),
      name: 'test.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    const scanned = await repository.scanFolder(sourcePath)
    const file = scanned[0]

    const database = connections[0]
    await database.execute(
      'UPDATE files SET is_missing = 1 WHERE id = $1',
      [file.id],
    )
    await database.execute(
      `INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)`,
      [new Date().toISOString(), 'pending', 'apply'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file.id, file.path, movedPath, 'pending', null],
    )
    mocks.pathExistsMap.set(file.path, true)
    mocks.pathExistsMap.set(movedPath, false)

    connections[0].close()
    const reopened = new NativeFileRepository()

    const recoveredFile = await reopened.getFileById(file.id)
    expect(recoveredFile.path).toBe(file.path)
    expect(recoveredFile.is_missing).toBe(false)

    const operation = (await reopened.getOrganizationOperations())
      .find(op => op.id === operationId)
    expect(operation?.status).toBe('failed')
    expect(operation?.file_operations[0].error)
      .toContain('File move did not complete')
  })

  it('converges when a crash happens during undo after the files write', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    const movedPath = join(destinationPath, 'Documents', 'test.pdf')
    scanResults = [{
      path: join(sourcePath, 'test.pdf'),
      name: 'test.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    const scanned = await repository.scanFolder(sourcePath)
    const file = scanned[0]

    const database = connections[0]
    await database.execute(
      'UPDATE files SET path = $1 WHERE id = $2',
      [movedPath, file.id],
    )
    await database.execute(
      `INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)`,
      [new Date().toISOString(), 'pending', 'undo'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file.id, file.path, movedPath, 'pending', null],
    )
    // The undo moved the file back before the crash.
    mocks.pathExistsMap.set(file.path, true)
    mocks.pathExistsMap.set(movedPath, false)

    crashOnExecute = query => query.includes('UPDATE operation_items SET status')

    connections[0].close()
    const firstAttempt = new NativeFileRepository()

    // files.path was already restored but the item is still pending.
    expect((await firstAttempt.getFileById(file.id)).path).toBe(file.path)
    expect((await firstAttempt.getOrganizationOperations())
      .find(op => op.id === operationId)?.status).toBe('pending')

    const secondAttempt = new NativeFileRepository()
    const operation = (await secondAttempt.getOrganizationOperations())
      .find(op => op.id === operationId)
    expect(operation?.status).toBe('undone')
    expect(operation?.file_operations[0].status).toBe('undone')

    // status and undone_at must be written together.
    const stored = connections.at(-1).connection
      .prepare('SELECT status, undone_at FROM operations WHERE id = ?')
      .get(operationId)
    expect(stored.status).toBe('undone')
    expect(stored.undone_at).not.toBeNull()
  })

  it('recovers a crash after the undo marker but before any item was staged', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    const movedPath = join(destinationPath, 'Documents', 'test.pdf')
    scanResults = [{
      path: join(sourcePath, 'test.pdf'),
      name: 'test.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    const scanned = await repository.scanFolder(sourcePath)
    const file = scanned[0]

    const applied = await repository.applyOrganization([{
      file_id: file.id,
      destination_path: movedPath,
    }])
    expect(applied.status).toBe('completed')

    // Crash window: the operation was marked pending/'undo' but the app died
    // before the first item was staged, so every item is still 'completed'.
    const database = connections[0]
    await database.execute(
      `UPDATE operations SET status = 'pending', undone_at = NULL, operation_type = 'undo'
       WHERE id = $1`,
      [applied.id],
    )
    mocks.pathExistsMap.set(file.path, false)
    mocks.pathExistsMap.set(movedPath, true)

    connections[0].close()
    const reopened = new NativeFileRepository()

    const history = await reopened.getOrganizationOperations()
    const operation = history.find(op => op.id === applied.id)
    // Nothing was undone, so the operation resolves back to the organize result.
    expect(operation?.status).toBe('completed')
    expect(operation?.operation_type).toBe('organize')
    expect(operation?.file_operations[0].status).toBe('completed')
    expect((await reopened.getFileById(file.id)).path).toBe(movedPath)
  })

  it('recovers a crash midway through undo staging', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    scanResults = [
      {
        path: join(sourcePath, 'file1.pdf'),
        name: 'file1.pdf',
        extension: 'pdf',
        size_bytes: 100,
        created_at: null,
        modified_at: null,
        category: 'Documents',
      },
      {
        path: join(sourcePath, 'file2.pdf'),
        name: 'file2.pdf',
        extension: 'pdf',
        size_bytes: 100,
        created_at: null,
        modified_at: null,
        category: 'Documents',
      },
    ]
    const scanned = await repository.scanFolder(sourcePath)
    const moved1 = join(destinationPath, 'Documents', 'file1.pdf')
    const moved2 = join(destinationPath, 'Documents', 'file2.pdf')

    const applied = await repository.applyOrganization([
      { file_id: scanned[0].id, destination_path: moved1 },
      { file_id: scanned[1].id, destination_path: moved2 },
    ])
    expect(applied.status).toBe('completed')

    // Crash window: op marked pending/'undo', first item staged 'pending',
    // second item still 'completed'. The undo itself never ran.
    const database = connections[0]
    await database.execute(
      `UPDATE operations SET status = 'pending', undone_at = NULL, operation_type = 'undo'
       WHERE id = $1`,
      [applied.id],
    )
    await database.execute(
      `UPDATE operation_items SET status = 'pending', error = NULL
       WHERE operation_id = $1 AND file_id = $2`,
      [applied.id, scanned[0].id],
    )
    mocks.pathExistsMap.set(join(sourcePath, 'file1.pdf'), false)
    mocks.pathExistsMap.set(moved1, true)
    mocks.pathExistsMap.set(join(sourcePath, 'file2.pdf'), false)
    mocks.pathExistsMap.set(moved2, true)

    connections[0].close()
    const reopened = new NativeFileRepository()

    const history = await reopened.getOrganizationOperations()
    const operation = history.find(op => op.id === applied.id)
    expect(operation?.status).toBe('completed')
    expect(operation?.operation_type).toBe('organize')
    expect(operation?.file_operations.map(item => item.status))
      .toEqual(['completed', 'completed'])
    expect(operation?.file_operations[0].error).toContain('Undo did not complete')
    expect((await reopened.getFileById(scanned[0].id)).path).toBe(moved1)
    expect((await reopened.getFileById(scanned[1].id)).path).toBe(moved2)
  })

  it('keeps the operation pending when check_path_exists fails, then recovers on retry', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    const movedPath = join(destinationPath, 'Documents', 'test.pdf')
    scanResults = [{
      path: join(sourcePath, 'test.pdf'),
      name: 'test.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    const scanned = await repository.scanFolder(sourcePath)
    const file = scanned[0]

    const database = connections[0]
    await database.execute(
      `INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)`,
      [new Date().toISOString(), 'pending', 'apply'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file.id, file.path, movedPath, 'pending', null],
    )
    mocks.pathExistsMap.set(file.path, false)
    mocks.pathExistsMap.set(movedPath, true)

    let failPathChecks = true
    const baseInvoke = mocks.invoke.getMockImplementation()
    mocks.invoke.mockImplementation(async (command, payload) => {
      if (command === 'check_path_exists' && failPathChecks) {
        throw new Error('path check unavailable')
      }
      return baseInvoke(command, payload)
    })

    const firstAttempt = new NativeFileRepository()
    await firstAttempt.getFiles()

    // The failed recovery must leave the operation pending for the next launch.
    const stillPending = connections.at(-1).connection
      .prepare('SELECT status FROM operations WHERE id = ?')
      .get(operationId)
    expect(stillPending.status).toBe('pending')

    failPathChecks = false
    const secondAttempt = new NativeFileRepository()
    const operation = (await secondAttempt.getOrganizationOperations())
      .find(op => op.id === operationId)
    expect(operation?.status).toBe('completed')
    expect((await secondAttempt.getFileById(file.id)).path).toBe(movedPath)
  })

  it('marks an undo with both undone and failed items as partially completed', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    scanResults = [
      {
        path: join(sourcePath, 'file1.pdf'),
        name: 'file1.pdf',
        extension: 'pdf',
        size_bytes: 100,
        created_at: null,
        modified_at: null,
        category: 'Documents',
      },
      {
        path: join(sourcePath, 'file2.pdf'),
        name: 'file2.pdf',
        extension: 'pdf',
        size_bytes: 100,
        created_at: null,
        modified_at: null,
        category: 'Documents',
      },
    ]
    const scanned = await repository.scanFolder(sourcePath)
    const file1 = scanned[0]
    const file2 = scanned[1]
    const moved1 = join(destinationPath, 'Documents', 'file1.pdf')
    const moved2 = join(destinationPath, 'Documents', 'file2.pdf')

    const database = connections[0]
    await database.execute(
      'UPDATE files SET path = $1 WHERE id = $2',
      [moved2, file2.id],
    )
    await database.execute(
      `INSERT INTO operations (created_at, status, operation_type) VALUES ($1, $2, $3)`,
      [new Date().toISOString(), 'pending', 'undo'],
    )
    const operationId = database.connection
      .prepare('SELECT last_insert_rowid() as id')
      .get().id
    // file1 was undone before the crash; file2's undo was still pending and
    // its file is now missing from both locations.
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file1.id, file1.path, moved1, 'undone', null],
    )
    await database.execute(
      `INSERT INTO operation_items (operation_id, file_id, from_path, to_path, status, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [operationId, file2.id, file2.path, moved2, 'pending', null],
    )

    mocks.pathExistsMap.set(file1.path, true)
    mocks.pathExistsMap.set(moved1, false)
    mocks.pathExistsMap.set(file2.path, false)
    mocks.pathExistsMap.set(moved2, false)

    connections[0].close()
    const reopened = new NativeFileRepository()

    const history = await reopened.getOrganizationOperations()
    const operation = history.find(op => op.id === operationId)
    // undone + failed must not collapse into 'undone'.
    expect(operation?.status).toBe('partially_completed')
    expect(operation?.operation_type).toBe('undo')
    expect(operation?.file_operations.map(item => item.status))
      .toEqual(['undone', 'failed'])

    const stored = connections.at(-1).connection
      .prepare('SELECT status, undone_at, operation_type FROM operations WHERE id = ?')
      .get(operationId)
    expect(stored.status).toBe('partially_completed')
    expect(stored.undone_at).toBeNull()
    expect(stored.operation_type).toBe('undo')
    expect((await reopened.getFileById(file2.id)).is_missing).toBe(true)
  })

  it('restores operation_type when a live undo fails for every file', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    const movedPath = join(destinationPath, 'Documents', 'test.pdf')
    scanResults = [{
      path: join(sourcePath, 'test.pdf'),
      name: 'test.pdf',
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    }]
    const scanned = await repository.scanFolder(sourcePath)
    const file = scanned[0]

    const applied = await repository.applyOrganization([{
      file_id: file.id,
      destination_path: movedPath,
    }])
    expect(applied.status).toBe('completed')

    const baseInvoke = mocks.invoke.getMockImplementation()
    mocks.invoke.mockImplementation(async (command, payload) => {
      if (command === 'undo_safe_moves') {
        return (payload?.moves ?? []).map(move => ({
          ...move,
          status: 'failed',
          error: 'undo denied by filesystem',
        }))
      }
      return baseInvoke(command, payload)
    })

    const undone = await repository.undoOrganization(applied.id)
    // The apply result still stands and history shows an organize, not an undo.
    expect(undone.status).toBe('completed')
    expect(undone.operation_type).toBe('organize')

    const stored = connections[0].connection
      .prepare('SELECT status, undone_at, operation_type FROM operations WHERE id = ?')
      .get(applied.id)
    expect(stored.status).toBe('completed')
    expect(stored.undone_at).toBeNull()
    expect(stored.operation_type).toBe('apply')
    expect((await repository.getFileById(file.id)).path).toBe(movedPath)
  })

  it('stores the scanner smart category and preserves manual overrides across rescans', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    scanResults = [{
      path: join(sourcePath, 'screenshot_2024.png'),
      name: 'screenshot_2024.png',
      extension: 'png',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Images',
      smart_category: 'Screenshots',
    }]
    const [file] = await repository.scanFolder(sourcePath)
    expect(file.smart_category).toBe('Screenshots')
    expect(file.smart_category_manual).toBe(false)

    // A manual override wins over the scanner's guess and survives rescans.
    const manual = await repository.setSmartCategory(file.id, 'Wallpapers')
    expect(manual.smart_category).toBe('Wallpapers')
    expect(manual.smart_category_manual).toBe(true)

    scanResults = [{ ...scanResults[0], smart_category: 'AI Generated' }]
    const [rescanned] = await repository.scanFolder(sourcePath)
    expect(rescanned.smart_category).toBe('Wallpapers')
    expect(rescanned.smart_category_manual).toBe(true)

    // Resetting to automatic clears the override; the next scan recomputes.
    const reset = await repository.setSmartCategory(file.id, null)
    expect(reset.smart_category).toBeNull()
    expect(reset.smart_category_manual).toBe(false)

    const [rescannedAgain] = await repository.scanFolder(sourcePath)
    expect(rescannedAgain.smart_category).toBe('AI Generated')
    expect(rescannedAgain.smart_category_manual).toBe(false)
  })

  it('updates the automatic smart category on rescan when no manual override exists', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    scanResults = [{
      path: join(sourcePath, 'wallpaper.png'),
      name: 'wallpaper.png',
      extension: 'png',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Images',
      smart_category: 'Wallpapers',
    }]
    const [file] = await repository.scanFolder(sourcePath)
    expect(file.smart_category).toBe('Wallpapers')

    scanResults = [{ ...scanResults[0], name: 'screenshot.png', smart_category: 'Screenshots' }]
    // Keep the same path so the upsert conflicts on path, not name.
    const [rescanned] = await repository.scanFolder(sourcePath)
    expect(rescanned.smart_category).toBe('Screenshots')
    expect(rescanned.smart_category_manual).toBe(false)
  })

  it('restores authorization for every watched folder plus the destination', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const folderA = join(temporaryDirectory, 'folder-a')
    const folderB = join(temporaryDirectory, 'folder-b')
    const destinationPath = join(temporaryDirectory, 'organized')
    await repository.addWatchedFolder(folderA)
    const folderBRecord = await repository.addWatchedFolder(folderB)

    const calls = []
    mocks.invoke.mockImplementation(async (command, payload) => {
      calls.push({ command, payload })
      return undefined
    })

    const results = await repository.restoreSelectedFolders(folderBRecord.id, destinationPath)

    const authorized = calls
      .filter(call => call.command === 'authorize_folder_path')
      .map(call => call.payload.folderPath)
    // The default folder is restored via restore_source_folder instead, so it
    // is not authorized twice.
    expect(authorized).toEqual([folderA])
    expect(calls.filter(call => call.command === 'restore_source_folder')).toHaveLength(1)
    expect(calls.find(call => call.command === 'restore_source_folder')?.payload.folderPath)
      .toBe(folderB)
    expect(calls.filter(call => call.command === 'restore_destination_folder')).toHaveLength(1)

    expect(results).toHaveLength(3)
    expect(results.every(result => result.accessible)).toBe(true)
    expect(results.map(result => result.path)).toEqual([folderA, folderB, destinationPath])
  })

  it('keeps restoring other folders when one watched folder is inaccessible', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const folderA = join(temporaryDirectory, 'folder-a')
    const folderB = join(temporaryDirectory, 'folder-b')
    const destinationPath = join(temporaryDirectory, 'organized')
    await repository.addWatchedFolder(folderA)
    const folderBRecord = await repository.addWatchedFolder(folderB)

    mocks.invoke.mockImplementation(async (command, payload) => {
      if (command === 'authorize_folder_path' && payload.folderPath === folderA) {
        throw new Error('Access is denied')
      }
      return undefined
    })

    const results = await repository.restoreSelectedFolders(folderBRecord.id, destinationPath)

    const byPath = new Map(results.map(result => [result.path, result]))
    expect(byPath.get(folderA)?.accessible).toBe(false)
    expect(byPath.get(folderA)?.error).toContain('Access is denied')
    expect(byPath.get(folderB)?.accessible).toBe(true)
    expect(byPath.get(destinationPath)?.accessible).toBe(true)
  })

  it('still restores the destination when the default source folder is inaccessible', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const folderA = join(temporaryDirectory, 'folder-a')
    const destinationPath = join(temporaryDirectory, 'organized')
    const folderARecord = await repository.addWatchedFolder(folderA)

    const commands = []
    mocks.invoke.mockImplementation(async (command, payload) => {
      commands.push(command)
      if (command === 'restore_source_folder') {
        throw new Error('Selected source folder is inaccessible')
      }
      return undefined
    })

    const results = await repository.restoreSelectedFolders(folderARecord.id, destinationPath)

    // Source failure is isolated: destination restoration is still attempted.
    expect(commands).toContain('restore_destination_folder')
    expect(commands).toContain('clear_source_folder')
    const byPath = new Map(results.map(result => [result.path, result]))
    expect(byPath.get(folderA)?.accessible).toBe(false)
    expect(byPath.get(destinationPath)?.accessible).toBe(true)
  })

  it('authorizes all watched folders when no default folder is set', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const folderA = join(temporaryDirectory, 'folder-a')
    const folderB = join(temporaryDirectory, 'folder-b')
    await repository.addWatchedFolder(folderA)
    await repository.addWatchedFolder(folderB)

    const calls = []
    mocks.invoke.mockImplementation(async (command, payload) => {
      calls.push({ command, payload })
      return undefined
    })

    const results = await repository.restoreSelectedFolders(null, '')

    const authorized = calls
      .filter(call => call.command === 'authorize_folder_path')
      .map(call => call.payload.folderPath)
    expect(authorized.sort()).toEqual([folderA, folderB].sort())
    expect(calls.filter(call => call.command === 'restore_source_folder')).toHaveLength(0)
    expect(calls.filter(call => call.command === 'clear_source_folder')).toHaveLength(1)
    expect(calls.filter(call => call.command === 'clear_destination_folder')).toHaveLength(1)
    expect(results).toHaveLength(2)
    expect(results.every(result => result.accessible)).toBe(true)
  })

  it('treats LIKE wildcards in search input as literal characters', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const scannedFile = name => ({
      path: join(sourcePath, name),
      name,
      extension: 'txt',
      size_bytes: 10,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    })
    scanResults = [
      scannedFile('100%.txt'),
      scannedFile('100x.txt'),
      scannedFile('a_b.txt'),
      scannedFile('plain.txt'),
    ]
    await repository.scanFolder(sourcePath)

    const percentMatches = await repository.getFiles({ filters: { search: '100%' } })
    expect(percentMatches.map(file => file.name)).toEqual(['100%.txt'])

    const underscoreMatches = await repository.getFiles({ filters: { search: '_' } })
    expect(underscoreMatches.map(file => file.name)).toEqual(['a_b.txt'])

    const ordinaryMatches = await repository.getFiles({ filters: { search: 'PLAIN' } })
    expect(ordinaryMatches.map(file => file.name)).toEqual(['plain.txt'])
  })

  it('records mixed undo results per item without losing the apply outcome', { timeout: 20000 }, async () => {
    const repository = new NativeFileRepository()
    const sourcePath = join(temporaryDirectory, 'source')
    const destinationPath = join(temporaryDirectory, 'organized')
    const fileEntry = name => ({
      path: join(sourcePath, name),
      name,
      extension: 'pdf',
      size_bytes: 100,
      created_at: null,
      modified_at: null,
      category: 'Documents',
    })
    scanResults = [fileEntry('file1.pdf'), fileEntry('file2.pdf')]
    const scanned = await repository.scanFolder(sourcePath)
    const file1 = scanned.find(file => file.name === 'file1.pdf')
    const file2 = scanned.find(file => file.name === 'file2.pdf')

    const operation = await repository.applyOrganization([
      { file_id: file1.id, destination_path: join(destinationPath, 'Documents', 'file1.pdf') },
      { file_id: file2.id, destination_path: join(destinationPath, 'Documents', 'file2.pdf') },
    ])
    expect(operation.status).toBe('completed')

    // Simulate the native layer undoing file1 but failing file2 (e.g. the
    // recorded destination went missing between apply and undo).
    mocks.invoke.mockImplementation(async (command, payload) => {
      if (command === 'undo_safe_moves') {
        return (payload?.moves ?? []).map(move => move.from_path.includes('file1')
          ? { ...move, status: 'undone', error: null }
          : {
              ...move,
              status: 'failed',
              error: 'Moved file is inaccessible: The system cannot find the file specified. (os error 2)',
            })
      }
      return undefined
    })

    const undone = await repository.undoOrganization(operation.id)
    expect(undone.status).toBe('partially_completed')
    expect(undone.operation_type).toBe('undo')
    // A failed undo item reverts to 'completed' so it stays retryable; the
    // native error is preserved on the item for display.
    expect(undone.file_operations.map(item => item.status).sort()).toEqual(['completed', 'undone'])
    const failedItem = undone.file_operations.find(item => item.status === 'completed')
    expect(failedItem.error).toContain('os error 2')

    // file1's record points back at its original path; file2 stays at the
    // organized destination because its undo did not complete.
    const reopenedFile1 = await repository.getFileById(file1.id)
    const reopenedFile2 = await repository.getFileById(file2.id)
    expect(reopenedFile1.path).toBe(file1.path)
    expect(reopenedFile2.path).toBe(join(destinationPath, 'Documents', 'file2.pdf'))
    expect(reopenedFile2.is_missing).toBe(false)
  })
})
