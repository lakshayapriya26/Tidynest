// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OrganizationOperation } from '../types'
import { History } from './History'

const getOrganizationOperations = vi.fn()
const undoOrganization = vi.fn()

vi.mock('../data/repository', () => ({
  fileRepository: {
    getOrganizationOperations: (...args: unknown[]) => getOrganizationOperations(...args),
    undoOrganization: (...args: unknown[]) => undoOrganization(...args),
  },
  isDesktopEnvironment: false,
}))

function makeOperation(overrides: Partial<OrganizationOperation> = {}): OrganizationOperation {
  return {
    id: 2,
    operation_type: 'undo',
    status: 'partially_completed',
    created_at: '2026-12-16T10:00:00.000Z',
    file_operations: [
      {
        file_id: 10,
        original_path: 'C:\\Downloads\\photo.jpg',
        destination_path: 'D:\\Organized\\Images\\Pinterest\\photo (2).jpg',
        status: 'undone',
      },
      {
        file_id: 11,
        original_path: 'C:\\Downloads\\clip.mp4',
        destination_path: 'D:\\Organized\\Videos\\clip.mp4',
        status: 'failed',
        error: 'Moved file is inaccessible: The system cannot find the file specified. (os error 2)',
      },
      {
        file_id: 12,
        original_path: 'C:\\Downloads\\notes.txt',
        destination_path: 'D:\\Organized\\Documents\\notes.txt',
        status: 'completed',
      },
    ],
    total_files: 3,
    successful_files: 2,
    failed_files: 1,
    ...overrides,
  }
}

async function renderExpanded(operation: OrganizationOperation) {
  getOrganizationOperations.mockResolvedValue([operation])
  render(<History />)
  await waitFor(() => expect(screen.getByText(`Organization #${operation.id}`)).toBeTruthy())
  fireEvent.click(screen.getByText(`Organization #${operation.id}`))
  const firstFrom = `From: ${operation.file_operations[0].original_path}`
  await waitFor(() => expect(screen.getByText(firstFrom)).toBeTruthy())
}

afterEach(cleanup)
beforeEach(() => {
  getOrganizationOperations.mockReset()
  undoOrganization.mockReset()
})

describe('History undo status display', () => {
  it('distinguishes undone, moved, and failed items with badges', async () => {
    await renderExpanded(makeOperation())
    expect(screen.getByText('undone')).toBeTruthy()
    expect(screen.getByText('failed')).toBeTruthy()
    expect(screen.getByText('moved')).toBeTruthy()
  })

  it('summarizes mixed undo results instead of counting undone as successful', async () => {
    await renderExpanded(makeOperation())
    expect(screen.getByText('1 undone • 1 still moved • 1 failed')).toBeTruthy()
  })

  it('humanizes known undo errors while preserving the raw text', async () => {
    await renderExpanded(makeOperation())
    expect(
      screen.getByText(/may have been moved, renamed, or deleted outside TidyNest/),
    ).toBeTruthy()
    expect(screen.queryByText(/os error 2/)).toBeNull()
    const errorElement = screen.getByText(/outside TidyNest/)
    expect(errorElement.getAttribute('title')).toContain('os error 2')
  })

  it('keeps the original successful/failed summary when nothing was undone', async () => {
    await renderExpanded(makeOperation({
      operation_type: 'organize',
      file_operations: [
        {
          file_id: 10,
          original_path: 'C:\\Downloads\\a.jpg',
          destination_path: 'D:\\Organized\\a.jpg',
          status: 'completed',
        },
        {
          file_id: 11,
          original_path: 'C:\\Downloads\\b.jpg',
          destination_path: 'D:\\Organized\\b.jpg',
          status: 'failed',
          error: 'Destination changed after preview; refusing to overwrite',
        },
      ],
      total_files: 2,
      successful_files: 1,
      failed_files: 1,
    }))
    expect(screen.getByText('1 successful • 1 failed')).toBeTruthy()
    expect(screen.getByText(/already exists at the target location/)).toBeTruthy()
  })
})
