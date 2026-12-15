// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NativeFileRepository } from './NativeFileRepository'

const mocks = vi.hoisted(() => ({
  database: undefined as unknown,
  invoke: vi.fn(),
}))

vi.mock('@tauri-apps/plugin-sql', () => ({
  default: {
    load: async () => mocks.database,
  },
}))

vi.mock('@tauri-apps/api/core', () => ({
  invoke: mocks.invoke,
}))

type OperationRow = {
  id: number
  created_at: string
  status: 'completed' | 'partially_completed' | 'pending' | 'failed' | 'undone'
  undone_at: string | null
}

type ItemRow = {
  id: number
  file_id: number | null
  from_path: string
  to_path: string
  status: 'pending' | 'completed' | 'failed' | 'undone'
  error: string | null
}

class MemorySqlDatabase {
  operation: OperationRow = {
    id: 7,
    created_at: '2026-12-04T00:00:00.000Z',
    status: 'completed',
    undone_at: null,
  }

  items: ItemRow[] = [
    {
      id: 11,
      file_id: 101,
      from_path: 'C:\\Downloads\\first.txt',
      to_path: 'C:\\Organized\\first.txt',
      status: 'completed',
      error: null,
    },
    {
      id: 12,
      file_id: 102,
      from_path: 'C:\\Downloads\\second.txt',
      to_path: 'C:\\Organized\\second.txt',
      status: 'completed',
      error: null,
    },
  ]

  files = new Map<number, string>([
    [101, 'C:\\Organized\\first.txt'],
    [102, 'C:\\Organized\\second.txt'],
  ])

  async select<T>(query: string, values: unknown[] = []): Promise<T> {
    if (query.includes('FROM categories')) return [] as T
    if (query.includes('FROM watched_folders')) return [] as T
    if (query.includes('FROM settings')) {
      return [{
        value: JSON.stringify({ defaultWatchedFolderId: null, defaultDestination: '' }),
      }] as T
    }
    if (query.includes('FROM operations')) {
      if (query.includes("status IN ('pending', 'in_progress')")) return [] as T
      return [{ ...this.operation }] as T
    }
    if (query.includes('FROM operation_items')) {
      const operationId = Number(values[0])
      if (query.includes("status = 'pending'")) return [] as T
      return this.operation.id === operationId
        ? this.items.map(item => ({ ...item })) as T
        : [] as T
    }
    throw new Error(`Unexpected SQL select: ${query}`)
  }

  async execute(query: string, values: unknown[] = []): Promise<{ rowsAffected: number }> {
    if (query.startsWith('INSERT OR IGNORE INTO categories')) return { rowsAffected: 0 }
    if (query.startsWith('INSERT OR IGNORE INTO extension_rules')) return { rowsAffected: 0 }

    if (query.includes('UPDATE operation_items SET status = $1, error = NULL')) {
      const [status, itemId] = values
      const item = this.items.find(row => row.id === Number(itemId))
      if (!item || (query.includes("status = 'completed'") && item.status !== 'completed')) {
        return { rowsAffected: 0 }
      }
      item.status = status as ItemRow['status']
      item.error = null
      return { rowsAffected: 1 }
    }

    if (query.includes('UPDATE operation_items SET status = $1, error = $2')) {
      const [status, error, itemId] = values
      const item = this.items.find(row => row.id === Number(itemId))
      if (!item || (query.includes("status = 'pending'") && item.status !== 'pending')) {
        return { rowsAffected: 0 }
      }
      item.status = status as ItemRow['status']
      item.error = error as string | null
      return { rowsAffected: 1 }
    }

    if (query.startsWith('UPDATE operations SET status = $1, undone_at = NULL')) {
      this.operation.status = values[0] as OperationRow['status']
      this.operation.undone_at = null
      return { rowsAffected: 1 }
    }

    if (query.startsWith('UPDATE operations SET status = $1, undone_at = $2')) {
      this.operation.status = values[0] as OperationRow['status']
      this.operation.undone_at = values[1] as string | null
      return { rowsAffected: 1 }
    }

    if (query.startsWith('UPDATE files SET path = $1')) {
      this.files.set(Number(values[2]), String(values[0]))
      return { rowsAffected: 1 }
    }

    throw new Error(`Unexpected SQL execute: ${query}`)
  }
}

