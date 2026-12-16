import { describe, expect, it } from 'vitest'
import type { ProposedMove } from '../types'
import { approvablePreviewMoves, isApprovablePreviewMove } from './organization'

function move(overrides: Partial<ProposedMove> = {}): ProposedMove {
  return {
    file_id: 1,
    file_name: 'file.txt',
    original_path: '/source/file.txt',
    destination_path: '/dest/Documents/file.txt',
    category_name: 'Documents',
    is_duplicate: false,
    ...overrides,
  }
}

describe('approvable preview moves', () => {
  it('excludes items marked will_skip or failed', () => {
    const moves = [
      move({ file_id: 1, preview_status: 'ready' }),
      move({ file_id: 2, preview_status: 'will_skip' }),
      move({ file_id: 3, preview_status: 'failed' }),
    ]
    expect(approvablePreviewMoves(moves).map(item => item.file_id)).toEqual([1])
  })

  it('keeps ready and unmarked items', () => {
    const moves = [
      move({ file_id: 1, preview_status: 'ready' }),
      move({ file_id: 2 }),
    ]
    expect(approvablePreviewMoves(moves)).toHaveLength(2)
    expect(isApprovablePreviewMove(move({ preview_status: 'will_skip' }))).toBe(false)
    expect(isApprovablePreviewMove(move({ preview_status: 'failed' }))).toBe(false)
    expect(isApprovablePreviewMove(move({ preview_status: 'ready' }))).toBe(true)
    expect(isApprovablePreviewMove(move())).toBe(true)
  })
})
