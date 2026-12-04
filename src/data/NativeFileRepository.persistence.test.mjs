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
}))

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

  it('applies migrations to a fresh database and preserves data on subsequent opens', async () => {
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

  it('allows retry after database connection failure', async () => {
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
})