function undoCalls() {
  return mocks.invoke.mock.calls
    .filter(([command]) => command === 'undo_safe_moves')
    .map(([, args]) => (args as { moves: Array<{ file_id: number }> }).moves)
}

describe('NativeFileRepository undo retries', () => {
  let database: MemorySqlDatabase

  beforeEach(() => {
    vi.clearAllMocks()
    database = new MemorySqlDatabase()
    mocks.database = database
    mocks.invoke.mockResolvedValue(undefined)
  })

  it('restores item and operation statuses after a complete native failure, then retries', async () => {
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'undo_safe_moves') throw new Error('folder access was unavailable')
      return undefined
    })
    const repository = new NativeFileRepository()

    await expect(repository.undoOrganization(7)).rejects.toThrow('folder access was unavailable')
    expect(database.items.map(item => item.status)).toEqual(['completed', 'completed'])
    expect(database.items.every(item => item.error?.includes('folder access'))).toBe(true)
    expect(database.operation.status).toBe('completed')
    expect(database.files.get(101)).toBe('C:\\Organized\\first.txt')
    expect(database.files.get(102)).toBe('C:\\Organized\\second.txt')

    mocks.invoke.mockImplementation(async (command: string, args: { moves: Array<{ file_id: number; from_path: string; to_path: string }> }) => {
      if (command !== 'undo_safe_moves') return undefined
      return args.moves.map(move => ({
        ...move,
        status: 'undone',
        error: null,
      }))
    })
    const retried = await repository.undoOrganization(7)

    expect(undoCalls()).toHaveLength(2)
    expect(undoCalls()[1].map(move => move.file_id)).toEqual([101, 102])
    expect(retried.status).toBe('undone')
    expect(database.items.map(item => item.status)).toEqual(['undone', 'undone'])
    expect(database.files.get(101)).toBe('C:\\Downloads\\first.txt')
    expect(database.files.get(102)).toBe('C:\\Downloads\\second.txt')
  })

  it('updates file records only for items reported as restored', async () => {
    mocks.invoke.mockImplementation(async (command: string, args: { moves: Array<{ file_id: number; from_path: string; to_path: string }> }) => {
      if (command !== 'undo_safe_moves') return undefined
      return [
        { ...args.moves[0], status: 'undone', error: null },
        { ...args.moves[1], status: 'failed', error: 'original path is occupied' },
      ]
    })
    const repository = new NativeFileRepository()

    const operation = await repository.undoOrganization(7)

    expect(database.items.map(item => item.status)).toEqual(['undone', 'completed'])
    expect(database.items[1].error).toBe('original path is occupied')
    expect(database.files.get(101)).toBe('C:\\Downloads\\first.txt')
    expect(database.files.get(102)).toBe('C:\\Organized\\second.txt')
    expect(operation.status).toBe('partially_completed')
  })

  it('retries only the item not restored in a partial undo', async () => {
    let undoAttempt = 0
    mocks.invoke.mockImplementation(async (command: string, args: { moves: Array<{ file_id: number; from_path: string; to_path: string }> }) => {
      if (command !== 'undo_safe_moves') return undefined
      undoAttempt += 1
      if (undoAttempt === 1) {
        return [
          { ...args.moves[0], status: 'undone', error: null },
          { ...args.moves[1], status: 'failed', error: 'temporary filesystem error' },
        ]
      }
      return args.moves.map(move => ({ ...move, status: 'undone', error: null }))
    })
    const repository = new NativeFileRepository()

    await repository.undoOrganization(7)
    const retried = await repository.undoOrganization(7)

    expect(undoCalls().map(call => call.map(move => move.file_id))).toEqual([[101, 102], [102]])
    expect(retried.status).toBe('undone')
    expect(database.items.map(item => item.status)).toEqual(['undone', 'undone'])
    expect(database.files.get(101)).toBe('C:\\Downloads\\first.txt')
    expect(database.files.get(102)).toBe('C:\\Downloads\\second.txt')
  })
})
